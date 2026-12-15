import sys
from itertools import pairwise
from math import cos, pi, sin, sqrt, tau
from pathlib import Path

import bpy
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree

MODELS = Path(__file__).resolve().parents[1] / "packages/web/public/models"
SIDES = ((-1, "Left"), (1, "Right"))


def packed_image(name, data, color=False):
    height, width = data.shape[:2]
    pixels = np.ones((height, width, 4), dtype=np.float32)
    pixels[:, :, :3] = data.clip(0, 1)
    image = bpy.data.images.new(name, width=width, height=height, alpha=False)
    if not color:
        image.colorspace_settings.name = "Non-Color"
    image.pixels.foreach_set(pixels.ravel())
    image.pack()
    return image


def finish_maps(name, albedo, relief, roughness, metallic=0, ao=1):
    dy, dx = np.gradient(relief)
    normal = np.stack((-dx, -dy, np.ones_like(dx)), axis=2)
    normal /= np.linalg.norm(normal, axis=2, keepdims=True)
    properties = np.stack((np.broadcast_to(ao, dx.shape), roughness, np.full_like(dx, metallic)), axis=2)
    return (
        packed_image(name, albedo[:, :, None] if albedo.ndim == 2 else albedo, True),
        packed_image(name + " grain", normal * 0.5 + 0.5),
        packed_image(name + " finish", properties),
    )


def textile():
    y, x = np.indices((256, 512))
    rng = np.random.default_rng(42)
    thread = np.cos(tau * (x + 1.6 * np.sin(y * pi / 8)) / 8)
    grain = rng.normal(0, 0.035, x.shape)
    cloth = 0.90 + grain + 0.055 * thread + 0.023 * np.cos(pi * y / 2)
    return finish_maps("Herringbone", cloth, cloth * 2, 0.87 - grain)


def knit():
    y, x = np.indices((256, 384))
    row = y / 16
    column = x / 48 + 0.075 * np.sin(tau * y / 128)
    rib = (0.5 + 0.5 * np.cos(tau * column)) ** 0.6
    stitch = row - 0.76 * np.abs(np.sin(tau * column))
    loop = (0.5 + 0.5 * np.cos(tau * stitch)) ** 0.65
    fuzz = np.random.default_rng(18).normal(0, 0.025, x.shape)
    relief = 6 * rib + 2.8 * loop + 0.26 * np.cos(3 * tau * stitch) + 4 * fuzz
    yarn = 0.67 + 0.24 * rib + 0.15 * loop + fuzz
    albedo = yarn[:, :, None] * [1, 0.978, 0.94]
    return finish_maps("Cable knit", albedo, relief, 0.94 - 0.08 * loop, ao=0.69 + 0.24 * rib + 0.07 * loop)


def complexion():
    y, x = np.indices((96, 96)) * tau / 96
    pores = np.random.default_rng(46).normal(0, 0.018, x.shape)
    blush = (0.5 + 0.5 * np.sin(3 * x + np.cos(2 * y)) * np.sin(4 * y + x)) ** 2
    tone = (0.98 + pores)[:, :, None] - blush[:, :, None] * [0, 0.076, 0.059]
    return finish_maps("Peach", tone, pores, 0.74 + pores + 0.04 * blush)


def workwear():
    rng = np.random.default_rng(77)
    y, x = np.indices((256, 256))
    pores = rng.normal(0, 1, x.shape)
    mottling = pores.copy()
    for step in (1, 2, 4, 8):
        for axis in (0, 1):
            mottling = (mottling + np.roll(mottling, step, axis)) / sqrt(2)
    grain = np.sin(tau * x / 32 + 1.8 * np.sin(y * tau / 128) + 0.6 * mottling)
    hide = 0.91 + 0.035 * pores + 0.047 * mottling + 0.016 * grain
    brush = rng.normal(0, 1, (256, 1)) + pores * 0.35
    rings = np.sin(y * tau / 15 + np.sin(x * tau / 128) + 0.4 * mottling)
    walnut = 0.88 + 0.075 * rings + 0.03 * pores
    return (
        finish_maps("Oiled hide", hide, hide * 1.8, 0.51 - 0.045 * mottling - 0.04 * pores),
        finish_maps("Brushed brass", 0.95 + 0.025 * brush, 0.08 * brush, 0.34 + 0.07 * brush, 0.75),
        finish_maps("Walnut", walnut, walnut * 2, 0.53 - 0.06 * rings),
    )


def strands():
    y, x = np.indices((512, 512))
    u = tau * x / 512 + 0.075 * np.sin(y / 61) + 0.03 * np.sin(y / 27 + tau * x / 128)
    groove = (0.5 + 0.5 * np.cos(13 * u + np.sin(5 * u))) ** 6
    fibers = 0.93 - 0.18 * groove + 0.045 * np.sin(47 * u) + 0.026 * np.sin(79 * u)
    return finish_maps("Combed locks", fibers, fibers * 1.5, 0.65 + 0.12 * groove)


