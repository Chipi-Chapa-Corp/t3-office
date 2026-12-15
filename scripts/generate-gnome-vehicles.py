import json
import sys
from functools import cache
from math import cos, sin, sqrt, tau
from pathlib import Path

import bpy
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree

OUT = Path(__file__).resolve().parents[1] / "packages/web/public/models/vehicles"
OUT.mkdir(parents=True, exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True)


@cache
def texture_set(kind, roughness, metal):
    size = 128 if kind in ("wood", "hide", "grit", "wool") else 64
    rng = np.random.default_rng(87)
    y, x = np.indices((size, size)) / size

    def noise(nx, ny):
        grid = rng.normal(size=(ny, nx))
        u, v = x * nx, y * ny
        i, j = u.astype(int), v.astype(int)
        a, b = u - i, v - j
        a, b = a * a * (3 - 2 * a), b * b * (3 - 2 * b)
        return sum(
            grid[(j + dy) % ny, (i + dx) % nx] * wx * wy
            for dx, wx in enumerate((1 - a, a))
            for dy, wy in enumerate((1 - b, b))
        )

    fine = rng.normal(size=x.shape)
    cloud = noise(5, 5)
    if kind == "wood":
        rings = np.sin(tau * (7 * x + 0.45 * noise(4, 2) + 0.12 * noise(10, 3)))
        pores = noise(64, 8)
        relief = 0.35 * rings + 0.22 * pores + 0.07 * fine
        tone = 0.13 * rings + 0.10 * pores - 0.19 * (rings < -0.84) + 0.06 * cloud
    elif kind == "hide":
        cells = rng.uniform(0.1, 0.9, (21, 21, 2))
        u, v = x * 21 + 0.09 * noise(32, 32), y * 21 + 0.09 * noise(32, 32)
        distances = []
        for dx in (-1, 0, 1):
            for dy in (-1, 0, 1):
                i, j = np.floor(u).astype(int) + dx, np.floor(v).astype(int) + dy
                p, q = cells[j % 21, i % 21].transpose(2, 0, 1)
                distances.append(np.hypot(u - i - p, v - j - q))
        first, second = np.partition(distances, 1, axis=0)[:2]
        relief = 0.54 * np.tanh(5 * (second - first)) + 0.06 * fine
        tone = 0.46 * (relief - 0.35) + 0.13 * cloud + 0.07 * noise(11, 10)
    elif kind == "grit":
        relief = 0.28 * fine + 0.25 * noise(58, 58)
        tone = 0.8 * relief + 0.09 * cloud
    elif kind in ("wool", "cord"):
        a, b = (x, y) if kind == "wool" else (x + y, x - y)
        warp, weft = np.cos(tau * 16 * a), np.cos(tau * 16 * b)
        relief = (
            0.18 * (warp + weft)
            + 0.24 * np.sin(tau * 8 * a) * np.sin(tau * 8 * b)
            + 0.08 * fine
        )
        tone = 0.64 * relief + 0.11 * cloud
    elif kind == "metal":
        relief = 0.11 * noise(56, 3) + 0.035 * fine
        tone = relief + 0.12 * cloud - 0.22 * (cloud < -1)
    else:
        scuff = np.maximum(0, noise(6, 48) - 0.85)
        relief = 0.1 * scuff + 0.03 * fine
        tone = 0.29 * scuff + 0.074 * cloud + 0.035 * fine

    def packed(label, channels):
        image = bpy.data.images.new(kind + " " + label, size, size, alpha=False)
        if label != "albedo":
            image.colorspace_settings.name = "Non-Color"
        pixels = np.stack(np.broadcast_arrays(*channels, np.ones_like(x)), axis=-1)
        image.pixels.foreach_set(pixels.clip(0, 1).astype("f").ravel())
        image.pack()
        return image

    dx, dy = [np.roll(relief, 1, axis) - np.roll(relief, -1, axis) for axis in (1, 0)]
    scale = 0.5 / np.sqrt(1 + dx * dx + dy * dy)
    return (
        packed("albedo", [0.76 + tone] * 3),
        packed("normal", [0.5 + dx * scale, 0.5 + dy * scale, 0.5 + scale]),
        packed("finish", [1, roughness - 0.45 * tone + 0.04 * fine, metal]),
    )


