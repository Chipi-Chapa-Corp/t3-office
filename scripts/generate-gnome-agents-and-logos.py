import re
import runpy
import sys
from math import cos, exp, radians, sin, tau
from pathlib import Path
from tempfile import TemporaryDirectory
from types import SimpleNamespace

import bmesh
import bpy
from mathutils import Vector
from mathutils.bvhtree import BVHTree

scripts = Path(__file__).resolve().parent
web = scripts.parent / "packages/web"
model = SimpleNamespace(**runpy.run_path(str(scripts / "generate-blender-characters.py")))
logos = (web / "src/components/ProviderLogos.tsx").read_text()
paths = dict(re.findall(r'^  (\w+): "([Mm][^"]+)",', logos, re.MULTILINE))

styles = {
    "codex": ("344E61", "F0DDB9", "74422D", "502E28", "E9A074", "F5FAFF"),
    "claude": ("B94B2D", "813426", "65301E", "B55021", "F1AD7A", "E96C43"),
    "gemini": ("393475", "252448", "503245", "D6D1DE", "AD6145", "448AFF"),
    "generic": ("456333", "B89A61", "743D22", "E9D4A0", "CD8659", "21D292"),
}


def world(point):
    x, front, height = point
    return Vector((x, -front, height)) * 0.001


class Part:
    def __init__(self):
        self.mesh = bmesh.new()
        self.swatches = []

    def index(self, swatch):
        if swatch not in self.swatches:
            self.swatches.append(swatch)
        return self.swatches.index(swatch)

    def oval(self, paint, center, size, n=8, rings=5):
        model.bm_add_ellipsoid(self.mesh, center, size, n, rings, self.index(paint))

    def stroke(self, paint, points, radii, n=6, flat=1):
        model.bm_add_tube(
            self.mesh, points, radii, n, mat_index=self.index(paint), fixed_up=(0, 1, 0), profile_scale=(flat, 1)
        )

    def loft(self, paint, rows, n=12, shape=None):
        rings = []
        for i, (z, x, f, width, depth) in enumerate(rows):
            ring = []
            for j in range(n):
                a = tau * j / n
                p = (x + width * sin(a), f + depth * cos(a), z)
                ring.append(shape(*p, a, i) if shape else p)
            rings.append(ring)
        model.bm_add_loft(self.mesh, rings, mat_index=self.index(paint))

    def finish(self, name, parent=None):
        origin = Vector()
        node = parent
        while node:
            origin += node.location
            node = node.parent
        colors = self.mesh.verts.layers.float_color.new("Color")
        for v in self.mesh.verts:
            v.co = world(v.co) - origin
            v[colors] = model.hex_to_rgba(self.swatches[v.link_faces[0].material_index][1])
        surfaces = []
        for face in self.mesh.faces:
            surface = self.swatches[face.material_index][0]
            if surface not in surfaces:
                surfaces.append(surface)
            face.material_index = surfaces.index(surface)
        obj = model.finalize_mesh(name, self.mesh, surfaces, parent=parent)
        mesh = obj.data
        uv = mesh.uv_layers.new(do_init=False)
        for polygon in mesh.polygons:
            if surfaces[polygon.material_index].name != "Brushed wool":
                continue
            axis = max(range(3), key=lambda i: abs(polygon.normal[i]))
            u, v = [(1, 2), (0, 2), (0, 1)][axis]
            for index in polygon.loop_indices:
                p = mesh.vertices[mesh.loops[index].vertex_index].co
                uv.data[index].uv = p[u] * 8, p[v] * 8
        return obj


def weave(material):
    image = bpy.data.images.new("Herringbone", 64, 64, alpha=False)
    image.colorspace_settings.name = "Non-Color"
    pixels = []
    for y in range(64):
        for x in range(64):
            direction = 1 if x % 32 < 16 else -1
            ridge = 0.115 * sin(tau * (x * direction + y) / 8)
            pixels.extend(
                (0.5 + direction * ridge + 0.06 * sin(tau * x / 4), 0.5 + ridge + 0.06 * cos(tau * y / 4), 0.98, 1)
            )
    image.pixels[:] = pixels
    image.pack()
    tree = material.node_tree
    texture = tree.nodes.new("ShaderNodeTexImage")
    texture.image = image
    normal = tree.nodes.new("ShaderNodeNormalMap")
    tree.links.new(texture.outputs["Color"], normal.inputs["Color"])
    tree.links.new(normal.outputs["Normal"], tree.nodes["Principled BSDF"].inputs["Normal"])