def material(name, color, roughness=0.72, texture=None):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    shader = mat.node_tree.nodes["Principled BSDF"]
    rgb = [int(color[i : i + 2], 16) / 255 for i in (0, 2, 4)]
    shader.inputs["Roughness"].default_value = roughness
    tint = (*[((v + 0.055) / 1.055) ** 2.4 for v in rgb], 1)
    shader.inputs["Base Color"].default_value = tint
    if texture:
        nodes = mat.node_tree.nodes
        link = mat.node_tree.links.new
        node, grain, finish = [nodes.new("ShaderNodeTexImage") for _ in texture]
        node.image, grain.image, finish.image = texture
        normal = nodes.new("ShaderNodeNormalMap")
        link(grain.outputs["Color"], normal.inputs["Color"])
        link(normal.outputs["Normal"], shader.inputs["Normal"])
        channels = nodes.new("ShaderNodeSeparateColor")
        link(finish.outputs["Color"], channels.inputs["Color"])
        link(channels.outputs["Green"], shader.inputs["Roughness"])
        link(channels.outputs["Blue"], shader.inputs["Metallic"])
        if name == "HoodieMat":
            output = nodes.new("ShaderNodeGroup")
            output.node_tree = bpy.data.node_groups.new("glTF Material Output", "ShaderNodeTree")
            output.node_tree.interface.new_socket(name="Occlusion", in_out="INPUT", socket_type="NodeSocketFloat")
            link(channels.outputs["Red"], output.inputs["Occlusion"])
        multiply = mat.node_tree.nodes.new("ShaderNodeMix")
        multiply.data_type = "RGBA"
        multiply.blend_type = "MULTIPLY"
        multiply.inputs[0].default_value = 1
        multiply.inputs[7].default_value = tint
        mat.node_tree.links.new(node.outputs["Color"], multiply.inputs[6])
        mat.node_tree.links.new(multiply.outputs[2], shader.inputs["Base Color"])
    return mat


def xyz(x, front, z):
    return Vector((x, -front, z))


class Part:
    def __init__(self, name, origin, parent=None):
        self.origin = xyz(*origin)
        self.obj = bpy.data.objects.new(name, None)
        bpy.context.collection.objects.link(self.obj)
        if parent:
            self.obj.parent = parent.obj
        self.obj.location = (self.origin - parent.origin if parent else self.origin) / 1000
        self.vertices = []
        self.faces = []
        self.materials = []
        self.colors = []
        self.uvs = []

    def surface(self, mat, rows, closed=True, caps=True, heights=None):
        start = len(self.vertices)
        n = len(rows[0])
        steps = n if closed else n - 1
        width = round(sum((rows[0][i][0] - rows[0][i - 1][0]).length for i in range(n)) / 340)
        for r, row in enumerate(rows):
            for point, tone in row:
                self.vertices.append((point - self.origin) / 1000)
                self.colors.append((tone,) * 3)
            if r:
                for i in range(steps):
                    j = start + r * n + i
                    k = start + r * n + (i + 1) % n
                    self.faces.append((j - n, k - n, k, j))
                    self.materials.append(mat)
                    self.uvs.extend(
                        [
                            (
                                max(1, width) * u / steps,
                                heights[v] if heights else v / (len(rows) - 1),
                            )
                            for u, v in ((i, r - 1), (i + 1, r - 1), (i + 1, r), (i, r))
                        ]
                    )
        if caps:
            self.faces.extend(
                (
                    tuple(reversed(range(start, start + n))),
                    tuple(range(len(self.vertices) - n, len(self.vertices))),
                )
            )
            self.materials.extend([mat, mat])
            for indices in (reversed(range(n)), range(n)):
                self.uvs.extend(
                    (0.5 + 0.48 * sin(tau * i / n), 0.5 + 0.48 * cos(tau * i / n)) for i in indices
                )

    def loft(self, mat, profile, n=12, shape=None, repeat=None):
        rows = []
        for r, (z, x, f, w, d) in enumerate(profile):
            row = []
            for i in range(n):
                a = tau * i / n
                p = xyz(x + w * sin(a), f + d * cos(a), z)
                row.append(shape(p, a, r) if shape else (p, 1))
            rows.append(row)
        self.surface(mat, rows, heights=[row[0] / repeat for row in profile] if repeat else None)

    def sweep(self, mat, path, n=6, flute=0):
        points = [xyz(*p[:3]) for p in path]
        rows = []
        normal = Vector((0, -1, 0))
        for i, (p, (_, _, _, w, d)) in enumerate(zip(points, path)):
            tangent = (points[min(i + 1, len(points) - 1)] - points[max(i - 1, 0)]).normalized()
            axis = tangent.cross(normal).normalized()
            if not axis.length:
                axis = Vector((1, 0, 0))
            normal = axis.cross(tangent).normalized()
            row = []
            for j in range(n):
                a = tau * j / n
                groove = flute * cos(3 * a + i * 0.55)
                row.append((p + (axis * w * sin(a) + normal * d * cos(a)) * (1 + groove), 1 + groove * 2))
            rows.append(row)
        self.surface(mat, rows)

    def cord(self, mat, path, radius, n=5):
        self.sweep(mat, [(*point, radius, radius) for point in path], n)

    def finish(self, name):
        mesh = bpy.data.meshes.new(name)
        mesh.from_pydata(self.vertices, [], self.faces)
        indices = dict.fromkeys(self.materials)
        for i, mat in enumerate(indices):
            mesh.materials.append(mat)
            indices[mat] = i
        for poly, mat in zip(mesh.polygons, self.materials, strict=True):
            poly.material_index = indices[mat]
            poly.use_smooth = True
        uv = mesh.uv_layers.new()
        for loop, value in zip(uv.data, self.uvs, strict=True):
            loop.uv = value
        mesh.update()
        obj = bpy.data.objects.new(name, mesh)
        obj.modifiers.new("Triangulate caps", "TRIANGULATE").min_vertices = 5
        bpy.context.collection.objects.link(obj)
        obj.parent = self.obj
        mesh.color_attributes.new(name="Patina", type="BYTE_COLOR", domain="POINT")
        for c, rgb in zip(mesh.color_attributes[0].data, self.colors, strict=True):
            c.color = (*rgb, 1)