def finish(name, hex_color, kind, roughness, metal=0, glow=0):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    shader = mat.node_tree.nodes.get("Principled BSDF").inputs
    rgb = tuple((channel / 255) ** 2.2 for channel in bytes.fromhex(hex_color))
    nodes, link = mat.node_tree.nodes, mat.node_tree.links.new
    maps = []
    for image in texture_set(kind, roughness, metal):
        texture = nodes.new("ShaderNodeTexImage")
        texture.image = image
        maps.append(texture.outputs["Color"])
    link(maps[0], shader["Base Color"])
    normal = nodes.new("ShaderNodeNormalMap")
    link(maps[1], normal.inputs["Color"])
    link(normal.outputs[0], shader["Normal"])
    channels = nodes.new("ShaderNodeSeparateColor")
    link(maps[2], channels.inputs[0])
    link(channels.outputs[1], shader["Roughness"])
    link(channels.outputs[2], shader["Metallic"])
    mat["tile"] = {
        "wood": 0.105,
        "hide": 0.057,
        "cord": 0.015,
        "wool": 0.042,
        "grit": 0.082,
        "metal": 0.046,
        "rubber": 0.066,
    }[kind]
    mat.diffuse_color = (*rgb, 1)
    shader["Emission Color"].default_value = (*rgb, 1)
    shader["Emission Strength"].default_value = glow
    return mat


walnut = finish("Oiled walnut", "91482a", "wood", 0.39)
oak = finish("Bent oak", "bb703d", "wood", 0.39)
maple = finish("Honey maple", "ffca86", "wood", 0.39)
moss = finish("Moss grip", "426b4c", "grit", 0.81)
felt = finish("Woven moss", "53724a", "wool", 0.84)
cotton = finish("Flax braid", "ffe3ae", "cord", 0.68)
sage = finish("Fern marquetry", "9ecd82", "wood", 0.39)
brass = finish("Antique brass", "cf9654", "metal", 0.34, 0.74)
gold = finish("Burnished edges", "ffda89", "metal", 0.34, 0.74)
hide = finish("Chestnut leather", "b8582d", "hide", 0.49)
dark = finish("Espresso leather", "542f27", "hide", 0.49)
amber = finish("Firefly amber", "ff9625", "rubber", 0.31, glow=0.12)
light = finish("Honey glass", "ffbf52", "rubber", 0.17, glow=2.6)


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
        self.uvs = []

    def face(self, indices, mat, smooth=False, uv=None):
        self.faces.append(indices)
        self.styles.append((mat, smooth))
        if uv is None:
            p, q, r = (self.vertices[i] for i in indices[:3])
            u = (q - p).normalized()
            v = u.cross(r - p).normalized().cross(u)
            uv = [(self.vertices[i].dot(u), self.vertices[i].dot(v)) for i in indices]
        self.uvs.append(uv)

    def loft(self, rings, materials, caps=True, smooth=True):
        start = len(self.vertices)
        count = len(rings[0])
        for ring in rings:
            self.vertices.extend(map(point, ring))
        if caps:
            self.face(range(start + count - 1, start - 1, -1), materials[0])
        assert len(materials) == len(rings) - 1
        rows = np.array(rings) / 1000
        widths = np.linalg.norm(np.roll(rows, -1, axis=1) - rows, axis=2)
        arc = np.r_[0, widths.mean(axis=0).cumsum()]
        distances = np.linalg.norm(np.diff(rows, axis=0), axis=2).mean(axis=1)
        along = np.r_[0, distances.cumsum()]
        for j, mat in enumerate(materials):
            for i in range(count):
                a, b = start + i, start + (i + 1) % count
                uv = [
                    (arc[k], along[t])
                    for t, k in ((j, i), (j, i + 1), (j + 1, i + 1), (j + 1, i))
                ]
                self.face((a, b, b + count, a + count), mat, smooth, uv)
            start += count
        if caps:
            self.face(range(start, start + count), materials[-1])

    def tube(self, path, radii, materials, n=10):
        path = list(map(Vector, path))
        rings = []
        for i, (p, r) in enumerate(zip(path, radii, strict=True)):
            axis = (path[min(i + 1, len(path) - 1)] - path[max(i - 1, 0)]).normalized()
            assert axis.length > 0.99, (path, i)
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
        layer = mesh.uv_layers.new()
        for poly, (mat, smooth), uv in zip(
            mesh.polygons, self.styles, self.uvs, strict=True
        ):
            poly.material_index = mesh.materials.find(mat.name)
            poly.use_smooth = smooth
            for index, (u, v) in zip(poly.loop_indices, uv, strict=True):
                layer.data[index].uv = (u / mat["tile"], v / mat["tile"])
        mesh.update()
        assert all(triangle.area > 0 for triangle in mesh.loop_triangles), mesh.name
        tree = BVHTree.FromPolygons(self.vertices, self.faces)
        shades = []
        for vert in mesh.vertices:
            p, normal = vert.co, vert.normal
            u = normal.orthogonal().normalized()
            v = normal.cross(u)
            occlusion = 0
            for i in range(24):
                a = i * 2.399963
                t = (i + 0.5) / 24
                ray = normal * sqrt(t) + (u * cos(a) + v * sin(a)) * sqrt(1 - t)
                distance = tree.ray_cast(p + normal * 0.0003, ray, 0.046)[3]
                if distance is not None:
                    occlusion += 1 - distance / 0.046
            shades.append(1 - 0.78 * occlusion / 24)
        colors = mesh.color_attributes.new(
            name="Patina", type="BYTE_COLOR", domain="CORNER"
        )
        for poly in mesh.polygons:
            mat = mesh.materials[poly.material_index]
            for index in poly.loop_indices:
                i = mesh.loops[index].vertex_index
                value = shades[i]
                colors.data[index].color = (
                    *(c * value for c in mat.diffuse_color[:3]),
                    1,
                )


