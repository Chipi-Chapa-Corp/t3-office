import itertools
import json
import runpy
import struct
import sys
import zlib
from functools import cache
from math import cos, pi, sin, tau
from pathlib import Path
from random import Random
from tempfile import TemporaryDirectory
from types import SimpleNamespace

import bmesh
import bpy
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree

base = SimpleNamespace(
    **runpy.run_path(str(Path(__file__).with_name("generate-blender-exterior.py")))
)
models = Path(base.OUT_DIR).parent
palette = {
    "Bark": 0x69402D,
    "Heartwood": 0x965136,
    "Crevice": 0x412624,
    "Oak": 0xB96938,
    "Birch": 0xE2A65D,
    "Honey": 0xD3914D,
    "Brass": 0xEDB95C,
    "Iron": 0x283538,
    "Rubber": 0x252731,
    "Granite": 0x687276,
    "Slate": 0x424F55,
    "Lichen": 0x8B9785,
    "Moss": 0x638439,
    "Lime": 0xA6C857,
    "Shade": 0x16483D,
    "Fern": 0x287655,
    "Leaf": 0x549A48,
    "Berry": 0xC53D48,
    "Cream": 0xFFE6AC,
    "Cap": 0xE63821,
    "Petal": 0xFFF9E5,
    "Bronze": 0x89502B,
    "CarPaintMat": 0x9E3D28,
    "Glass": 0x28505A,
    "Water": 0x41C6DB,
    "LanternGlass": 0xFFA936,
    "LanternBulb": 0xFFF4BB,
    "PergolaBulb": 0xFFB94D,
}
names = list(palette)
families = {
    "Bark": "Bark Crevice",
    "Timber": "Honey Oak Birch Heartwood",
    "Stone": "Granite Slate Lichen",
    "Velvet": "Moss Shade Leaf Fern Lime Petal",
    "Metal": "Brass Bronze Iron",
    "Rubber": "Rubber",
    "Cap": "Cap",
    "Gills": "Cream",
    "Enamel": "CarPaintMat Berry Water Glass LanternGlass LanternBulb PergolaBulb",
}
surface = {name: key for key, group in families.items() for name in group.split()}


def png(indices, colors):
    def chunk(tag, data):
        return (
            struct.pack(">I", len(data))
            + tag
            + data
            + struct.pack(">I", zlib.crc32(tag + data))
        )

    assert indices.min() < indices.max()
    height, width = indices.shape
    scanlines = np.pad(indices.astype("u1"), ((0, 0), (1, 0)))
    return (
        b"\x89PNG\r\n\x1a\n"
        + chunk(b"IHDR", struct.pack(">2I5B", width, height, 8, 3, 0, 0, 0))
        + chunk(b"PLTE", np.clip(colors, 0, 255).astype("u1").tobytes())
        + chunk(b"IDAT", zlib.compress(scanlines.tobytes(), 9))
        + chunk(b"IEND", b"")
    )


@cache
def maps(kind):
    random = np.random.default_rng(814)
    size = 256
    v, u = np.indices((size, size)) / size

    def noise(nx, ny):
        grid = random.uniform(-1, 1, (ny, nx))
        x, y = u * nx, v * ny
        i, j = x.astype(int), y.astype(int)
        a, b = x - i, y - j
        a, b = a * a * (3 - 2 * a), b * b * (3 - 2 * b)

        def row(k):
            return grid[k, i] * (1 - a) + grid[k, (i + 1) % nx] * a

        return row(j) * (1 - b) + row((j + 1) % ny) * b

    cloudy = noise(6, 6)
    grain = noise(43, 41)
    detail = noise(96, 95)
    relief = 0.3
    rough = 180
    if kind == "Bark":
        flow = 11 * u + noise(6, 3) * 0.63 + noise(16, 5) * 0.19 + noise(41, 12) * 0.1
        groove = (0.5 + 0.5 * np.cos(tau * flow)) ** 5
        field = 0.24 - groove + 0.34 * noise(53, 8) + 0.18 * detail + 0.22 * cloudy
        relief = 0.65
    elif kind == "Timber":
        wave = v * 19 + 0.5 * noise(3, 8) + noise(6, 18) * 0.14
        streak = np.maximum(0, noise(33, 3) - 0.58) * np.maximum(0, noise(8, 12))
        field = (
            0.18 * np.sin(tau * wave)
            + 0.34 * noise(7, 95)
            + 0.21 * cloudy
            - 1.6 * streak
        )
        field -= 0.66 * (np.abs(np.sin(4 * pi * v)) < 0.04)
        rough = 145
    elif kind == "Stone":
        field = 0.44 * cloudy + 0.34 * grain + 0.38 * detail
        field += 0.44 * (grain + detail * 0.68 > 0.84) - 0.37 * (
            abs(cloudy + grain * 0.13) < 0.035
        )
        relief = 0.46
    elif kind == "Canopy":
        field = cloudy * 0.3 - 0.8
        for i in range(218):
            x, y = random.random(2)
            a = random.uniform(-1.18, 1.18)
            dx, dy = (u - x + 0.5) % 1 - 0.5, (v - y + 0.5) % 1 - 0.5
            w = (dx * cos(a) + dy * sin(a)) * random.uniform(18, 30)
            h = (dy * cos(a) - dx * sin(a)) * random.uniform(9, 17)
            shape = w * w + abs(h) ** 1.35
            blade = random.uniform(-0.15, 0.42) - 0.34 * w - 0.48 * h + 0.12 * grain
            blade += 0.32 * (abs(w) < 0.065) - 0.37 * (shape > 0.83)
            field = np.where(shape < 1, blade, field)
        relief, rough = 0.34, 196
    elif kind == "Velvet":
        field = 0.38 * cloudy + 0.46 * detail + 0.3 * grain
        for i in range(165):
            x, y = random.random(2)
            a = random.uniform(-1.3, 1.3)
            dx, dy = (u - x + 0.5) % 1 - 0.5, (v - y + 0.5) % 1 - 0.5
            w = (dx * cos(a) + dy * sin(a)) * 36
            l = (dy * cos(a) - dx * sin(a)) * 22
            field = np.where(
                w * w + abs(l) ** 1.4 < 1,
                0.4 - abs(w) * 0.65 + l * 0.32 + detail * 0.26,
                field,
            )
        rough = 208
    elif kind == "Cap":
        field = 0.12 * grain + 0.28 * cloudy + 0.12 * detail
        for i in range(32):
            a = i * 2.4
            r = 0.46 * ((i + 0.5) / 32) ** 0.5
            d = np.hypot(u - 0.5 - r * cos(a), v - 0.5 - r * sin(a))
            field += (
                np.clip((random.uniform(0.012, 0.039) - d + grain * 0.004) * 320, 0, 1)
                * 2
            )
        rough = 119
    elif kind == "Gills":
        field = 0.58 * np.cos(tau * (u * 16 + 0.16 * cloudy)) + grain * 0.14
        relief = 0.67
    elif kind == "Rubber":
        tread = np.cos(tau * (u * 36 + abs(v - 0.5) * 2.8))
        field = (
            grain * 0.18
            + cloudy * 0.09
            - 0.66 * ((tread > 0.63) & (abs(v - 0.5) < 0.31))
        )
        relief, rough = 0.53, 203
    elif kind == "Metal":
        field = 0.23 * cloudy + 0.39 * noise(4, 116)
        relief, rough = 0.09, 86
    else:
        field = 0.08 * cloudy + 0.07 * grain
        relief, rough = 0.035, 49

    def levels(values, count):
        return np.rint(np.clip(values, 0, 1) * (count - 1)).astype(int)

    tones = np.linspace(-1, 1, 16)[:, None]
    colors = 207 + tones * np.array([56, 61, 67])
    if kind == "Cap":
        colors = np.where(
            tones > 0.74, [255, 232, 173], [203, 54, 29] + tones * [66, 42, 27]
        )
    elif kind == "Stone":
        colors = np.where(tones > 0.74, [221, 231, 173], colors)
    strength = {"Metal": 0.13, "Enamel": 0.012, "Timber": 0.46}.get(kind, 1)

    def gradient(axis):
        return levels(
            0.5
            + relief / strength * (np.roll(field, 1, axis) - np.roll(field, -1, axis)),
            5,
        )

    y, x = (np.indices((5, 5)).reshape(2, -1) / 2 - 1) * strength
    vectors = np.stack([x, y, np.ones_like(x)], axis=1)
    normals = 127.5 + vectors * (127.5 / np.linalg.norm(vectors, axis=1)[:, None])
    orm = np.array([[255, rough + i * 12, 255] for i in range(-1, 2)])
    variation = 0.34 * cloudy + field * (1.9 if kind == "Enamel" else 0.39)
    return (
        png(levels(field * 0.5 + 0.5, 16), colors),
        png(gradient(1) + 5 * gradient(0), normals),
        png(levels(0.5 - variation, 3), orm),
    )


