import sys
from math import cos, pi, sin, sqrt
from pathlib import Path
from runpy import run_path
from types import SimpleNamespace

import bpy
import numpy as np
from mathutils.bvhtree import BVHTree
from mathutils.geometry import tessellate_polygon

f = SimpleNamespace(**run_path(str(Path(__file__).with_name("generate-blender-furniture.py"))))
brass = f.material("Honey brass", "E6B46B", 0.32, 0.76)
walnut = f.material("Black walnut", "754029", 0.38)
heartwood = f.material("Ribbon grain", "A65F38", 0.39)
oak = f.material("Bent oak", "C88B50", 0.42)
moss = f.material("Fern", "7C9939", 0.62)
hide = f.material("Moss leather", "436341", 0.58)
saddle = f.material("Saddle leather", "AC512B", 0.49)
light = f.material("Firefly", "FFB845", 0.3, glow=4)
screen = f.material("MonitorScreenMat", "173C56", 0.29, glow=0.22)
glaze = f.material("Juniper stoneware", "53968A", 0.23)
thread = f.material("Waxed linen", "EDC48A", 0.68)


def rounded(w, d, radius, steps=3, spans=(1, 1)):
    points = []
    for corner, (sx, sy) in enumerate(((1, 1), (-1, 1), (-1, -1), (1, -1))):
        for j in range(steps + 1):
            a = (corner + j / steps) * pi / 2
            points.append((sx * (w - radius) + radius * cos(a), sy * (d - radius) + radius * sin(a)))
        x, y = points[-1]
        count = spans[corner % 2]
        for i in range(1, count):
            t = 1 - 2 * i / count
            points.append((x * t, y) if corner % 2 == 0 else (x, y * t))
    return points


def stitches(path, spacing, width, axis=(0, 0, 1)):
    vertices, faces = [], []
    for a, b in zip(path, path[1:] + path[:1]):
        a, b = f.Vector(a), f.Vector(b)
        delta = b - a
        count = max(1, round(delta.length / spacing))
        normal = delta.cross(f.Vector(axis)).normalized() * width
        for i in range(count):
            start = a + delta * ((i + 0.16) / count)
            end = a + delta * ((i + 0.84) / count)
            k = len(vertices)
            vertices.extend([start + normal, end + normal, end - normal, start - normal])
            faces.append((k, k + 1, k + 2, k + 3))
    f.mesh(thread, vertices, faces)


def surface(kind, materials, size, repeat, strength):
    rng = np.random.default_rng(size)
    y, x = np.indices((size, size)) / size
    tau = 2 * pi

    def noise(n):
        grid = rng.normal(size=(n, n))
        a, b = x * n, y * n
        i, j = a.astype(int), b.astype(int)
        u, v = a - i, b - j
        return sum(
            grid[(j + dy) % n, (i + dx) % n] * abs(1 - dx - u) * abs(1 - dy - v)
            for dx in range(2)
            for dy in range(2)
        )

    fine = noise(size)
    cloud = noise(6)
    if kind == "Walnut":
        warp = y + 0.012 * cloud + 0.014 * np.sin(tau * (x + 2 * y))
        for a, b in [(0.23, 0.31), (0.72, 0.76)]:
            r = np.hypot((x - a) * 0.46, y - b)
            warp += 0.043 * np.exp(-250 * r * r) * np.tanh((y - b) * 34)
        phase = tau * (23 * warp + 0.23 * noise(12))
        pore = (0.5 + 0.5 * np.sin(phase)) ** 5
        height = 0.37 * cloud + 0.24 * np.cos(phase) - pore + 0.15 * fine
        tone = 1.07 + 0.235 * height + 0.092 * np.sin(7 * tau * warp)
    elif kind == "Stoneware":
        height = 0.45 * cloud + 0.25 * noise(16) - 2 * (fine > 1.94)
        tone = 0.95 + 0.33 * height
    else:
        n = 15 if kind == "Hammer" else 23
        grid = rng.uniform(0.1, 0.9, (n, n, 2))
        u, v = x * n, y * n
        i, j = u.astype(int), v.astype(int)
        distances = []
        for a in range(-1, 2):
            for b in range(-1, 2):
                dx, dy = grid[(j + b) % n, (i + a) % n].transpose(2, 0, 1)
                distances.append(np.hypot(i + a + dx - u, j + b + dy - v))
        first, second = np.sort(distances, axis=0)[:2]
        height = first**2 if kind == "Hammer" else np.tanh(5 * (second - first))
        height += 0.08 * fine
        tone = 0.82 + 0.21 * height + 0.09 * cloud + 0.05 * fine

    def image_map(label, rgb, color=False):
        image = bpy.data.images.new(kind + label, size, size, alpha=False)
        if not color:
            image.colorspace_settings.name = "Non-Color"
        rgba = np.ones((size, size, 4), dtype=np.float32)
        rgba[:, :, :3] = np.clip(rgb, 0, 1)
        image.pixels.foreach_set(rgba.ravel())
        image.pack()
        return image

    dy, dx = [strength * (np.roll(height, 1, k) - np.roll(height, -1, k)) for k in (0, 1)]
    normals = np.stack((dx, dy, np.ones_like(x)), axis=2)
    normal = image_map("Normal", 0.5 + 0.5 * normals / np.linalg.norm(normals, axis=2, keepdims=True))
    for mat in materials:
        scales[mat] = repeat
        nodes, links = mat.node_tree.nodes, mat.node_tree.links
        p = nodes["Principled BSDF"].inputs

        def texture(img, nodes=nodes):
            node = nodes.new("ShaderNodeTexImage")
            node.image = img
            return node.outputs[0]

        color = np.array(p["Base Color"].default_value[:3])
        links.new(texture(image_map(mat.name, tone[:, :, None] ** 2 * color, True)), p["Base Color"])
        bump = nodes.new("ShaderNodeNormalMap")
        links.new(texture(normal), bump.inputs[1])
        links.new(bump.outputs[0], p["Normal"])
        packed = np.stack(
            (
                np.ones_like(x),
                p["Roughness"].default_value + 0.1 * (1 - tone) - 0.055 * height,
                np.full_like(x, p["Metallic"].default_value),
            ),
            axis=2,
        )
        channels = nodes.new("ShaderNodeSeparateColor")
        links.new(texture(image_map(mat.name + "ORM", packed)), channels.inputs[0])
        links.new(channels.outputs[1], p["Roughness"])
        links.new(channels.outputs[2], p["Metallic"])