def occlusion():
    bpy.context.view_layer.update()
    meshes = [o for o in bpy.context.scene.objects if o.type == "MESH"]
    vertices, faces = [], []
    for obj in meshes:
        offset = len(vertices)
        faces.extend([offset + i for i in p.vertices] for p in obj.data.polygons)
        vertices.extend(obj.matrix_world @ v.co for v in obj.data.vertices)
    tree = BVHTree.FromPolygons(vertices, faces)
    rays = [
        Vector((cos(i * 2.4) * sqrt(1 - z * z), sin(i * 2.4) * sqrt(1 - z * z), z))
        for i in range(32)
        for z in [(i + 0.5) / 16 - 1]
    ]
    for obj in meshes:
        for v, c in zip(obj.data.vertices, obj.data.color_attributes[0].data, strict=True):
            normal = v.normal
            point = obj.matrix_world @ v.co + normal * 0.001
            if obj.name.endswith(("Sleeve", "Forearm")) and 0.625 < point.z < 0.725:
                continue
            shadow = 0
            for ray in rays:
                weight = normal.dot(ray)
                if weight > 0:
                    distance = tree.ray_cast(point, ray, 0.07)[3]
                    if distance is not None:
                        shadow += weight * (1 - distance / 0.07)
            c.color = (*(v * (1 - min(0.65, shadow * 0.091)) for v in c.color[:3]), 1)


def face(head, keeper):
    def features(p, a, r):
        u = abs(p.x)
        eye = max(0, 1 - abs(u - 54) / 46)
        cheek = max(0, 1 - abs(u - 76) / 58)
        if cos(a) > 0:
            p.y += eye * (13 if r == 6 else -7 if r == 7 else 0)
            if r in (3, 4, 5):
                p.y -= cheek * (13 if r == 4 else 6)
            if r in (5, 6, 7):
                p.y -= max(0, 1 - u / 34) * 14
        return p, 0.78 if r == 6 else 1

    head.loft(
        skin,
        [
            (955, 0, 40, 52, 61),
            (982, 0, 24, 91, 95),
            (1010, 0, 19, 114, 106),
            (1048, 0, 15, 133, 109),
            (1074, 0, 12, 142, 107),
            (1094, 0, 11, 143, 105),
            (1125, 0, 9, 142, 106),
            (1152, 0, 7, 143, 111),
            (1182, 0, 5, 146, 116),
            (1225, 0, 1, 145, 114),
            (1260, 0, 0, 118, 98),
            (1280, 0, 0, 66, 60),
        ],
        32,
        features,
    )
    head.loft(
        skin,
        [
            (1050, 0, 134, 13, 9),
            (1058, 0, 140, 31, 20),
            (1069, 0, 144, 36, 29),
            (1081, 0, 145, 30, 31),
            (1095, 0, 138, 21, 24),
            (1126, 0, 122, 16, 15),
            (1153, 0, 111, 20, 11),
        ],
        14,
        lambda p, a, r: (p, 0.81 if r < 2 else 1),
    )
    for s, _ in SIDES:
        head.sweep(dark, [(s * 13, 161, 1058, 1, 1), (s * 20, 159, 1061, 4, 2), (s * 27, 155, 1060, 1, 1)])
        ear = [
            (129, 1039),
            (154, 1038),
            (171, 1056),
            (180, 1080),
            (201, 1126),
            (196, 1133),
            (171, 1123),
            (145, 1116),
            (132, 1100),
            (124, 1070),
        ]
        rows = []
        for scale, depth, shade in (
            (0.65, -22, 0.7),
            (1, 3, 1),
            (0.85, 19, 1),
            (0.64, 20, 0.92),
            (0.47, 6, 0.52),
            (0.14, 8, 0.75),
        ):
            rows.append(
                [
                    (
                        xyz(
                            s * (154 + (x - 154) * scale), depth - (x - 150) * 0.26, 1080 + (z - 1080) * scale
                        ),
                        shade,
                    )
                    for x, z in ear[::s]
                ]
            )
        head.surface(skin, rows)
        head.sweep(
            skin,
            [
                (s * 146, 20, 1055, 3, 2),
                (s * 158, 16, 1074, 7, 5),
                (s * 159, 15, 1086, 5, 4),
                (s * 176, 7, 1107, 1, 1),
            ],
        )

        def eye_patch(mat, x, z, w, h, depth, bulge, s=s):
            rows = []
            for scale, lift in ((1, 0), (0.78, 0.55), (0.43, 0.88), (0.15, 1)):
                row = []
                for i in range(16):
                    a = tau * i / 16
                    u = w * cos(a) * scale
                    row.append(
                        (
                            xyz(
                                x + u,
                                depth + lift * bulge - s * 0.29 * u,
                                z + h * sin(a) * scale + s * u * 0.08,
                            ),
                            1,
                        )
                    )
                rows.append(row)
            head.surface(mat, rows, caps=False)
            head.faces.append(tuple(range(len(head.vertices) - 16, len(head.vertices))))
            head.materials.append(mat)
            head.uvs.extend([(0, 0)] * 16)

        eye_patch(ivory, s * 54, 1120, 34, 21, 107, 17)
        eye_patch(iris, s * 54, 1121, 16, 17, 123, 4)
        eye_patch(dark, s * 54, 1121, 11, 13, 126, 3)
        eye_patch(glint, s * 54 - 4, 1128, 4, 4, 130, 1)
        for upper in (-1, 1):
            lid = []
            for i in range(9):
                a = pi * i / 8
                u = 35 * cos(a)
                lid.append(
                    (
                        s * (54 + u),
                        107 - 0.29 * u + 6 * sin(a),
                        1120 + upper * 19 * sin(a) + u * 0.08,
                        3 + (6 if upper == 1 else 3) * sin(a),
                        5 + 3 * sin(a),
                    )
                )
            head.sweep(skin, lid)
            if upper == 1:
                head.cord(dark, [(x, f + 6, z - 5) for x, f, z, w, d in lid], 2)
        head.sweep(
            hair,
            [
                (s * 17, 129, 1160, 3, 3),
                (s * 31, 129, 1164, 10, 8),
                (s * 60, 119, 1166 + s * 4, 11, 10),
                (s * 83, 103, 1159 + s * 4, 8, 7),
                (s * 104, 86, 1149, 1, 1),
            ],
            9,
            0.08,
        )
    head.sweep(
        dark,
        [
            (-37, 147, 1021, 1, 1),
            (-23, 155, 1015, 3, 3),
            (0, 159, 1012, 4, 3),
            (23, 155, 1016, 3, 3),
            (39, 146, 1024, 1, 1),
        ],
    )
    voice = Part("Mouth", (0, 161, 1012), head)
    voice.loft(
        mouth, [(995, 0, 160, 11, 3), (1004, 0, 162, 25, 6), (1018, 0, 162, 26, 6), (1026, 0, 160, 12, 3)]
    )
    voice.finish("Voice")


