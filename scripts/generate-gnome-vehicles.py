from math import cos, sin, tau
from pathlib import Path

import bpy
from mathutils import Vector


OUT = Path(__file__).resolve().parents[1] / "packages/web/public/models/vehicles"
OUT.mkdir(parents=True, exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True)


def finish(name, hex_color, roughness, metal=0, glow=0):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    shader = mat.node_tree.nodes.get("Principled BSDF").inputs
    rgb = tuple((channel / 255) ** 2.2 for channel in bytes.fromhex(hex_color))
    shader["Base Color"].default_value = (*rgb, 1)
    shader["Metallic"].default_value = metal
    shader["Roughness"].default_value = roughness
    shader["Emission Color"].default_value = (*rgb, 1)
    shader["Emission Strength"].default_value = glow
    return mat


walnut = finish("Oiled walnut", "773d26", .36)
maple = finish("Honey maple", "edb468", .39)
moss = finish("Moss cork", "183932", .86)
sage = finish("Fern marquetry", "89b976", .51)
brass = finish("Antique brass", "c18a48", .37, .68)
gold = finish("Burnished edges", "ffcf75", .24, .62)
hide = finish("Chestnut leather", "99472a", .53)
dark = finish("Espresso leather", "402523", .56)
amber = finish("Firefly amber", "ff921e", .22, glow=.44)
jade = finish("Glowworm jade", "13c991", .21, glow=.38)


def point(v):
    x, y, z = v
    return Vector((x, -z, y)) / 1000


def node(name, origin, mesh=None, parent=None):
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    obj.parent = parent
    obj.location = point(origin)
    return obj


class Part:
    def __init__(self, name, origin=(0, 0, 0), parent=None):
        self.obj = node(name, origin, bpy.data.meshes.new(name), parent)
        self.vertices = []
        self.faces = []
        self.styles = []

    def face(self, indices, mat, smooth=False):
        self.faces.append(indices)
        self.styles.append((mat, smooth))

    def loft(self, rings, materials, caps=True, smooth=True):
        start = len(self.vertices)
        count = len(rings[0])
        for ring in rings:
            self.vertices.extend(map(point, ring))
        if caps:
            self.face(range(start + count - 1, start - 1, -1), materials[0])
        assert len(materials) == len(rings) - 1
        for mat in materials:
            for i in range(count):
                a, b = start + i, start + (i + 1) % count
                self.face((a, b, b + count, a + count), mat, smooth)
            start += count
        if caps:
            self.face(range(start, start + count), materials[-1])

    def tube(self, path, radii, materials, n=10):
        path = list(map(Vector, path))
        rings = []
        for i, (p, r) in enumerate(zip(path, radii, strict=True)):
            axis = (path[min(i + 1, len(path) - 1)] - path[max(i - 1, 0)]).normalized()
            if not i:
                u = axis.orthogonal().normalized()
            v = axis.cross(u).normalized()
            u = v.cross(axis)
            rings.append([p + r * (u * cos(a) + v * sin(a)) for a in angles(n)])
        self.loft(rings, materials)

    def rod(self, a, b, radius, mat, n=8):
        self.tube([a, b], [radius, radius], [mat], n)

    def build(self):
        mesh = self.obj.data
        mesh.from_pydata(self.vertices, [], self.faces)
        for mat, _ in self.styles:
            if mat.name not in mesh.materials:
                mesh.materials.append(mat)
        for poly, (mat, smooth) in zip(mesh.polygons, self.styles, strict=True):
            poly.material_index = mesh.materials.find(mat.name)
            poly.use_smooth = smooth
        mesh.update()


def angles(n):
    return [tau * i / n for i in range(n)]


def wheel(label, x, z, r, w, tread, parent=None, spokes=False):
    rim = Part("Wheel_" + label, (x, r, z), parent)
    n = 20 if spokes else 16
    inner = r * (.69 if spokes else .43)
    profile = [(-w + 3, inner), (-w, inner + 3), (-w, r - 5),
               (4 - w, r), (w - 4, r), (w, r - 5), (w, inner + 3), (w - 3, inner)]
    rings = [[(dx, radius * cos(a), radius * sin(a)) for a in angles(n)] for dx, radius in profile]
    rim.loft(rings, [gold, tread, tread, tread, tread, tread, gold], not spokes)
    if spokes:
        rim.loft([rings[-1], rings[0]], [brass], False)
        for a in angles(8):
            rim.tube([(0, d * cos(a + t), d * sin(a + t)) for d, t in [(10, 0), (49, .24)]],
                     [5, 3], [gold], 5)
    rim.rod((-w, 0, 0), (w, 0, 0), 14 if spokes else inner - 1, brass, 12)
    rim.rod((-w - 2, 0, 0), (w + 2, 0, 0), 8, dark)
    rim.rod((-w - 3, 0, 0), (w + 3, 0, 0), 5, gold, 6)
    rim.build()