scales = {}
surface("Walnut", (walnut, heartwood, oak), 192, (0.68, 1.35), 0.14)
surface("Hide", (hide, saddle), 128, (4, 4), 0.25)
surface("Hammer", (brass,), 96, (5, 5), 0.24)
surface("Stoneware", (glaze,), 96, (3, 3), 0.08)


def leg(side):
    profile = [
        (0, 1.67, 0.092),
        (0.013, 1.67, 0.102),
        (0.046, 1.666, 0.098),
        (0.067, 1.66, 0.08),
        (0.08, 1.655, 0.083),
        (0.117, 1.638, 0.069),
        (0.23, 1.587, 0.057),
        (0.34, 1.56, 0.071),
        (0.45, 1.575, 0.099),
        (0.527, 1.604, 0.133),
        (0.58, 1.61, 0.12),
        (0.602, 1.61, 0.116),
    ]
    rings = []
    for z, x, r in profile:
        rings.append(
            [
                (
                    x + r * cos(a) * (1 + 0.088 * cos(6 * a)),
                    side * (0.425 + 0.04 * cos(z * 11)) + r * sin(a) * (1 + 0.088 * cos(6 * a)),
                    z,
                )
                for a in f.angles(18)
            ]
        )
    f.loft(brass, rings[:5])
    f.loft(heartwood, rings[4:])
    for i in (0, 3, 15):
        f.pipe(oak, [ring[i] for ring in rings[4:]], 0.005, 4)


def panel(mat, x, y, z, w, h, profile):
    f.loft(
        mat,
        [
            [(x + u, y - depth, z + v) for u, v in rounded(w - inset, h - inset, 0.014, 2)]
            for depth, inset in profile
        ],
    )


def cabinet():
    panel(walnut, -1.426, 0.524, 0.466, 0.331, 0.286, [(0, 0.018), (0.02, 0), (1.034, 0), (1.048, 0.013)])
    for z, h in ((0.675, 0.055), (0.485, 0.121), (0.276, 0.078)):
        panel(
            heartwood, -1.426, -0.524, z, 0.302, h, [(0, 0.009), (0.012, 0), (0.031, 0.006), (0.038, 0.018)]
        )
        panel(walnut, -1.426, -0.562, z, 0.263, h - 0.023, [(0, 0), (0.009, 0.009)])
        for s in f.sides:
            x = -1.426 + s * 0.071
            f.rod(brass, (x, -0.571, z + 0.008), (x, -0.591, z + 0.008), 0.021, 0.014, 10)
        f.pipe(
            brass,
            [
                (-1.426 + 0.071 * cos(a), -0.59 - 0.028 * sin(a), z + 0.008 - 0.039 * sin(a))
                for a in [pi * i / 10 for i in range(11)]
            ],
            0.009,
            6,
        )
    for s in f.sides:
        for t in f.sides:
            pos = (-1.426 + s * 0.232, t * 0.398, 0)
            f.lathe(brass, pos, [(0, 0.071), (0.016, 0.079), (0.044, 0.066)], 10)
            f.lathe(heartwood, pos, [(0.044, 0.066), (0.068, 0.088), (0.108, 0.096)], 10)
    panel(
        heartwood, -1.426, 0.0, 0.144, 0.34, 0.036, [(-0.54, 0.009), (-0.521, 0), (0.521, 0), (0.54, 0.009)]
    )


