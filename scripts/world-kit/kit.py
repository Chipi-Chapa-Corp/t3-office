import json
import math
import multiprocessing
import os
import random

import bmesh
import bpy
import numpy as np
from mathutils import Matrix, Vector, noise
from mathutils.bvhtree import BVHTree

TAU = math.tau
UNIT = 32.0
MATTE, PAINT, GLOW, GLASS = 255, 237, 215, 100
RAYS = [
    Vector((math.cos(i * 2.399963) * math.sqrt((i + 0.5) / 20), math.sin(i * 2.399963) * math.sqrt((i + 0.5) / 20), math.sqrt(1 - (i + 0.5) / 20)))
    for i in range(20)
]


def srgb(hex_str):
    h = hex_str.lstrip("#")
    out = []
    for i in (0, 2, 4):
        c = int(h[i : i + 2], 16) / 255.0
        out.append(c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4)
    return tuple(out)


def mix(a, b, t):
    return tuple(x + (y - x) * t for x, y in zip(a, b))


def blend(a, b, t):
    pa, pb = ([int(h.lstrip("#")[i : i + 2], 16) for i in (0, 2, 4)] for h in (a, b))
    return "#" + "".join(f"{round(x + (y - x) * t):02x}" for x, y in zip(pa, pb))


def place(loc=(0, 0, 0), rot=(0, 0, 0), scale=(1, 1, 1)):
    if isinstance(scale, (int, float)):
        scale = (scale,) * 3
    m = Matrix.Translation(Vector(loc))
    m = m @ Matrix.Rotation(rot[2], 4, "Z") @ Matrix.Rotation(rot[1], 4, "Y") @ Matrix.Rotation(rot[0], 4, "X")
    return m @ Matrix.Diagonal((*scale, 1.0))