def deck(part, height, shape, scale):
    outline = [(-x, z, dy) for z, x, dy in shape] + [(x, z, dy) for z, x, dy in reversed(shape)]
    layers = [(5, -19), (0, -16), (0, -11), (0, -8), (0, -4), (4, -2), (10, -2), (12, -.3)]
    rings = [[(x * (1 - inset / (130 * scale)), height + dy + y, z * (1 - inset / 480))
              for x, z, dy in outline] for inset, y in layers]
    for ring, mat, reverse in [(rings[0], walnut, True), (rings[-1], moss, False)]:
        base = len(part.vertices)
        part.vertices.extend(map(point, ring))
        for i in range(len(shape) - 1):
            quad = [base + i, base + i + 1, base + len(ring) - 2 - i, base + len(ring) - 1 - i]
            part.face(quad[::-1] if reverse else quad, mat)
    part.loft(rings, [walnut, walnut, maple, walnut, maple, maple, moss], False, False)
    for side in (-1, 1):
        for i in range(5):
            z = -155 + i * 58
            length = 87 - abs(i - 2) * 13
            leaf = [(2 / scale, z), (length * .24, z + 35), (length * .72, z + 54),
                    (length, z + 72), (length * .76, z + 25), (length * .42, z + 5)]
            base = len(part.vertices)
            part.vertices.extend(point((side * x * scale, height, d * scale)) for x, d in leaf)
            for indices, mat in [([0, 1, 2, 3], sage), ([0, 3, 4, 5], maple)]:
                part.face([base + j for j in (indices if side > 0 else indices[::-1])], mat)
    base = len(part.vertices)
    part.vertices.extend(point((x, height, z * scale)) for x, z in [(-2,-200),(-2,153),(2,153),(2,-200)])
    part.face(range(base, base + 4), gold)


def skateboard():
    board = Part("Deck")
    nose = [(290, 130, 0), (325, 130, 2), (359, 128, 10), (390, 124, 22),
            (420, 116, 35), (446, 102, 47), (465, 80, 56), (476, 51, 61), (480, 19, 63)]
    deck(board, 120, [(-z, x, y) for z, x, y in reversed(nose)] + nose, 1)
    for end, z in [("F", 260), ("R", -260)]:
        board.tube([(0, y, z) for y in [44, 71, 89, 101]], [21, 14, 37, 39], [brass, dark, brass])
        board.tube([(x, 44, z) for x in [-100,-65,0,65,100]], [9,13,22,13,9], [gold,brass,brass,gold])
        for side, sign in [("L", -1), ("R", 1)]:
            wheel(end + side, sign * 108, z, 44, 21, jade)
            for dz in [-19, 19]:
                board.rod((sign * 25, 115, z + dz), (sign * 25, 120, z + dz), 5, gold, 6)
    board.build()