def lantern(x, y):
    base = (x, y, 0.84)
    f.lathe(
        brass,
        base,
        [(0, 0.118), (0.013, 0.134), (0.028, 0.129), (0.05, 0.092), (0.07, 0.117), (0.082, 0.108)],
        16,
    )
    f.lathe(light, base, [(0.082, 0.085), (0.14, 0.106), (0.215, 0.098), (0.292, 0.075)], 12)
    for t in f.angles(5):
        f.pipe(
            brass,
            [
                (x + r * cos(t), y + r * sin(t), 0.84 + z)
                for z, r in [(0.078, 0.099), (0.142, 0.115), (0.21, 0.109), (0.3, 0.089)]
            ],
            0.009,
            5,
        )
    f.lathe(
        brass,
        base,
        [
            (0.292, 0.108),
            (0.302, 0.131),
            (0.316, 0.122),
            (0.329, 0.083),
            (0.354, 0.055),
            (0.377, 0.052),
            (0.385, 0.032),
        ],
        16,
    )
    f.pipe(
        brass,
        [(x + 0.057 * cos(a), y, 1.262 + 0.057 * sin(a)) for a in [-0.73 + i * 0.46 for i in range(11)]],
        0.008,
        5,
    )
    for a, length in ((-1.26, 0.295), (-0.41, 0.32), (-2.51, 0.22)):

        def frond(t, offset=0, a=a, length=length):
            r = 0.127 + t * length
            return f.Vector(
                (
                    x + r * cos(a) - offset * sin(a),
                    y + r * sin(a) + offset * cos(a),
                    0.848 + 0.053 * sin(pi * t) + 0.014 * t,
                )
            )

        f.pipe(moss, [frond(i / 9) for i in range(10)], 0.003, 4)
        for i in range(12):
            t = 0.078 + i * 0.074
            s = (-1) ** i
            reach = s * (0.075 - 0.046 * t + 0.009 * sin(13 * t))
            mid = frond(t + 0.052, reach * 0.58)
            along = f.Vector((cos(a), sin(a), 0)) * 0.022 * (1 - 0.5 * t)
            f.mesh(
                moss if i % 3 else f.greens[1],
                [
                    frond(t),
                    mid - along,
                    mid + f.Vector((0, 0, 0.017)),
                    mid + along,
                    frond(t + 0.16, reach) + f.Vector((0, 0, 0.009 * sin(i))),
                ],
                [(0, 1, 2)[::s], (0, 2, 3)[::s], (2, 1, 4)[::s], (3, 2, 4)[::s]],
            )


def coffee():
    base = (1.21, -0.245, 0.84)
    f.lathe(
        walnut,
        base,
        [
            (0, 0.161),
            (0.009, 0.186),
            (0.023, 0.18),
            (0.025, 0.168),
            (0.02, 0.163),
            (0.025, 0.157),
            (0.014, 0.147),
        ],
        24,
    )
    f.lathe(glaze, base, [(0.014, 0.116), (0.028, 0.151), (0.034, 0.148), (0.026, 0.121), (0.021, 0.097)], 24)
    f.lathe(
        glaze,
        base,
        [
            (0.021, 0.075),
            (0.027, 0.093),
            (0.085, 0.111),
            (0.173, 0.105),
            (0.192, 0.113),
            (0.199, 0.106),
            (0.19, 0.095),
            (0.173, 0.094),
        ],
        20,
    )
    coffee_shader = f.coffee.node_tree.nodes["Principled BSDF"].inputs
    coffee_shader["Roughness"].default_value = 0.29
    coffee_shader["Specular IOR Level"].default_value = 0.14
    f.lathe(f.coffee, base, [(0.173, 0.094), (0.179, 0.094), (0.176, 0.088)], 20).data.polygons[
        -1
    ].use_smooth = False
    f.pipe(
        glaze,
        [
            (1.21 + x, -0.245, 0.84 + z)
            for x, z in [
                (0.105, 0.156),
                (0.154, 0.165),
                (0.182, 0.14),
                (0.177, 0.097),
                (0.149, 0.069),
                (0.106, 0.062),
            ]
        ],
        0.016,
        7,
    )


def mouse():
    def outline(z, inset):
        return [
            (0.601 + x * (1 - 0.12 * cos(25 * y)), -0.316 + y, 0.855 + z)
            for x, y in rounded(0.09 - inset, 0.143 - inset, 0.057, 3)
        ]

    f.loft(walnut, [outline(0, 0.01), outline(0.014, 0), outline(0.03, 0.004)])
    f.loft(brass, [outline(0.03, 0.004), outline(0.035, 0.006)])
    f.loft(
        heartwood,
        [
            [
                (0.601 + u * w, -0.316 + v, 0.89 + (h - 0.035) * (1 - u**4))
                for u in (-1, -0.81, -0.43, 0, 0.43, 0.81, 1)
            ]
            for v, w, h in [
                (-0.137, 0.029, 0.035),
                (-0.12, 0.071, 0.056),
                (-0.084, 0.089, 0.078),
                (-0.044, 0.079, 0.086),
                (-0.009, 0.074, 0.078),
                (-0.006, 0.074, 0.035),
            ]
        ],
        closed=False,
        caps=False,
    )
    for s in f.sides:
        rows = []
        for v, w, h in [
            (-0.003, 0.073, 0.035),
            (0, 0.073, 0.077),
            (0.046, 0.079, 0.069),
            (0.094, 0.09, 0.059),
            (0.126, 0.066, 0.052),
            (0.136, 0.04, 0.035),
        ]:
            gap = 0.015 if 0 <= v <= 0.094 else 0.004
            rows.append(
                [
                    (0.601 + s * (gap + (w - gap) * u), -0.316 + v, 0.89 + (h - 0.035) * p)
                    for u, p in [(0, 0), (0.05, 0.94), (0.53, 1), (0.89, 0.76), (1, 0)]
                ]
            )
        f.loft(oak, rows[::s], closed=False, caps=False)
    f.rod(brass, (0.59, -0.267, 0.918), (0.612, -0.267, 0.918), 0.026, n=16)