class Asset:
    def __init__(self, name, seed=1, reach=0.7, ao=0.62, grounded=True):
        self.name = name
        self.rng = random.Random(seed)
        self.reach = reach
        self.ao = ao
        self.grounded = grounded
        self.mesh = ([], [], [], [], [])
        self.shadow = None
        self.stack = [Matrix.Identity(4)]

    def caster(self):
        if self.shadow is None:
            self.shadow = Asset(self.name + "#shadow", ao=0)
        self.shadow.stack = self.stack
        return self.shadow

    def push(self, loc=(0, 0, 0), rot=(0, 0, 0), scale=(1, 1, 1)):
        self.stack.append(self.stack[-1] @ place(loc, rot, scale))
        return self

    def __enter__(self):
        return self

    def __exit__(self, *_):
        self.stack.pop()

    def emit(self, bm, color, color2=None, glow=False, paint=False, glass=False, sway=0.0, angle=42.0, normals=None, jitter=0.0):
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces) if normals is None else None
        bm.verts.ensure_lookup_table()
        bm.faces.ensure_lookup_table()
        bm.normal_update()
        world = self.stack[-1]
        nmat = world.to_3x3().inverted().transposed()
        flip = world.determinant() < 0
        verts, faces, cols, norms, sways = self.mesh
        code = (GLOW if glow else PAINT if paint else GLASS + self.rng.randrange(90) if glass else MATTE) / 255
        base = len(verts)
        c1 = srgb(color)
        c2 = srgb(color2) if color2 else c1
        zs = [v.co.z for v in bm.verts]
        z0, z1 = min(zs), max(zs)
        span = max(1e-5, z1 - z0)
        verts.extend(world @ v.co for v in bm.verts)
        cos_lim = math.cos(math.radians(angle))
        areas = [f.calc_area() for f in bm.faces]
        shade = 1.0 + (self.rng.random() - 0.5) * 2 * jitter
        for f in bm.faces:
            idx = [l.vert.index for l in f.loops]
            corner = []
            for l in f.loops:
                if normals is not None:
                    n = normals[l.vert.index]
                else:
                    n = Vector()
                    for g in l.vert.link_faces:
                        if g.normal.dot(f.normal) >= cos_lim:
                            n += g.normal * areas[g.index]
                    if n.length < 1e-9:
                        n = f.normal
                wn = nmat @ n
                corner.append(wn.normalized())
            ccol = [mix(c2, c1, (l.vert.co.z - z0) / span) for l in f.loops]
            if flip:
                idx.reverse()
                corner.reverse()
                ccol.reverse()
            faces.append([base + i for i in idx])
            norms.extend(corner)
            cols.extend((min(1, c[0] * shade), min(1, c[1] * shade), min(1, c[2] * shade), code) for c in ccol)
            sways.extend([sway] * len(idx))
        bm.free()

    def quad(self, w, h, loc=(0, 0, 0), color="#ffffff", rot=(0, 0, 0), **kw):
        bm = bmesh.new()
        n = place((0, 0, 0), rot).to_3x3() @ Vector((0, -1, 0))
        bm.faces.new([bm.verts.new((x * w / 2, 0, z * h / 2)) for x, z in ((-1, -1), (1, -1), (1, 1), (-1, 1))])
        bmesh.ops.transform(bm, matrix=place(loc, rot), verts=bm.verts)
        bm.verts.index_update()
        self.emit(bm, color, normals=[n] * 4, **kw)

    def box(self, size, loc=(0, 0, 0), color="#ffffff", bevel=0.03, seg=2, rot=(0, 0, 0), taper=1.0, **kw):
        bm = bmesh.new()
        bmesh.ops.create_cube(bm, size=1.0)
        for v in bm.verts:
            k = taper if v.co.z > 0 else 1.0
            v.co = Vector((v.co.x * size[0] * k, v.co.y * size[1] * k, v.co.z * size[2]))
        b = min(bevel, min(size) * 0.49)
        if b > 0.0005:
            bmesh.ops.bevel(bm, geom=bm.edges[:], offset=b, segments=seg, profile=0.5, affect="EDGES", clamp_overlap=True)
        bmesh.ops.transform(bm, matrix=place(loc, rot), verts=bm.verts)
        self.emit(bm, color, **kw)

    def lathe(self, profile, loc=(0, 0, 0), color="#ffffff", seg=16, rot=(0, 0, 0), scale=(1, 1, 1), wobble=0.0, **kw):
        bm = bmesh.new()
        rings = []
        for r, z in profile:
            if r < 1e-4:
                rings.append([bm.verts.new((0, 0, z))])
            else:
                ring = []
                for i in range(seg):
                    a = i / seg * TAU
                    rr = r * (1 + wobble * noise.noise(Vector((math.cos(a) * 1.7, math.sin(a) * 1.7, z * 2 + self.rng.random() * 0))))
                    ring.append(bm.verts.new((math.cos(a) * rr, math.sin(a) * rr, z)))
                rings.append(ring)
        for a, b in zip(rings, rings[1:]):
            for i in range(seg):
                j = (i + 1) % seg
                if len(a) == 1 and len(b) == 1:
                    continue
                if len(a) == 1:
                    bm.faces.new((a[0], b[i], b[j]))
                elif len(b) == 1:
                    bm.faces.new((a[i], a[j], b[0]))
                else:
                    bm.faces.new((a[i], a[j], b[j], b[i]))
        for ring in (rings[0], rings[-1]):
            if len(ring) > 1:
                bm.faces.new(ring)
        bmesh.ops.transform(bm, matrix=place(loc, rot, scale), verts=bm.verts)
        self.emit(bm, color, **kw)

    def cyl(self, r, h, loc=(0, 0, 0), color="#ffffff", bevel=0.02, seg=16, rot=(0, 0, 0), r2=None, **kw):
        r2 = r if r2 is None else r2
        b = min(bevel, h * 0.45, r * 0.9, max(r2, 0.02) * 0.9)
        prof = [(r - b, 0), (r - b * 0.3, b * 0.3), (r, b), (r2, h - b), (r2 - b * 0.3, h - b * 0.3), (max(0.0, r2 - b), h)]
        self.lathe(prof, loc, color, seg, rot, **kw)

    def ball(self, r, loc=(0, 0, 0), color="#ffffff", sub=2, scale=(1, 1, 1), rough=0.0, freq=1.6, rot=(0, 0, 0), flat=False, **kw):
        bm = bmesh.new()
        bmesh.ops.create_icosphere(bm, subdivisions=sub, radius=r)
        off = Vector((self.rng.random() * 50, self.rng.random() * 50, self.rng.random() * 50))
        if rough:
            for v in bm.verts:
                v.co *= 1 + rough * noise.noise(v.co / r * freq + off)
        bmesh.ops.transform(bm, matrix=place(loc, rot, scale), verts=bm.verts)
        kw.setdefault("angle", 5.0 if flat else 80.0)
        self.emit(bm, color, **kw)

    def torus(self, R, r, loc=(0, 0, 0), color="#ffffff", seg=20, rseg=8, rot=(0, 0, 0), arc=TAU, scale=(1, 1, 1), **kw):
        n = seg if arc >= TAU - 1e-3 else seg + 1
        pts = [(math.cos(i / seg * arc) * R, math.sin(i / seg * arc) * R, 0) for i in range(n)]
        with self.push(loc, rot, scale):
            self.tube(pts, r, color, rseg, closed=arc >= TAU - 1e-3, **kw)

    def tube(self, pts, r, color="#ffffff", rseg=8, closed=False, radii=None, **kw):
        pts = [Vector(p) for p in pts]
        n = len(pts)
        bm = bmesh.new()
        rings = []
        up = Vector((0, 0, 1))
        prev_n = None
        for i, p in enumerate(pts):
            if closed:
                t = (pts[(i + 1) % n] - pts[i - 1]).normalized()
            else:
                t = (pts[min(n - 1, i + 1)] - pts[max(0, i - 1)]).normalized()
            if prev_n is None:
                nn = t.cross(up)
                if nn.length < 1e-3:
                    nn = t.cross(Vector((1, 0, 0)))
            else:
                nn = prev_n - t * prev_n.dot(t)
            nn.normalize()
            prev_n = nn
            bb = t.cross(nn)
            rr = radii[i] if radii else r
            rings.append([bm.verts.new(p + (nn * math.cos(k / rseg * TAU) + bb * math.sin(k / rseg * TAU)) * rr) for k in range(rseg)])
        pairs = list(zip(rings, rings[1:])) + ([(rings[-1], rings[0])] if closed else [])
        for a, b in pairs:
            for k in range(rseg):
                j = (k + 1) % rseg
                bm.faces.new((a[k], a[j], b[j], b[k]))
        if not closed:
            bm.faces.new(rings[0])
            bm.faces.new(rings[-1])
        kw.setdefault("angle", 60.0)
        self.emit(bm, color, **kw)

    def poly(self, pts, depth, loc=(0, 0, 0), color="#ffffff", rot=(0, 0, 0), bevel=0.012, seg=1, **kw):
        bm = bmesh.new()
        f = bm.faces.new([bm.verts.new((x, y, 0)) for x, y in pts])
        ret = bmesh.ops.extrude_face_region(bm, geom=[f])
        bmesh.ops.translate(bm, vec=(0, 0, depth), verts=[g for g in ret["geom"] if isinstance(g, bmesh.types.BMVert)])
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        if bevel > 0:
            edges = [e for e in bm.edges if len(e.link_faces) == 2 and abs(e.link_faces[0].normal.z - e.link_faces[1].normal.z) > 0.5]
            bmesh.ops.bevel(bm, geom=edges, offset=min(bevel, depth * 0.4), segments=seg, profile=0.5, affect="EDGES", clamp_overlap=True)
        bmesh.ops.triangulate(bm, faces=[g for g in bm.faces if len(g.verts) > 4])
        bmesh.ops.transform(bm, matrix=place(loc, rot), verts=bm.verts)
        kw.setdefault("angle", 32.0)
        self.emit(bm, color, **kw)

    def rrect(self, w, h, r, depth, loc=(0, 0, 0), color="#ffffff", rot=(0, 0, 0), n=5, **kw):
        pts = []
        for cx, cy, a0 in ((w / 2 - r, h / 2 - r, 0), (-w / 2 + r, h / 2 - r, 90), (-w / 2 + r, -h / 2 + r, 180), (w / 2 - r, -h / 2 + r, 270)):
            for i in range(n + 1):
                a = math.radians(a0 + 90 * i / n)
                pts.append((cx + math.cos(a) * r, cy + math.sin(a) * r))
        self.poly(pts, depth, loc, color, rot, **kw)

    def text(self, string, size, depth, loc=(0, 0, 0), color="#ffffff", rot=(0, 0, 0), font=None, **kw):
        cu = bpy.data.curves.new("t", "FONT")
        cu.body = string
        cu.size = size
        cu.extrude = depth / 2
        cu.bevel_depth = 0
        cu.bevel_resolution = 0
        cu.resolution_u = 1
        cu.align_x = "CENTER"
        cu.align_y = "CENTER"
        if font:
            cu.font = bpy.data.fonts.load(font, check_existing=True)
        ob = bpy.data.objects.new("t", cu)
        bpy.context.collection.objects.link(ob)
        me = ob.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh()
        bm = bmesh.new()
        bm.from_mesh(me)
        bpy.data.objects.remove(ob)
        bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=0.0004)
        bmesh.ops.transform(bm, matrix=place(loc, rot), verts=bm.verts)
        kw.setdefault("angle", 30.0)
        self.emit(bm, color, **kw)

    def leaf(self, length, width, loc, rot, color, color2=None, fold=0.25, droop=0.35, segs=4, normal=None, sway=0.0):
        bm = bmesh.new()
        rows = []
        for i in range(segs + 1):
            t = i / segs
            w = width * math.sin(math.pi * min(1, t * 0.92 + 0.06)) ** 0.8 * 0.5
            y = length * t
            z = -droop * length * t * t
            rows.append((bm.verts.new((-w, y, z + fold * w)), bm.verts.new((0, y, z)), bm.verts.new((w, y, z + fold * w))))
        for a, b in zip(rows, rows[1:]):
            bm.faces.new((a[0], a[1], b[1], b[0]))
            bm.faces.new((a[1], a[2], b[2], b[1]))
        m = place(loc, rot)
        bmesh.ops.transform(bm, matrix=m, verts=bm.verts)
        bm.verts.ensure_lookup_table()
        bm.verts.index_update()
        bm.normal_update()
        up = Vector((0, 0, 1))
        ns = [((v.normal if v.normal.z > 0 else -v.normal) + up * 0.6 if normal is None else normal).normalized() for v in bm.verts]
        dup = bmesh.ops.duplicate(bm, geom=bm.faces[:])
        bmesh.ops.reverse_faces(bm, faces=[g for g in dup["geom"] if isinstance(g, bmesh.types.BMFace)])
        bm.verts.index_update()
        self.emit(bm, color, color2, normals=ns + ns, jitter=0.1, sway=sway)

    def cloud(self, center, radii, top, bottom, leaves=110, size=0.34, sway=0.5, heart=(0, 0, 0), light=None, core=True):
        c = Vector(center)
        rad = Vector(radii)
        hub = Vector(heart)
        if core:
            self.ball(1.0, center, blend(top, bottom, 0.55), sub=2, scale=tuple(rad * 0.84), rough=0.2, color2=blend(bottom, "#0f3a34", 0.25), sway=sway * 0.8, angle=180)
        self.caster().ball(1.0, center, sub=1, scale=tuple(rad * 0.98), rough=0.1)
        verts, faces, cols, norms, sways = self.mesh
        world = self.stack[-1]
        nmat = world.to_3x3().inverted().transposed()
        c1, c2, c3 = srgb(top), srgb(bottom), srgb(light or blend(top, "#fff2a0", 0.35))
        for i in range(leaves):
            z = 1 - 2 * (i + 0.5) / leaves
            a = i * 2.399963 + self.rng.uniform(-0.3, 0.3)
            rxy = math.sqrt(max(0, 1 - z * z))
            d = Vector((math.cos(a) * rxy, math.sin(a) * rxy, z))
            p = c + Vector((d.x * rad.x, d.y * rad.y, d.z * rad.z)) * self.rng.uniform(0.84, 1.1)
            n = Vector((d.x / rad.x, d.y / rad.y, d.z / rad.z)).normalized()
            q = (n + Vector((self.rng.uniform(-0.7, 0.7), self.rng.uniform(-0.7, 0.7), self.rng.uniform(-0.25, 0.75)))).normalized()
            t1 = q.cross(Vector((0, 0, 1)))
            t1 = t1.normalized() if t1.length > 1e-3 else Vector((1, 0, 0))
            t2 = q.cross(t1)
            ang = self.rng.uniform(0, TAU)
            u = t1 * math.cos(ang) + t2 * math.sin(ang)
            w = q.cross(u)
            s = size * self.rng.uniform(0.75, 1.25)
            soft = (n * 0.75 + (p - hub).normalized() * 0.6 + q * 0.25).normalized()
            base = len(verts)
            pts = [p - u * s * 0.6, p + w * s * 0.36 - q * s * 0.08, p + u * s * 0.66, p - w * s * 0.36 - q * s * 0.08]
            if (pts[1] - pts[0]).cross(pts[2] - pts[0]).dot(n) < 0:
                pts.reverse()
            verts.extend(world @ v for v in pts)
            faces.append([base, base + 1, base + 2, base + 3])
            h = max(0.0, min(1.0, 0.5 + 0.5 * d.z + self.rng.uniform(-0.16, 0.16)))
            col = mix(c2, c1, h ** 0.9)
            if d.z > 0.2 and self.rng.random() < 0.3:
                col = mix(col, c3, 0.5)
            k = self.rng.uniform(0.9, 1.08)
            cols.extend([(*(min(1.0, x * k) for x in col), 254 / 255)] * 4)
            norms.extend([(nmat @ soft).normalized()] * 4)
            sways.extend([sway] * 4)

    def pack(self):
        verts, faces, cols, norms, sways = self.mesh
        tris = []
        corner = 0
        for f in faces:
            for k in range(1, len(f) - 1):
                tris.append((corner, corner + k, corner + k + 1))
            corner += len(f)
        owner = np.array([v for f in faces for v in f])
        pos = np.array([tuple(v) for v in verts])[owner]
        nor = np.array([tuple(n) for n in norms])
        col = np.array(cols, dtype=float)
        if self.ao > 0:
            tree = BVHTree.FromPolygons(verts, faces)
            keys = {}
            for i in range(len(pos)):
                if round(col[i, 3] * 255) == GLOW:
                    continue
                keys.setdefault((*np.round(pos[i], 3), *np.round(nor[i], 1)), []).append(i)
            for ids in keys.values():
                p = Vector(pos[ids[0]])
                n = Vector(nor[ids[0]])
                q = Vector((0, 0, 1)).rotation_difference(n)
                origin = p + n * 0.012
                occ = 0.0
                for ray in RAYS:
                    r = q @ ray
                    hit = tree.ray_cast(origin, r, self.reach)[3]
                    if self.grounded and r.z < -0.05:
                        ground = origin.z / -r.z
                        if ground >= 0 and ground < (hit or self.reach):
                            hit = ground + self.reach * 0.35
                    if hit is not None:
                        occ += max(0.0, 1 - hit / self.reach)
                k = 1 - self.ao * min(1.0, occ / len(RAYS) * 1.7)
                col[ids, 0] *= k * 0.94 + 0.06
                col[ids, 1] *= k * 0.96 + 0.04
                col[ids, 2] *= k * 0.88 + 0.12
        rgb = np.where(col[:, :3] <= 0.0031308, col[:, :3] * 12.92, 1.055 * np.maximum(col[:, :3], 1e-6) ** (1 / 2.4) - 0.055)
        yup = lambda m: np.stack([m[:, 0], m[:, 2], -m[:, 1]], 1)
        pi = np.zeros((len(pos), 4), dtype="<i2")
        pi[:, :3] = np.round(yup(pos) / UNIT * 32767)
        assert np.abs(pos).max() < UNIT, self.name
        ni = np.zeros((len(pos), 4), dtype="i1")
        ni[:, :3] = np.round(yup(nor) * 127)
        ni[:, 3] = np.round(np.array(sways) * 127)
        ci = np.round(np.clip(np.concatenate([rgb, col[:, 3:]], 1), 0, 1) * 255).astype("u1")
        rows = np.concatenate([pi.view("u1"), ni.view("u1"), ci], 1)
        uniq, first, inverse = np.unique(rows, axis=0, return_index=True, return_inverse=True)
        order = np.argsort(first)
        rank = np.empty_like(order)
        rank[order] = np.arange(len(order))
        index = rank[inverse.reshape(-1)][np.array(tris)].astype("<u2" if len(uniq) < 65536 else "<u4")
        keep = (index[:, 0] != index[:, 1]) & (index[:, 1] != index[:, 2]) & (index[:, 0] != index[:, 2])
        return uniq[order], index[keep]