def scooter():
    base = Part("Deck")
    deck(base, 110, [(-317,48,0),(-300,74,0),(-260,94,0),(-200,100,0),
                     (165,100,0),(235,90,0),(280,69,0),(311,41,0)], .76)
    bar = Part("Steering")
    wheel("F", 0, 430, 68, 18, jade, bar.obj, True)
    wheel("R", 0, -390, 68, 18, jade, base.obj, True)
    for s, label in [(-1,"Left"),(1,"Right")]:
        base.tube([(s*29,68,-390),(s*36,87,-325),(s*43,97,-278)], [12,13,17], [brass,brass])
        bar.tube([(s*29,68,430),(s*31,134,417),(s*21,162,414),(0,178,413)],
                 [12,13,15,19], [brass,brass,gold])
        bar.tube([(s*x,y,340) for x,y in [(0,950),(54,940),(108,949),(150,950),(209,950),(264,950)]],
                 [20,16,16,17,17,17], [walnut,maple,walnut,walnut,walnut])
        bar.tube([(s*x,950,340) for x in [154,160,169,208,248,258,264]],
                 [23,25,24,27,24,25,22], [gold,dark,hide,hide,dark,gold])
        for x in [180,200,220,240]:
            bar.rod((s*x-2,950,340),(s*x+2,950,340), 27 if x in (200,220) else 26, dark, 10)
        node(label + "Grip", (s*209,950,340), parent=bar.obj)
    base.tube([(0,94,251),(0,112,312),(0,189,368),(0,217,410)],
              [22,23,21,24], [walnut,walnut,brass])
    bar.tube([(0,y,430-(y-68)*90/882) for y in [164,188,198,251,260,276,858,873,920,950]],
             [25,31,34,34,33,23,18,24,24,27],
             [brass,gold,moss,gold,brass,brass,gold,walnut,gold], 12)
    for obj,z in [(bar,430),(base,-390)]:
        obj.rod((-43,68,z),(43,68,z),7,gold,6)
    fender = []
    for i in range(13):
        a = -.15 + i * .193
        fender.append([(x,68+r*sin(a),-390+r*cos(a)) for x,r in
                       [(-27,81),(-19,86),(19,86),(27,81),(27,76),(-27,76)]])
    base.loft(fender,[brass]*12)
    base.rod((-45,88,-312),(45,88,-312),8,gold)
    base.build()
    bar.build()


def skate(side):
    boot = Part("Boot")
    for label,z in [("F",95),("M",0),("R",-95)]:
        wheel(label,0,z,36,13,amber)
    for s in (-1,1):
        boot.tube([(20*s,y,z) for y,z in [(36,-95),(76,-79),(85,0),(76,79),(36,95)]],
                  [9,11,12,11,9],[gold,brass,brass,gold],8)
        boot.rod((20*s,36,0),(20*s,84,0),9,brass)
        boot.rod((20*s,79,-98),(20*s,79,98),8,brass)
    for z in (-95,0,95):
        boot.rod((-31,36,z),(31,36,z),6,gold,6)
    boot.tube([(0,92,-109),(0,63,-149),(0,28,-164)], [15,16,20], [brass,dark])
    def section(y,w,d,z):
        return [(w*cos(a)*(1+.09*sin(a)),y,z-d*sin(a)) for a in angles(20)]
    profile = [(82,57,139,0),(89,65,149,0),(100,65,150,0),(105,64,149,0),
               (110,61,146,0),(128,63,146,0),(149,60,137,-5),(164,55,108,-30),
               (187,53,78,-57),(217,54,70,-65),(229,59,73,-65),(235,61,74,-65),
               (260,62,75,-65),(267,58,71,-65),(267,47,60,-65),(235,45,58,-65)]
    boot.loft([section(*p) for p in profile],
              [dark,walnut,maple,dark,hide,hide,hide,hide,walnut,hide,gold,moss,moss,dark,dark])
    for a in angles(32):
        boot.rod(*[(63*cos(t)*(1+.09*sin(t)),249,-65-76*sin(t)) for t in (a,a+.106)],1.8,maple,5)
    for y,z in [(159,100),(170,74),(181,48),(193,23),(208,14)]:
        boot.tube([(-32,y-9,z-15),(0,y+3,z),(32,y-9,z-15)], [3,3,3],[maple,maple],6)
    boot.rod((side*48,206,-65),(side*60,206,-65),22,brass,12)
    boot.rod((side*59,206,-65),(side*63,206,-65),15,jade,12)
    boot.rod((side*62,206,-65),(side*65,206,-65),8,gold,4)
    boot.build()


for name, make in [("skateboard", skateboard), ("scooter", scooter),
                   ("rollerblade_left", lambda: skate(-1)), ("rollerblade_right", lambda: skate(1))]:
    for obj in list(bpy.data.objects):
        bpy.data.objects.remove(obj, do_unlink=True)
    make()
    path = OUT / (name + ".glb")
    bpy.ops.export_scene.gltf(filepath=str(path), export_format="GLB", export_yup=True,
                              export_apply=True, export_normals=True, export_materials="EXPORT")
    meshes = [o for o in bpy.context.scene.objects if o.type == "MESH"]
    triangles = sum(len(o.data.loop_triangles) for o in meshes)
    assert 1200 <= triangles <= 4000 and path.stat().st_size < 300000
    for obj in meshes:
        bottom = min((obj.matrix_world @ v.co).z for v in obj.data.vertices)
        assert bottom >= 0 and (not obj.name.startswith("Wheel_") or bottom == 0), obj.name
    print(name, triangles, path.stat().st_size)