def angles(n):
    return [tau * i / n for i in range(n)]


def wheel(label, x, z, radius, width, parent=None, spokes=False):
    origin = (x, radius, z)
    template = next(
        (o for o in bpy.context.scene.objects if o.name.startswith("Wheel_")), None
    )
    if template:
        node("Wheel_" + label, origin, template.data, parent)
        return
    rim = Part("Wheel_" + label, origin, parent)
    inner = 46 if spokes else 16
    shoulder = width * 0.32
    half = [
        (width - 3, inner),
        (width, inner + 3),
        (width, radius - 9),
        (width - 1, radius - 5),
        (width - shoulder, radius - 1),
        (0, radius),
    ]
    profile = [(-x, r) for x, r in half] + half[-2::-1]
    rings = [[(dx, r * cos(a), r * sin(a)) for a in angles(28)] for dx, r in profile]
    rim.loft(rings, [gold] + [amber] * 8 + [gold], False)
    if spokes:
        rim.loft([rings[-1], rings[0]], [brass], False)
        for a in angles(8):
            rim.tube(
                [
                    (0, d * cos(a + t), d * sin(a + t))
                    for d, t in [(13, 0), (26, 0.23), (47, 0.3)]
                ],
                [5, 3, 4],
                [brass, gold],
                6,
            )
    w = width - 3
    rim.tube(
        [
            (dx, 0, 0)
            for dx in [-w - 4, -w - 3, -w - 3, -w, -w, w, w, w + 3, w + 3, w + 4]
        ],
        [6, 8, 11, 13, 16, 16, 13, 11, 8, 6],
        [gold, dark, brass, gold, brass, gold, brass, dark, gold],
        16,
    )
    rim.build()