def texture(mat, kind, metal):
    nodes, links = mat.node_tree.nodes, mat.node_tree.links
    shader = nodes["Principled BSDF"]

    def sample(index):
        name = f"{kind}-{index}.png"
        if name not in bpy.data.images:
            with TemporaryDirectory() as folder:
                path = Path(folder) / name
                path.write_bytes(maps(kind)[index])
                image = bpy.data.images.load(str(path))
                if index:
                    image.colorspace_settings.name = "Non-Color"
                image.pack()
        node = nodes.new("ShaderNodeTexImage")
        node.image = bpy.data.images[name]
        return node.outputs["Color"]

    color = sample(0)
    if mat.name == "CarPaintMat":
        tint = nodes.new("ShaderNodeMix")
        tint.data_type = "RGBA"
        tint.blend_type = "MULTIPLY"
        tint.inputs[0].default_value = 1
        tint.inputs[7].default_value = base.hex_rgba(palette[mat.name])
        links.new(color, tint.inputs[6])
        color = tint.outputs[2]
    links.new(color, shader.inputs["Base Color"])
    normal = nodes.new("ShaderNodeNormalMap")
    links.new(sample(1), normal.inputs["Color"])
    links.new(normal.outputs[0], shader.inputs["Normal"])
    split = nodes.new("ShaderNodeSeparateColor")
    links.new(sample(2), split.inputs[0])
    links.new(split.outputs[1], shader.inputs["Roughness"])
    if metal:
        links.new(split.outputs[2], shader.inputs["Metallic"])


def tube(m, path, radii, n=8, **kwargs):
    first = len(mesh.verts)
    base.add_swept_tube(
        mesh,
        list(map(Vector, path)),
        radii,
        sides=n,
        mat_index=names.index(m),
        **kwargs,
    )

    mesh.verts.ensure_lookup_table()
    distance = 0
    for i, p in enumerate(path):
        if i:
            distance += (Vector(p) - Vector(path[i - 1])).length
        for j in range(n):
            mesh.verts[first + i * n + j][mapping] = (
                j / n,
                distance / max(0.45, 10 * max(radii)),
                1,
            )


def rod(m, a, b, r, n=8):
    tube(m, [a, b], [r, r], n)


def box(m, p, size, bevel=0.025, angle=0):
    base.add_beveled_box(mesh, Vector(p), size, bevel, (angle, 0, 0), names.index(m))


def turn(m, x, y, profile, n=12, **kwargs):
    base.add_revolved_profile(
        mesh, (x, y), profile, sides=n, mat_index=names.index(m), **kwargs
    )