def hair_and_cap(head, keeper):
    head.loft(
        hair,
        [
            (948, 0, -55, 79, 63),
            (986, 0, -52, 128, 90),
            (1076, 0, -68, 125, 99),
            (1138, 0, -56, 132, 111),
            (1170, 0, -20, 148, 118),
            (1236, 0, -16, 135, 116),
        ],
        20,
        lambda p, a, r: (p + xyz(3 * sin(a * 7 + r), 0, 8 * cos(5 * a + r)), 0.64 + 0.15 * sin(7 * a + r)),
    )
    head.loft(
        hair,
        [
            (892, 0, 96, 39, 35),
            (934, 0, 83, 98, 68),
            (988, 0, 60, 130, 88),
            (1034, 0, 47, 119, 86),
            (1063, 0, 40, 110, 63),
        ],
        18,
    )
    for s, _ in SIDES:
        head.sweep(
            hair,
            [
                (s * 112, 62, 1202, 23, 11),
                (s * 128, 69, 1151, 30, 19),
                (s * 130, 64, 1113, 28, 20),
                (s * 128, 58, 1082, 20, 15),
                (s * 143, 59, 1061, 2, 2),
            ],
            9,
            0.12,
        )
        for i in range(4):
            a = 1.94 + i * 0.39
            x, f = s * 149 * sin(a), 140 * cos(a) - 12
            end = 1016 + 19 * sin(i * 3 + s)
            head.sweep(
                hair,
                [
                    (x * 0.86, f * 0.83, 1202, 23, 11),
                    (x * 0.95, f * 0.9, 1151, 36, 19),
                    (x + s * 2, f - 5, 1113, 38, 24),
                    (x + s * 3, f - 15, end + 33, 26, 18),
                    (x + s * 17, f + 4, end, 2, 2),
                ],
                9,
                0.12,
            )
        for i in range(4):
            x = 132 - i * 29
            f = [51, 94, 123, 141][i]
            end = [955, 924, 896, 876][i] + s * 6
            head.sweep(
                hair,
                [
                    (s * (x - 9), f - 6, 1090 - i * 20, 3, 3),
                    (s * x, f + 6, 1045 - i * 21, 30, 19),
                    (s * (x - 6), f + 12, 1000 - i * 18, 34, 26),
                    (s * (x - 21), f + 9, end + 36, 23, 17),
                    (s * (x - 30), f - 7, end + 11, 12, 10),
                    (s * (x - 17), f - 12, end, 1, 1),
                ],
                10,
                0.13,
            )
        head.sweep(
            hair,
            [
                (s * 2, 149, 1042, 8, 7),
                (s * 18, 154, 1039, 15, 12),
                (s * 37, 152, 1034, 17, 14),
                (s * 58, 147, 1021, 16, 13),
                (s * 76, 140, 1017, 10, 9),
                (s * 92, 134, 1027, 1, 1),
            ],
            12,
            0.1,
        )
    if keeper:
        for i in range(6):
            s = (-1) ** i
            z = 976 - i * 21
            head.sweep(
                hair,
                [
                    (s * 32, 154, z + 28, 7, 6),
                    (s * 25, 165, z + 15, 19, 15),
                    (s * 8, 171, z, 17, 14),
                    (-s * 19, 164, z - 12, 9, 7),
                ],
                9,
                0.1,
            )
        head.loft(
            brass,
            [(835, 0, 161, 18, 16), (840, 0, 161, 24, 20), (855, 0, 161, 25, 21), (860, 0, 161, 21, 18)],
            10,
        )
        head.sweep(
            hair,
            [(0, 161, 839, 16, 13), (3, 160, 821, 22, 16), (9, 155, 805, 16, 12), (21, 146, 793, 1, 1)],
            10,
            0.12,
        )
    else:
        head.sweep(
            hair,
            [
                (-6, 140, 1002, 25, 10),
                (0, 154, 982, 37, 18),
                (9, 154, 950, 39, 20),
                (4, 149, 911, 29, 16),
                (-5, 135, 891, 10, 9),
                (-18, 125, 887, 1, 1),
            ],
            12,
            0.14,
        )

    def brim(p, a, r):
        p.z += 21 * cos(a) + 6 * sin(2 * a + 0.5)
        return p, [0.42, 0.75, 0.93, 0.84, 0.52, 0.72][r]

    head.loft(
        wool,
        [
            (1172, 0, -6, 156, 145),
            (1177, 0, -6, 170, 155),
            (1188, 0, -6, 174, 159),
            (1223, 0, -6, 173, 158),
            (1231, 0, -6, 166, 153),
            (1234, 0, -6, 157, 146),
        ],
        28,
        brim,
        repeat=220,
    )
    bend = -1 if keeper else 1
    profile = [
        (1194, 0, -8, 158, 142, 0),
        (1242, 0, -9, 164, 151, 0),
        (1272, -3, -14, 155, 146, 0),
        (1291, -8, -18, 142, 135, 0),
        (1304, -10, -22, 147, 136, 0.03),
        (1332, -13, -30, 131, 119, 0.11),
        (1368, -11, -38, 107, 94, 0.2),
        (1380, -9, -42, 90, 81, 0.21),
        (1396, -6, -46, 93, 84, 0.32),
    ]
    profile += (
        [
            (1434, 12, -53, 78, 67, 0.6),
            (1453, 51, -60, 65, 56, 1.08),
            (1455, 96, -71, 50, 45, 1.74),
            (1438, 136, -77, 36, 32, 2.2),
            (1405, 160, -76, 24, 21, 2.68),
            (1365, 166, -66, 4, 4, 3.1),
        ]
        if keeper
        else [
            (1435, 13, -50, 71, 63, 0.5),
            (1470, 37, -49, 48, 42, 0.77),
            (1495, 65, -45, 30, 27, 1.02),
            (1505, 92, -36, 15, 14, 1.5),
            (1496, 114, -24, 3, 3, 2.22),
        ]
    )

    def felt(p, a, r):
        _, x, _, w, d, angle = profile[r]
        u = w * sin(a)
        wave = sin(3 * a + 0.4 * r) + 0.4 * sin(5 * a - r)
        p.x = bend * x + u * cos(angle) + 0.035 * w * wave
        p.y += d * 0.036 * sin(4 * a + r * 0.44)
        p.z += -bend * u * sin(angle) + w * (0.063 * wave + 0.08 * cos(a))
        return p, (0.62 if r in (3, 7) else 0.91) + 0.07 * wave

    crown = len(head.vertices)
    head.loft(wool, [row[:5] for row in profile], 22, felt)
    tip = head.vertices[crown:]
    fold = 1.4 - head.origin.z / 1000
    stretch = 0.12 / (max(v.z for v in tip) - fold)
    for v in tip:
        if v.z > fold:
            v.z = fold + (v.z - fold) * stretch
    if keeper:
        head.sweep(
            linen,
            [
                (116, 106, 1211, 2, 2),
                (135, 97, 1254, 14, 5),
                (147, 90, 1294, 19, 6),
                (156, 81, 1321, 11, 4),
                (168, 70, 1343, 1, 1),
            ],
            8,
        )
        head.cord(brass, [(113, 115, 1214), (136, 104, 1256), (149, 97, 1294), (161, 82, 1325)], 2)
        head.loft(
            brass,
            [
                (1197, 115, 114, 4, 5),
                (1213, 115, 114, 14, 11),
                (1225, 115, 114, 13, 10),
                (1230, 115, 114, 5, 4),
            ],
            9,
        )