def shade():
    bpy.context.view_layer.update()
    objects = [o for o in bpy.context.scene.objects if o.type == "MESH"]
    points, faces = [], []
    for obj in objects:
        offset = len(points)
        faces.extend(tuple(offset + i for i in p.vertices) for p in obj.data.polygons)
        points.extend(obj.matrix_world @ v.co for v in obj.data.vertices)
    tree = BVHTree.FromPolygons(points, faces)
    rays = [Vector((cos(i * 2.4), sin(i * 2.4), i / 8 - 1)).normalized() for i in range(17)]
    for obj in objects:
        colors = obj.data.color_attributes["Color"].data
        for v, sample in zip(obj.data.vertices, colors):
            p = obj.matrix_world @ v.co
            normal = v.normal
            occlusion = 0
            for ray in rays:
                weight = ray.dot(normal)
                if weight > 0:
                    distance = tree.ray_cast(p + 0.001 * normal, ray, 0.092)[3]
                    if distance is not None:
                        occlusion += weight * (1 - distance / 0.092)
            light = 1.04 + 0.055 * sin(v.index * 42.7) - 0.13 * occlusion
            sample.color = (*(c * light for c in sample.color[:3]), 1)


def inlay(brand, pivot, color):
    with TemporaryDirectory() as directory:
        svg = Path(directory) / "inlay.svg"
        svg.write_text(
            '<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24">'
            f'<path d="{paths[brand]}"/></svg>'
        )
        bpy.ops.import_curve.svg(filepath=str(svg))
    (curve,) = bpy.data.collections[svg.name].objects
    curve.data.resolution_u = 2 if brand == "codex" else 4
    curve.data.fill_mode = "BOTH"
    bpy.context.view_layer.update()
    center = sum((Vector(v) for v in curve.bound_box), Vector()) / 8
    scale = 0.32 / max(curve.dimensions)
    curve.data.extrude = 0.012 / scale
    curve.data.bevel_depth = 0.0015 / scale
    curve.data.bevel_resolution = 0
    bpy.context.view_layer.update()
    mesh = bpy.data.meshes.new_from_object(curve.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    bpy.data.objects.remove(curve, do_unlink=True)
    mesh.materials.clear()
    for vertex in mesh.vertices:
        vertex.co = (vertex.co - center) * scale
    if brand in ("gemini", "generic"):
        jewel = model.make_vertex_color_material("Enamel", emission_strength=0)
        shader = jewel.node_tree.nodes.get("Principled BSDF")
        shader.inputs["Emission Color"].default_value = model.hex_to_rgba(color)
        shader.inputs["Emission Strength"].default_value = 0.18
        mesh.materials.append(jewel)
        start = model.hex_to_rgba(color)
        end = model.hex_to_rgba("#8B5CF6" if brand == "gemini" else "#FFC060")
        attr = mesh.color_attributes.new(name="Color", type="FLOAT_COLOR", domain="POINT")
        for vertex in mesh.vertices:
            t = 0.5 + (vertex.co.x - vertex.co.y) / 0.32
            attr.data[vertex.index].color = model.lerp_rgba(start, end, t)
    else:
        mesh.materials.append(model.make_material("Pearlescent enamel", color, 0.3, 0.08, color, 0.32))
    mark = bpy.data.objects.new(brand.title() + "Inlay", mesh)
    bpy.context.collection.objects.link(mark)
    mark.parent = pivot
    mark.rotation_euler.x = radians(46)


def legs(s, name, pants, leather, sole, gold):
    x = s * 91
    hip = model.make_empty(name + "LegPivot", world((x, 0, 538)))
    knee = model.make_empty(name + "KneePivot", world((0, 0, -245)), hip)
    thigh = Part()
    thigh.loft(
        pants,
        [
            (269, x, 0, 49, 53),
            (296, x, 2, 58, 66),
            (319, x, -1, 62, 62),
            (330, x, 0, 57, 58),
            (388, x, 0, 72, 76),
            (465, x, 0, 77, 78),
            (549, x, 0, 71, 70),
        ],
    )
    thigh.finish(name + "Breeches", hip)
    shin = Part()
    shin.loft(
        pants,
        [
            (198, x, 0, 49, 52),
            (228, x, 2, 66, 65),
            (242, x, -4, 61, 64),
            (252, x, -6, 64, 61),
            (275, x, 0, 55, 62),
            (302, x, 0, 54, 59),
            (318, x, 0, 46, 46),
        ],
    )

    def last(u, f, z, a, i):
        return u + s * f * 0.14, f, z + max(0, f - 112) * 0.22

    shin.loft(
        sole, [(0, x, 38, 64, 114), (6, x, 38, 72, 121), (24, x, 38, 72, 122), (29, x, 38, 69, 117)], 12, last
    )
    shin.loft(
        leather,
        [
            (26, x, 38, 69, 119),
            (49, x, 39, 71, 118),
            (72, x, 41, 68, 109),
            (85, x, 25, 62, 92),
            (107, x, 0, 54, 68),
            (125, x, -5, 59, 64),
            (137, x, -3, 54, 59),
            (186, x, -6, 62, 67),
            (215, x, -4, 65, 66),
        ],
        12,
        last,
    )
    shin.loft(sole, [(177, x, -6, 64, 70), (182, x, -6, 70, 74), (220, x, -5, 72, 74), (225, x, -5, 67, 72)])
    for i in range(3):
        shin.stroke(
            sole,
            [
                (x - 24, 85 - 10 * i, 89 + i * 9),
                (x + 12, 106 - 16 * i, 91 + i * 9),
                (x + 46, 85 - 10 * i, 89 + i * 9),
            ],
            4,
            5,
        )
    shin.oval(gold, (x + s * 48, 48, 202), (10, 9, 10), 6, 4)
    shin.finish(name + "Boot", knee)


def sleeve(s, name, linen, leather, skin, gold):
    pivot = model.make_empty(name + "ArmPivot", world((s * 181, 0, 866)))
    arm = Part()
    arm.loft(
        linen,
        [
            (611, s * 246, 50, 45, 46),
            (629, s * 247, 42, 61, 62),
            (672, s * 243, 23, 65, 63),
            (687, s * 240, 19, 57, 56),
            (701, s * 237, 13, 64, 70),
            (716, s * 232, 4, 58, 62),
            (750, s * 226, 0, 70, 76),
            (825, s * 207, 0, 75, 84),
            (871, s * 184, 0, 80, 87),
            (905, s * 174, 0, 64, 72),
            (922, s * 170, 0, 30, 39),
        ],
    )
    arm.loft(
        leather,
        [
            (539, s * 247, 78, 43, 47),
            (549, s * 247, 75, 50, 51),
            (612, s * 246, 52, 54, 57),
            (626, s * 246, 49, 59, 63),
            (635, s * 246, 46, 56, 60),
        ],
    )
    arm.oval(gold, (s * 278, 109, 603), (8, 8, 9), 6, 4)
    arm.loft(
        skin,
        [
            (456, s * 251, 105, 29, 39),
            (485, s * 253, 104, 39, 49),
            (512, s * 249, 94, 38, 46),
            (552, s * 247, 75, 36, 37),
        ],
    )
    for i in range(4):
        f = 75 + i * 21
        arm.stroke(
            skin,
            [
                (s * 265, f, 487),
                (s * 263, f + 3, 448 + abs(i - 2) * 5),
                (s * 243, f + 4, 433 + abs(i - 2) * 6),
                (s * 231, f + 5, 439 + abs(i - 2) * 6),
            ],
            [14, 14, 12, 6],
            5,
        )
    arm.stroke(skin, [(s * 238, 123, 514), (s * 229, 149, 488), (s * 225, 150, 467)], [23, 19, 11])
    arm.finish(name + "Sleeve", pivot)


def tailor(brand, body, wool, linen, leather, gold, dark):
    hem = {"codex": 486, "claude": 413, "gemini": 453, "generic": 467}[brand]

    def pleats(x, f, z, a, i):
        fold = sin(9 * a + 0.4 * i)
        return x + 3 * fold, f + 4 * fold, z + (22 * cos(3 * a) + 8 * fold if i < 2 else 0)

    body.loft(
        wool,
        [
            (hem, 0, 0, 185, 134),
            (hem + 12, 0, 0, 191, 139),
            (566, 0, 0, 166, 124),
            (612, 0, 0, 162, 122),
            (706, 0, 0, 177, 142),
            (804, 0, 0, 187, 145),
            (880, 0, 0, 195, 118),
            (913, 0, 0, 163, 105),
            (945, 0, 0, 97, 86),
        ],
        24,
        pleats,
    )
    body.loft(linen, [(772, 0, 117, 8, 33), (864, 0, 90, 77, 58), (918, 0, 55, 101, 63), (966, 0, 0, 91, 92)])
    body.stroke(leather, [(0, 140, hem + 28), (0, 127, 585), (0, 147, 714), (0, 149, 785)], 10, 6, 0.55)
    for s in (-1, 1):
        lapel = leather if brand != "gemini" else linen
        body.stroke(
            lapel,
            [
                (s * 110, 43, 933),
                (s * 117, 98, 899),
                (s * 92, 133, 862),
                (s * 65, 147, 845),
                (s * 72, 143, 827),
                (s * 10, 152, 763),
            ],
            [27, 38, 33, 19, 28, 5],
            8,
            0.32,
        )
        body.stroke(
            gold,
            [(s * 116, 112, 899), (s * 92, 144, 862), (s * 65, 154, 845), (s * 72, 153, 827), (s * 10, 154, 763)],
            2.8,
            5,
        )
    for z in (645, 697, 750):
        body.oval(gold, (0, 155 - (750 - z) * 0.084, z), (11, 6, 11))
    body.loft(
        dark, [(551, 0, 0, 173, 131), (556, 0, 0, 177, 136), (608, 0, 0, 175, 134), (613, 0, 0, 171, 130)], 20
    )
    body.stroke(
        gold,
        [
            (-32, 139, 554),
            (-35, 139, 560),
            (-35, 139, 601),
            (-29, 139, 607),
            (29, 139, 607),
            (35, 139, 601),
            (35, 139, 560),
            (29, 139, 554),
            (-32, 139, 554),
        ],
        6,
    )
    body.stroke(gold, [(0, 143, 580), (39, 143, 580)], 4)
    if brand == "claude":
        body.stroke(
            leather,
            [
                (-135, -92, 897),
                (-143, -55, 920),
                (-149, 15, 929),
                (-125, 108, 898),
                (-65, 153, 815),
                (21, 158, 712),
                (111, 114, 604),
                (153, 80, 543),
            ],
            25,
            8,
            0.32,
        )
        body.stroke(
            leather,
            [
                (-135, -92, 897),
                (-102, -125, 859),
                (-62, -142, 806),
                (33, -149, 702),
                (139, -99, 581),
                (165, 0, 528),
            ],
            23,
            8,
            0.35,
        )
        body.loft(
            leather,
            [(420, 139, 76, 45, 34), (441, 139, 76, 63, 48), (544, 139, 76, 63, 47), (556, 139, 76, 47, 37)],
        )
        body.loft(
            dark, [(480, 139, 112, 30, 18), (517, 139, 90, 65, 46), (553, 139, 81, 64, 48), (565, 139, 76, 54, 42)]
        )
        body.oval(gold, (139, 131, 504), (11, 6, 11))
    elif brand == "gemini":
        body.loft(
            linen,
            [
                (397, 0, -169, 221, 41),
                (493, 0, -161, 219, 52),
                (746, 0, -124, 193, 51),
                (885, 0, -61, 213, 88),
                (931, 0, -23, 161, 96),
                (956, 0, 0, 104, 96),
            ],
            24,
            pleats,
        )
        for s in (-1, 1):
            body.stroke(
                gold, [(s * 212, -182, 405), (s * 212, -176, 493), (s * 188, -139, 746), (s * 206, -85, 885)], 7
            )
        for x, z, size in [(0, 670, 59), (-84, 731, 17), (67, 598, 23), (94, 705, 12), (-49, 560, 12)]:
            depth = -181 + (z - 746) * 0.145 + x * x * 0.0007
            body.loft(
                gold,
                [
                    (z + d * size, x, depth + d * size * 0.145, w * size, 6)
                    for d, w in [(-1, 0.03), (-0.21, 0.2), (0, 0.76), (0.21, 0.2), (1, 0.03)]
                ],
                6,
            )
    elif brand == "codex":
        for i in range(3):
            body.stroke(gold, [(43, 148, 587 + i * 9), (81, 133, 574 + i * 9), (132, 96, 610 + i * 7)], 2, 5)
    else:
        body.stroke(leather, [(-135, 97, 675), (-101, 120, 651), (-49, 139, 661)], 15, 6, 0.45)
        for i in range(3):
            body.stroke(gold, [(-121 + i * 23, 115 + i * 10, 659), (-129 + i * 27, 111 + i * 11, 706 + i * 9)], 5)


def portrait(brand, face, skin, hair, dark, eye, white, rose, gold):
    def features(x, f, z, a, i):
        def bump(cx, cz, w, h):
            return exp(-(((abs(x) - cx) / w) ** 2) - ((z - cz) / h) ** 2)

        depth = 14 * bump(84, 1043, 47, 26) - 13 * bump(59, 1075, 32, 20) + 10 * bump(52, 1105, 43, 15)
        return x, f + max(0, cos(a)) * depth, z

    face.loft(
        skin,
        [
            (927, 0, 45, 57, 79),
            (955, 0, 30, 102, 108),
            (988, 0, 19, 128, 129),
            (1016, 0, 14, 146, 141),
            (1042, 0, 14, 151, 143),
            (1061, 0, 11, 151, 144),
            (1077, 0, 9, 147, 146),
            (1093, 0, 7, 149, 150),
            (1109, 0, 5, 153, 154),
            (1148, 0, 0, 152, 152),
            (1185, 0, 0, 126, 133),
            (1210, 0, 0, 82, 92),
        ],
        32,
        features,
    )
    face.loft(
        rose,
        [
            (1016, 0, 164, 18, 17),
            (1025, 0, 173, 35, 29),
            (1041, 0, 173, 40, 39),
            (1056, 0, 167, 32, 35),
            (1077, 0, 149, 21, 26),
            (1102, 0, 137, 16, 19),
        ],
        14,
    )
    face.stroke(dark, [(-43, 170, 998), (-18, 183, 986), (12, 184, 985), (42, 169, 1001)], [3, 8, 7, 3])
    length = {"codex": 899, "claude": 863, "gemini": 873, "generic": 813}[brand]
    face.loft(
        hair,
        [
            (length + 12, 0, 169, 26, 19),
            (length + 40, 0, 142, 71, 51),
            (957, 0, 98, 125, 86),
            (990, 0, 64, 143, 109),
            (1017, 0, 38, 151, 101),
            (1052, 0, 0, 149, 87),
        ],
        20,
    )
    for s in (-1, 1):
        face.stroke(
            skin,
            [(s * 134, 4, 1035), (s * 166, 7, 1040), (s * 188, 3, 1068), (s * 210, -8, 1097)],
            [41, 35, 21, 3],
            9,
            0.55,
        )
        face.stroke(rose, [(s * 156, 24, 1039), (s * 176, 24, 1053), (s * 193, 12, 1080)], [14, 12, 2], 6, 0.36)
        face.oval(white, (s * 58, 136, 1070), (30, 17, 21), 12, 6)
        face.oval(eye, (s * 55, 151, 1070), (16, 7, 18), 10, 6)
        face.oval(white, (s * 55 - 5, 158, 1077), (4, 2, 4), 6, 4)
        face.stroke(
            dark,
            [(s * 30, 151, 1071), (s * 43, 154, 1086), (s * 64, 149, 1091), (s * 88, 131, 1075)],
            [2, 4, 5, 2],
        )
        lift = 5 * s if brand in ("codex", "generic") else -3 * s
        face.stroke(
            hair,
            [
                (s * 22, 161, 1110 + lift),
                (s * 45, 157, 1117 + lift),
                (s * 71, 146, 1113),
                (s * 96, 128, 1098),
                (s * 105, 116, 1090),
            ],
            [6, 13, 14, 8, 2],
            7,
            0.68,
        )
        face.stroke(
            hair,
            [(s * 133, 68, 1135), (s * 144, 62, 1082), (s * 140, 66, 1031), (s * 131, 87, 974)],
            [30, 24, 23, 10],
            8,
        )
        curl = 18 if brand == "generic" else 0
        face.stroke(
            hair,
            [
                (s * 4, 179, 1012),
                (s * 33, 187, 1014),
                (s * 65, 172, 997),
                (s * 94, 148, 990 + curl),
                (s * 115, 127, 1004 + curl),
            ],
            [9, 21, 19, 11, 1],
            9,
            0.75,
        )
        for i in range(4):
            t = i / 3
            x = 33 + 96 * t
            tip = length + 77 * t + 12 * sin(i * 8 + s)
            face.stroke(
                hair,
                [
                    (s * x, 162 - 70 * t * t, 985 + 42 * t),
                    (s * x * 0.91, 178 - 62 * t * t, 962 + 26 * t),
                    (s * x * 0.76, 191 - 50 * t * t, (957 + tip) * 0.5),
                    (s * (x * 0.5 + 7), 186 - 18 * t, tip - 12),
                ],
                [15, 26, 22, 2],
                7,
                0.8,
            )
    for i in range(9):
        a = (i - 4) * 0.36
        x, f = sin(a) * 140, -cos(a) * 144
        face.stroke(
            hair,
            [
                (x, f, 1153),
                (x * 1.04, f * 1.03, 1080),
                (x, f, 1005),
                (
                    x * 0.93 + 23 * sin(2 * i + 1),
                    f * 0.98,
                    956 + 22 * cos(i * 5.1) + (35 if brand == "codex" else 0),
                ),
            ],
            [29, 39, 35, 3],
            6,
        )
    if brand in ("claude", "gemini"):
        for x in [0] if brand == "claude" else [-65, 65]:
            for i in range(6):
                s = (-1) ** i
                z = 941 - i * 25
                face.stroke(
                    hair,
                    [(x - s * 12, 185, z + 25), (x + s * 17, 204, z), (x - s * 8, 208, z - 26)],
                    [17, 22 - i, 10],
                    7,
                )
            face.loft(gold, [(771, x, 204, 21, 20), (795, x, 204, 25, 24)], 10)
            face.stroke(hair, [(x, 204, 773), (x, 206, 750), (x + 9, 196, 716)], [17, 25, 4], 8)
    if brand == "codex":
        for s in (-1, 1):
            face.stroke(
                gold,
                [
                    (
                        s * (60 + 39 * cos(tau * i / 16)),
                        165 - 12 * cos(tau * i / 16),
                        1067 + 32 * sin(tau * i / 16),
                    )
                    for i in range(17)
                ],
                3,
                5,
            )
            face.stroke(gold, [(s * 99, 153, 1067), (s * 148, 50, 1063), (s * 160, 12, 1056)], 3, 5)
        face.stroke(gold, [(-21, 177, 1068), (0, 185, 1082), (21, 177, 1068)], 3, 5)


def hat(brand, face, wool, leather, gold, linen):
    crowns = {
        "codex": [
            (1198, 0, 0, 163, 168),
            (1245, 3, -7, 146, 151),
            (1296, 15, -26, 114, 115),
            (1310, 18, -31, 97, 96),
            (1321, 28, -34, 100, 91),
            (1359, 67, -46, 61, 57),
            (1380, 110, -63, 9, 8),
        ],
        "claude": [
            (1193, 0, 0, 177, 178),
            (1244, -9, -9, 162, 165),
            (1298, -30, -24, 145, 140),
            (1340, -65, -41, 118, 101),
            (1369, -111, -53, 73, 71),
            (1380, -145, -62, 26, 34),
        ],
        "gemini": [
            (1203, 0, 0, 162, 168),
            (1240, 7, -4, 145, 143),
            (1251, 4, -11, 138, 130),
            (1261, 2, -16, 144, 135),
            (1302, 17, -28, 111, 108),
            (1361, 42, -40, 72, 67),
            (1393, 89, -46, 45, 43),
            (1415, 139, -40, 10, 9),
        ],
        "generic": [
            (1192, 0, 0, 186, 188),
            (1230, 0, -6, 183, 181),
            (1271, -12, -12, 159, 157),
            (1300, -26, -16, 118, 130),
            (1313, -36, -20, 124, 111),
            (1346, -57, -32, 83, 78),
            (1369, -85, -39, 37, 43),
            (1378, -94, -41, 13, 16),
        ],
    }

    def felt(x, f, z, a, i):
        fold = 4 * sin(7 * a + 0.52 * i) + 2 * cos(11 * a - i)
        return (
            x + sin(a) * fold,
            f + cos(a) * fold,
            z + (26 * cos(a) + 8 * sin(2 * a + 0.7)) * max(0, (1280 - z) / 155),
        )

    face.loft(wool, [(1106, 0, 0, 158, 163), (1137, 0, 0, 174, 177)] + crowns[brand], 28, felt)
    band = wool if brand in ("codex", "claude") else leather
    face.loft(
        band,
        [(1104, 0, 0, 166, 172), (1114, 0, 0, 181, 186), (1164, 0, 0, 180, 185), (1178, 0, 0, 170, 176)],
        32,
        felt,
    )
    if brand == "claude":
        face.stroke(
            wool,
            [
                (-97, -55, 1318),
                (-163, -61, 1312),
                (-212, -66, 1281),
                (-246, -53, 1212),
                (-245, -26, 1153),
                (-230, -11, 1123),
            ],
            [65, 67, 53, 35, 17, 4],
            14,
        )
    elif brand == "gemini":
        face.loft(
            wool,
            [(1131, 0, 0, 171, 175), (1128, 0, 0, 228, 218), (1136, 0, 0, 230, 220), (1153, 0, 0, 176, 179)],
            32,
            felt,
        )
        face.stroke(gold, [(102, 158, 1211), (111, 154, 1231), (126, 134, 1243)], [6, 19, 2], 6, 0.4)
    elif brand == "generic":
        face.stroke(leather, [(-87, -42, 1366), (-106, -40, 1396), (-99, -38, 1412)], [22, 15, 12])
        for i in range(3):
            face.stroke(
                linen,
                [(116, 145, 1160), (144 + i * 14, 123, 1196 + i * 16), (195 + i * 5, 94, 1204 + i * 38)],
                [4, 21, 1],
                7,
                0.32,
            )
    count = 30 if brand == "codex" else 22
    for i in range(count):
        a = tau * i / count
        points = [
            felt(183 * sin(a + d), 188 * cos(a + d), z, a + d, j)
            for j, (d, z) in enumerate([(0, 1117), (0.016, 1137), (0.035, 1160)], 1)
        ]
        if brand == "codex":
            face.stroke(wool, points, [2, 6, 3], 4)
        elif brand != "gemini":
            face.stroke(gold, points[:2], 2.7, 5)


def build(brand):
    coat, shirt, hide, locks, tone, enamel = styles[brand]

    def finish(name, roughness, metal=0):
        return model.make_vertex_color_material(name, roughness, metal, 0, emission_strength=0)

    cloth = finish("Brushed wool", 0.94)
    weave(cloth)
    grain = finish("Waxed leather", 0.53)
    flesh = finish("Skin", 0.64)
    gold = finish("Antique brass", 0.31, 0.68), "ECB864"
    wool, linen = (cloth, coat), (cloth, shirt)
    leather, dark = (grain, hide), (grain, "382329")
    skin, rose = (flesh, tone), (flesh, "B76145" if brand == "gemini" else "E48660")
    hair = finish("Locks", 0.79), locks
    body = Part()
    tailor(brand, body, wool, linen, leather, gold, dark)
    body.finish("Doublet")
    for s, name in [(-1, "Left"), (1, "Right")]:
        legs(s, name, (cloth, "433439"), leather, dark, gold)
        sleeve(s, name, linen, leather, skin, gold)
    head = model.make_empty("HeadPivot", world((0, 0, 967)))
    face = Part()
    portrait(brand, face, skin, hair, dark, (finish("Iris", 0.19), "261822"), (flesh, "FFF1D6"), rose, gold)
    hat(brand, face, wool, leather, gold, linen)
    face.finish("Portrait", head)
    shade()
    inlay(brand, model.make_empty("EmblemPivot", (0, 0, 1.67)), enamel)


def path(brand):
    return str(web / f"public/models/agent-{brand}.glb")


def validate(brand):
    bpy.context.view_layer.update()
    objects = bpy.context.scene.objects
    for side in ("Left", "Right"):
        knee = objects[side + "KneePivot"]
        assert knee.parent == objects[side + "LegPivot"]
        assert knee.location.xy.length < 1e-6
        boot = objects[side + "Boot"]
        assert boot.parent == knee
        assert abs(min((boot.matrix_world @ v.co).z for v in boot.data.vertices)) < 1e-6
    hat = objects["Portrait"]
    height = max((hat.matrix_world @ v.co).z for v in hat.data.vertices)
    emblem = objects["EmblemPivot"].children[0]
    assert 1.35 <= height <= 1.45
    assert min((emblem.matrix_world @ v.co).z for v in emblem.data.vertices) > height
    triangles = sum(len(o.data.loop_triangles) for o in objects if o.type == "MESH")
    size = Path(path(brand)).stat().st_size
    print(f"{brand}: {triangles} triangles, {size} bytes, height {height:.3f} m")
    assert triangles <= 12000 and size < 800000


def preview(directory):
    model.clear_scene()
    scene = bpy.context.scene
    for i, brand in enumerate(styles):
        bpy.ops.import_scene.gltf(filepath=path(brand))
        root = model.make_empty(brand, ((i - 1.5) * 0.85, 0, 0))
        for obj in bpy.context.selected_objects:
            if not obj.parent:
                obj.parent = root
    bpy.ops.mesh.primitive_plane_add(size=200)
    bpy.context.object.data.materials.append(model.make_material("Ground", "334846", 0.9))
    scene.world = bpy.data.worlds.new("Sky")
    scene.world.color = (0.32, 0.39, 0.49)
    for p, power, color, size in [
        ((-3, -4, 5), 510, (1, 0.79, 0.60), 3),
        ((2, 2, 4), 650, (1, 0.78, 0.49), 2),
        ((3, -3, 2), 195, (0.58, 0.74, 1), 3),
    ]:
        bpy.ops.object.light_add(type="AREA", location=p)
        light = bpy.context.object
        light.rotation_euler = (Vector((0, 0, 0.8)) - light.location).to_track_quat("-Z", "Y").to_euler()
        light.data.energy, light.data.color, light.data.size = power, color, size
    bpy.ops.object.camera_add()
    scene.camera = camera = bpy.context.object
    camera.data.type = "ORTHO"
    camera.data.ortho_scale = 3.49
    scene.render.engine = "CYCLES"
    scene.cycles.samples = 3
    scene.cycles.max_bounces = 2
    scene.cycles.use_denoising = True
    scene.render.resolution_x, scene.render.resolution_y = 1400, 800
    scene.render.resolution_percentage = 100
    for name, yaw, elevation in [("front", 0, 6), ("side", 83, 10), ("back", 151, 18), ("office", 32, 46)]:
        for brand in styles:
            bpy.data.objects[brand].rotation_euler.z = radians(yaw)
        camera.location = (0, -5, 0.9 + 5 * sin(radians(elevation)) / cos(radians(elevation)))
        camera.rotation_euler = (Vector((0, 0, 0.9)) - camera.location).to_track_quat("-Z", "Y").to_euler()
        scene.render.filepath = str(directory / (name + ".png"))
        bpy.ops.render.render(write_still=True)


for brand in styles:
    model.clear_scene()
    build(brand)
    bpy.ops.export_scene.gltf(
        filepath=path(brand), export_format="GLB", export_yup=True, export_tangents=True, export_texcoords=True
    )
    validate(brand)
if "--preview" in sys.argv:
    preview(Path(sys.argv[sys.argv.index("--preview") + 1]))