def deck(part, height, shape, scale, timber=walnut):
    sections = []
    for z, width, rise in shape:
        lift = 7 * (width / 130) ** 2
        edge = [
            (0, -20),
            (width - 6, -20 + lift),
            (width - 1, -17 + lift),
            (width, -13 + lift),
            (width, -10 + lift),
            (width, -6 + lift),
            (width - 4, -3 + lift),
            (width - 10, -3 + lift),
            (width - 13, lift),
            (0.8 * (width - 13), 0),
            (0.4 * (width - 13), 0),
            (0, 0),
        ]
        sections.append(
            [(x, height + rise + y, z) for x, y in edge]
            + [(-x, height + rise + y, z) for x, y in edge[-2:0:-1]]
        )
    stripe = [
        timber,
        timber,
        timber,
        maple,
        timber,
        maple,
        timber,
        moss,
        moss,
        moss,
        moss,
    ]
    first = len(part.faces)
    start = len(part.vertices)
    count = len(sections[0])
    part.loft(sections, [walnut] * (len(shape) - 1), False)
    for j in range(len(shape) - 1):
        for k, mat in enumerate(stripe + stripe[::-1]):
            part.styles[first + j * count + k] = (mat, True)
    for index in (0, len(shape) - 1):
        z, _, rise = shape[index]
        center = len(part.vertices)
        part.vertices.append(point((0, height + rise - 10, z)))
        offset = start + index * count
        for i in range(count):
            triangle = (center, offset + i, offset + (i + 1) % count)
            part.face(triangle if index else triangle[::-1], timber)

    def inlay(outline, mat):
        offset = len(part.vertices)
        part.vertices.extend(
            point((x * scale, height + 0.35, z * scale)) for x, z in outline
        )
        part.face(range(offset, offset + len(outline)), mat)

    def spine(z):
        return 12 * sin(z / 70)

    for i in range(24):
        z = -216 + 18 * i
        inlay(
            [
                (spine(t) + s * 2, t)
                for s, t in [(-1, z), (-1, z + 18), (1, z + 18), (1, z)]
            ],
            gold,
        )
    for side in (-1, 1):
        for i in range(6):
            z = -186 + i * 60 + side * 10
            x = spine(z) + side * 2
            size = 1 - 0.055 * (i - 2.5) ** 2
            leaf = [
                (x + side * u * size, z + v * size)
                for u, v in [(0, 0), (8, 27), (34, 46), (72, 69), (59, 32), (35, 10)]
            ]
            for indices, mat in [([0, 1, 2, 3], sage), ([0, 3, 4, 5], maple)]:
                inlay([leaf[j] for j in (indices if side > 0 else indices[::-1])], mat)


def skateboard():
    board = Part("Deck")
    nose = [
        (0, 125, 0),
        (85, 126, 0),
        (188, 129, 0),
        (260, 130, 0),
        (290, 130, 0),
        (325, 130, 2),
        (359, 128, 10),
        (390, 124, 22),
        (420, 116, 35),
        (446, 102, 47),
        (465, 80, 56),
        (476, 51, 61),
        (480, 19, 63),
    ]
    deck(board, 120, [(-z, x, y) for z, x, y in nose[:0:-1]] + nose, 1)
    for end, z in [("F", 260), ("R", -260)]:
        board.tube(
            [(0, y, z) for y in [58, 65, 68, 80, 83, 95, 100]],
            [17, 22, 22, 19, 23, 36, 36],
            [brass, gold, dark, gold, brass, brass],
            12,
        )
        board.tube(
            [
                (x, y, z)
                for x, y in [
                    (-87, 44),
                    (-78, 44),
                    (-61, 45),
                    (-30, 49),
                    (0, 51),
                    (30, 49),
                    (61, 45),
                    (78, 44),
                    (87, 44),
                ]
            ],
            [9, 14, 12, 16, 21, 16, 12, 14, 9],
            [gold, brass, brass, brass, brass, brass, brass, gold],
        )
        board.rod((0, 24, z), (0, 34, z), 10, gold, 6)
        for side, sign in [("L", -1), ("R", 1)]:
            wheel(end + side, sign * 108, z, 44, 21)
            for dz in [-19, 19]:
                board.rod(
                    (sign * 25, 119, z + dz), (sign * 25, 121, z + dz), 5, gold, 6
                )
    board.build()