def filigree(sign, side):
    path = [(1.46, 0.597), (1.63, 0.597), (1.74, 0.578), (1.807, 0.528)]
    path += [(1.752 + 0.060 * cos(a), 0.459 + 0.056 * sin(a)) for a in [-0.48 * i for i in range(11)]]
    centers = [f.Vector((sign * x, side * y, 0.84)) for x, y in path]
    rows = []
    for i, point in enumerate(centers):
        tangent = centers[min(i + 1, len(path) - 1)] - centers[max(0, i - 1)]
        normal = f.Vector((-tangent.y, tangent.x, 0)).normalized()
        rows.append(
            [
                point + normal * w + f.Vector((0, 0, h if 0 < i < len(path) - 1 else 0))
                for w, h in [(-0.011, 0), (-0.007, -0.004), (0, 0.001), (0.007, -0.004), (0.011, 0)]
            ]
        )
    f.loft(brass, rows[::-1], closed=False, caps=False)
    return perimeter(rows)


def desk():
    for i in range(4):
        material = heartwood if i % 2 else walnut
        rings = [
            [(x, y + 0.325 * (i - 1.5), z) for x, y in rounded(1.9 - d, 0.1625 - d, 0.043, 3)]
            for z, d in [(0.752, 0.022), (0.772, 0), (0.829, 0), (0.84, 0.007)]
        ]
        f.loft(material, rings, caps=False)
        f.mesh(material, rings[0], [tuple(reversed(range(len(rings[0]))))])
        contours = [list(map(f.Vector, rings[-1]))]
        if i in (0, 3):
            contours.extend(filigree(sign, 1 if i else -1) for sign in f.sides)
        flat = [[point.xy for point in contour] for contour in contours]
        triangles = [face[::-1] for face in tessellate_polygon(flat)]
        top = f.mesh(material, [(x, y, 0.84) for contour in flat for x, y in contour], triangles)
        assert all(face.normal.z > 0.99 for face in top.data.polygons)
        area = sum(face.area for face in top.data.polygons)
        assert 1.13 < area < 1.16 if len(contours) > 1 else 1.17 < area < 1.18, area
    cabinet()
    for side in f.sides:
        leg(side)
        panel(
            walnut,
            0.325,
            side * 0.457,
            0.677,
            1.42,
            0.075,
            [(-0.064, 0.012), (-0.052, 0), (0.052, 0), (0.064, 0.012)],
        )
        panel(heartwood, 0.325, side * 0.521, 0.681, 1.36, 0.043, [(0, 0), (-side * 0.012, 0.008)][::-side])
        f.pipe(
            brass,
            [(x, side * 0.534, 0.678 + 0.017 * cos(5 * x)) for x in np.linspace(-1.01, 1.62, 21)],
            0.005,
            5,
        )
        for sign in f.sides:
            f.mesh(
                brass,
                [
                    (sign * x, side * y, z)
                    for x, y, z in [
                        (1.59, 0.595, 0.84),
                        (1.52, 0.535, 0.84),
                        (1.45, 0.521, 0.84),
                        (1.512, 0.568, 0.84),
                        (1.523, 0.553, 0.853),
                    ]
                ],
                [(i, (i + 1) % 4, 4)[:: sign * side] for i in range(4)],
            )
    panel(walnut, 1.619, 0, 0.684, 0.091, 0.068, [(-0.393, 0.014), (-0.37, 0), (0.37, 0), (0.393, 0.014)])
    lantern(-1.547, 0.074)
    coffee()
    f.loft(
        hide,
        [
            [(x, y - 0.323, z) for x, y in rounded(0.862 - inset, 0.264 - inset, 0.06)]
            for z, inset in [(0.84, 0), (0.851, 0), (0.855, 0.006)]
        ],
    )
    stitches([(x, y - 0.323, 0.8554) for x, y in rounded(0.838, 0.241, 0.045)], 0.039, 0.0026)
    f.loft(
        walnut,
        [
            [(x - 0.139, y - 0.308, z + tilt * y) for x, y in rounded(0.524 - inset, 0.164 - inset, 0.029)]
            for z, inset, tilt in [(0.855, 0, 0), (0.887, 0, 0.034), (0.895, 0.012, 0.034)]
        ],
    )
    for row in range(4):
        for col in range(14):
            if row == 0 and 4 < col < 10:
                continue
            space = row == 0 and col == 4
            mat = brass if space or col == 13 else oak if col else saddle
            x = -0.607 + 0.072 * (col + (2.5 if space else 0))
            y = -0.416 + 0.072 * row
            w = 0.212 if space else 0.032
            cap = f.loft(
                mat,
                [
                    [
                        (
                            x + i * (w - d),
                            y + j * (0.031 - d),
                            0.895 + 0.034 * (y + j * (0.031 - d) + 0.308) + h,
                        )
                        for i, j in [(1, 1), (-1, 1), (-1, -1), (1, -1)]
                    ]
                    for d, h in [(0, 0), (0.004, 0.023), (0.009, 0.028)]
                ],
            )
            cap.data.polygons[-1].use_smooth = False
    mouse()
    for s in f.sides:
        for t in f.sides:
            f.loft(
                brass,
                [
                    [
                        (s * x, -0.323 + t * y, z)
                        for x, y in [(0.754, 0.255), (0.844, 0.165), (0.851, 0.218), (0.816, 0.255)]
                    ][:: s * t]
                    for z in (0.855, 0.86)
                ],
            )


