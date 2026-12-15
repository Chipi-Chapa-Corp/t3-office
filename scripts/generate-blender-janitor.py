"""nice -n 19 blender -b --factory-startup --python-exit-code 1 -P scripts/generate-blender-janitor.py -- [--preview] [asset ...]"""
import json
import struct
import sys
import tempfile
import zlib
from math import cos, sin, sqrt, pi, tau
from pathlib import Path

import bpy
import numpy as np
from mathutils import Matrix, Vector

ROOT = Path(__file__).resolve().parents[1] / "packages/web/public/models"
PREVIEW = Path("/tmp/janitor-models-preview")
SIGNS = (-1, 1)
X, Y, Z = (Vector(axis) for axis in Matrix.Identity(3))
PALETTE = {
    "Walnut": ("874e30", "grain", .42),
    "Wenge": ("502e21", "grain", .44),
    "Ash": ("d6a570", "grain", .43),
    "Brass": ("e2ab52", "brush", .3, .85),
    "Aluminium": ("c9d4db", "brush", .32, .82),
    "Slate": ("303c50", "brush", .48, .53),
    "Rubber": ("18212e", "pebble", .78),
    "Porcelain": ("fff6e6", "pebble", .25),
    "Sage": ("72ac98", "pebble", .46),
    "Sky": ("55b9e8", "pebble", .44),
    "Cobalt": ("2865af", "pebble", .5),
    "Yellow": ("f5c817", "pebble", .51),
    "Coral": ("d36c62", "pebble", .43),
    "Ink": ("22344f", "weave", .85),
    "Boucle": ("415674", "weave", .9),
    "Petrol": ("206987", "weave", .86),
    "Quilting": ("185472", "weave", .83),
    "Chambray": ("83c7e9", "weave", .92),
    "Linen": ("deeff9", "weave", .86),
    "Cream": ("fff5e3", "weave", .91),
    "Twill": ("edb60a", "twill", .84),
    "Thread": ("ffd65f", "twill", .8),
    "Binding": ("ad6911", "twill", .83),
    "LampShadeGlowMat": ("fef3c7", "weave", .8),
    "WaterMat": ("60cce6", "ripple", .08),
    "Foam": ("e6faff", "ripple", .27),
}
PITCH = {"grain": 1.15, "weave": .21, "twill": .115, "brush": .18, "pebble": .13, "ripple": .24}


def srgb(code):
    return [((x / 255 + .055) / 1.055) ** 2.4 if x > 10 else x / 3294.6 for x in bytes.fromhex(code)] + [1]


def png(rgb):
    def chunk(tag, data):
        return struct.pack(">I", len(data)) + tag + data + struct.pack(">I", zlib.crc32(tag + data))

    rows = b"".join(b"\0" + row.tobytes() for row in rgb.clip(0, 255).astype(np.uint8))
    return (b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", struct.pack(">2I5B", 256, 256, 8, 2, 0, 0, 0))
            + chunk(b"IDAT", zlib.compress(rows, 9)) + chunk(b"IEND", b""))