def scooter():
    base = Part("Deck")
    deck(
        base,
        110,
        [
            (-307, 48, 0),
            (-294, 74, 0),
            (-260, 94, 0),
            (-200, 100, 0),
            (-90, 98, 0),
            (0, 95, 0),
            (90, 98, 0),
            (165, 100, 0),
            (235, 90, 0),
            (280, 69, 0),
            (311, 41, 0),
        ],
        0.76,
        oak,
    )
    bar = Part("Steering")
    wheel("F", 0, 430, 68, 18, bar.obj, True)
    wheel("R", 0, -390, 68, 18, base.obj, True)
    for s, label in [(-1, "Left"), (1, "Right")]:
        base.tube(
            [(s * 29, 68, -390), (s * 36, 87, -325), (s * 43, 97, -286)],
            [10, 12, 14],
            [brass, brass],
        )
        bar.tube(
            [
                (s * 30, 68, 430),
                (s * 32, 134, 417),
                (s * 22, 162, 414),
                (s * 10, 178, 413),
            ],
            [10, 12, 14, 15],
            [brass, brass, gold],
        )
        bar.tube(
            [
                (s * x, y, 340)
                for x, y in [(19, 950), (54, 940), (88, 940), (127, 949), (154, 950)]
            ],
            [19, 16, 15, 16, 17],
            [brass, oak, oak, brass],
        )
        wrap = [(154, 21, gold), (158, 25, gold), (165, 25, dark)]
        for i in range(6):
            x = 165 + i * 15
            r = 24 + 3 * sin((i + 0.5) * tau / 12)
            wrap.extend([(x + 2, r, hide), (x + 12, r, hide), (x + 15, r - 2, dark)])
        wrap.extend([(259, 26, gold), (264, 24, gold), (267, 18, walnut)])
        bar.tube(
            [(s * x, 950, 340) for x, _, _ in wrap],
            [r for _, r, _ in wrap],
            [mat for _, _, mat in wrap[1:]],
            12,
        )
        node(label + "Grip", (s * 209, 950, 340), parent=bar.obj)
        for i in range(6):
            x = 172 + i * 15
            r = 24 + 3 * sin((i + 0.5) * tau / 12)
            for a in angles(12):
                bar.rod(
                    *[
                        (s * (x + dx), 950 + r * cos(a), 340 + r * sin(a))
                        for dx in (-3, 3)
                    ],
                    0.9,
                    cotton,
                    5,
                )
        for z, extent in [(-258, -295), (237, 275)]:
            base.tube(
                [
                    (s * x, 111, d)
                    for x, d in [(81, z), (70, (z + extent) / 2), (56, extent)]
                ],
                [4, 8, 4],
                [gold, brass],
                8,
            )
    base.tube(
        [(0, 100, 279), (0, 118, 311), (0, 169, 346), (0, 207, 376), (0, 217, 402)],
        [12, 22, 20, 22, 24],
        [oak, oak, oak, brass],
    )
    stem = [
        (164, 418, 23),
        (188, 416, 31),
        (198, 415, 34),
        (251, 409, 34),
        (260, 407, 33),
        (276, 403, 23),
        (396, 374, 21),
        (544, 352, 19),
        (688, 340, 18),
        (777, 337, 19),
        (794, 337, 24),
        (843, 338, 24),
        (852, 338, 20),
        (908, 340, 21),
        (920, 340, 26),
        (956, 340, 28),
        (970, 340, 22),
        (974, 340, 13),
    ]
    bar.tube(
        [(0, y, z) for y, z, _ in stem],
        [r for _, _, r in stem],
        [
            brass,
            gold,
            moss,
            gold,
            brass,
            oak,
            oak,
            oak,
            oak,
            gold,
            brass,
            gold,
            walnut,
            gold,
            brass,
            gold,
            walnut,
        ],
        14,
    )
    bar.tube(
        [(0, 818, z) for z in [356, 374, 393, 405, 412, 414, 415, 424, 429]],
        [15, 30, 43, 46, 46, 40, 36, 29, 12],
        [brass, brass, walnut, gold, gold, dark, light, light],
        20,
    )
    for obj, z in [(bar, 430), (base, -390)]:
        obj.rod((-43, 68, z), (43, 68, z), 7, gold, 6)
    fender = []
    for i in range(17):
        a = 0.24 + i * 0.14
        fender.append(
            [
                (x, 68 + r * sin(a), -390 + r * cos(a))
                for x, r in [
                    (-27, 81),
                    (-19, 86),
                    (0, 88),
                    (19, 86),
                    (27, 81),
                    (27, 76),
                    (-27, 76),
                ]
            ]
        )
    base.loft([row[::-1] for row in fender], [brass] * 15 + [gold])
    base.rod((-45, 88, -312), (45, 88, -312), 8, gold)
    base.build()
    bar.build()