def torso(body, keeper):
    def drape(p, a, r):
        wave = sin(8 * a + 0.5 * r) + 0.6 * cos(5 * a - 0.8 * r)
        p.y += wave * 5
        p.z += (7 if r < 3 else 3) * sin(3 * a + r * 0.4)
        return p, 0.85 + 0.09 * wave

    body.loft(
        wool,
        [
            (465, 0, 0, 172, 119),
            (474, 0, 0, 180, 126),
            (510, 0, 0, 176, 123),
            (622, 0, 0, 146, 104),
            (659, 0, 0, 139, 99),
            (699, 0, 0, 141, 100),
            (717, 0, 0, 151, 110),
            (729, 0, 0, 147, 106),
            (746, 0, 0, 154, 112),
            (841, 0, 0, 160, 113),
            (924, 0, 0, 168, 90),
            (960, 0, 0, 123, 70),
            (978, 0, 0, 86, 68),
        ],
        24,
        drape,
        repeat=220,
    )
    panels = [
        (505, 187, 134, 0.34),
        (519, 188, 135, 0.32),
        (638, 153, 115, 0.16),
        (684, 150, 111, 0.16),
        (748, 166, 123, 0.19),
        (838, 177, 128, 0.26),
        (905, 190, 118, 0.44),
        (948, 181, 99, 0.67),
        (966, 154, 87, 0.83),
        (976, 130, 77, 0.89),
        (981, 93, 60, 0.94),
        (972, 74, 45, 0.97),
    ]
    for s, _ in SIDES:
        rows = []
        for z, w, d, gap in panels:
            row = []
            for i in range(13):
                a = gap + (pi - gap) * i / 12
                row.append(
                    (
                        xyz(s * w * sin(a), d * cos(a), z - 20 * cos(a) ** 6 if z < 530 else z),
                        0.76 if i == 0 else 1,
                    )
                )
            rows.append(row[::s])
        body.surface(hide, rows, False, False)
        edge = [(s * w * sin(a), d * cos(a), z - 20 * cos(a) ** 6 if z < 530 else z) for z, w, d, a in panels]
        body.cord(saddle, edge, 6)
        if not keeper:
            for a, b in pairwise(edge[3:7]):
                for i in range(4):
                    seam = [Vector(a).lerp(Vector(b), (i + t) / 4) for t in (0.18, 0.67)]
                    body.cord(flax, [(x + s * 2, f + 5.5, z) for x, f, z in seam], 1.5, 3)
    if not keeper:
        for z in (754, 820):
            body.sweep(
                saddle, [(-62, 116, z, 6, 3), (-46, 126, z, 12, 5), (42, 126, z, 12, 5), (59, 118, z, 5, 3)]
            )
            buckle(body, 0, 133, z, 18, 12, 3)
    if keeper:
        body.loft(
            canvas,
            [
                (435, 0, 101, 135, 46),
                (445, 0, 103, 145, 51),
                (562, 0, 108, 140, 48),
                (639, 0, 78, 126, 36),
                (691, 0, 76, 119, 35),
                (735, 0, 99, 111, 49),
                (878, 0, 95, 96, 56),
                (887, 0, 95, 92, 55),
            ],
            16,
            drape,
        )
        for s, _ in SIDES:
            body.sweep(
                saddle,
                [
                    (s * 70, 130, 843, 9, 5),
                    (s * 76, 136, 858, 15, 6),
                    (s * 96, 122, 903, 16, 6),
                    (s * 123, 77, 954, 16, 6),
                    (s * 126, 0, 971, 16, 6),
                    (s * 103, -96, 933, 16, 6),
                    (s * 73, -118, 838, 16, 6),
                    (s * 26, -115, 688, 14, 6),
                ],
            )
            body.loft(
                brass, [(850, s * 76, 142, 4, 3), (858, s * 76, 142, 8, 6), (866, s * 76, 142, 4, 3)], 8
            )
            pouch(body, s * 59, 151, 542, 54, 49, canvas)
    body.loft(
        hide,
        [(636, 0, 6, 153, 119), (642, 0, 6, 162, 127), (693, 0, 6, 161, 126), (699, 0, 6, 151, 119)],
        24,
        lambda p, a, r: (p + xyz(0, 12 * sin(2 * a) ** 2 * max(0, cos(a)), 0), 1),
    )
    buckle(body, 0, 139, 667, 42, 27, 6)
    pouch(body, 146, 87, 610, 47, 66, saddle)