def pad(data):
    return data + b"\0" * (-len(data) % 4)


def pack_asset(make):
    asset = make()
    parts = []
    for part in (asset, asset.shadow):
        if part is None:
            continue
        rows, index = part.pack()
        planes = [rows[:, :8], rows[:, 8:12], rows[:, 12:16], index]
        entry = {"name": part.name, "vertices": len(rows), "indices": int(index.size), "wide": index.dtype.itemsize == 4}
        parts.append((entry, b"".join(pad(p.tobytes()) for p in planes)))
    return parts


def pack_share(makers, share, shares, pipe):
    pipe.send([(i, pack_asset(make)) for i, make in enumerate(makers) if i % shares == share])
    pipe.close()
    os._exit(0)


def export_kit(makers, path, shares=8):
    fork = multiprocessing.get_context("fork")
    readers = []
    for share in range(shares):
        reader, writer = fork.Pipe(False)
        fork.Process(target=pack_share, args=(makers, share, shares, writer)).start()
        writer.close()
        readers.append(reader)
    packed = dict(item for reader in readers for item in reader.recv())
    entries, blobs, offset = [], [], 0
    for i in range(len(makers)):
        for entry, data in packed[i]:
            entries.append({**entry, "offset": offset})
            blobs.append(data)
            offset += len(data)
            print("ASSET", entry["name"], entry["indices"] // 3, "tris", entry["vertices"], "verts")
    head = json.dumps(entries, separators=(",", ":")).encode()
    head += b" " * (-len(head) % 4)
    with open(path, "wb") as f:
        f.write(len(head).to_bytes(4, "little") + head + b"".join(blobs))
    print("KIT", path, sum(e["indices"] for e in entries) // 3, "tris", offset, "bytes")