def skate(side):
    boot = Part("Boot")
    for i, z in enumerate([95, 0, -95]):
        wheel(str(i), 0, z, 36, 13)
        boot.rod((-32, 36, z), (32, 36, z), 6, gold, 6)
    for s in (-1, 1):
        for z in (-95, 0, 95):
            boot.tube(
                [
                    (s * 22, y, z * k)
                    for y, k in [(26, 1), (35, 1), (48, 1), (76, 0.9), (85, 0.87)]
                ],
                [6, 9, 8, 7, 9],
                [gold, brass, brass, brass],
                8,
            )
        boot.tube(
            [
                (s * 22, y, z)
                for y, z in [(76, -113), (83, -89), (88, 0), (83, 89), (76, 113)]
            ],
            [5, 10, 9, 10, 5],
            [gold, brass, brass, gold],
            8,
        )

    def surface(section, a):
        y, w, d, z = section
        return (w * cos(a) * (1 - 0.11 * sin(a)), y, z - d * sin(a))

    profile = [
        (82, 57, 139, 0),
        (89, 65, 149, 0),
        (99, 65, 150, 0),
        (104, 66, 150, 0),
        (110, 61, 146, 0),
        (126, 65, 146, 0),
        (144, 63, 143, -2),
        (158, 59, 132, -10),
        (168, 56, 112, -25),
        (179, 54, 90, -43),
        (193, 52, 77, -54),
        (210, 53, 71, -61),
        (223, 55, 72, -63),
        (227, 60, 74, -63),
        (232, 62, 76, -63),
        (253, 62, 76, -63),
        (258, 60, 74, -63),
        (263, 65, 78, -63),
        (276, 65, 78, -63),
        (284, 59, 73, -63),
        (284, 46, 59, -63),
        (276, 43, 56, -63),
        (232, 43, 56, -63),
    ]
    boot.loft(
        [[surface(p, a) for a in angles(24)] for p in profile],
        [
            dark,
            walnut,
            maple,
            dark,
            hide,
            hide,
            hide,
            hide,
            hide,
            hide,
            hide,
            hide,
            walnut,
            dark,
            dark,
            dark,
            felt,
            felt,
            felt,
            felt,
            dark,
            dark,
        ],
    )

    def shell(start):
        return BVHTree.FromPolygons(boot.vertices, boot.faces[start:])

    upper = shell(0)
    for y, w, d, z, n in [(117, 64, 147, 0, 44), (269, 66, 79, -63, 32)]:
        for a in angles(n):
            boot.rod(
                *[surface((y, w, d, z), t) for t in (a, a + tau * 0.59 / n)],
                1.35,
                maple,
                5,
            )
    eyelets = {}
    first_eye = len(boot.faces)
    for i in range(7, 13):
        for sign in (-1, 1):
            angle = -tau / 4 + sign * tau / 12
            center = Vector(surface(profile[i], angle))
            tangent = (
                Vector(surface(profile[min(i + 1, 12)], angle))
                - Vector(surface(profile[i - 1], angle))
            ).normalized()
            across = Vector(surface(profile[i], angle + 0.1)) - Vector(
                surface(profile[i], angle - 0.1)
            )
            normal = across.cross(tangent).normalized()
            across = tangent.cross(normal)
            eyelets[i, sign] = center, tangent, normal
            lip = [(6.6, -2), (6.6, 1), (5.9, 2), (4.8, 2), (4.8, -1)]
            boot.loft(
                [
                    [
                        center + normal * h + r * (across * cos(a) + tangent * sin(a))
                        for a in angles(12)
                    ]
                    for r, h in lip
                ],
                [brass, gold, brass, dark],
                False,
            )
    obstacles = [upper, shell(first_eye)]
    for i in range(7, 12):
        for sign in (-1, 1):
            ends = []
            for row, direction in [(i, 1), (i + 1, -1)]:
                center, tangent, normal = eyelets[row, sign * direction]
                anchor = center + direction * 2.15 * tangent
                ends.append([anchor + normal * h for h in (1.7, 5)])
            path = ends[0]
            for step in range(1, 10):
                t = step / 10
                section = [a + (b - a) * t for a, b in zip(profile[i], profile[i + 1])]
                angle = -tau / 4 + sign * tau / 12 * (1 - 2 * t)
                lift = 6 + (6 if sign > 0 else 0) * sin(t * tau / 2)
                tangent = eyelets[i, sign][1].lerp(eyelets[i + 1, -sign][1], t)
                outward = Vector((0, -tangent.z, tangent.y)).normalized()
                spread = min(3.4, (profile[i + 1][0] - profile[i][0]) / 7)
                arc = (
                    Vector(surface(section, angle))
                    + outward * lift
                    + tangent * (spread * (1 - 2 * t))
                )
                path.append(
                    arc.lerp(ends[int(t > 0.5)][1], max(0, 0.7 - 3.5 * min(t, 1 - t)))
                )
            path.extend(reversed(ends[1]))
            start = len(boot.faces)
            boot.tube(path, [1.8] * len(path), [cotton] * (len(path) - 1), 7)
            lace = shell(start)
            for j, obstacle in enumerate(obstacles):
                assert not lace.overlap(obstacle), (
                    i,
                    sign,
                    j,
                    lace.overlap(obstacle)[:3],
                )
            obstacles.append(lace)
    for s in (-1, 1):
        seam = []
        for i, angle in enumerate([0.76, 0.66, 0.5, 0.32, 0.16, 0.03, -0.12, -0.28], 5):
            y, w, d, z = profile[i]
            seam.append(
                surface((y, w + 1, d + 1, z), angle if s > 0 else tau / 2 - angle)
            )
        boot.tube(seam, [1.6] * 8, [walnut] * 7, 6)
    buckle = [
        (side * 65, 242 + y, -63 + z)
        for y, z in [
            (-14, -16),
            (-11, -21),
            (11, -21),
            (14, -16),
            (14, 16),
            (11, 21),
            (-11, 21),
            (-14, 16),
            (-14, -16),
        ]
    ]
    boot.tube(buckle, [3.5] * 9, [gold] * 8, 8)
    boot.rod((side * 66, 242, -84), (side * 66, 242, -58), 2.6, brass)
    boot.tube(
        [(side * x, 202, -72) for x in [49, 54, 57, 58, 60]],
        [16, 18, 16, 12, 8],
        [walnut, brass, gold, moss],
        16,
    )
    boot.rod((side * 60, 202, -72), (side * 62, 202, -72), 6, gold, 4)
    boot.build()