def buckle(part, x, f, z, w, h, r):
    part.cord(
        brass,
        [
            (x + u, f, z + v)
            for u, v in (
                (0, -h),
                (w - r, -h),
                (w, -h + r),
                (w, h - r),
                (w - r, h),
                (-w + r, h),
                (-w, h - r),
                (-w, -h + r),
                (-w + r, -h),
                (0, -h),
            )
        ],
        r,
    )
    part.cord(brass, [(x + w, f + r, z), (x - 4, f + r, z)], r * 0.7)


def pouch(part, x, f, z, w, h, mat):
    part.loft(mat, [(z - h, x, f, w - 12, 14), (z - h + 10, x, f, w, 25), (z + h, x, f, w, 23)], 10)
    part.loft(
        hide,
        [(z + 5, x, f + 18, w - 13, 14), (z + 18, x, f + 15, w + 2, 20), (z + h + 4, x, f, w + 3, 28)],
        10,
    )
    part.loft(brass, [(z + 13, x, f + 34, 4, 3), (z + 21, x, f + 34, 9, 6), (z + 29, x, f + 34, 4, 3)], 7)


def limbs(body, s, side, keeper):
    def crease(p, a, r):
        wave = sin(3 * a + 1.6 * r) + 0.4 * sin(5 * a + r)
        p.z += 6 * wave
        p.y += 3 * wave
        return p, 0.9 + 0.07 * wave

    arm = Part(side + "ArmPivot", (s * 185, 0, 904), body)
    arm.loft(
        wool,
        [
            (630, s * 228, 0, 12, 12),
            (638, s * 228, 0, 34, 34),
            (652, s * 228, 0, 50, 51),
            (674, s * 228, 0, 62, 64),
            (687, s * 228, 0, 64.5, 66.5),
            (695, s * 228, 0, 65, 67),
            (703, s * 228, 0, 65, 67),
            (717, s * 227, 0, 63, 67),
            (737, s * 225, 0, 57, 65),
            (761, s * 222, 0, 65, 68),
            (853, s * 206, 0, 68, 76),
            (907, s * 186, 0, 69, 76),
            (936, s * 175, 0, 60, 63),
            (951, s * 162, 0, 51, 51),
            (960, s * 146, 0, 44, 37),
            (965, s * 128, 0, 32, 24),
        ],
        16,
        lambda p, a, r: crease(p, a, r) if 737 <= p.z <= 907 else (p, 0.93),
        repeat=220,
    )
    arm.finish(side + "Sleeve")
    elbow = Part(side + "ElbowPivot", (s * 228, 0, 695), arm)
    cuff = 630 if keeper else 523
    forearm = [
        (479, s * 243, 64, 33, 36),
        (513, s * 243, 53, 39, 42),
        (591, s * 238, 30, 53, 55),
        (637, s * 233, 16, 59, 60),
        (667, s * 230, 6, 64, 65),
        (687, s * 228, 0, 65, 67),
        (695, s * 228, 0, 65, 67),
        (703, s * 228, 0, 64.5, 66.5),
        (723, s * 228, 0, 55, 57),
    ]
    if keeper:
        elbow.loft(skin, forearm[:4], 16, crease)
    elbow.loft(wool, forearm[3:] if keeper else forearm, 16, lambda p, a, r: (p, 0.93), repeat=220)
    f = 21 if keeper else 52
    w = 70 if keeper else 55
    elbow.loft(
        flax,
        [
            (cuff - 24, s * 240, f, w - 10, w - 8),
            (cuff - 18, s * 240, f, w, w + 2),
            (cuff + 6, s * 238, f - 5, w + 2, w + 5),
            (cuff + 12, s * 237, f - 7, w - 2, w),
            (cuff + 23, s * 236, f - 10, w + 4, w + 6),
            (cuff + 34, s * 236, f - 10, w - 4, w - 2),
        ],
        12,
        crease,
    )
    glove = saddle if keeper else skin
    elbow.loft(
        glove,
        [
            (416, s * 246, 78, 26, 40),
            (437, s * 250, 74, 37, 52),
            (468, s * 246, 68, 37, 49),
            (497, s * 242, 58, 30, 37),
            (510, s * 242, 53, 33, 36),
        ],
        10,
    )
    for i in range(4):
        y = 116 - i * 24
        tip = [385, 379, 384, 394][i]
        elbow.sweep(
            glove,
            [
                (s * 257, y, 445, 12, 12),
                (s * 262, y, 420, 14, 13),
                (s * 253, y + 1, tip + 10, 12, 12),
                (s * 233, y + 3, tip, 10, 10),
                (s * 221, y + 4, tip + 8, 5, 6),
            ],
            7,
        )
    elbow.sweep(
        glove,
        [
            (s * 235, 92, 478, 13, 16),
            (s * 226, 112, 459, 19, 21),
            (s * 221, 128, 437, 15, 16),
            (s * 228, 133, 419, 9, 11),
            (s * 236, 132, 415, 4, 6),
        ],
        8,
    )
    Part(side + "HandAttach", (s * 235, 102, 423), elbow)
    elbow.finish(side + "Forearm")
    x = s * 91
    leg = Part(side + "LegPivot", (x, 0, 575), body)
    leg.loft(
        pants,
        [
            (259, x, 3, 49, 53),
            (280, x, 4, 64, 68),
            (310, x, 6, 68, 76),
            (332, x, 3, 65, 72),
            (348, x, 0, 75, 79),
            (367, x, 0, 69, 80),
            (435, x, 0, 78, 91),
            (528, s * 80, 0, 86, 96),
            (603, s * 76, 0, 80, 87),
        ],
        12,
        crease,
    )
    leg.finish(side + "Breeches")
    knee = Part(side + "KneePivot", (x, 5, 306), leg)

    def boot(p, a, r):
        p.x += s * (p.y * -0.085 + 6 * sin(2 * a))
        p.y -= 9 * cos(a) * sin(a) ** 2
        return p, 0.87 + 0.1 * cos(a)

    knee.loft(walnut, [(0, x, -39, 58, 47), (8, x, -39, 64, 50), (23, x, -39, 66, 50)], 10, boot)
    knee.loft(
        dark,
        [
            (0, x, 103, 71, 81),
            (8, x, 97, 77, 94),
            (17, x, 53, 79, 141),
            (32, x, 53, 80, 142),
            (38, x, 53, 75, 139),
        ],
        16,
        boot,
    )
    knee.loft(
        hide,
        [
            (32, x, 52, 75, 138),
            (51, x, 53, 78, 139),
            (76, x, 53, 75, 136),
            (94, x, 46, 68, 113),
            (116, x, 16, 63, 88),
            (141, x, 0, 64, 73),
            (160, x, 0, 60, 68),
            (216, x, 0, 68, 73),
            (257, x, 0, 70, 76),
            (271, x, 0, 57, 61),
        ],
        16,
        boot,
    )
    knee.loft(
        saddle,
        [(224, x, 0, 76, 82), (234, x, 0, 85, 90), (269, x, 0, 85, 90), (277, x, 0, 76, 82)],
        12,
        crease,
    )
    knee.loft(
        brass, [(240, x + s * 58, 65, 4, 4), (250, x + s * 58, 65, 10, 9), (260, x + s * 58, 65, 4, 4)], 8
    )
    for i in range(3):
        for t in (-1, 1):
            z = 124 + i * 32
            knee.cord(
                linen,
                [
                    (x + s * 6 + t * 31, (79, 60, 62)[i], z),
                    (x + s * 6, (83, 74, 77)[i], z + 13 + t * 3),
                    (x + s * 6 - t * 31, (61, 60, 64)[i], z + 25),
                ],
                3,
                4,
            )
    knee.finish(side + "Boot")