def maps(kind):
    y, x = np.indices((256, 256)) * (tau / 256)
    rng = np.random.default_rng(42)

    def noise(n):
        return np.tile(rng.standard_normal((n, n)), (256 // n, 256 // n))

    if kind == "grain":
        x, y = x*2, y*2
        v = y + .091*np.sin(x + np.sin(y*2)) + .032*np.cos(3*x+y)
        h = sum(np.sin(i*v + .45*np.cos(i%5*x + y) + i*i) for i in (3, 5, 9, 14, 21, 33, 47))
        h = np.tile(np.round(h*.65 + noise(16)*.22)[:128, :128], (2, 2))
        shade, relief = 237 + 10*h, 3
    elif kind == "brush":
        h = np.round(rng.normal(size=(256, 1)) + noise(16) * .4)
        shade, relief = 246 + 5*h, 5
    elif kind in ("weave", "twill"):
        u = np.cos(32*x) * np.cos(32*y) if kind == "weave" else np.cos(32*(x+y))
        h = np.round(1.7*u + .65*np.sin(64*x) + .55*np.cos(64*y) + .44*noise(32))
        shade, relief = 242 + 8*h, 14
    elif kind == "ripple":
        h = np.tile(np.round(2*np.sin(16*x + 2*np.sin(8*y)) + np.sin(24*y + np.sin(8*x)))[:64, :64], (4, 4))
        shade, relief = 250 + 2*h, 4
    else:
        h = np.round(noise(32))
        shade, relief = 251 + 2*h, 4
    dx, dy = [relief*(np.roll(h, 1, i) - np.roll(h, -1, i)) for i in (1, 0)]
    nz = np.sqrt(np.maximum(0, 127**2 - dx*dx - dy*dy))
    return {
        "Color": np.stack([shade]*3, -1),
        "Roughness": np.stack([np.full_like(h, 255), 248 - 5*h, np.full_like(h, 255)], -1),
        "Normal": np.stack((128+dx, 128-dy, 128+nz), -1),
    }


def material(name):
    if name in bpy.data.materials:
        return bpy.data.materials[name]
    code, kind, rough, *metal = PALETTE[name]
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    tree = mat.node_tree
    link = tree.links.new
    shader = tree.nodes["Principled BSDF"].inputs
    if kind + "Color" not in bpy.data.images:
        with tempfile.TemporaryDirectory() as tmp:
            for channel, pixels in maps(kind).items():
                path = Path(tmp) / (kind + channel + ".png")
                path.write_bytes(png(pixels))
                image = bpy.data.images.load(str(path))
                image.name = path.stem
                if channel != "Color":
                    image.colorspace_settings.name = "Non-Color"
                image.pack()

    def texture(channel):
        node = tree.nodes.new("ShaderNodeTexImage")
        node.image = bpy.data.images[kind + channel]
        return node.outputs[0]

    tint = tree.nodes.new("ShaderNodeMix")
    tint.data_type = "RGBA"
    tint.blend_type = "MULTIPLY"
    tint.inputs[0].default_value = 1
    tint.inputs[6].default_value = srgb(code)
    link(texture("Color"), tint.inputs[7])
    link(tint.outputs[2], shader["Base Color"])
    split = tree.nodes.new("ShaderNodeSeparateColor")
    link(texture("Roughness"), split.inputs[0])
    scale = tree.nodes.new("ShaderNodeMath")
    scale.operation = "MULTIPLY"
    scale.inputs[1].default_value = rough
    link(split.outputs[1], scale.inputs[0])
    link(scale.outputs[0], shader["Roughness"])
    metal_scale = tree.nodes.new("ShaderNodeMath")
    metal_scale.operation = "MULTIPLY"
    metal_scale.inputs[1].default_value = metal[0] if metal else 0
    link(split.outputs[2], metal_scale.inputs[0])
    link(metal_scale.outputs[0], shader["Metallic"])
    normal = tree.nodes.new("ShaderNodeNormalMap")
    link(texture("Normal"), normal.inputs["Color"])
    link(normal.outputs[0], shader["Normal"])
    if name == "WaterMat":
        shader["Alpha"].default_value = .78
        mat.blend_method = "BLEND"
    if name == "LampShadeGlowMat":
        shader["Emission Color"].default_value = srgb("fbbf24")
        shader["Emission Strength"].default_value = .75
    return mat


def angles(n):
    return [tau*i/n for i in range(n)]


def arc(n, a=0, b=pi):
    return [a + (b-a)*i/n for i in range(n+1)]


def rim(x, y, z, w, d, r, steps=2):
    return [(x+sx*(w/2-r)+r*cos(t), y+sy*(d/2-r)+r*sin(t), z)
            for i, (sx, sy) in enumerate(((1, 1), (-1, 1), (-1, -1), (1, -1)))
            for t in arc(steps, i*pi/2, (i+1)*pi/2)]


class Form:
    def __init__(self):
        self.vertices = []
        self.faces = []
        self.slots = []
        self.names = []
        self.strips = {}

    def surface(self, name, rows, wrap=True, caps=True, loop=False, unwrap=False):
        if name not in self.names:
            self.names.append(name)
        n = len(rows[0])
        base = len(self.vertices)
        for row in rows:
            assert len(row) == n
            self.vertices.extend(row)
        top = base + (len(rows)-1)*n
        start = len(self.faces)
        if unwrap:
            centers = [sum(map(Vector, row), Vector())/n for row in rows]
            circumference = tau*max((Vector(row[0])-c).length for row, c in zip(rows, centers))
            u = 0
        for a in range(base, top + (n if loop else 0), n):
            b = base if a == top else a+n
            if unwrap:
                du = (Vector(self.vertices[b])-Vector(self.vertices[a])).length
            for i in range(n if wrap else n-1):
                j = (i+1) % n
                if unwrap:
                    v, w = i*circumference/n, (i+1)*circumference/n
                    self.strips[len(self.faces)] = ((u, v), (u, w), (u+du, w), (u+du, v))
                self.faces.append((a+i, a+j, b+j, b+i))
            if unwrap:
                u += du
        if caps:
            self.faces.extend((tuple(reversed(range(base, base+n))), tuple(range(top, top+n))))
        self.slots.extend([self.names.index(name)] * (len(self.faces)-start))

    def panel(self, name, center, size, r=.006, steps=1, bevel=None):
        x, y, z = center
        w, d, h = size
        r = min(r, w*.48, d*.48)
        b = min(r*.82, h*.44) if bevel is None else bevel
        self.surface(name, [rim(x, y, z+level, w-2*k, d-2*k, r-k, steps)
                            for level, k in [(-h/2, b), (-h/2+b, 0), (h/2-b, 0), (h/2, b)]])

    def turn(self, name, center, profile, n=16, axis=Z, loop=False):
        rotation = Z.rotation_difference(axis)
        self.surface(name, [[Vector(center) + rotation @ Vector((r*cos(t), r*sin(t), h))
                             for t in angles(n)] for h, r in profile], caps=not loop, loop=loop, unwrap=True)

    def bar(self, name, a, b, r, end=None, n=8):
        delta = Vector(b)-Vector(a)
        self.turn(name, a, [(0, r), (delta.length, r if end is None else end)], n, delta.normalized())

    def tube(self, name, points, radius, sides=6, closed=False):
        pts = list(map(Vector, points))
        rows = []
        normal = (pts[1]-pts[0]).orthogonal().normalized()
        for i, p in enumerate(pts):
            prev = pts[i-1] if closed or i else p
            nxt = pts[(i+1) % len(pts)] if closed or i+1 < len(pts) else p
            tangent = (nxt-prev).normalized()
            cross = tangent.cross(normal).normalized()
            normal = cross.cross(tangent)
            rows.append([p+radius*(normal*cos(t)+cross*sin(t)) for t in angles(sides)])
        self.surface(name, rows, caps=not closed, loop=closed, unwrap=True)

    def build(self, name):
        mesh = bpy.data.meshes.new(name)
        mesh.from_pydata(self.vertices, [], self.faces)
        obj = bpy.data.objects.new(name, mesh)
        bpy.context.scene.collection.objects.link(obj)
        for key in self.names:
            mesh.materials.append(material(key))
        mesh.polygons.foreach_set("material_index", self.slots)
        mesh.polygons.foreach_set("use_smooth", [True]*len(self.faces))
        mesh.set_sharp_from_angle(angle=1.64)
        uv = mesh.uv_layers.new()
        for face in mesh.polygons:
            kind = PALETTE[self.names[face.material_index]][1]
            if face.index in self.strips:
                for i, (u, v) in zip(face.loop_indices, self.strips[face.index]):
                    uv.data[i].uv = u / PITCH[kind], v / PITCH[kind]
                continue
            axis = max(range(3), key=lambda k: abs(face.normal[k]))
            a, b = ((1, 2), (0, 2), (0, 1))[axis]
            for i in face.loop_indices:
                p = mesh.vertices[mesh.loops[i].vertex_index].co / PITCH[kind]
                uv.data[i].uv = p[a], p[b]
        mesh.update()
        return obj



def legs(f, x, y, h, r):
    for sx in SIGNS:
        for sy in SIGNS:
            def section(t, radius):
                return [(sx*(x+r*(1-t)) + radius*cos(a), sy*(y+r*(1-t)) + radius*sin(a), h*t)
                        for a in angles(10)]
            f.surface("Brass", [section(0, .56*r), section(.04, .63*r), section(.26, .72*r)])
            f.surface("Walnut", [section(.26, .72*r), section(1, r)])


def bed(f):
    legs(f, 1.53, .84, .17, .068)
    f.panel("Wenge", (0, 0, .196), (3.53, 1.99, .052), .022, 2)
    for i in range(4):
        rails = []
        for z, k in ((.222, .01), (.232, 0), (.32, 0), (.33, .01)):
            outer = [(sx*(1.88-k), sy*(1.08-k), z) for sx, sy in ((1, 1), (-1, 1), (-1, -1), (1, -1))]
            inner = [(sx*(1.76+k), sy*(.97+k), z) for sx, sy in ((1, 1), (-1, 1), (-1, -1), (1, -1))]
            j = (i+1) % 4
            rails.append([outer[i], outer[j], inner[j], inner[i]])
        f.surface("Walnut", rails)
    for s in SIGNS:
        f.panel("Walnut", (-1.79, 1.025*s, .68), (.18, .11, .70), .017, 2)
    f.panel("Wenge", (0, 0, .274), (3.52, 1.94, .112), .02)
    f.panel("Walnut", (-1.85, 0, .68), (.06, 1.94, .7), .009)
    f.panel("Walnut", (-1.79, 0, 1.055), (.18, 2.16, .05), .017, 2)
    channels = [(-.968, 0), (-.958, .6)]
    for i in range(8):
        channels.extend([(-.95 + (i+t)*.2375, sin(t*pi)**.6) for t in (0, .12, .5, .88)])
    channels.extend([(.95, 0), (.958, .6), (.968, 0)])
    f.surface("Boucle", [[(-1.82+bulge*(.106+.022*puff), y*width, z) for y, puff in channels]
                         for z, bulge, width in ((.33, .4, .97), (.353, .87, .998), (.42, 1, 1),
                                                 (.948, 1, 1), (.998, .9, .998), (1.019, .56, .978),
                                                 (1.022, 0, .97))], wrap=False, caps=False)
    f.surface("Cream", [rim(.045, 0, z, 3.43-2*k, 1.89-2*k, .135-k, 5)
                        for z, k in ((.33, .038), (.343, .012), (.37, 0), (.45, 0), (.484, .01), (.5, .05))])
    for h in (.356, .467):
        f.tube("Linen", rim(.045, 0, h, 3.427, 1.887, .133, 5), .006, 5, True)

    for s in SIGNS:
        def pillow_ring(scale, rise):
            row = []
            for t in angles(32):
                u, v = cos(t), sin(t)
                x = .394 * scale * u * (1+.64*v*v)
                y = .424 * scale * v * (1+.64*u*u)
                wrinkle = .012*sin(9*t+s)*cos(5*t)*scale**3
                row.append((-1.158+x-s*.052*y, .453*s+y+s*.052*x,
                            .5 if rise == 0 else .5+rise+scale*(.016-.035*x)+wrinkle))
            return row
        f.surface("Linen" if s == 1 else "Cream",
                  [pillow_ring(k, h) for k, h in ((.22, 0), (.66, .006), (.92, .033), (1, .076),
                                                  (.95, .116), (.78, .166), (.49, .19), (.23, .169), (.09, .154))])
        f.tube("Chambray", pillow_ring(1, .076), .005, 5, True)

    def quilt(x, y, drop_x, drop_y, loft):
        fold = .009*sin(7*x + 3*y) + .004*cos(13*y-2*x)
        return (x - .046*drop_y*drop_x, y*(1-.05*drop_y*drop_x),
                .548 + fold + loft - .167*max(drop_y, drop_x) + .009*drop_y*cos(21*x))

    sides = [(.0, 0)]
    for i in range(3):
        sides.extend([(.298*(i+t), 0) for t in (.15, .5, .85, 1)])
    sides.extend([(.94, .07), (.982, .28), (.994, .66), (1.004, 1)])
    sides = [(-y, d) for y, d in reversed(sides[1:])] + sides

    def blanket(name, lengths, lift):
        rows = []
        for x, dx, edge in lengths:
            row = []
            for y, dy in sides:
                puff = .044 * abs(sin(y*pi/.298))**.36 * edge * (1-max(dx, dy))
                row.append(quilt(x, y, dx, dy, puff+lift))
            rows.append(row)
        rows.reverse()
        if name == "Petrol":
            def stitch(points, axis, indices):
                return [Vector(p)+axis*delta for i, p in enumerate(points)
                        for delta in ((-.002, .002) if i in indices else (0,))]
            rows = [stitch(row, Y, range(8, 25, 4)) for row in rows]
            rows = list(zip(*(stitch(column, -X, range(7, 24, 4)) for column in zip(*rows))))
            rows = list(map(list, rows))
        start = len(f.faces)
        f.surface(name, rows, False, False)
        if name == "Petrol":
            f.names.append("Quilting")
            for i in range(start, len(f.faces)):
                a, b = divmod(i-start, len(rows[0])-1)
                if a in range(7, 28, 5) or b in range(8, 29, 5):
                    f.slots[i] = f.names.index("Quilting")
        boundary = rows[0] + [r[-1] for r in rows[1:-1]] + rows[-1][::-1] + [r[0] for r in rows[-2:0:-1]]
        f.surface(name, [[(x*.987, y*.956, z-.041) for x, y, z in boundary],
                         [(x*.998, y*.991, z-.028) for x, y, z in boundary], boundary], caps=False)
        return rows

    lengths = [(-.63+.39*(i+t), 0, sin(t*pi)**.36) for i in range(6) for t in (0, .11, .5, .89)]
    lengths.extend([(1.71, 0, 0), (1.775, .16, 0), (1.806, .55, 0), (1.82, 1, 0)])
    blanket("Petrol", lengths, 0)
    cuff = blanket("Linen", [(-.691, 0, 0), (-.668, 0, .48), (-.59, 0, .67),
                              (-.39, 0, .65), (-.358, 0, .4)], .045)
    f.tube("Chambray", cuff[0], .007, 5)
    f.tube("Linen", cuff[-1], .009, 6)


def nightstand(f):
    legs(f, .222, .205, .124, .027)
    f.panel("Walnut", (0, 0, .145), (.57, .515, .042), .012, 3)
    f.panel("Wenge", (0, .2425, .332), (.494, .03, .332), .005)
    for s in SIGNS:
        f.panel("Walnut", (.266*s, 0, .332), (.038, .515, .332), .009, 2)
    f.panel("Wenge", (0, 0, .405), (.494, .44, .176), .006)
    f.panel("Walnut", (0, -.24, .412), (.482, .04, .154), .012, 3)
    f.panel("Walnut", (0, 0, .519), (.6, .56, .042), .013, 4)
    for s in SIGNS:
        f.bar("Brass", (s*.075, -.26, .421), (s*.075, -.272, .421), .006)
    f.panel("Brass", (0, -.275, .421), (.187, .01, .014), .004, 2)
    for i, (color, w, d) in enumerate((("Petrol", .282, .174), ("Coral", .24, .16))):
        x, y, z = -.047+i*.017, -.107+i*.008, .166+i*.043
        for offset in (.002, .041):
            f.panel(color, (x, y, z+offset), (w, d, .004), .003)
        f.panel("Cream", (x, y+.003, z+.0215), (w-.012, d-.012, .035), .003)
        f.panel(color, (x, y-d/2+.0045, z+.0215), (w, .009, .035), .004)
        for k in (-.39, -.33, .39):
            f.panel("Brass", (x+k*w, y-d/2-.0005, z+.0215), (.006, .001, .034), .0004)
    lamp = (-.098, .066, .54)
    f.turn("Slate", lamp, [(0, .077), (.005, .088), (.015, .09), (.024, .085), (.032, .065),
                           (.05, .039), (.069, .025), (.08, .023)], 32)
    f.turn("Brass", lamp, [(.08, .023), (.093, .023), (.097, .01), (.333, .01)], 20)
    f.turn("LampShadeGlowMat", lamp, [(.218, .142), (.224, .144), (.413, .108), (.42, .103),
                                      (.42, .1), (.412, .104), (.222, .139)], 40, loop=True)
    for z, r in ((.224, .144), (.414, .108)):
        f.tube("Cream", [(-.098+r*cos(t), .066+r*sin(t), .54+z) for t in angles(40)], .0028, 5, True)
    f.turn("Porcelain", lamp, [(.31, .018), (.33, .034), (.35, .038), (.372, .029), (.385, .009)], 20)
    for a in angles(3):
        f.bar("Brass", (-.098+.035*cos(a), .066+.035*sin(a), .344+.54),
              (-.098+.117*cos(a), .066+.117*sin(a), .344+.54), .002)
    mug = (.108, -.106, .54)
    f.turn("Sage", mug, [(0, .043), (.006, .051), (.024, .057), (.117, .061), (.122, .06),
                         (.123, .057), (.12, .055), (.019, .051), (.012, .039)], 28)
    f.turn("Wenge", mug, [(.091, .0537), (.094, .054)], 28)
    f.tube("Sage", [(.164+.052*sin(t), -.106, .606+.038*cos(t)) for t in arc(16)], .009, 8)



def shelf(f):
    for sx in SIGNS:
        for sy in SIGNS:
            x, y = sx*.23, sy*.65
            f.turn("Rubber", (x, y, 0), [(0, .027), (.008, .03), (.022, .027)], 12)
            f.bar("Aluminium", (x, y, .022), (x, y, .043), .017)
            f.panel("Slate", (x, y, .8515), (.051, .051, 1.617), .006)
    for s in SIGNS:
        f.bar("Slate", (.23+.009*s, .65*s, .215), (.23+.009*s, -.65*s, 1.314), .009)
    for z in (.24, .8, 1.34):
        f.panel("Walnut", (0, 0, z-.023), (.48, 1.248, .046), .007)
        for s in SIGNS:
            f.panel("Slate", (.25*s, 0, z-.009), (.02, 1.248, .055), .005)
            f.panel("Slate", (0, .638*s, z-.01), (.408, .028, .072), .006)
            f.bar("Brass", (-.256, s*.65, z-.01), (-.259, s*.65, z-.01), .009)

    def towels(z, y, w, d, colors):
        for i, color in enumerate(colors):
            x = .012*sin(i*3.7)
            h = .056 + .006*cos(i*3)
            f.surface(color, [rim(x, y, z+t*h, w-k, d-k, .038-k/2, 2)
                              for t, k in ((0, .046), (.23, .008), (.58, 0), (.89, .018), (1, .05))])
            f.tube(color, [(x-w/2+.011, y+t*d, z+h*(.48+.034*cos(t*9)))
                           for t in (-.38, -.27, .02, .25, .38)], .012, 5)
            z += h

    towels(1.34, -.391, .36, .371, ("Chambray", "Cream", "Linen", "Chambray"))
    towels(.24, .403, .365, .335, ("Petrol", "Linen", "Chambray", "Linen", "Petrol"))
    roll = (0, -.024, 1.34)
    f.turn("Slate", roll, [(0, .122), (.01, .13), (.019, .123)], 16)
    f.turn("Cream", roll, [(.019, .115), (.025, .121), (.279, .121), (.283, .117),
                           (.283, .033), (.019, .033)], 24, loop=True)
    f.turn("Ash", roll, [(.019, .023), (.293, .023), (.306, .018)], 12)
    f.surface("Cream", [[(-.121, -.024, z), (-.124, .041, z), (-.14, .093+.008*i, z)]
                        for i, z in enumerate((1.616, 1.37))], False, False)
    f.panel("Sage", (0, .387, 1.362), (.342, .39, .044), .026, 2)
    for s in SIGNS:
        for i in range(-4, 5):
            f.bar("Sage", (s*.16, .387+i*.042, 1.384), (s*.184, .387+i*.046, 1.536), .009, .011, 5)
        for i in range(-3, 4):
            f.bar("Sage", (i*.042, .387+s*.181, 1.384), (i*.046, .387+s*.206, 1.536), .009, .011, 5)
    f.tube("Sage", rim(0, .387, 1.536, .368, .412, .021), .014, 6, True)
    f.tube("Slate", [(0, .387+.205*cos(t), 1.536+.101*sin(t)) for t in arc(12)], .009)

    def bottle(color, y, profile, label, lid, cap, oval=1):
        def ring(z, r):
            return [(r*oval*cos(t), y+r*sin(t), .8+z) for t in angles(16)]
        f.surface(color, [ring(*p) for p in profile])
        low, high, radius = label
        for key, a, b in (("Porcelain", low, high), ("Cobalt", low+.011, low+.019)):
            r = radius+(.001 if key == "Porcelain" else .0016)
            f.surface(key, [ring(a, r), ring(b, r)], caps=False)
        def print_row(h, width):
            return [(-(radius+.0016)*oval+abs(t)*width*.199*oval, y+t*width, .8+h) for t in (1, 0, -1)]
        f.surface(color, [print_row(high-.041+h, width) for h, width in (
            (-.027, .003), (-.019, .017), (-.006, .023), (.006, .017), (.029, .001))], False, False)
        f.surface("Slate", [print_row(low+h, .03) for h in (.032, .039)], False, False)
        height = profile[-1][0]
        r, h = cap
        f.turn(lid, (0, y, .8+height), [(0, r-.004), (.006, r), (h-.004, r), (h, r-.005)], 12)

    bottle("Sky", -.454, [(0, .083), (.012, .094), (.171, .094), (.21, .078), (.25, .05),
                           (.304, .035), (.33, .033)], (.038, .151, .094), "Cobalt", (.044, .034))
    f.panel("Porcelain", (0, -.434, 1.188), (.078, .172, .048), .017, 2)
    f.panel("Cobalt", (0, -.33, 1.187), (.062, .036, .039), .008)
    f.tube("Cobalt", [(0, -.409, 1.164), (0, -.389, 1.13), (0, -.372, 1.091),
                      (0, -.352, 1.084)], .012, 6)
    bottle("Sage", -.15, [(0, .102), (.015, .118), (.202, .118), (.248, .108), (.302, .068),
                          (.322, .045)], (.05, .176, .118), "Porcelain", (.056, .055), 1.18)
    f.tube("Sage", [(0, -.056, 1.019), (0, .013, 1.034), (0, .038, 1.062), (0, .035, 1.114),
                    (0, .016, 1.135), (0, -.045, 1.14), (0, -.094, 1.094)], .019, 8)
    bottle("Yellow", .194, [(0, .068), (.016, .08), (.211, .08), (.26, .061), (.307, .033),
                            (.373, .031)], (.073, .19, .08), "Slate", (.037, .033))
    bottle("Coral", .465, [(0, .085), (.016, .103), (.235, .103), (.249, .096)],
           (.063, .209, .103), "Porcelain", (.107, .042))
    f.panel("Coral", (0, .465, 1.095), (.095, .125, .008), .03, 2)
    f.turn("Rubber", (.014, -.456, .24), [(0, .103), (.012, .11), (.253, .108),
                                         (.26, .102), (.26, .039), (0, .039)], 16, loop=True)
    f.surface("Yellow", [[(.014+.111*cos(t), -.456+.111*sin(t), z) for t in angles(16)]
                         for z in (.332, .389)], caps=False)
    for i in range(5):
        for j in range(3):
            f.bar("Cream", (-.105+.043*j, -.215+.048*i, .24), (-.099+.037*j, -.205+.043*i, .303),
                  .021, .014, 6)
    f.panel("Ash", (-.062, -.119, .322), (.134, .253, .038), .051, 3)
    f.tube("Ash", [(-.062, -.119+.081*cos(t), .34+.063*sin(t)) for t in arc(10)], .015, 8)
    f.panel("Rubber", (.005, .118, .249), (.35, .065, .018), .006)
    f.panel("Aluminium", (.005, .135, .267), (.35, .035, .018), .006)
    f.bar("Cobalt", (.005, .135, .276), (.005, .085, .479), .018, .024, 12)



def mop(f, parked=False):
    f.surface("Chambray", [rim(0, 0, z, .405-k, .154-k, .029-k/2, 3)
                            for z, k in ((0, .027), (.007, .004), (.021, 0), (.031, .009), (.035, .026))])
    f.tube("Cream", rim(0, 0, .026, .394, .145, .025, 3), .004, 5, True)
    for s in SIGNS:
        for i in range(-11, 12):
            x = .016*i
            b = .082+.003*cos(8*i+s)
            f.tube("Linen" if i%3 else "Chambray",
                   [(x-.006, s*.07, .018), (x-.004, s*(b-.005), .006),
                    (x+.004, s*(b-.005), .006), (x+.006, s*.07, .019)], .005, 4)
        for i in range(-3, 4):
            y = .016*i
            f.tube("Linen", [(s*.194, y-.007, .019), (s*.205, y-.004, .006),
                             (s*.205, y+.004, .006), (s*.194, y+.007, .017)], .005, 4)
    f.panel("Aluminium", (0, 0, .041), (.366, .122, .012), .028, 3)
    for s in SIGNS:
        f.panel("Cobalt", (s*.149, 0, .052), (.04, .09, .01), .012, 2)
        f.panel("Slate", (s*.024, 0, .058), (.012, .038, .022), .005)
    f.bar("Aluminium", (-.034, 0, .063), (.034, 0, .063), .008, n=12)
    hinge = Vector((0, 0, .063))
    if parked:
        rotation = Matrix.Rotation(.25, 3, 'Z') @ Matrix.Rotation(.69, 3, 'Y')
        f.vertices = [hinge + rotation @ (Vector(p)-hinge) for p in f.vertices]
    start = len(f.vertices)
    f.turn("Slate", (0, 0, 0), [(.052, .009), (.058, .016), (.076, .016), (.096, .012)], 12)
    f.turn("Aluminium", (0, 0, .096), [(0, .014), (.012, .016), (.019, .013), (.192, .013)], 14)
    f.turn("Slate", (0, 0, .288), [(0, .015), (.005, .018), (.041, .018), (.049, .014)], 14)
    f.turn("Cobalt", (0, 0, .304), [(0, .0184), (.009, .0184)], 14)
    grip = 1.126 - (.0658 if parked else 0)
    f.bar("Ash", (0, 0, .337), (0, 0, grip), .013, .014, 16)
    profile = [(0, .014), (.009, .018), (.04, .019)]
    for i in range(7):
        profile.extend([(.049+i*.016, .017), (.053+i*.016, .0188)])
    profile.extend([(.164, .019), (.172, .021), (.181, .016)])
    f.turn("Cobalt", (0, 0, grip), profile, 12)
    f.surface("Cobalt", [[((.015+.006*cos(a))*cos(t), .006*sin(a), grip+.177+(.041+.006*cos(a))*sin(t))
                          for a in angles(8)] for t in arc(12)])
    if parked:
        rotation = Matrix.Rotation(pi+.7, 3, 'Z') @ Matrix.Rotation(.205, 3, 'Y')
        f.vertices[start:] = [hinge + rotation @ (Vector(p)-hinge) for p in f.vertices[start:]]
        rise = .17701 - min(p.z for p in f.vertices)
        slope = (rotation @ Z).x / (rotation @ Z).z
        x = -.0429 - slope*(.686-rise-hinge.z)
        f.vertices = [p + Vector((x, 0, rise)) for p in f.vertices]


def bucket(f):
    for sx in SIGNS:
        for sy in SIGNS:
            x, y = sx*.218, sy*.148
            hub = (x, y, .049)
            f.turn("Rubber", hub, [(-.019, .031), (-.018, .044), (-.012, .049),
                                   (.012, .049), (.018, .044), (.019, .031)], 12, Y)
            f.bar("Slate", (x, y-.02, .049), (x, y+.02, .049), .03, n=12)
            for s in SIGNS:
                f.bar("Aluminium", (x, y+s*.024, .049), (x+.025, y+s*.024, .108), .012, .009, 6)
            f.bar("Aluminium", (x, y-.038, .049), (x, y+.038, .049), .01)
            f.turn("Aluminium", (x+.025, y, .098), [(0, .031), (.015, .034), (.021, .036)], 10)
    f.panel("Slate", (0, 0, .135), (.575, .411, .032), .063, 3)
    f.surface("Yellow", [rim(0, 0, z, w, d, r, 3) for z, w, d, r in (
        (.151, .508, .344, .067), (.166, .54, .38, .08), (.21, .551, .391, .08),
        (.473, .59, .43, .077), (.482, .616, .456, .09), (.504, .62, .46, .09),
        (.512, .605, .445, .086), (.512, .571, .411, .07), (.498, .562, .402, .065),
        (.224, .52, .36, .067), (.177, .477, .317, .056))])
    for s in SIGNS:
        for x in (-.185, -.162, .162, .185):
            f.bar("Yellow", (x, s*.196, .222), (x, s*.214, .47), .005, .008, 6)
        badge = len(f.vertices)
        f.panel("Yellow", (0, 0, 0), (.249, .012, .198), .005, 2)
        triangle = [(-.089, -.007, -.064), (.089, -.007, -.064), (0, -.007, .078)]
        f.tube("Rubber", triangle, .006, 6, True)
        f.bar("Rubber", (0, -.009, .029), (0, -.009, -.021), .011, .006, 8)
        f.turn("Rubber", (0, -.009, -.04), [(0, .008), (.004, .008)], 10, -Y)
        rotation = Matrix.Rotation(pi if s == 1 else 0, 3, 'Z') @ Matrix.Rotation(.074, 3, 'X')
        f.vertices[badge:] = [Vector((0, s*.2075, .343)) + rotation @ Vector(p) for p in f.vertices[badge:]]
    f.surface("WaterMat", [rim(0, 0, z, w, d, r, 4) for z, w, d, r in (
        (.38, .543, .383, .065), (.406, .546, .386, .065), (.402, .517, .357, .068))])
    rng = np.random.default_rng(16)
    for k in range(18):
        t = k*.68
        r = rng.uniform(.009, .026)
        x = .173+.06*cos(t) if k < 11 else -.035+.067*cos(t)
        y = (-1 if k < 11 else 1)*(.139+.018*sin(t)+rng.uniform(-.015, .015))
        f.surface("Foam", [[(x+r*w*cos(a), y+r*w*sin(a), .402+h*r) for a in angles(7)]
                           for h, w in ((-.08, .95), (.6, .84), (.96, .29))])
    for s in SIGNS:
        f.panel("Slate", (-.178, .207*s, .532), (.181, .041, .04), .008)
        f.panel("Yellow", (-.178, .185*s, .618), (.216, .027, .132), .012, 2)
        f.bar("Slate", (-.265, .18*s, .566), (-.265, .18*s, .674), .016)
    f.tube("Yellow", rim(-.178, 0, .686, .213, .37, .032, 3), .014, 6, True)
    for i in range(9):
        y = (i-4)*.038
        f.tube("Yellow", [(-.284, y, .684), (-.259, y, .546), (-.246, y, .519),
                          (-.114, y, .519), (-.097, y, .54), (-.072, y, .684)], .012, 5)
    for x, r in ((-.23, .035), (-.13, .032)):
        f.bar("Aluminium", (x, -.208, .644), (x, .208, .644), .012)
        f.turn("Slate", (x, 0, .644), [(-.17, r*.8), (-.158, r), (.158, r), (.17, r*.8)], 12, Y)
    f.tube("Aluminium", [(-.13, -.208, .644), (-.128, -.208, .709), (-.1, -.208, .77),
                          (-.066, -.208, .793), (.084, -.208, .793)], .012, 8)
    profile = [(0, .016)] + [(.006+i*.008, .021 if i%2 else .018) for i in range(16)] + [(.13, .015)]
    f.turn("Rubber", (.014, -.208, .793), profile, 10, X)



def mannequin():
    bpy.ops.import_scene.gltf(filepath=str(ROOT / "player.glb"))
    head = bpy.data.objects["Head"]
    pivot = bpy.data.objects["HeadPivot"]
    assert head.parent == pivot
    for obj in list(bpy.data.objects):
        if obj != pivot and obj not in pivot.children:
            bpy.data.objects.remove(obj, do_unlink=True)
    pivot.location = (0, 0, 0)
    bpy.context.view_layer.update()
    return head


def cap(f):
    head = mannequin()
    hair = {i for face in head.data.polygons if head.data.materials[face.material_index].name == "HairMat"
            for i in face.vertices}
    points = np.array([head.data.vertices[i].co[:] for i in sorted(hair)])
    print("Hair in pivot space", points.min(0), points.max(0))
    apex = points[:, 2].max() + .011
    bpy.ops.wm.read_factory_settings(use_empty=True)
    profile = [(.177, .116, .125), (.185, .117, .126), (.203, .117, .127),
               (.224, .114, .123), (.244, .107, .116), (.263, .095, .103),
               (.281, .076, .083), (.294, .052, .057), (.301, .027, .03), (apex, .008, .009)]

    def crown(a, j, inset=0):
        z, w, d = profile[j]
        arch = max(0, 1-((a-pi)/.395)**2)
        lift = (.046, .044, .032, .017, .006, 0, 0, 0, 0, 0)[j]*sqrt(arch)
        return ((w-inset)*sin(a), -(d-inset)*cos(a), z+lift+.004*cos(a)*(1-j/9))

    circle = angles(48)
    f.surface("Twill", [[crown(a, j) for a in circle] for j in range(len(profile))], caps=False)
    f.surface("Ink", [[crown(a, 0, .003) for a in circle], [crown(a, 0) for a in circle]],
              caps=False)
    f.surface("Ink", [[crown(a, 1, .003) for a in circle], [crown(a, 0, .003) for a in circle]], caps=False)
    f.tube("Binding", [crown(a, 0) for a in circle], .0019, 6, True)
    for a in angles(6):
        if a == 0:
            f.tube("Thread", [crown(a, j, -.00045) for j in range(3)], .00135, 6)
        f.tube("Thread", [crown(a, j, -.00045) for j in range(4 if a == 0 else 0, 10)], .00135, 6)
        angle = a+pi/6
        center = Vector(crown(angle, 5))
        normal = Vector((sin(angle), -cos(angle), .81)).normalized()
        f.turn("Binding", center, [(0, .005), (.0013, .0045), (.0013, .0025), (0, .0025)], 12, normal, True)
        f.turn("Ink", center, [(0, .0026), (.0008, .0025)], 12, normal)
    f.turn("Twill", (0, 0, apex-.001), [(0, .011), (.002, .013), (.005, .01), (.006, .004)], 20)

    def brim(t, v, under=0):
        x = .104*sin(t)
        start = -.125*sqrt(1-(x/.116)**2)
        end = -.067-.135*cos(t)**.86
        return (x, start+(end-start)*v, .186-.003*sin(t)**2-.011*v*sin(t)**2-.007*v**2-under)

    width = arc(32, -pi/2, pi/2)
    top = [[brim(t, v) for t in width] for v in (1, .92, .74, .5, .25, 0)]
    bottom = [[brim(t, v, .006) for t in width] for v in (0, .25, .5, .74, .92, 1)]
    f.surface("Twill", top, False, False)
    f.surface("Ink", bottom, False, False)
    f.surface("Binding", [bottom[-1], top[0]], False, False)
    for i in (0, -1):
        edge = [[row[i] for row in bottom], [row[i] for row in reversed(top)]]
        f.surface("Binding", edge if i == 0 else edge[::-1], False, False)
    for v in (.87, .96):
        f.tube("Thread", [Vector(brim(t, v))+Z*.0005 for t in width[1:-1]], .0008, 5)
    for i in range(2, 30):
        f.tube("Cream", [Vector(brim(t, .914))+Z*.00035 for t in (width[i], width[i]+.052)], .00054, 4)

    def badge(u, v, relief):
        return (.026*u, -.122+.003*u*u+.0055*v+.0015*v*v-relief, .228+.018*v)

    for color, scale, depth in (("Ink", 1, .0014), ("Thread", .87, .0021), ("Ink", .79, .0028)):
        f.surface(color, [[badge(x*scale, y*scale, depth) for x in (-1, -.5, 0, .5, 1)]
                          for y in (-1, -.5, 0, .5, 1)], False, False)
    for cx, z, size in ((-.17, -.02, .59), (.33, .28, .23)):
        f.surface("Cream", [[badge(cx+x*size, z+y*size, .0036) for x in (-w, w)]
                            for y, w in ((-.95, .02), (-.22, .16), (0, .55), (.22, .16), (.95, .02))],
                  False, False)
    strap = arc(12, pi-.45, pi+.45)
    f.surface("Twill", [[(.117*sin(a), -.126*cos(a), h) for a in strap] for h in (.174, .191)], False, False)
    for h in (.174, .191):
        f.tube("Binding", [(.117*sin(a), -.126*cos(a), h) for a in strap], .0013, 5)
    f.tube("Brass", [(-.022, .125, .171), (.005, .127, .171), (.005, .127, .194),
                     (-.022, .125, .194)], .002, 6, True)
    f.bar("Brass", (-.009, .127, .171), (-.009, .127, .194), .0018)


ASSETS = {"bed": bed, "nightstand": nightstand, "supply_shelf": shelf,
          "mop_held": mop, "mop_bucket": bucket, "janitor_cap": cap}


def export(name):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    form = Form()
    ASSETS[name](form)
    form.build(name)
    if name == "mop_bucket":
        parked = Form()
        mop(parked, True)
        parked.build("BucketMop")
    target = ROOT / ("furniture" if name == "mop_bucket" else "janitor") / (name + ".glb")
    target.parent.mkdir(exist_ok=True)
    bpy.ops.file.pack_all()
    bpy.ops.export_scene.gltf(filepath=str(target), export_format="GLB", export_yup=True,
                              export_image_format="AUTO", export_animations=False)
    data = target.read_bytes()
    doc = json.loads(data[20:20+struct.unpack_from("<I", data, 12)[0]])
    for m in doc["materials"]:
        pbr = m["pbrMetallicRoughness"]
        assert np.allclose(pbr["baseColorFactor"][:3], srgb(PALETTE[m["name"]][0])[:3]), m
        assert "baseColorTexture" in pbr and "metallicRoughnessTexture" in pbr and "normalTexture" in m, m
    assert all("bufferView" in image and image["mimeType"] == "image/png" for image in doc["images"])
    triangles = sum(doc["accessors"][p["indices"]]["count"]//3 for mesh in doc["meshes"] for p in mesh["primitives"])
    positions = [doc["accessors"][p["attributes"]["POSITION"]] for mesh in doc["meshes"] for p in mesh["primitives"]]
    low = np.min([a["min"] for a in positions], axis=0)
    high = np.max([a["max"] for a in positions], axis=0)
    if name != "janitor_cap":
        assert abs(low[1]) < .00001
        assert np.allclose(low[[0, 2]], -high[[0, 2]], atol=.001)
        expected = {"bed": (1.88, 1.08, 1.08), "nightstand": (.3, .96, .28),
                    "supply_shelf": (.26, 1.66, .68), "mop_held": (.21, 1.35, .085),
                    "mop_bucket": (.31, 1.55, .23)}
        assert np.allclose(high, expected[name], atol=.0011), (name, high)
    assert triangles <= 9000 and len(data) <= 380 * 1024
    print("ASSET", name, triangles, len(data), len(doc["images"]), flush=True)
    return target


VIEWS = {
    "bed": [("", (0, 0, .45), (3, -5, 3.1), 4.95),
            ("_linen", (-1, 0, .59), (1.7, -1, 1.4), 2.55),
            ("_foot", (1.56, -.81, .27), (1, -2, .47), .89)],
    "nightstand": [("", (0, 0, .47), (2, -4, 1.76), 1.21),
                   ("_lamp", (0, 0, .715), (.7, -2, 1.29), .76),
                   ("_drawer", (0, -.16, .25), (-.8, -3, .46), .76)],
    "supply_shelf": [("", (0, 0, .83), (-4, -1.65, 1.51), 2.15),
                     ("_bottles", (0, 0, 1.035), (-4, .94, .64), 1.46),
                     ("_towels", (0, 0, 1.48), (-3, -1.4, 1.68), 1.54),
                     ("_tools", (0, 0, .389), (-4, -1, 1.29), 1.5)],
    "mop_held": [("", (0, 0, .658), (.76, -2, .69), 1.52),
                 ("_head", (0, 0, .064), (.78, -2, 1.18), .52),
                 ("_grip", (0, 0, 1.235), (1, -3, 1), .31)],
    "mop_bucket": [("", (0, 0, .745), (2, -4, 2.25), 1.81),
                   ("_empty", (0, 0, .39), (2, -3, 2.45), 1.15),
                   ("_wringer", (-.127, 0, .568), (-2, -3, 3.6), .78),
                   ("_casters", (.07, 0, .13), (2, -3, .68), .736)],
    "janitor_cap": [("_on_head"+suffix, (0, 0, .148), view, .436)
                    for suffix, view in (("", (0, -4, .2)), ("_angle", (3, -4, .57)),
                                         ("_profile", (4, 0, .23)), ("_back", (1, 4, .95)))],
}


def preview(path):
    from mathutils.bvhtree import BVHTree

    PREVIEW.mkdir(exist_ok=True)
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=str(path))
    name = path.stem
    scene = bpy.context.scene
    if name == "janitor_cap":
        hat = bpy.data.objects[name]
        hat_mesh = hat.data.copy()
        head = mannequin()
        hat = bpy.data.objects.new(name, hat_mesh)
        scene.collection.objects.link(hat)
        graph = bpy.context.evaluated_depsgraph_get()
        crown = BVHTree.FromObject(hat, graph)
        overlaps = crown.overlap(BVHTree.FromObject(head, graph))
        assert not overlaps, "Cap intersects player head"
        print("Head intersections", len(overlaps), flush=True)
    else:
        if name == "mop_bucket":
            tub = bpy.data.objects[name]
            handle = bpy.data.objects["BucketMop"]
            graph = bpy.context.evaluated_depsgraph_get()
            hits = BVHTree.FromObject(tub, graph).overlap(BVHTree.FromObject(handle, graph))
            contacts = {tub.data.materials[tub.data.polygons[i].material_index].name for i, j in hits}
            print("Parked mop contacts", contacts, flush=True)
            assert "WaterMat" in contacts and contacts <= {"WaterMat", "Foam"}
        bpy.ops.mesh.primitive_plane_add(size=200)
        ground = bpy.data.materials.new("Stone")
        ground.diffuse_color = (.28, .32, .36, 1)
        bpy.context.object.data.materials.append(ground)
    scene.render.engine = "CYCLES"
    scene.cycles.samples = 6
    scene.cycles.max_bounces = 4
    scene.cycles.use_denoising = True
    scene.render.resolution_x = scene.render.resolution_y = 720
    scene.render.resolution_percentage = 100
    scene.world = bpy.data.worlds.new("Sky")
    scene.world.color = (.36, .44, .54)
    scene.view_settings.view_transform = "AgX"
    scene.view_settings.look = "AgX - Medium High Contrast"
    scene.view_settings.exposure = -.65
    bpy.ops.object.camera_add()
    camera = bpy.context.object
    camera.data.type = "ORTHO"
    camera.data.clip_start = .005
    scene.camera = camera
    lights = []
    for power, color in ((340, (1, .84, .67)), (225, (.7, .84, 1)), (260, (1, .94, .8))):
        bpy.ops.object.light_add(type="AREA")
        lamp = bpy.context.object
        lamp.data.energy = power
        lamp.data.color = color
        lamp.data.shape = "DISK"
        lamp.data.size = 2.4
        lights.append(lamp)
    for suffix, target, direction, size in VIEWS[name]:
        if name == "mop_bucket":
            bpy.data.objects["BucketMop"].hide_render = bool(suffix)
        target = Vector(target)
        direction = Vector(direction).normalized()
        camera.location = target+direction*6
        camera.rotation_euler = (-direction).to_track_quat("-Z", "Y").to_euler()
        camera.data.ortho_scale = size
        front = Vector((direction.x, direction.y, 0)).normalized()
        side = Z.cross(front)
        for lamp, delta in zip(lights, (front*2-side*2+Z*3, front+side*3+Z*2, -front*2+Z*3)):
            lamp.location = target+delta
            lamp.rotation_euler = (-delta).to_track_quat("-Z", "Y").to_euler()
        scene.render.filepath = str(PREVIEW / (name+suffix+".png"))
        bpy.ops.render.render(write_still=True)


args = sys.argv[sys.argv.index("--")+1:] if "--" in sys.argv else []
for asset in [arg for arg in args if not arg.startswith("--")] or ASSETS:
    path = export(asset)
    if "--preview" in args:
        preview(path)