def clear():
    for obj in list(bpy.data.objects):
        bpy.data.objects.remove(obj, do_unlink=True)


def preview(path):
    clear()
    bpy.ops.import_scene.gltf(filepath=str(path))
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.samples = 4
    scene.cycles.use_denoising = True
    scene.render.resolution_x = scene.render.resolution_y = 760
    scene.render.resolution_percentage = 100
    scene.world = bpy.data.worlds.new("Twilight")
    scene.world.color = (0.28, 0.32, 0.43)
    bpy.ops.mesh.primitive_plane_add(size=200)
    floor = bpy.data.materials.new("Studio")
    floor.diffuse_color = (0.055, 0.076, 0.095, 1)
    bpy.context.object.data.materials.append(floor)
    for pos, power, tint in [
        ((1, -1, 2), 85, (1, 0.79, 0.62)),
        ((-1, 1, 1.4), 65, (0.75, 0.87, 1)),
    ]:
        bpy.ops.object.light_add(type="AREA", location=pos)
        lamp = bpy.context.object
        lamp.rotation_euler = (-Vector(pos)).to_track_quat("-Z", "Y").to_euler()
        lamp.data.energy = power
        lamp.data.color = tint
        lamp.data.size = 1.4
    bpy.ops.object.camera_add()
    camera = scene.camera = bpy.context.object
    camera.data.type = "ORTHO"
    sign = -1 if "left" in path.stem else 1
    height, span, target, zoom = {
        "skateboard": (0.09, 1.08, (0, 0.12, 0), 0.53),
        "scooter": (0.49, 1.2, (0, 0.86, 0.35), 0.63),
    }.get(path.stem, (0.14, 0.39, (0, 0.215, -0.032), 0.21))
    for label, offset, center, size in [
        ("three-quarter", (sign, -0.85, 0.68), (0, height, 0), span),
        ("side", (sign, 0, 0.065), (0, height, 0), span),
        (
            "detail",
            (0.25 * sign, -0.1, 1)
            if path.stem == "skateboard"
            else (sign, -0.94, 0.48),
            target,
            zoom,
        ),
    ]:
        camera.location = point(center) * 1000 + Vector(offset) * 12
        camera.rotation_euler = (-Vector(offset)).to_track_quat("-Z", "Y").to_euler()
        camera.data.ortho_scale = size
        scene.render.filepath = f"/tmp/gnome-vehicles-preview/{path.stem}-{label}.png"
        bpy.ops.render.render(write_still=True)