def render(path):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=str(path))
    bpy.data.objects["Mouth"].hide_render = True
    for child in bpy.data.objects["Mouth"].children:
        child.hide_render = True
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.samples = 8
    scene.cycles.use_denoising = True
    scene.render.resolution_x = 480
    scene.render.resolution_y = 600
    scene.world = bpy.data.worlds.new("Sky")
    scene.world.color = (0.17, 0.21, 0.26)
    for pos, power, tint in [
        ((-2, -3, 3), 235, (1, 0.78, 0.58)),
        ((2, -2, 2), 100, (0.65, 0.8, 1)),
        ((1, 2, 3), 310, (1, 0.82, 0.6)),
    ]:
        bpy.ops.object.light_add(type="AREA", location=pos)
        light = bpy.context.object
        light.data.energy = power
        light.data.color = tint
        light.data.size = 2
        light.rotation_euler = (Vector((0, 0, 0.85)) - light.location).to_track_quat("-Z", "Y").to_euler()
    bpy.ops.object.camera_add()
    cam = scene.camera = bpy.context.object
    cam.data.type = "ORTHO"
    for label, a, z, scale in [
        ("front", 0, 0.76, 1.64),
        ("quarter", 0.67, 0.76, 1.64),
        ("side", pi / 2, 0.76, 1.64),
        ("portrait", -0.28, 1.13, 0.65),
        ("final", 0.53, 0.76, 1.66),
    ]:
        if label == "final" and path.stem == "player":
            nodes = bpy.data.materials["HoodieMat"].node_tree.nodes
            tint = next(node for node in nodes if node.type == "MIX" and not node.inputs[7].is_linked)
            tint.inputs[7].default_value = (1, 0.62, 0.012, 1)
        cam.location = (4 * sin(a), -4 * cos(a), z + 0.24)
        cam.rotation_euler = (Vector((0, 0, z)) - cam.location).to_track_quat("-Z", "Y").to_euler()
        cam.data.ortho_scale = scale
        scene.render.filepath = f"/tmp/gnome-char-preview/{path.stem}-{label}.png"
        bpy.ops.render.render(write_still=True)