def monitor():
    f.lathe(brass, (0, 0, 0), [(0, 0.224), (0.01, 0.243), (0.023, 0.233), (0.032, 0.163)], 28).scale.y = 0.68
    f.lathe(walnut, (0, 0, 0.032), [(0, 0.163), (0.009, 0.15), (0.014, 0.11)], 24).scale.y = 0.68
    f.loft(
        brass,
        [
            [(w * cos(t), y + d * sin(t), z) for t in f.angles(14)]
            for z, y, w, d in [
                (0.046, 0.025, 0.092, 0.049),
                (0.082, 0.069, 0.069, 0.039),
                (0.16, 0.113, 0.044, 0.03),
                (0.253, 0.133, 0.036, 0.03),
                (0.326, 0.127, 0.042, 0.034),
                (0.395, 0.087, 0.064, 0.043),
                (0.434, 0.071, 0.071, 0.044),
            ]
        ],
    )
    for y, depth, r, material in [
        (0.017, 0.024, 0.094, brass),
        (0.041, 0.084, 0.085, heartwood),
        (0.125, 0.022, 0.069, brass),
    ]:
        hub = f.lathe(
            material, (0, y, 0.419), [(0, r * 0.91), (0.004, r), (depth - 0.004, r), (depth, r * 0.91)], 24
        )
        hub.rotation_euler.x = -pi / 2
    for z, r in [(0.056, 0.097), (0.235, 0.051), (0.31, 0.052)]:
        y = 0.034 if z < 0.1 else 0.131
        f.lathe(
            heartwood, (0, y, z), [(0, r), (0.008, r * 1.08), (0.022, r), (0.028, r * 0.93)], 16
        ).scale.y = 0.60

    def rim(inset, depth, curve=0):
        return [
            (x, depth - curve * (x / 0.65) ** 2, 0.419 + z)
            for x, z in rounded(0.65 - inset, 0.341 - inset, max(0.002, 0.036 - inset), 4, (12, 1))
        ]

    f.loft(
        walnut,
        [
            rim(0.024, 0.017, 0.032),
            rim(0.007, 0.009, 0.031),
            rim(0, -0.005, 0.028),
            rim(0, -0.051),
            rim(0.006, -0.06),
        ],
        caps=False,
    )
    f.loft(brass, [rim(0.006, -0.06), rim(0.011, -0.063), rim(0.016, -0.061), rim(0.021, -0.054)], caps=False)
    back = rim(0.024, 0.017, 0.032)
    half = len(back) // 2
    f.mesh(walnut, back, [(i, i + 1, -2 - i + 2 * half, -1 - i + 2 * half)[::-1] for i in range(half - 1)])

    def inlay(x, z, relief=0.002):
        return (x, 0.017 + relief - 0.032 * (x / 0.65) ** 2, z)

    for sign in f.sides:
        for i in range(13):
            x = sign * (0.154 + i * 0.032)
            z = 0.215 + 0.012 * cos(i * 0.49)
            grille = [
                inlay(x + u, z + v, 0.001)
                for u, v in rounded(0.009, 0.036 + 0.014 * sin(i * pi / 12), 0.008, 2)
            ]
            f.mesh(f.rubber, grille, [tuple(range(len(grille)))[::-1]])
            lip = [(x + (a - x) * 1.28, b + 0.002, z + (c - z) * 1.06) for a, b, c in grille]
            f.loft(heartwood, [grille, lip], caps=False)

        def stem(t):
            return 0.085 + 0.43 * t, 0.419 + 0.122 * sin(2.84 * t) - 0.038 * t

        f.pipe(brass, [inlay(sign * x, z) for j in range(21) for x, z in [stem(j / 20)]], 0.006, 6)
        for i in range(7):
            x, z = stem(0.145 + i * 0.121)
            length = 0.082 + 0.03 * sin(i * 0.88)
            side = (-1) ** i
            blade = []
            for j in range(7):
                t = j / 6
                w = 0.023 * sin(t * pi)
                u = x + length * (t + 0.25 * t * t)
                v = z + side * length * (1.14 * t - 0.42 * t * t) + 0.014 * sin(t * pi)
                blade.extend(
                    [
                        inlay(sign * (u - w), v + side * w),
                        inlay(sign * u, v, 0.003 + w * 0.39),
                        inlay(sign * (u + w), v - side * w),
                    ]
                )
            f.mesh(brass, blade, [(j, j + 1, j + 4, j + 3)[:: side * sign] for j in range(18) if j % 3 != 2])
        f.pipe(
            brass,
            [
                inlay(sign * (0.515 + 0.048 * sin(t)), 0.417 - 0.045 * (1 - cos(t)))
                for t in [i * 0.34 for i in range(14)]
            ],
            0.005,
            5,
        )
    verts = [(x, -0.054, z) for x in (-0.63, 0.63) for z in (0.098, 0.74)]
    obj = f.mesh(screen, verts, [(0, 2, 3, 1)])
    uv = obj.data.uv_layers.new()
    for loop in obj.data.loops:
        uv.data[loop.index].uv = (loop.vertex_index // 2, 1 - loop.vertex_index % 2)


def perimeter(rows):
    return rows[0][:-1] + [r[-1] for r in rows[:-1]] + rows[-1][:0:-1] + [r[0] for r in rows[:0:-1]]


def chair():
    for t in f.angles(5):
        x, y = 0.334 * sin(t), 0.317 * cos(t) - 0.03
        axis = f.Vector((cos(t), -sin(t), 0))
        hub = f.Vector((x, y, 0.036))
        for side in f.sides:
            start = hub + axis * side * 0.006
            wheel = f.lathe(f.rubber, start, [(0, 0.03), (0.004, 0.036), (0.02, 0.036), (0.024, 0.03)], 12)
            wheel.rotation_euler = (axis * side).to_track_quat("Z", "Y").to_euler()
            f.rod(brass, start + axis * side * 0.024, start + axis * side * 0.029, 0.022, 0.016, 12)
        f.rod(brass, hub, (x, y, 0.089), 0.012, 0.021, 10)
        rings = []
        for u, w, h in [
            (0.13, 0.039, 0.025),
            (0.38, 0.035, 0.021),
            (0.68, 0.026, 0.016),
            (0.93, 0.025, 0.014),
            (1.06, 0.02, 0.012),
        ]:
            center = f.Vector((x * u, (y + 0.03) * u - 0.03, 0.165 - 0.07 * u * u))
            rings.append([center + axis * (w * cos(a)) + f.Vector((0, 0, h * sin(a))) for a in f.angles(10)])
        f.loft(heartwood, rings[::-1])
        f.pipe(brass, [r[2] for r in rings], 0.004, 5)
    f.lathe(
        brass,
        (0, -0.03, 0),
        [
            (0.095, 0.043),
            (0.113, 0.066),
            (0.135, 0.076),
            (0.181, 0.076),
            (0.193, 0.058),
            (0.205, 0.064),
            (0.215, 0.06),
            (0.22, 0.047),
        ],
        20,
    )
    f.lathe(walnut, (0, -0.03, 0), [(0.22, 0.047), (0.239, 0.054), (0.274, 0.043), (0.286, 0.048)], 18)
    f.lathe(
        brass,
        (0, -0.03, 0),
        [(0.286, 0.048), (0.297, 0.054), (0.309, 0.035), (0.347, 0.035), (0.368, 0.067), (0.382, 0.14)],
        20,
    )

    def seat_ring(w, d, z):
        return [
            (x, y - 0.068, z if z == 0.382 else z + 0.016 * (x / 0.29) ** 2)
            for x, y in rounded(w, d, 0.107, 5)
        ]

    f.loft(
        oak, [seat_ring(0.227, 0.201, 0.382), seat_ring(0.287, 0.251, 0.399), seat_ring(0.296, 0.259, 0.419)]
    )
    rows = []
    for j in range(17):
        v = (j - 8) / 8
        row = []
        for i in range(17):
            u = (i - 8) / 8
            x = 0.275 * u * (1 - 0.116 * v**6)
            y = 0.244 * v * (1 - 0.127 * u**6) - 0.068
            d = (abs(u) - 0.5) ** 2 + (abs(v) - 0.5) ** 2
            z = 0.47 + 0.016 * (x / 0.29) ** 2 - 0.013 * (u**8 + v**8) - 0.023 * np.exp(-42 * d)
            if d == 0:
                f.rod(brass, (x, y, z), (x, y, z + 0.008), 0.013, 0.009, 10)
            row.append((x, y, z))
        rows.append(row)
    f.loft(hide, rows, closed=False, caps=False)
    edge = perimeter(rows)
    f.loft(
        hide,
        [
            [
                (x * 1.07, (y + 0.068) * 1.05 - 0.068, 0.419 + 0.016 * (x * 1.07 / 0.29) ** 2)
                for x, y, z in edge
            ],
            edge,
        ],
        caps=False,
    )
    f.pipe(saddle, edge, 0.004, 6, True)
    stitches([(x * 0.964, (y + 0.068) * 0.96 - 0.068, z + 0.005) for x, y, z in edge], 0.026, 0.0017)
    for side in f.sides:
        rings = [
            [(side * x + w * cos(t), y + d * sin(t), z) for t in f.angles(14)]
            for x, y, z, w, d in [
                (0.208, 0.037, 0.382, 0.018, 0.048),
                (0.252, 0.04, 0.371, 0.032, 0.045),
                (0.301, 0.044, 0.405, 0.029, 0.045),
                (0.329, 0.05, 0.444, 0.024, 0.037),
                (0.337, 0.047, 0.515, 0.018, 0.024),
                (0.33, 0.032, 0.577, 0.019, 0.027),
                (0.323, 0.014, 0.61, 0.025, 0.049),
                (0.323, -0.012, 0.634, 0.036, 0.109),
            ]
        ]
        f.loft(brass, rings)

        def arm(w, d, z, side=side):
            return [
                (side * 0.323 + x, -0.023 + y, z - 0.016 * (y / 0.164) ** 2)
                for x, y in rounded(w, d, 0.027, 4)
            ]

        f.loft(heartwood, [arm(0.037, 0.137, 0.634), arm(0.042, 0.165, 0.652), arm(0.042, 0.164, 0.674)])
        f.loft(saddle, [arm(0.042, 0.164, 0.674), arm(0.041, 0.161, 0.689), arm(0.032, 0.15, 0.699)])
        f.pipe(thread, arm(0.041, 0.161, 0.689), 0.002, 4, True)

    def back(x, z):
        return 0.225 + 0.075 * ((z - 0.653) / 0.53) ** 2 - 0.86 * x * x

    def outline(inset):
        return [
            (x * (0.9 + 0.105 * sin(8 * h + 0.23)), 0.814 + h)
            for x, h in rounded(0.289 - inset, 0.362 - inset, 0.114 - inset, 3, (5, 4))
        ]

    def shell(inset, depth):
        return [(x, back(x, z) + depth, z) for x, z in outline(inset)]

    f.loft(
        oak,
        [shell(0.026, 0.031), shell(0.009, 0.028), shell(0, 0.01), shell(0.002, -0.009), shell(0.014, -0.02)],
        caps=False,
    )
    for side in f.sides:
        for i in range(4):
            leaf = []
            for j in range(9):
                t = j / 8
                x = side * (0.024 + (0.126 + 0.032 * sin(2 * i)) * t)
                z = 0.562 + i * 0.13 + 0.118 * sin(t * 1.34) + 0.037 * t
                w = 0.023 * sin(pi * t) ** 0.8
                leaf.append(
                    [
                        (x, back(x, z + h) + 0.032 + relief, z + h)
                        for h, relief in [(-w, 0), (0, w * 0.51), (w, 0)]
                    ]
                )
            f.loft(heartwood, leaf[::side], closed=False, caps=False)
            f.pipe(brass, [r[1] for r in leaf], 0.003, 4)
    spine = [(0, 0.072, 0.373), (0, 0.174, 0.365), (0, 0.233, 0.377), (0, 0.266, 0.416)]
    spine.extend((0, back(0, z) + 0.032, z) for z in [0.49, 0.59, 0.69, 0.79, 0.89, 0.99, 1.09, 1.144])
    f.loft(
        walnut,
        [
            [(w * cos(a), y + 0.019 * sin(a), z) for a in f.angles(12)]
            for (_, y, z), w in zip(
                spine, [0.048, 0.043, 0.039, 0.037, 0.048, 0.042, 0.034, 0.029, 0.028, 0.034, 0.045, 0.02]
            )
        ],
    )
    f.pipe(brass, [(0, y + 0.019, z) for _, y, z in spine[3:]], 0.004, 5)
    rows = []
    for j in range(21):
        v = (j - 10) / 10
        row = []
        for i in range(13):
            u = (i - 6) / 6
            z = 0.814 + 0.327 * v * (1 - 0.132 * u**6)
            x = 0.255 * u * (0.9 + 0.105 * sin(8 * (z - 0.814) + 0.23)) * (1 - 0.14 * v**6)
            puff = 0.017 * (sin(i * pi / 4) * sin(j * pi / 4)) ** 2
            edge = (1 - u**6) * (1 - v**8)
            depth = 0.047 + (0.023 + puff) * edge
            if i in (4, 8) and j in (4, 8, 12, 16):
                depth -= 0.018
                f.rod(brass, (x, back(x, z) - depth, z), (x, back(x, z) - depth - 0.007, z), 0.011, 0.008, 7)
            row.append((x, back(x, z) - depth, z))
        rows.append(row)
    f.loft(hide, rows, closed=False, caps=False)
    border = perimeter(rows)
    f.loft(hide, [[(x, back(x, z) - 0.018, z) for x, y, z in border], border], caps=False)
    f.pipe(saddle, border, 0.005, 6, True)
    stitches(
        [(x * 0.968, y - 0.008, 0.814 + (z - 0.814) * 0.976) for x, y, z in border], 0.023, 0.0016, (0, -1, 0)
    )
    for depth, inset in [(0.031, 0.026), (-0.02, 0.014)]:
        path = shell(inset, depth)
        rings = [
            [
                (x * s, back(x * s, 0.814 + (z - 0.814) * s) + depth, 0.814 + (z - 0.814) * s)
                for x, y, z in path
            ]
            for s in (1, 0.6, 0.18)
        ]
        f.loft(oak, rings if depth < 0 else rings[::-1], caps=False)
        f.mesh(oak, rings[-1], [tuple(range(len(path)))[:: 1 if depth < 0 else -1]])


def finish(body):
    mesh = body.data
    tree = BVHTree.FromPolygons([v.co for v in mesh.vertices], [p.vertices[:] for p in mesh.polygons])
    uv = mesh.uv_layers.new()
    for polygon in mesh.polygons:
        material = mesh.materials[polygon.material_index]
        if material not in scales:
            continue
        a, b = scales[material]
        axis = max(range(3), key=lambda i: abs(polygon.normal[i]))
        for index in polygon.loop_indices:
            x, y, z = mesh.vertices[mesh.loops[index].vertex_index].co
            u, v = ((z, y), (x, z), (x, y))[axis]
            uv.data[index].uv = (a * u, b * v)
    colors = mesh.color_attributes.new(name="Patina", type="BYTE_COLOR", domain="POINT")
    materials = {i: mesh.materials[p.material_index] for p in mesh.polygons for i in p.vertices}
    samples = [(sqrt((j + 0.5) / 16), j * 2.39996) for j in range(16)]
    for v in mesh.vertices:
        normal = v.normal
        axis = normal.orthogonal().normalized()
        cross = normal.cross(axis)
        shade = 0
        for radius, angle in samples:
            ray = normal * sqrt(1 - radius**2) + radius * (axis * cos(angle) + cross * sin(angle))
            distance = tree.ray_cast(v.co + normal * 0.0005, ray, 0.145)[3]
            if distance is not None:
                shade += (1 - distance / 0.145) / len(samples)
        tint = 1 - 0.72 * shade
        if materials[v.index] in (walnut, heartwood, oak):
            x, y, z = v.co
            tint *= (
                0.9 + 0.065 * sin(85 * y + 42 * z + 2 * sin(5 * x)) + 0.035 * cos(182 * y + 11 * x + 68 * z)
            )
        colors.data[v.index].color = (tint, tint**1.12, tint**1.28, 1)


def export(name, build):
    f.parts.clear()
    build()
    displays = [o for o in f.parts if f.is_separate_mat(o)]
    body = f.join_objects([o for o in f.parts if o not in displays], name)
    finish(body)
    objects = [body]
    if displays:
        objects.append(f.join_objects(displays, "MonitorScreen"))
    bpy.context.view_layer.update()
    low, high = f.bounds(objects)
    assert abs(low.z) < 1e-6
    triangles = sum(len(o.data.loop_triangles) for o in objects)
    for obj in objects:
        obj.select_set(True)
    path = f.root / (name + ".glb")
    bpy.ops.export_scene.gltf(
        filepath=str(path),
        use_selection=True,
        export_format="GLB",
        export_yup=True,
        export_apply=True,
        export_normals=True,
        export_materials="EXPORT",
        export_vertex_color="ACTIVE",
        export_image_format="JPEG",
        export_jpeg_quality=85,
    )
    assert path.stat().st_size <= 550000, (name, path.stat().st_size)
    print(name, low, high, triangles, path.stat().st_size)
    bpy.ops.object.delete()


export("desk", desk)
export("monitor", monitor)
export("ergo-chair", chair)


def preview(main):
    scene = f.scene
    bpy.ops.object.select_all(action="SELECT")
    bpy.ops.object.delete()

    def place(name, x, y, z, scale, rotation=0):
        bpy.ops.import_scene.gltf(filepath=str(f.root / (name + ".glb")))
        for obj in bpy.context.selected_objects:
            obj.location = (x, y, z)
            obj.scale = scale
            obj.rotation_mode = "XYZ"
            obj.rotation_euler.z = rotation

    place("desk", 0, 0, 0, (4.3 / 3.8 if main else 2.75 / 3.8, 0.96 if main else 0.8, 1))
    for x in (-0.74, 0.74) if main else (0,):
        place("monitor", x, 0.24, 0.84, ((0.96 if main else 0.84),) * 3, -0.16 * x / 0.74)
    place("ergo-chair", 0, -1.3 if main else -1.1, 0, ((0.95 if main else 0.82),) * 3, pi)
    bpy.ops.mesh.primitive_plane_add(size=200)
    bpy.context.object.data.materials.append(f.material("Backdrop", "494339"))
    scene.world = bpy.data.worlds.new("Sky")
    scene.world.color = (0.33, 0.39, 0.51)
    target = f.Vector((0, -0.32, 0.72))
    for location, energy, color in [
        ((-3, -3, 5), 510, (1, 0.78, 0.55)),
        ((2, 2, 4), 620, (1, 0.89, 0.67)),
        ((3, -3, 3), 245, (0.52, 0.71, 1)),
    ]:
        bpy.ops.object.light_add(type="AREA", location=location)
        lamp = bpy.context.object
        lamp.data.energy = energy
        lamp.data.color = color
        lamp.data.size = 3
        lamp.rotation_euler = (target - lamp.location).to_track_quat("-Z", "Y").to_euler()
    bpy.ops.object.camera_add()
    camera = scene.camera = bpy.context.object
    camera.data.type = "ORTHO"
    scene.render.engine = "CYCLES"
    scene.cycles.samples = 4
    scene.cycles.use_denoising = True
    scene.render.resolution_x = 1120
    scene.render.resolution_y = 735

    def render(name, eye, focus, width):
        camera.location = eye
        camera.rotation_euler = (f.Vector(focus) - camera.location).to_track_quat("-Z", "Y").to_euler()
        camera.data.ortho_scale = width
        scene.render.filepath = "/tmp/gnome-workstation-preview/" + name + ".png"
        bpy.ops.render.render(write_still=True)

    if main:
        render("main", (-3.3, -5, 3.8), target, 4.95)
        render("detail-desk-props", (0.35, -4, 5), (-0.11, -0.1, 0.95), 4.15)
        render("detail-desk-joints", (-4, -5, 1.45), (-1.55, -0.24, 0.42), 1.85)
        render("detail-leg", (4, -5, 1.32), (1.72, -0.25, 0.42), 1.58)
        for obj in scene.objects:
            if obj.type == "MESH" and obj.location.y > -0.9 and obj.name != "Plane":
                obj.hide_render = True
        render("detail-chair", (2.3, 1.4, 1.96), (0, -1.3, 0.57), 2.02)
    else:
        render("compact", (-3.3, 4, 2.6), target, 3.65)


if "--preview" in sys.argv:
    preview(True)
    preview(False)