vehicles = [
    ("skateboard", skateboard, 4),
    ("scooter", scooter, 2),
    ("rollerblade_left", lambda: skate(-1), 3),
    ("rollerblade_right", lambda: skate(1), 3),
]
for name, make, count in vehicles:
    clear()
    make()
    path = OUT / (name + ".glb")
    bpy.ops.export_scene.gltf(
        filepath=str(path),
        export_format="GLB",
        export_yup=True,
        export_normals=True,
        export_vertex_color="ACTIVE",
        export_all_vertex_colors=False,
        export_materials="EXPORT",
    )
    meshes = [o for o in bpy.context.scene.objects if o.type == "MESH"]
    triangles = sum(len(o.data.loop_triangles) for o in meshes)
    print(name, triangles, path.stat().st_size)
    with path.open("rb") as stream:
        stream.seek(12)
        length = int.from_bytes(stream.read(4), "little")
        assert stream.read(4) == b"JSON"
        gltf = json.loads(stream.read(length))
    assert len(gltf["images"]) >= 3 and all(
        "bufferView" in image for image in gltf["images"]
    )
    assert len(gltf["textures"]) >= 3
    for material in gltf["materials"]:
        pbr = material["pbrMetallicRoughness"]
        assert "baseColorTexture" in pbr and "metallicRoughnessTexture" in pbr, material
        assert "normalTexture" in material, material
    for mesh in gltf["meshes"]:
        for primitive in mesh["primitives"]:
            attributes = primitive["attributes"]
            assert {
                "TEXCOORD_0",
                "COLOR_0",
            } <= attributes.keys() and "COLOR_1" not in attributes
    if name == "scooter":
        translations = {
            n["name"]: n["translation"]
            for n in gltf["nodes"]
            if n["name"].endswith("Grip")
        }
        for label, x in [("LeftGrip", -0.209), ("RightGrip", 0.209)]:
            np.testing.assert_allclose(
                translations[label], (x, 0.950, 0.340), atol=1e-7
            )
    contact = 0.12 if name == "skateboard" else 0.11
    support = bpy.data.objects["Boot" if name.startswith("rollerblade") else "Deck"]
    assert any(abs(v.co.z - contact) < 1e-7 for v in support.data.vertices)
    assert sum(o.name.startswith("Wheel_") for o in meshes) == count
    for obj in meshes:
        bottom = min((obj.matrix_world @ v.co).z for v in obj.data.vertices)
        assert bottom >= 0 and (not obj.name.startswith("Wheel_") or bottom == 0), (
            obj.name
        )

for name, _, _ in vehicles:
    if "--preview" in sys.argv or name in sys.argv:
        preview(OUT / (name + ".glb"))