def blob(m, p, size, detail=1, rough=0.09):
    n = (6, 8, 16, 24)[detail]
    rows = []
    phase = rng.random() * tau
    for i in range(n // 2 + 1):
        lat = (i * 2 / n - 0.5) * pi
        row = []
        for j in range(n):
            a = tau * j / n
            r = max(0.002, cos(lat)) * (1 + rough * sin(3 * a + phase) * cos(lat))
            row.append(
                vertex(Vector(p) + Vector(polar(a, r, sin(lat))) * Vector(size), 1)
            )
        rows.append(row)
    skin(rows, m)


def polar(a, r, h, x=0, y=0):
    return x + cos(a) * r, y + sin(a) * r, h


def skin(rows, mat, smooth=True):
    for i, (a, b) in enumerate(itertools.pairwise(rows)):
        for j in range(len(a)):
            f = mesh.faces.new((a[j - 1], a[j], b[j], b[j - 1]))
            f.material_index = names.index(mat[i] if isinstance(mat, list) else mat)
            f.smooth = smooth


def vertex(p, light):
    v = mesh.verts.new(p)
    v[shade] = light
    return v


def mushroom(x, y, z, s):
    lean = rng.uniform(-0.24, 0.24)
    crown = rng.uniform(0.36, 0.58)
    phase = rng.random() * tau

    def point(a, r, h):
        wobble = 0.064 * sin(3 * a + phase) + 0.035 * cos(5 * a)
        return Vector(
            polar(
                a,
                s * r * (1 + wobble),
                z + s * (h + r * (wobble + 0.14 * cos(a + phase))),
                x + s * lean * min(h, 1),
                y,
            )
        )

    rows = []
    for r, h in [
        (0.34, 0),
        (0.21, 0.25),
        (0.145, 0.63),
        (0.22, 0.79),
        (0.34, 0.72),
        (0.24, 0.91),
        (0.32, 1),
    ]:
        rows.append(
            [
                vertex(
                    point(j * tau / 12, r, h),
                    (0.84 if j % 2 else 0.96) * (0.62 if h == 0 else 1),
                )
                for j in range(12)
            ]
        )
    if s > 1:
        rows.insert(
            0, [vertex(point(j * tau / 12, 0.16, -0.13), 0.42) for j in range(12)]
        )
        mesh.faces.new(rows[0]).material_index = names.index("Petal")
    skin(rows, "Petal")
    n = 48 if s > 0.3 else 32
    rows = []
    for r, h in [(0.16, 0.86), (0.42, 0.99), (0.79, 1.07), (0.95, 1.06)]:
        row = []
        for j in range(n):
            v = vertex(
                point(j * tau / n + 0.17 * r, r, h - 0.048 * (j % 2) * (1 - r)),
                1 if j % 2 else 0.54,
            )
            v[mapping] = (j / n, r, 1)
            row.append(v)
        rows.append(row)
    skin(rows, "Cream")
    rows = [[vertex(v.co, 0.57) for v in rows[-1]]]
    for r, h, light in [
        (0.99, 1.065, 0.6),
        (1, 1.11, 0.86),
        (0.93, 1.11 + crown * 0.37, 1),
        (0.74, 1.11 + crown * 0.72, 1),
        (0.41, 1.11 + crown * 0.93, 1),
        (0.001, 1.11 + crown, 1),
    ]:
        rows.append([vertex(point(j * tau / n + 0.16, r, h), light) for j in range(n)])
    for row in rows:
        for v in row:
            v[mapping] = (
                0.5 + (v.co.x - x - s * lean) / (2.3 * s),
                0.5 + (v.co.y - y) / (2.3 * s),
                2,
            )
    skin(rows, "Cap")


def rock(x, y, z, s, n=10):
    n = 28 if s > 0.8 else max(16, n * 2)
    phase = rng.random() * tau
    rows = []
    for r, h in [
        (0.55, 0),
        (0.66, 0.12),
        (0.67, 0.34),
        (0.61, 0.55),
        (0.52, 0.69),
        (0.51, 0.727),
        (0.47, 0.79),
        (0.33, 0.85),
        (0.001, 0.865),
    ]:
        row = []
        for j in range(n):
            a = j * tau / n
            w = (
                1
                + 0.095 * sin(3 * a + phase + h)
                + 0.064 * cos(5 * a - h * 2)
                + 0.03 * sin(9 * a + phase)
            )
            crest = sin(4 * a + phase) * 0.044 + 0.026 * cos(7 * a)
            elevation = h + crest * min(1, h * 2) * r * (2 if h > 0.6 else 1)
            row.append(
                vertex(
                    (
                        x + s * (cos(a) * r * w + 0.13 * h),
                        y + s * sin(a) * r * w * 0.84,
                        z + s * elevation,
                    ),
                    (0.44 if h in (0, 0.69) else 0.89) + 0.1 * sin(5 * a),
                )
            )
        rows.append(row)
    skin(rows, ["Granite"] * 4 + ["Moss"] * 4)


def leaf(start, end, wing, lift, mat):
    normal = (end - start).cross(wing).normalized()
    if normal.z < 0:
        normal.negate()
    rows = [[vertex(start, 0.52)] * 3]
    for t, width in [(0.32, 0.93), (0.64, 0.8)]:
        mid = start.lerp(end, t) + normal * (lift * sin(pi * t))
        rows.append(
            [
                vertex(
                    mid
                    + wing * (side * width)
                    - normal * (abs(side) * lift * width * 0.69),
                    0.52 + t * 0.47 + 0.17 * (side == 0),
                )
                for side in (-1, 0, 1)
            ]
        )
    rows.append([vertex(end, 1)] * 3)
    for a, b in itertools.pairwise(rows):
        for i in range(2):
            f = mesh.faces.new(list(dict.fromkeys((a[i], a[i + 1], b[i + 1], b[i]))))
            f.material_index = names.index(mat)
            f.smooth = True


def fern(x, y, z, s, count):
    for i in range(count):
        a = i * 2.4 + rng.uniform(-0.24, 0.24)
        length = s * rng.uniform(0.56, 1.04)
        h = s * rng.uniform(0.48, 1.12)
        curl = rng.uniform(-0.44, 0.44)

        def stem(t, a=a, curl=curl, length=length, h=h):
            return Vector(
                polar(a + t * curl, length * t, z + h * t * (2.25 - 1.94 * t), x, y)
            )

        tube("Leaf", [stem(j / 7) for j in range(8)], [0.016 * s, 0.002 * s], 4)
        for j in range(1, 7):
            for side in (-1, 1):
                t = (j + 0.13 * side) / 7
                p = stem(t)
                angle = a + t * curl + side * (1.31 - 0.59 * t)
                w = s * (1 - 0.78 * t) * rng.uniform(0.88, 1.12)
                leaf(
                    p,
                    p + Vector(polar(angle, 0.285 * w, w * (0.12 - 0.23 * t))),
                    Vector(polar(angle + pi / 2, 0.063 * w, 0)),
                    0.048 * w,
                    ("Fern", "Leaf", "Lime")[(i + j // 6) % 3],
                )


def boulder():
    for x, y, s in [
        (-0.31, 0.1, 1.55),
        (0.64, 0.19, 1.03),
        (0.33, -0.46, 0.63),
        (-0.92, -0.42, 0.51),
    ]:
        rock(x, y, 0, s)
    for i in range(2):
        path = [
            (-1.28, 0.35, 0.01),
            (-1.19, 0.25, 0.49),
            (-0.98, 0.11, 0.99),
            (-0.65, 0.03, 1.32),
            (-0.28, -0.16, 1.39),
            (0.14, -0.38, 1.22),
            (0.38, -0.44, 0.74),
            (0.63, -0.58, 0.4),
            (0.95, -0.66, 0),
        ]
        points = [
            Vector((x, y + 0.115 * i + 0.065 * sin(j + i), h + 0.039 * cos(j * 2 + i)))
            for j, (x, y, h) in enumerate(path)
        ]
        curved = [points[0]]
        for a, b in itertools.pairwise(points):
            curved.extend([a.lerp(b, 0.24), a.lerp(b, 0.76)])
        curved.append(points[-1])
        tube(
            "Bark",
            curved,
            [0.04, 0.129, 0.093, 0.012] if not i else [0.02, 0.071, 0.052, 0.008],
            10,
            flute_count=5,
            flute_amp=0.19,
        )
    fern(-0.65, -0.21, 1.16, 0.49, 3)
    fern(-0.33, -0.76, 0.09, 0.76, 6)
    fern(0.89, -0.39, 0.19, 0.61, 4)
    mushroom(-0.91, -0.76, 0, 0.39)


def foliage(planter=False):
    z = 0.7 if planter else 0.04
    if planter:
        rows = []
        for r, h in [
            (0.66, 0),
            (0.51, 0.28),
            (0.49, 0.53),
            (0.54, 0.79),
            (0.41, 0.78),
            (0.37, 0.68),
            (0.001, 0.68),
        ]:
            rows.append(
                [
                    vertex(
                        polar(
                            j * tau / 36 + 0.12 * sin(5 * h),
                            r * (1 + 0.09 * sin(j * 2.1) + 0.033 * cos(j)),
                            h * (1 + 0.05 * sin(j * 0.7)),
                        ),
                        0.32 if j % 3 == 2 else 0.98,
                    )
                    for j in range(36)
                ]
            )
        skin(rows, ["Bark"] * 3 + ["Honey", "Heartwood", "Crevice"])
        for i in range(5):
            rock(*polar(i * 2.4, 0.51, 0), 0.34, 7)
    else:
        for i in range(5):
            rock(*polar(i * 2.4, 0.36, 0), rng.uniform(0.32, 0.61), 8)
    fern(0, 0.23, z + 0.08, 0.92, 8)
    for i in range(6):
        a = i * 2.4
        tip = Vector(polar(a, 0.49, z + rng.uniform(0.61, 0.96), 0, 0.28))
        tube(
            "Fern",
            [(0, 0.12, z), polar(a + 0.3, 0.25, z + 0.4, 0, 0.22), tip],
            [0.015, 0.009],
            5,
        )
        for j in range(6):
            b = j * tau / 6
            leaf(
                tip,
                tip + Vector(polar(b, 0.124, rng.uniform(0.04, 0.087))),
                Vector(polar(b + pi / 2, 0.046, 0)),
                0.016,
                "Petal",
            )
        blob("Honey", tip, (0.043, 0.043, 0.039))
    for x, y, s in [(-0.39, -0.57, 0.29), (0.36, -0.61, 0.36)]:
        mushroom(
            x * 0.68 if planter else x,
            y * 0.58 if planter else y,
            z if planter else 0,
            s * 0.74 if planter else s,
        )


def tree(pine):
    height, radius = (24, 0.83) if pine else (18, 1.08)

    def axis(t):
        return Vector((sin(t * 11) * 0.48 * t, sin(t * 16) * 0.51 * t, height * t))

    rows = []
    for t, w in zip(
        [0, 0.034, 0.09, 0.16, 0.24, 0.31, 0.39, 0.48, 0.58, 0.69, 0.8, 0.91, 0.97],
        [1.68, 1.31, 1.05, 0.96, 0.91, 0.83, 0.76, 0.61, 0.49, 0.33, 0.23, 0.14, 0.025],
    ):
        if not pine and t > 0.8:
            t = 0.8 + (t - 0.8) * 0.43
        ring = []
        for j in range(48):
            a = j * tau / 48 + 0.32 * sin(7 * t) + 0.06 * sin(j * 0.39 + 24 * t)
            flute = 0.16 * sin(j * 1.57) + 0.08 * cos(7 * a + t * 9)
            ring.append(
                vertex(
                    axis(t) + Vector(polar(a, w * radius * (1 + flute), 0)),
                    (0.62 + flute * 1.6) * rng.uniform(0.72, 1),
                )
            )
            ring[-1][mapping] = (j / 48, t * 3, 1)
        rows.append(ring)
    skin(rows, "Bark")
    for i in range(8):
        a = i * tau / 8
        r = radius * rng.uniform(2.18, 3.04)
        curl = rng.uniform(-0.41, 0.41)
        path = [
            polar(
                a + curl * t + 0.12 * sin(7 * t + i),
                radius * 0.58 + (r - radius * 0.58) * t,
                h,
            )
            for t, h in [
                (0, rng.uniform(2.6, 4.4)),
                (0.15, 1.85),
                (0.3, 1.14),
                (0.48, 0.69),
                (0.7, 0.34),
                (0.89, 0.22),
                (1, 0),
            ]
        ]
        tube(
            "Bark",
            path,
            [0.21, 0.37, 0.45, 0.36, 0.25, 0.16, 0.055],
            10,
            flute_count=5,
            flute_amp=0.23,
        )
        tube(
            "Moss",
            [
                (x, y, h + d)
                for (x, y, h), d in zip(path[2:], [0.19, 0.28, 0.22, 0.11, 0])
            ],
            [0.05, 0.23, 0.17, 0.13, 0.025],
            6,
        )
    for i in range(6):
        a = 4.5 + 0.54 * sin(i * 2)
        p = polar(a, radius * (1.07 if i < 3 else 0.97), 1.55 + i * 0.32)
        blob("Honey", p, (0.28, 0.29, 0.098), 1, 0.15)

    def canopy(rows, mat, repeats):
        for i, row in enumerate(rows):
            for j, v in enumerate(row):
                v[mapping] = (j / len(row), i * 0.188, repeats)
        skin(rows, mat)

    if pine:
        for i in range(10):
            t = 0.32 + i * 0.069
            span = (1.13 - t) * rng.uniform(5.1, 6.2)
            center = axis(t)
            phase = rng.random() * tau
            rows = []
            for r, dz in [
                (0.01, -0.23),
                (0.57, -0.26),
                (1, -0.24),
                (0.87, -0.09),
                (0.51, 0.28),
                (0.015, 0.92),
            ]:
                ring = []
                for j in range(42):
                    a = j * tau / 42 + phase
                    lobe = cos(j * tau / 3 + 0.6 * sin(a * 5))
                    length = (
                        r
                        * span
                        * (
                            0.89
                            + 0.11 * lobe
                            + 0.12 * sin(5 * a + phase)
                            + 0.09 * cos(3 * a)
                        )
                    )
                    z = dz * max(span, 2.1) + r * (
                        0.26 * sin(4 * a) - span * 0.09 * lobe
                    )
                    ring.append(
                        vertex(
                            center + Vector(polar(a + dz * 0.28, length, z)),
                            0.72 + 0.18 * lobe + 0.39 * dz,
                        )
                    )
                rows.append(ring)
            canopy(rows, ["Shade", "Fern", "Leaf", "Fern", "Leaf"], 5)
    else:
        for i in range(12):
            a = i * 2.4
            h = 8.5 + i * 0.68
            span = rng.uniform(3.35, 4.75) if i < 8 else (12 - i) * 0.85
            fork = Vector(polar(a - 0.24, span * 0.59, h - 1.76))
            tip = Vector(polar(a, span, h))
            tube(
                "Bark",
                [
                    axis((h - 4.9) / height),
                    polar(a - 0.35, span * 0.34, h - 3.1),
                    fork,
                    polar(a - 0.08, span * 0.91, h - 1.16),
                    tip,
                ],
                [0.61, 0.44, 0.28, 0.21, 0.08],
                9,
                flute_count=4,
                flute_amp=0.15,
            )
            tube(
                "Bark",
                [
                    fork,
                    polar(a + 0.24, span * 0.78, h - 0.94),
                    polar(a + 0.39, span * 0.9, h + 0.24),
                ],
                [0.25, 0.16, 0.04],
                6,
            )
            for j in range(2):
                center = tip + Vector(polar(a + 1.9 * j, 0.78 * j, j * 0.95))
                phase = rng.random() * tau
                rows = []
                for r, z in [
                    (0.01, -1.05),
                    (0.73, -0.74),
                    (1, -0.24),
                    (0.94, 0.33),
                    (0.66, 0.87),
                    (0.01, 1.25),
                ]:
                    ring = []
                    for k in range(22):
                        b = k * tau / 22 + phase
                        lobe = sin(5 * b + phase + z * 0.45) + 0.55 * cos(7 * b - z)
                        length = (
                            r
                            * (2.61 - 0.65 * j)
                            * (1 + 0.16 * lobe + 0.11 * sin(3 * b))
                        )
                        p = Vector(
                            polar(
                                b,
                                length,
                                z + r * (0.25 * sin(3 * b + phase) + 0.19 * lobe),
                            )
                        )
                        p.y *= 0.79
                        ring.append(vertex(center + p, 0.74 + 0.28 * z + 0.1 * lobe))
                    rows.append(ring)
                canopy(rows, "Leaf" if j else ("Fern" if i % 3 else "Moss"), 3)
    scale = height / max(v.co.z for v in mesh.verts)
    for v in mesh.verts:
        v.co.z *= scale


def lantern(x, y, h, s=1, m="LanternGlass", simple=False):
    if simple:
        turn(
            m,
            x,
            y,
            [
                (r * s, h + d * s)
                for r, d in [(0.12, -0.24), (0.22, -0.08), (0.15, 0.16)]
            ],
            6,
        )
        turn(
            "Bronze",
            x,
            y,
            [(r * s, h + d * s) for r, d in [(0, -0.32), (0.19, -0.24), (0.12, -0.23)]],
            6,
        )
        turn(
            "Brass",
            x,
            y,
            [(r * s, h + d * s) for r, d in [(0.27, 0.16), (0.12, 0.32), (0, 0.5)]],
            6,
        )
        return
    n = 12
    for mat, profile in [
        (
            "Bronze",
            [
                (0, -0.39),
                (0.26, -0.39),
                (0.255, -0.34),
                (0.19, -0.31),
                (0.23, -0.24),
                (0.15, -0.21),
            ],
        ),
        (m, [(0.15, -0.23), (0.212, -0.09), (0.157, 0.17)]),
        (
            "Bronze",
            [
                (0.16, 0.16),
                (0.27, 0.17),
                (0.21, 0.21),
                (0.18, 0.31),
                (0.09, 0.36),
                (0, 0.39),
            ],
        ),
        ("Brass", [(0.245, 0.15), (0.28, 0.155), (0.272, 0.185), (0.24, 0.19)]),
    ]:
        turn(mat, x, y, [(r * s, h + d * s) for r, d in profile], n)
    for j in range(4):
        a = pi / 4 + j * pi / 2
        tube(
            "Bronze",
            [
                polar(a, r * s, h + d * s, x, y)
                for r, d in [(0.17, -0.24), (0.216, -0.09), (0.17, 0.18)]
            ],
            [0.021 * s, 0.021 * s],
            5,
        )
    tube(
        "Brass",
        [
            (x + s * 0.12 * cos(j * pi / 6), y, h + s * (0.48 + 0.12 * sin(j * pi / 6)))
            for j in range(13)
        ],
        [0.017 * s, 0.017 * s],
        5,
    )
    turn(
        "LanternBulb",
        x,
        y,
        [(0, h - 0.17 * s), (0.091 * s, h - 0.04 * s), (0, h + 0.103 * s)],
        5,
    )
    rod("Bronze", (x, y, h + 0.09 * s), (x, y, h + 0.18 * s), 0.012 * s, 5)


def post(x, y, h, simple=False):
    rock(x, y, 0, 0.76, 6 if simple else 11)
    path = [
        (
            x + 0.086 * sin(i * 1.55 + x),
            y + 0.05 * sin(i * 2 + y),
            0.2 + (h - 0.2) * i / 7,
        )
        for i in range(8)
    ]
    tube(
        "Bark",
        path[::2] + path[-1:] if simple else path,
        [0.32, 0.16, 0.145, 0.186],
        8 if simple else 16,
        flute_count=4 if simple else 8,
        flute_amp=0.17,
    )
    for i in range(2 if simple else 3):
        a = i * 2.09 + x + y
        tube(
            "Heartwood",
            [
                path[4],
                polar(a, 0.15, 1.25, x, y),
                polar(a + 0.44, 0.32, 0.6, x, y),
                polar(a + 0.21, 0.52, 0, x, y),
            ],
            [0.055, 0.087, 0.12, 0.028],
            5,
            cap_start=False,
            cap_end=False,
        )


def lamp():
    post(-0.34, 0, 3.58)
    tube(
        "Bark",
        [
            (-0.39, 0, 2.69),
            (-0.28, 0, 3.11),
            (-0.14, 0, 3.36),
            (0.19, 0, 3.52),
            (0.54, 0, 3.57),
            (0.89, 0, 3.49),
        ],
        [0.14, 0.18, 0.16, 0.139, 0.11, 0.08],
        14,
        flute_count=7,
        flute_amp=0.16,
    )
    for i in range(5):
        z = 3.12 + i * 0.063
        tube(
            "Honey",
            [
                (-0.25 + 0.245 * cos(a), 0.192 * sin(a), z + 0.04 * cos(a))
                for a in (j * pi / 7 for j in range(15))
            ],
            [0.035, 0.035],
            5,
            cap_start=False,
            cap_end=False,
        )
    lantern(0.63, 0, 2.72, 1.18)
    tube(
        "Bronze",
        [
            (0.62, 0, 3.62),
            (0.63, -0.126, 3.5),
            (0.63, 0, 3.37),
            (0.63, 0.126, 3.5),
            (0.62, 0, 3.62),
        ],
        [0.021, 0.021],
    )
    fern(-0.36, -0.29, 0.08, 0.56, 6)
    mushroom(-0.03, -0.43, 0, 0.234)


def arbor(pergola=False):
    half = 1.65 if pergola else 2.45
    for y in [-1.09, 1.09] if pergola else [0]:
        for side in (-1, 1):
            x = side * half
            post(x, y, 3.3, True)
            tube(
                "Bark",
                [
                    (x, y, 1.43),
                    (x * 0.95, y, 2.31),
                    (x * 0.81, y, 2.97),
                    (x * 0.56, y, 3.32),
                    (x * 0.22, y, 3.65),
                ],
                [0.14, 0.17, 0.13, 0.08],
                6,
                cap_start=False,
                cap_end=False,
            )
            rod(
                "Honey",
                (x * 0.77, y - 0.19, 3.34),
                (x * 0.77, y - 0.19, 3.03),
                0.023,
                5,
            )
            lantern(x * 0.77, y - 0.19, 2.78, 0.65, "PergolaBulb", pergola)
        path = [
            (
                half * j / 5,
                y + 0.05 * sin(j + y),
                3.7 - 0.49 * (j / 5) ** 2 + 0.05 * sin(j * 2 + y),
            )
            for j in range(-6, 7)
        ]
        tube(
            "Bark",
            path,
            [0.094, 0.25, 0.188, 0.23, 0.09],
            8,
            flute_count=4,
            flute_amp=0.15,
        )
        tube(
            "Moss",
            [(x, b, h + 0.155) for x, b, h in path],
            [0.038, 0.232, 0.17, 0.245, 0.04],
            5,
        )
        for x, b, h in path[1 : -1 : 3 if pergola else 2]:
            length = rng.uniform(0.32, 0.57 if abs(x) < 1.65 else 0.85)
            vine = [
                Vector((x + 0.08 * sin(i + x), b - 0.22, h + 0.16 - length * i / 6))
                for i in range(7)
            ]
            tube("Fern", vine, [0.024, 0.007], 4)
            for i, p in enumerate(vine[1:]):
                leaf(
                    p,
                    p + Vector(((-1) ** i * 0.14, -0.045, -0.19)),
                    Vector((0.075, 0, (-1) ** i * 0.059)),
                    0.048,
                    "Leaf",
                )
        if not pergola or y < 0:
            cable = [
                (half * 0.73 * j / 6, y, 3.01 + 0.28 * (j / 6) ** 2)
                for j in range(-6, 7)
            ]
            tube("Iron", cable, [0.014, 0.014], 4)
            for p in cable[1:-1:2]:
                blob("PergolaBulb", p, (0.052, 0.052, 0.075))
    if pergola:
        for i in range(-2, 3):
            tube(
                "Oak",
                [
                    (
                        i * 0.73 + 0.036 * sin(j + i),
                        j * 0.735,
                        3.91 - 0.091 * i * i - 0.036 * j * j,
                    )
                    for j in range(-2, 3)
                ],
                [0.072, 0.106, 0.08],
                5,
            )
        mushroom(-1.29, -1.63, 0, 0.31)
    else:
        mushroom(-1.97, 0, 3.415, 1.04)
        fern(2.77, -0.36, 0.04, 0.51, 4)
        mushroom(2.19, -0.49, 0, 0.39)


def bench():
    v, u = np.indices((256, 512)) / np.array([256, 512])[:, None, None]
    random = np.random.default_rng(328)
    pores = random.normal(0, 0.09, u.shape)
    grain = (
        38 * v
        + 0.39 * np.sin(tau * (2 * u + 3 * v))
        + 0.21 * np.sin(tau * (4 * u - 7 * v))
    )
    knots = np.zeros_like(u)
    for i, center in enumerate((0.24, 0.69, 0.38, 0.81)):
        dx = (u - center) / 0.046
        dy = (v - (i + 0.5) / 4) / 0.027
        radius = np.hypot(dx, dy)
        grain -= 1.4 * dy * np.exp(-0.15 * dx**2 - 0.6 * dy**2)
        knots += np.exp(-(radius**2)) * (1.2 + 0.63 * np.cos(14 * radius))
    field = (
        0.25 * np.sin(tau * grain)
        + 0.13 * np.sin(2 * tau * grain + 5 * u)
        + 0.12 * np.cos(tau * (11 * v - u))
        + pores
        - knots
    )
    tones = np.linspace(-1, 1, 24)[:, None]
    y, x = np.indices((5, 5)).reshape(2, -1) - 2
    normals = np.stack((128 + 9 * x, 128 + 9 * y, 255 - x * x - y * y), axis=1)

    def patina(kind, surface, roughness):
        dy, dx = np.gradient(surface)
        images = (
            png(np.rint(np.clip(12 + 11 * surface, 0, 23)), 207 + tones * [65, 72, 79]),
            png(
                12
                + np.rint(np.clip(-5 * dx, -2, 2))
                + 5 * np.rint(np.clip(4 * dy, -2, 2)),
                normals,
            ),
            png(
                np.rint(np.clip(2 - surface * 3, 0, 4)),
                np.array([[255, roughness + i * 12, 255] for i in range(5)]),
            ),
        )
        with TemporaryDirectory() as folder:
            for i, data in enumerate(images):
                path = Path(folder) / f"{kind}-{i}.png"
                path.write_bytes(data)
                image = bpy.data.images.load(str(path))
                if i:
                    image.colorspace_settings.name = "Non-Color"
                image.pack()

    patina("Timber", field, 131)
    hammer = random.normal(0, 1, (192, 192))
    for axis in (0, 1):
        hammer = sum(np.roll(hammer, i, axis) for i in range(-2, 3)) / 5
    patina("Metal", hammer + pores[:192, :192], 87)

    ends = (-1.03, 1.03)
    tilt = 0.22
    rise = Vector((0, tilt, 1)).normalized()
    front = Vector((0, -rise.z, rise.y))
    back = Vector((0, 0.316, 0.57))

    def forge(profile, width=1.25):
        tube(
            "Iron",
            [(x, y, z) for y, z, r in profile],
            [r for y, z, r in profile],
            10,
            scale_x=width,
        )

    def curl(y, z, radius, direction):
        profile = []
        for i in range(25):
            t = i / 24
            a = pi / 2 + direction * t * tau * 1.19
            r = radius * (1 - 0.85 * t)
            profile.append(
                (y + r * cos(a), z + r * sin(a), 0.018 - 0.009 * t + 0.007 * t**12)
            )
        forge(profile)

    for x in ends:
        for y in (-0.4591305, 0.4591305):
            turn(
                "Iron",
                x,
                y,
                [
                    (0, 0),
                    (0.095, 0),
                    (0.095, 0.014),
                    (0.091, 0.022),
                    (0.075, 0.026),
                    (0.06, 0.045),
                    (0.053, 0.053),
                    (0, 0.053),
                ],
                16,
            )
        forge(
            [
                (-0.459, 0.039, 0.046),
                (-0.448, 0.083, 0.043),
                (-0.416, 0.18, 0.035),
                (-0.397, 0.29, 0.036),
                (-0.396, 0.38, 0.043),
                (-0.405, 0.476, 0.034),
                (-0.431, 0.596, 0.031),
                (-0.432, 0.646, 0.033),
                (-0.418, 0.692, 0.036),
                (-0.389, 0.728, 0.037),
                (-0.35, 0.752, 0.036),
                (-0.289, 0.767, 0.034),
                (-0.154, 0.778, 0.032),
                (0.03, 0.78, 0.032),
                (0.225, 0.776, 0.029),
                (0.397, 0.774, 0.027),
            ],
            1.43,
        )
        curl(-0.325, 0.663, 0.09, 1)
        forge(
            [
                (0.459, 0.039, 0.046),
                (0.44, 0.092, 0.043),
                (0.37, 0.206, 0.035),
                (0.326, 0.304, 0.039),
                (0.313, 0.38, 0.046),
                (0.317, 0.41, 0.033),
            ]
        )
        box("Iron", (x, -0.041, 0.377), (0.1, 0.73, 0.078), 0.013)
        post = Vector((x, 0, 0)) + back + rise * 0.206 - front * 0.036
        box("Iron", post, (0.094, 0.072, 0.78), 0.014, -np.arctan(tilt))
        for sign in (-1, 1):
            forge(
                [
                    (-0.041 + sign * y, z, r)
                    for y, z, r in [
                        (0.414 + sign * 0.034, 0.175, 0.022),
                        (0.31, 0.229, 0.02),
                        (0.243, 0.266, 0.018),
                        (0.177, 0.312, 0.019),
                        (0.098, 0.337, 0.021),
                        (0, 0.354, 0.026),
                    ]
                ]
            )
            curl(-0.041 + sign * 0.129, 0.224, 0.103, sign)
    rod("Iron", (-1.03, -0.041, 0.331), (1.03, -0.041, 0.331), 0.028, 12)

    def slat(index, origin, across, normal, width, depth):
        rows = []
        for x, inset in [
            (-1.15, 0.009),
            (-1.147, 0.003),
            (-1.141, 0),
            (1.141, 0),
            (1.147, 0.003),
            (1.15, 0.009),
        ]:
            row = []
            for side, face in [(1, 1), (-1, 1), (-1, -1), (1, -1)]:
                radius = 0.038 if index == 0 and side < 0 and face > 0 else 0.015
                for angle in (0, pi / 4, pi / 2):
                    a = angle if side == face else pi / 2 - angle
                    w = side * (width / 2 - radius + (radius - inset) * cos(a))
                    d = depth / 2 + face * (
                        depth / 2 - radius + (radius - inset) * sin(a)
                    )
                    v = vertex(
                        origin + Vector((x, 0, 0)) + across * w + normal * d,
                        0.92 + 0.12 * cos(a) + 10 * inset,
                    )
                    offset = (0.54, 0.62, 0.73, 0.08, 0.93, 0.135, 0.98)[index]
                    v[mapping] = (
                        x / 2.45 + offset,
                        (w + 0.6 * (d - depth)) / 0.96 + 0.125 + index * 0.25,
                        1 if inset == 0.009 else 2,
                    )
                    row.append(v)
            rows.append(row)
        timber = "Honey" if index in (0, 3, 5) else "Oak"
        skin(rows, timber)
        for row in (rows[0], rows[-1]):
            mesh.faces.new(row).material_index = names.index(timber)
        for x in ends:
            joint = origin + Vector((x, 0, 0)) + normal * depth
            tube(
                "Brass",
                [joint + normal * h for h in (0, 0.003, 0.007, 0.009)],
                [0.018, 0.018, 0.012, 0.005],
                12,
            )

    for i, thickness in enumerate((0.087, 0.075, 0.069, 0.078)):
        slat(
            i,
            Vector((0, -0.263 + i * 0.14, 0.416)),
            Vector((0, 1, 0)),
            Vector((0, 0, 1)),
            0.129,
            thickness,
        )
    for i, (start, end) in enumerate(((0, 0.159), (0.252, 0.427), (0.444, 0.6268285))):
        slat(4 + i, back + rise * ((start + end) / 2), rise, front, end - start, 0.068)


def fountain():
    turn("Slate", 0, 0, [(0, 0), (1.36, 0), (1.46, 0.13), (1.34, 0.23), (0, 0.23)], 24)
    turn(
        "Granite",
        0,
        0,
        [
            (0, 0.19),
            (1.31, 0.19),
            (1.51, 0.59),
            (1.48, 0.69),
            (1.26, 0.69),
            (1.19, 0.43),
            (0, 0.43),
        ],
        32,
    )
    turn("Brass", 0, 0, [(1.45, 0.46), (1.502, 0.52), (1.46, 0.55)], 32)
    turn("Water", 0, 0, [(0, 0.573), (1.26, 0.573)], 48, smooth=False)
    turn(
        "Lichen",
        0,
        0,
        [(0, 0.49), (0.55, 0.55), (0.39, 0.75), (0.24, 1.46), (0.37, 1.58), (0, 1.67)],
        16,
    )
    turn(
        "Brass",
        0,
        0,
        [(0, 1.58), (0.25, 1.61), (0.22, 1.79), (0.08, 1.95), (0, 2.04)],
        12,
    )
    for j in range(4):
        a = j * pi / 2
        tube(
            "Brass",
            [polar(a, 0.2, 1.35), polar(a, 0.51, 1.48), polar(a, 0.62, 1.42)],
            [0.1, 0.07, 0.095],
        )
        tube(
            "Water",
            [
                polar(a, 0.62 + 0.42 * t, 1.42 - 0.85 * t * t)
                for t in (i / 8 for i in range(9))
            ],
            [0.068, 0.036, 0.055],
        )
        blob("Water", polar(a, 1.04, 0.58), (0.17, 0.18, 0.059), 2)
    for i in range(24):
        a = i * tau / 24
        if i % 6 < 4:
            blob(
                "Moss",
                polar(a, 1.39, 0.669),
                (
                    rng.uniform(0.17, 0.26),
                    rng.uniform(0.14, 0.22),
                    rng.uniform(0.047, 0.099),
                ),
            )
        blob("Brass", polar(a, 1.49, 0.554), (0.048, 0.048, 0.075))
    for i in range(3):
        a = 2.1 * i
        tube(
            "Bark",
            [
                polar(a + 0.33, 1.65, 0.01),
                polar(a + 0.23, 1.55, 0.16),
                polar(a + 0.19, 1.47, 0.36),
                polar(a + 0.07, 1.51, 0.55),
                polar(a, 1.51, 0.64),
                polar(a - 0.08, 1.46, 0.715),
                polar(a - 0.16, 1.35, 0.73),
                polar(a - 0.23, 1.19, 0.54),
            ],
            [0.027, 0.104, 0.093, 0.065, 0.023],
            9,
            flute_count=4,
            flute_amp=0.19,
        )
        fern(*polar(a, 1.41, 0.56), 0.48, 2)


def finish(name, origin=(0, 0, 0)):
    colors = mesh.loops.layers.color.new("Forest")
    if not name.startswith("Wheel_"):
        for v in mesh.verts:
            v.co.z = max(0, v.co.z)
    bmesh.ops.recalc_face_normals(mesh, faces=list(mesh.faces))
    mesh.normal_update()
    tree = BVHTree.FromBMesh(mesh)
    reach = max(v.co.z for v in mesh.verts) * 0.105
    rays = [
        Vector(polar(i * 2.4, (1 - (i / 12) ** 2) ** 0.5, i / 12))
        for i in range(-11, 12)
    ]
    for v in mesh.verts:
        p = v.co + v.normal * (reach * 0.001)
        blocked = sum(
            1
            for d in rays
            if d.dot(v.normal) > 0.08 and tree.ray_cast(p, d, reach)[0] is not None
        )
        v[shade] = (v[shade] or 0.94) * (0.89**blocked)
    uv = mesh.loops.layers.uv.new("UVMap")
    for f in mesh.faces:
        m = names[f.material_index]
        family = surface[m]
        rgb = base.hex_rgba(palette[m])
        if family not in ("Enamel", "Cap"):
            f.material_index = names.index(families[family].split()[0])
        axis = max(range(3), key=lambda i: abs(f.normal[i]))
        wrap = all(loop.vert[mapping].z in (1, 3, 5) for loop in f.loops)
        seam = (
            wrap
            and max(v[mapping].x for v in f.verts) - min(v[mapping].x for v in f.verts)
            > 0.5
        )
        for loop in f.loops:
            v = loop.vert
            x, y, z = v.co
            u, t, mode = v[mapping]
            if mode and (not wrap or len(f.verts) == 4):
                loop[uv].uv = ((u + int(seam and u < 0.5)) * (mode if wrap else 1), t)
            else:
                a, b = [(y, z), (x, z), (x, y)][axis]
                scale = 1.65 if family == "Timber" else 0.73
                loop[uv].uv = (a / scale, b / scale)
            light = v[shade] * 1.38
            if family == "Velvet":
                light *= 0.83 + 0.26 * v.normal.z
            if m in ("Cap", "CarPaintMat"):
                rgb = (1, 1, 1)
            loop[colors] = tuple(min(1, (c * light) ** (1 / 2.2)) for c in rgb[:3]) + (
                1,
            )
    obj = base.create_mesh_object(name, mesh, materials)
    obj.location = origin
    new_mesh()


def new_mesh():
    global mesh, shade, mapping
    mesh = bmesh.new()
    shade = mesh.verts.layers.float.new("Shade")
    mapping = mesh.verts.layers.float_vector.new("Mapping")


def car():
    for side in (-1, 1):
        for front in (-1, 1):
            rings = []
            for x, r in [
                (-0.058, 0.237),
                (-0.079, 0.268),
                (-0.06, 0.308),
                (0, 0.32),
                (0.06, 0.308),
                (0.079, 0.268),
                (0.058, 0.237),
                (-0.058, 0.237),
            ]:
                ring = []
                for j in range(32):
                    a = j * tau / 32
                    v = vertex((x, r * cos(a), r * sin(a)), 0.92)
                    v[mapping] = (j / 32, len(rings) / 6, 1)
                    ring.append(v)
                rings.append(ring)
            skin(
                rings, ["Brass", "Rubber", "Rubber", "Rubber", "Rubber", "Brass", "Oak"]
            )
            rod("Brass", (-0.109, 0, 0), (0.109, 0, 0), 0.081, 12)
            for j in range(8):
                a = j * pi / 4
                tube(
                    "Brass",
                    [
                        (0, 0, 0),
                        (0.021, 0.15 * cos(a + 0.13), 0.15 * sin(a + 0.13)),
                        (0, 0.247 * cos(a), 0.247 * sin(a)),
                    ],
                    [0.024, 0.012, 0.02],
                    5,
                    cap_start=False,
                    cap_end=False,
                )
            finish(
                "Wheel_" + ("F" if front < 0 else "R") + ("L" if side < 0 else "R"),
                (side * 0.69, front * 0.87, 0.32),
            )
    blob("CarPaintMat", (0, 0, 0.583), (0.748, 1.536, 0.415), 3, 0)
    blob("Glass", (0, 0.119, 0.872), (0.65, 0.97, 0.626), 2, 0)
    roof = []
    for r, z in [
        (0.67, 1.18),
        (1, 1.21),
        (1.04, 1.26),
        (0.94, 1.39),
        (0.58, 1.53),
        (0.001, 1.6),
    ]:
        roof.append(
            [
                vertex(
                    (
                        0.69 * r * cos(a),
                        0.16 + 0.94 * r * sin(a),
                        z + 0.036 * r * sin(a * 8),
                    ),
                    0.68 + 0.26 * cos(a * 8),
                )
                for a in (j * pi / 24 for j in range(48))
            ]
        )
    for row in roof:
        for v in row:
            v[mapping] = (v.co.x * 0.65, v.co.y * 0.5, 2)
    skin(roof, ["Heartwood", "Brass", "Oak", "Oak", "Oak"])
    tube(
        "Bark",
        [(0, 0.16, 1.57), (0.02, 0.23, 1.69), (0.04, 0.31, 1.72)],
        [0.071, 0.041],
        7,
    )
    leaf(
        Vector((0.02, 0.23, 1.67)),
        Vector((0.4, 0.35, 1.74)),
        Vector((0, 0.13, 0.02)),
        0.09,
        "Leaf",
    )
    for side in (-1, 1):
        x = side * 0.594
        for y in (-0.87, 0.87):
            tube(
                "Heartwood",
                [
                    (x, y + 0.44 * cos(i * pi / 10), 0.34 + 0.401 * sin(i * pi / 10))
                    for i in range(11)
                ],
                [0.081, 0.092, 0.078],
                8,
                scale_x=2.3,
            )
        tube(
            "Brass",
            [(x, -0.94, 0.72), (x, 0.16, 0.827), (x, 1.04, 0.708)],
            [0.04, 0.046],
        )
        rod("Oak", (x, 0.14, 0.75), (x * 0.91, 0.14, 1.34), 0.055)
        rod("Brass", (side * 0.37, -1.05, 0.72), (side * 0.37, -1.341, 0.72), 0.161, 12)
        blob("LanternGlass", (side * 0.37, -1.341, 0.72), (0.135, 0.082, 0.135), 2, 0)
        blob("Berry", (side * 0.39, 1.23, 0.61), (0.116, 0.095, 0.086))
        tube(
            "Brass",
            [
                (side * 0.23, -0.54, 1.32),
                (side * 0.34, -0.6, 1.69),
                (side * 0.48, -0.74, 1.79),
            ],
            [0.027, 0.017],
            6,
        )
        blob("LanternGlass", (side * 0.48, -0.74, 1.79), (0.064,) * 3)
    for i in range(-3, 4):
        y = -1.55 + 0.004 * i * i
        tube(
            "Brass",
            [
                (i * 0.046, y + 0.093, 0.41),
                (i * 0.046, y, 0.56),
                (i * 0.046, y + 0.075, 0.75),
            ],
            [0.014, 0.014],
            5,
        )


def stud(m, p, size):
    for v in bmesh.ops.create_icosphere(mesh, subdivisions=1, radius=1)["verts"]:
        v.co = Vector(p) + v.co * Vector(size) * rng.uniform(0.91, 1.09)
        for f in v.link_faces:
            f.material_index = names.index(m)
            f.smooth = True


def rail():
    rod("Brass", (-2.25, 0, 0.49), (2.25, 0, 0.49), 0.06, 12)
    for x in (-1.91, 0, 1.91):
        box("Granite", (x, 0, 0.067), (0.49, 0.54, 0.134), 0.04)
        for side in (-1, 1):
            tube(
                "Moss",
                [
                    (x - 0.13, side * 0.22, 0.125),
                    (x - 0.05, side * 0.25, 0.133),
                    (x + 0.04, side * 0.265, rng.uniform(0.055, 0.108)),
                    (x + 0.11, side * 0.266, 0.023),
                ],
                [0.017, 0.043, 0.031, 0.009],
                6,
            )
        turn(
            "Oak",
            x,
            0,
            [
                (0, 0.13),
                (0.136, 0.13),
                (0.095, 0.22),
                (0.077, 0.38),
                (0.102, 0.47),
                (0, 0.47),
            ],
            12,
            flutes=6,
            flute_amp=0.15,
            flute_z_range=(0.12, 0.47),
        )
        for h in (0.155, 0.387):
            turn(
                "Brass",
                x,
                0,
                [(0.06, h), (0.122, h + 0.012), (0.119, h + 0.048), (0.079, h + 0.06)],
                10,
            )
        for s in (-1, 1):
            rod("Heartwood", (x, 0, 0.19), (x + s * 0.238, 0, 0.455), 0.042)
            for d in (-1, 1):
                stud("Brass", (x + s * 0.17, d * 0.17, 0.136), (0.032,) * 3)


def ramp(width, profile, lips=(), ledge=False):
    half = width / 2
    cross = [
        -half,
        -half + 0.16,
        -half + 0.196,
        -half + 0.28,
        0,
        half - 0.28,
        half - 0.196,
        half - 0.16,
        half,
    ]
    rows = [[mesh.verts.new((x, -z, h)) for x in cross] for z, h in profile]

    def face(points, mat, smooth=False):
        f = mesh.faces.new(points)
        f.material_index = names.index(mat)
        f.smooth = smooth

    for i, (a, b) in enumerate(itertools.pairwise(rows)):
        wood = ("Honey", "Birch", "Birch", "Honey", "Birch")[i % 5]
        for j, m in enumerate(
            ["Oak", "Brass", "Heartwood", wood, wood, "Heartwood", "Brass", "Oak"]
        ):
            face(
                [a[j], a[j + 1], b[j + 1], b[j]], m, i not in lips and i + 1 not in lips
            )
    floors = []
    skirts = []
    for side in (-1, 1):
        rim = [row[0 if side < 0 else -1] for row in rows]
        edge = [
            v
            if v.co.z == 0
            else mesh.verts.new((side * (half - 0.11), v.co.y, v.co.z * 0.93))
            for v in rim
        ]
        floor = [
            v if v.co.z == 0 else mesh.verts.new((v.co.x, v.co.y, 0)) for v in edge
        ]
        skirts.append(edge)
        floors.append(floor)
        for i, (a, b) in enumerate(itertools.pairwise(edge)):
            face(list(dict.fromkeys([rim[i], rim[i + 1], b, a])), "Heartwood")
            face(
                list(dict.fromkeys([a, b, floor[i + 1], floor[i]])),
                ("Oak", "Honey", "Heartwood", "Oak")[i % 4],
            )
        for j, (z, h) in enumerate(profile[1:-1], 1):
            if h < 0.32 or j % 3:
                continue
            if min(z - profile[j - 1][0], profile[j + 1][0] - z) < 0.046:
                continue
            x = side * (half - 0.068)
            box("Heartwood", (x, -z, h * 0.43), (0.102, 0.116, h * 0.86), 0.016)
            stud("Brass", (side * (half - 0.078), -z, h * 0.9), (0.037, 0.037, 0.014))
            if j % 6 == 0:
                for k in range(3):
                    stud(
                        "Moss",
                        (side * (half - 0.066), -z + 0.117 * (k - 1), 0.093),
                        (0.059, 0.116, 0.084),
                    )
        for i in range(2, len(profile) - 2, 4):
            z, h = profile[i]
            if h < 0.16:
                continue
            x = side * (half - 0.1)
            points = [
                (x, -z - 0.077, h * 0.48),
                (x, -z, h * 0.48 + 0.078),
                (x, -z + 0.077, h * 0.48),
                (x, -z, h * 0.48 - 0.078),
            ]
            tube("Brass", points + [points[0]], [0.015, 0.015], 5)
    for i in range(len(rows) - 1):
        points = [floors[0][i], floors[0][i + 1], floors[1][i + 1], floors[1][i]]
        if i == 0:
            points.extend(reversed(rows[0][1:-1]))
        if i == len(rows) - 2 and profile[-1][1] == 0:
            points[2:2] = rows[-1][1:-1]
        face(points, "Slate")
    if profile[-1][1] > 0:
        face(
            rows[-1] + [skirts[1][-1], floors[1][-1], floors[0][-1], skirts[0][-1]],
            "Slate",
        )
        z, h = profile[-1]
        for j in range(-4, 5):
            x = (half - 0.185) * j / 4
            tube(
                "Oak",
                [
                    (x, -z, 0.025),
                    (x, -z, 0.21 * h),
                    (x, -z, 0.85 * h),
                    (x, -z, h - 0.105),
                ],
                [0.072, 0.048, 0.048, 0.07],
                7,
            )
            for level in (0.15, 0.83):
                stud("Brass", (x, -z - 0.048, h * level), (0.034, 0.024, 0.034))
        for j in (-1, 1):
            tube(
                "Brass",
                [
                    (j * (half - 0.17), -z - 0.012, h * 0.79),
                    (j * 0.52 * half, -z - 0.012, h * 0.24),
                    (0, -z - 0.012, h * 0.76),
                ],
                [0.024, 0.024],
                6,
            )
    for i in lips:
        z, h = profile[i]
        rod("Brass", (-half, -z, h - 0.031), (half, -z, h - 0.031), 0.031, 12)
    if ledge:
        box("Slate", (half - 0.385, 0, 1.172), (0.34, 2, 0.104))
        box("Brass", (half - 0.385, 0, 1.232), (0.36, 2.016, 0.036), 0.009)


def quarter():
    ramp(
        4,
        [(-1.5 + 2.2 * sin(i * pi / 48), 2 * (1 - cos(i * pi / 48))) for i in range(25)]
        + [(0.9, 2), (1.1, 2), (1.3, 2), (1.5, 2)],
        [24],
    )


def kicker():
    ramp(3, [(-1.6 + i * 0.16, 1.35 * (i / 20) ** 2) for i in range(21)])


def mirrored(half):
    return half + [(-z, h) for z, h in reversed(half[:-1])]


def spine():
    ramp(
        4,
        mirrored(
            [
                (-2.2 + 2.2 * sin(i * pi / 40), 1.8 * (1 - cos(i * pi / 40)))
                for i in range(21)
            ]
        ),
        [20],
    )


def funbox():
    ramp(
        5,
        mirrored([(-3 + i * 0.2, 1.12 * min(1, i / 10)) for i in range(16)]),
        ledge=True,
    )


def generate(name, build, folder):
    global materials, rng
    base.reset_scene()
    rng = Random(name)
    new_mesh()
    materials = []
    for m, c in palette.items():
        metal = m in ("Brass", "Iron")
        glow = m in ("Water", "LanternGlass", "LanternBulb", "PergolaBulb")
        mat = base.make_material(
            m,
            0xFFFFFF if m in ("Bark", "Brass") else c,
            0.32 if metal or glow or m == "Glass" else 0.74,
            0.74 if metal else 0,
            emission_hex=c if glow else None,
            emission_strength=0.16
            if m == "Water"
            else 6
            if m == "LanternBulb"
            else 1.4,
            alpha=0.39 if m == "LanternGlass" and name == "lamp_post" else 1,
        )
        materials.append(mat)
    build()
    finish(name)
    for index in {
        p.material_index for o in bpy.context.scene.objects for p in o.data.polygons
    }:
        m = names[index]
        kind = "Canopy" if name.startswith("tree_") and m == "Moss" else surface[m]
        texture(materials[index], kind, m == "Brass")
    destination = models / folder / (name + ".glb")
    destination.parent.mkdir(exist_ok=True)
    base.ground_and_center_scene(center_xy=True)
    bpy.ops.export_scene.gltf(
        filepath=str(destination),
        export_format="GLB",
        export_apply=True,
        export_vertex_color="NAME",
        export_vertex_color_name="Forest",
        export_all_vertex_colors=False,
        export_texcoords=True,
    )
    data = destination.read_bytes()
    size = len(data)
    doc = json.loads(data[20 : 20 + struct.unpack_from("<I", data, 12)[0]])
    tris = sum(
        doc["accessors"][p["indices"]]["count"] // 3
        for obj in doc["meshes"]
        for p in obj["primitives"]
    )
    low, high = [float("inf")] * 3, [float("-inf")] * 3
    for node in doc["nodes"]:
        assert "matrix" not in node and "rotation" not in node and "scale" not in node
        for primitive in doc["meshes"][node["mesh"]]["primitives"]:
            assert "NORMAL" in primitive["attributes"]
            points = doc["accessors"][primitive["attributes"]["POSITION"]]
            for i, shift in enumerate(node.get("translation", (0, 0, 0))):
                low[i] = min(low[i], points["min"][i] + shift)
                high[i] = max(high[i], points["max"][i] + shift)
    print("CHECK", name, tris, size, low, high)
    assert size <= 450 * 1024 and tris < 10000
    assert len(doc.get("images", [])) >= 2 and len(doc.get("textures", [])) >= 2
    assert all(
        "bufferView" in image and image["mimeType"] == "image/png"
        for image in doc["images"]
    )
    for material in doc["materials"]:
        assert (
            "normalTexture" in material
            and {"baseColorTexture", "metallicRoughnessTexture"}
            <= material["pbrMetallicRoughness"].keys()
        )
    assert all(
        "TEXCOORD_0" in p["attributes"]
        for obj in doc["meshes"]
        for p in obj["primitives"]
    )
    assert abs(low[1]) < 1e-6 and all(abs(low[i] + high[i]) < 1e-6 for i in (0, 2))
    assert all(
        "COLOR_0" in p["attributes"] and "COLOR_1" not in p["attributes"]
        for obj in doc["meshes"]
        for p in obj["primitives"]
    )
    if name.startswith("tree_"):
        assert high[1] == (18 if name == "tree_oak" else 24)
    if name == "park_arch":
        for obj in bpy.context.scene.objects:
            for edge in obj.data.edges:
                a, b = sorted(
                    (obj.data.vertices[i].co + obj.location for i in edge.vertices),
                    key=lambda p: p.x,
                )
                if a.x > 1.5 or b.x < -1.5:
                    continue
                for p, q in ((a, b), (b, a)):
                    z = (
                        p.z
                        if abs(p.x) <= 1.5
                        else p.lerp(q, (1.5 - abs(p.x)) / -abs(q.x - p.x)).z
                    )
                    assert z >= 2.9
    if "--preview" in sys.argv and (
        sys.argv[-1] == "--preview"
        or name in sys.argv[sys.argv.index("--preview") + 1 :]
    ):
        render(name, destination)


def render(name, path):
    base.reset_scene()
    bpy.ops.import_scene.gltf(filepath=str(path))
    scene = bpy.context.scene
    points = [
        o.matrix_world @ Vector(v)
        for o in scene.objects
        if o.type == "MESH"
        for v in o.bound_box
    ]
    target = Vector((0, 0, max(p.z for p in points) * 0.5))
    bpy.ops.object.camera_add()
    cam = scene.camera = bpy.context.object
    direction = Vector(
        (
            0.47,
            1 if name in ("quarter_pipe", "launch_kicker") else -1,
            0.18
            if name in ("tree_oak", "tree_pine", "park_arch", "lamp_post")
            else 0.39,
        )
    ).normalized()
    cam.location = target + direction * 48
    cam.rotation_euler = (-direction).to_track_quat("-Z", "Y").to_euler()
    cam.data.type = "ORTHO"
    cam.data.ortho_scale = 2.2 * max(
        abs(v)
        for p in points
        for v in (cam.rotation_euler.to_matrix().transposed() @ (p - target))[:2]
    )
    scene.world = bpy.data.worlds.new("Sky")
    scene.world.color = (0.38, 0.47, 0.62)
    for loc, power, color in [
        ((-4, -5, 7), 4, (1, 0.82, 0.59)),
        ((2, 4, 4), 5, (1, 0.94, 0.71)),
    ]:
        bpy.ops.object.light_add(type="SUN", location=loc)
        sun = bpy.context.object
        sun.rotation_euler = (-Vector(loc)).to_track_quat("-Z", "Y").to_euler()
        sun.data.energy = power
        sun.data.angle = 0.22
        sun.data.color = color
    scene.render.engine = "CYCLES"
    scene.cycles.samples = 2
    scene.cycles.max_bounces = 3
    scene.cycles.use_denoising = True
    scene.render.resolution_x = scene.render.resolution_y = (
        640
        if name
        in {
            "launch_kicker",
            "spine_ramp",
            "grind_rail",
            "bush",
            "planter",
            "lamp_post",
            "pergola",
        }
        else 1024
    )
    scene.render.resolution_percentage = 100
    scene.render.filepath = "/tmp/gnome-ext-preview/" + name + ".png"
    bpy.ops.render.render(write_still=True)


for name, build in {
    "quarter_pipe": quarter,
    "launch_kicker": kicker,
    "funbox": funbox,
    "spine_ramp": spine,
    "grind_rail": rail,
    "park_arch": arbor,
    "moss_boulder": boulder,
}.items():
    generate(name, build, "skatepark")

for name, build in {
    "tree_oak": lambda: tree(False),
    "tree_pine": lambda: tree(True),
    "bush": foliage,
    "planter": lambda: foliage(True),
    "bench": bench,
    "lamp_post": lamp,
    "pergola": lambda: arbor(True),
    "fountain": fountain,
    "car": car,
}.items():
    generate(name, build, "exterior")