for keeper in (False, True):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    texture = textile()
    leather, metal, wood = workwear()
    wool = material("HoodieMat", "427765" if keeper else "AC3732", texture=knit())
    skin = material("SkinMat", "DE945F" if keeper else "FFB285", texture=complexion())
    hair = material("HairMat", "BEAE99" if keeper else "AF5934", texture=strands())
    hide = material("Hide", "503329" if keeper else "603525", texture=leather)
    saddle = material("Saddle", "A46235", texture=leather)
    canvas = material("Canvas", "B3864F", texture=texture)
    linen = material("Linen", "EDC991", texture=texture)
    flax = material("Flax", "E2B777", texture=texture)
    pants = material("Twill", "414443", texture=texture)
    walnut = material("Walnut", "462B20", texture=wood)
    brass = material("Brass", "FBC066", texture=metal)
    dark = material("Espresso", "25191B", texture=texture)
    mouth = material("MouthMat", "652231")
    ivory = material("Ivory", "FFF1D8", 0.44)
    iris = material("Iris", "6F492B" if keeper else "307168", 0.29)
    glint = material("Glint", "FFFFFF", 0.16)
    body = Part("BodyPivot", (0, 0, 0))
    head = Part("HeadPivot", (0, 0, 971), body)
    face(head, keeper)
    hair_and_cap(head, keeper)
    head.finish("Gnome")
    torso(body, keeper)
    body.finish("Workwear")
    for s, side in SIDES:
        limbs(body, s, side, keeper)
    occlusion()
    path = MODELS / ("janitor.glb" if keeper else "player.glb")
    bpy.ops.export_scene.gltf(
        filepath=str(path),
        export_format="GLB",
        export_yup=True,
        export_apply=True,
        export_normals=True,
        export_tangents=True,
        export_materials="EXPORT",
        export_vertex_color="ACTIVE",
        export_image_format="JPEG",
        export_jpeg_quality=79,
    )
    if "--preview" in sys.argv:
        render(path)
