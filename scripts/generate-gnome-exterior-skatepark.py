import itertools
import json
import runpy
import struct
from math import cos, pi, sin, tau
from pathlib import Path
from random import Random
from types import SimpleNamespace

import bmesh
from mathutils import Vector

base = SimpleNamespace(**runpy.run_path(str(Path(__file__).with_name("generate-blender-exterior.py"))))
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
    "Cap": 0xDA5833,
    "CarPaintMat": 0x9E3D28,
    "Glass": 0x28505A,
    "Water": 0x41C6DB,
    "LanternGlass": 0xFFCA67,
    "PergolaBulb": 0xFFB94D,
}
names = list(palette)


def tube(m, path, radii, n=8, **kwargs):
    base.add_swept_tube(mesh, list(map(Vector, path)), radii, sides=n, mat_index=names.index(m), **kwargs)


def rod(m, a, b, r, n=8):
    tube(m, [a, b], [r, r], n)


def box(m, p, size, bevel=0.025, angle=0):
    base.add_beveled_box(mesh, Vector(p), size, bevel, (angle, 0, 0), names.index(m))


def turn(m, x, y, profile, n=12, **kwargs):
    base.add_revolved_profile(mesh, (x, y), profile, sides=n, mat_index=names.index(m), **kwargs)


def blob(m, p, size, detail=1, rough=0.09):
    verts = bmesh.ops.create_icosphere(mesh, subdivisions=detail, radius=1)["verts"]
    for v in verts:
        v.co = Vector(p) + v.co * Vector(size) * rng.uniform(1 - rough, 1 + rough)
        for f in v.link_faces:
            f.material_index = names.index(m)
            f.smooth = True


def polar(a, r, h, x=0, y=0):
    return x + cos(a) * r, y + sin(a) * r, h


def mushroom(x, y, z, s):
    tube("Cream", [(x, y, z), (x + 0.03 * s, y, z + 0.2 * s)], [0.052 * s, 0.032 * s], 6)
    turn(
        "Cap",
        x + 0.03 * s,
        y,
        [(r * s, z + h * s) for r, h in [(0, 0.15), (0.135, 0.16), (0.095, 0.24), (0, 0.27)]],
        7,
    )
    for i in range(3):
        blob("Cream", polar(i * 2.1, 0.07 * s, z + 0.245 * s, x + 0.03 * s, y), (0.021 * s,) * 3)


def rock(x, y, z, s):
    blob("Granite", (x, y, z + 0.33 * s), (0.66 * s, 0.57 * s, 0.49 * s), 2, 0.16)
    blob("Moss", (x, y, z + 0.64 * s), (0.56 * s, 0.47 * s, 0.23 * s), 2, 0.17)
    for i in range(5):
        blob(
            "Lime" if i % 3 == 0 else "Moss",
            polar(i * 1.25, 0.44 * s, z + 0.64 * s, x, y),
            (0.19 * s, 0.15 * s, 0.14 * s),
        )


def boulder():
    for x, y, s in [(-0.25, 0.07, 1.3), (0.57, 0.2, 0.9), (0.3, -0.48, 0.55), (-0.86, -0.38, 0.42)]:
        rock(x, y, 0, s)
    for i in range(4):
        mushroom(-0.6 + i * 0.21, -0.65, 0.01, rng.uniform(0.55, 1.1))
    for v in mesh.verts:
        v.co.z = max(0, v.co.z)


def foliage(planter=False):
    z = 0.72 if planter else 0.04
    if planter:
        turn(
            "Bark",
            0,
            0,
            [(0, 0), (0.62, 0), (0.49, 0.29), (0.54, 0.77), (0.43, 0.8), (0.41, 0.69), (0, 0.69)],
            24,
            flutes=9,
            flute_amp=0.14,
            flute_z_range=(-0.3, 1),
        )
        turn("Honey", 0, 0, [(0.54, 0.77), (0.49, 0.81), (0.43, 0.8)], 24)
        for i in range(10):
            a = i * tau / 10
            tube(
                "Heartwood",
                [polar(a, 0.56, 0.05), polar(a + 0.1, 0.46, 0.39), polar(a, 0.51, 0.76)],
                [0.09, 0.043, 0.027],
                5,
            )
            blob("Moss", polar(a, 0.51, 0.12), (0.18, 0.16, 0.13))
    else:
        for i in range(7):
            blob("Shade" if i % 2 else "Fern", polar(i, 0.31, 0.16), (0.38, 0.37, 0.21), 2, 0.16)
    for i in range(13):
        a = i * 2.4
        h = rng.uniform(0.49, 0.81)
        length = rng.uniform(0.51, 0.91)

        def stem(t, a=a, length=length, h=h):
            return Vector(polar(a, length * t, z + h * (1.9 * t - 1.42 * t * t)))

        tube("Leaf", [stem(j / 5) for j in range(6)], [0.021, 0.003], 4)
        for j in range(1, 7):
            t = j / 7
            for side in (-1, 1):
                mid = stem(t)
                end = mid + Vector(polar(a + side * 0.93, 0.24 * (1 - 0.63 * t), 0.09 - 0.13 * t))
                wing = Vector(polar(a - side * 0.64, 0.049 * (1 - 0.6 * t), 0))
                ridge = mid.lerp(end, 0.48)
                points = [mid, ridge + wing, end, ridge - wing, ridge + Vector((0, 0, 0.036))]
                verts = [mesh.verts.new(p) for p in points]
                for k in range(4):
                    f = mesh.faces.new((verts[k], verts[(k + 1) % 4], verts[4]))
                    f.material_index = names.index(("Leaf", "Fern", "Lime")[i % 3])
        if i % 2 == 0:
            tip = polar(a, 0.37, z + h + 0.05)
            rod("Fern", (0, 0, z), tip, 0.014, 5)
            for j in range(5):
                blob(
                    "LanternGlass" if planter else "Berry",
                    polar(j * 1.26, 0.056, tip[2] + 0.025 * sin(j * 3), *tip[:2]),
                    (0.045, 0.044, 0.058),
                )
            if planter:
                blob("Cream", tip, (0.055,) * 3)
    if not planter:
        for i in range(3):
            mushroom(-0.25 + i * 0.2, -0.68, 0, 0.76 + i * 0.24)
        for v in mesh.verts:
            v.co.z = max(0, v.co.z)


def tree(pine):
    height, radius, reach = (22, 0.76, 1.75) if pine else (16.6, 1.02, 2.25)

    def axis(t):
        return Vector((sin(t * 10) * 0.29 * t, sin(t * 14) * 0.37 * t, height * t))

    levels = [0, 0.045, 0.12, 0.23, 0.33, 0.41, 0.5, 0.61, 0.72, 0.83, 0.94]
    widths = [1.46, 1.18, 1, 0.92, 0.84, 0.73, 0.6, 0.48, 0.36, 0.25, 0.07]
    tube(
        "Bark",
        [axis(t) for t in levels],
        [radius * w for w in widths],
        32,
        flute_count=12,
        flute_amp=0.17,
        flute_twist=5,
        flat_ground_start=True,
    )
    for i in range(13):
        a = i * tau / 13
        path = [
            axis(t) + Vector(polar(a + 0.24 * sin(t * 9 + a), radius * w * 0.97, 0))
            for t, w in zip(levels[:7], widths)
        ]
        tube(
            "Heartwood" if i % 3 else "Crevice",
            path,
            [0.12, 0.13, 0.084, 0.11, 0.07, 0.045, 0.012],
            5,
            flat_ground_start=True,
        )
    for i in range(9):
        a = i * tau / 9
        r = reach * rng.uniform(0.86, 1)
        path = [
            polar(a, radius * 0.61, 2.6),
            polar(a + 0.13, radius, 1.03),
            polar(a, r * 0.77, 0.39),
            polar(a - 0.18, r, 0.025),
        ]
        tube("Bark", path, [0.32, 0.42, 0.32, 0.056], 8)
        tube(
            "Moss",
            [(x, y, h + d) for (x, y, h), d in zip(path, [0, 0.25, 0.28, 0.05])],
            [0.05, 0.21, 0.17, 0.025],
            6,
        )
        blob("Moss", polar(a + 0.25, r * 0.78, 0.15), (0.36, 0.31, 0.23))
    if pine:
        for i in range(9):
            h = 6.7 + i * 1.62
            r = 3.86 - i * 0.345
            x, y, _ = axis(h / height)
            for j in range(7):
                a = i * 2.4 + j * tau / 7
                span = r * rng.uniform(0.86, 1.12)
                start = polar(a, 0.08, h + 0.83, x, y)
                mid = polar(a, span * 0.55, h + 0.14, x, y)
                end = polar(a + 0.09, span, h + rng.uniform(-0.45, 0.38), x, y)
                if i < 4:
                    tube("Bark", [start, mid, end], [0.18, 0.12, 0.025], 5)
                tube(
                    ("Shade", "Fern", "Fern", "Leaf")[(i // 3 + j % 2)],
                    [(x, y, h + 1.35), mid, end],
                    [0.48, span * 0.46, 0.045],
                    7,
                    scale_y=0.57,
                )
            turn("Fern", x, y, [(0, h - 0.3), (r * 0.62, h + 0.17), (0, h + 2.35)], 12)
        turn("Leaf", 0, 0, [(0, 19), (0.95, 19.5), (0.53, 20.8), (0, 22.3)], 12)
    else:
        for i in range(12):
            a = i * 2.4
            h = 8.15 + i * 0.56
            r = rng.uniform(3.35, 4.52) if i < 8 else (12 - i) * 0.75
            fork = polar(a - 0.23, r * 0.57, h - 1.67)
            tip = polar(a, r, h)
            tube(
                "Bark",
                [axis((h - 3.85) / height), polar(a - 0.28, r * 0.36, h - 2.78), fork, tip],
                [0.55, 0.39, 0.255, 0.08],
                8,
            )
            tube(
                "Heartwood",
                [fork, polar(a + 0.31, r * 0.72, h - 0.71), polar(a + 0.44, r * 0.95, h + 0.11)],
                [0.24, 0.15, 0.044],
                6,
            )
            blob("Shade", tip, (2.25, 2.16, 1.43), 2, 0.18)
            for j in range(5):
                p = polar(a + j * 1.26, 1.34, h + rng.uniform(0.18, 1.27), *tip[:2])
                blob(
                    ("Fern", "Leaf", "Fern", "Lime", "Leaf")[j],
                    p,
                    (1.59, 1.44, 1.13),
                    2 if j == 0 else 1,
                    0.16,
                )
        blob("Leaf", (0, 0, 15.2), (2.7, 2.4, 1.58), 2, 0.15)
    for v in mesh.verts:
        v.co.z = max(0, v.co.z)


def lantern(x, y, h, s=1, m="LanternGlass", simple=False):
    if simple:
        blob(m, (x, y, h), (0.19 * s, 0.19 * s, 0.29 * s))
        turn("Brass", x, y, [(0, h + 0.13 * s), (0.3 * s, h + 0.17 * s), (0, h + 0.39 * s)], 6)
        return
    for mat, profile in [
        ("Brass", [(0, -0.32), (0.19, -0.25), (0.2, -0.21), (0, -0.21)]),
        (m, [(0, -0.22), (0.15, -0.22), (0.21, 0.14), (0.16, 0.21), (0, 0.21)]),
        ("Iron", [(0, 0.16), (0.3, 0.16), (0.28, 0.2), (0.08, 0.38), (0, 0.4)]),
        ("Moss", [(0.25, 0.236), (0.12, 0.365), (0, 0.4)]),
        ("Brass", [(0, 0.37), (0.064, 0.41), (0, 0.5)]),
    ]:
        turn(mat, x, y, [(r * s, h + d * s) for r, d in profile], 8)
    for j in range(4):
        a = pi / 4 + j * pi / 2
        rod(
            "Brass",
            polar(a, 0.155 * s, h - 0.23 * s, x, y),
            polar(a, 0.223 * s, h + 0.17 * s, x, y),
            0.018 * s,
            5,
        )


def post(x, y, h, simple=False):
    turn("Granite", x, y, [(0, 0), (0.38, 0), (0.35, 0.25), (0.28, 0.42), (0, 0.42)], 8, smooth=False)
    tube(
        "Bark",
        [(x, y, 0.29), (x + 0.07, y, 0.93), (x - 0.05, y, h * 0.66), (x, y, h)],
        [0.215, 0.16, 0.14, 0.19],
        10 if simple else 14,
        flute_count=5 if simple else 7,
        flute_amp=0.15,
    )
    for z in [0.41, h - 0.12] if simple else [0.41, 0.54, h - 0.26, h - 0.12]:
        turn(
            "Brass",
            x,
            y,
            [(0.13, z), (0.218, z + 0.014), (0.21, z + 0.065), (0.14, z + 0.08)],
            7 if simple else 10,
        )
    for i in range(2 if simple else 4):
        blob("Moss", polar(i * 1.6, 0.24, 0.14, x, y), (0.19, 0.16, 0.16))


def lamp():
    post(0, 0.27, 3.54)
    tube(
        "Iron",
        [(0, 0.26, 2.74), (0, 0.22, 3.41), (0, -0.04, 3.62), (0, -0.39, 3.55), (0, -0.56, 3.29)],
        [0.085, 0.09, 0.07, 0.058, 0.032],
        10,
    )
    tube("Brass", [(0, 0.24, 2.8), (0, 0.07, 3.15), (0, -0.22, 3.34), (0, -0.49, 3.4)], [0.044, 0.027], 7)
    lantern(0, -0.56, 2.88)
    lantern(0, 0.692, 2.39, 0.56)
    tube("Iron", [(0, 0.29, 2.91), (0, 0.65, 2.83), (0, 0.692, 2.61)], [0.056, 0.026])
    blob("Moss", (0, 0.27, 3.53), (0.22, 0.22, 0.123), 2)


def arbor(pergola=False):
    half = 1.65 if pergola else 2.45
    for y in [-1.09, 1.09] if pergola else [0]:
        for side in (-1, 1):
            x = side * half
            post(x, y, 3.3, pergola)
            tube(
                "Heartwood",
                [(x, y, 1.89), (x * 0.91, y, 2.6), (x * 0.73, y, 3.04), (x * 0.4, y, 3.46)],
                [0.15, 0.132, 0.11, 0.08],
                9,
            )
            rod("Brass", (x * 0.73, y, 3.37), (x * 0.73, y, 2.94), 0.021)
            lantern(x * 0.73, y, 2.76, 0.64, "PergolaBulb", pergola)
        path = [(half * j / 5, y, 3.68 - 0.49 * (j / 5) ** 2) for j in range(-6, 7)]
        tube(
            "Bark",
            path,
            [0.12, 0.25, 0.19, 0.25, 0.12],
            8 if pergola else 12,
            flute_count=4 if pergola else 6,
            flute_amp=0.1,
        )
        for j, (x, _, h) in enumerate(path):
            blob("Moss", (x, y, h + 0.18), (0.44, 0.34, 0.235), 1, 0.16)
            if j % 3:
                tube(
                    "Leaf",
                    [
                        (x, y - 0.16, h + 0.24),
                        (x + 0.06, y - 0.23, h),
                        (x, y - 0.21, h - rng.uniform(0.25, 0.68)),
                    ],
                    [0.12, 0.075, 0.009],
                    5,
                )
        cable = [(half * 0.73 * j / 6, y, 3.09 + 0.18 * (j / 6) ** 2) for j in range(-6, 7)]
        tube("Iron", cable, [0.014, 0.014], 4)
        for p in cable[1 : -1 : 2 if pergola else 1]:
            blob("PergolaBulb", p, (0.052, 0.052, 0.075))
    if pergola:
        for i in range(-3, 4):
            box("Oak", (i * 0.54, 0, 3.82 - 0.053 * i * i), (0.15, 2.95, 0.16))
    else:
        for j in (-1, 1):
            for i in (-1, 1):
                rock(j * 2.52, 0.29 * i, 0, 0.68)
        for v in mesh.verts:
            v.co.z = max(v.co.z, 0)


def bench():
    for x in (-0.81, 0.81):
        box("Granite", (x, 0, 0.2), (0.36, 0.69, 0.4), 0.079)
        tube("Heartwood", [(x, 0.18, 0.25), (x, 0.32, 0.6), (x, 0.46, 1.19)], [0.085, 0.065], 9)
        tube("Bark", [(x, -0.21, 0.43), (x, -0.22, 0.7), (x, 0.11, 0.75), (x, 0.35, 0.72)], [0.061, 0.049], 8)
        for i in range(4):
            blob("Moss", (x + 0.12 * sin(i * 2), -0.28, 0.12 + i * 0.048), (0.124, 0.15, 0.13), 2)
    for i in range(6):
        h = 0.46 if i < 3 else 0.69 + (i - 3) * 0.204
        y = (i - 1) * 0.224 if i < 3 else 0.26 + (i - 3) * 0.06
        path = [(j * 0.29, y + 0.052 * cos(j * 0.8), h + 0.067 * (j / 4) ** 2) for j in range(-4, 5)]
        tube(
            ("Oak", "Honey")[i % 2],
            path,
            [0.11, 0.12, 0.11],
            10,
            scale_y=0.49 if i < 3 else 1,
            scale_x=1 if i < 3 else 0.48,
        )
        for x in (-0.81, 0.81):
            blob("Brass", (x, y - 0.034, h + 0.031 if i >= 3 else h + 0.078), (0.027,) * 3)


def fountain():
    turn("Slate", 0, 0, [(0, 0), (1.36, 0), (1.46, 0.13), (1.34, 0.23), (0, 0.23)], 24)
    turn(
        "Granite",
        0,
        0,
        [(0, 0.19), (1.31, 0.19), (1.51, 0.59), (1.48, 0.69), (1.26, 0.69), (1.19, 0.43), (0, 0.43)],
        32,
    )
    turn("Brass", 0, 0, [(1.45, 0.46), (1.502, 0.52), (1.46, 0.55)], 32)
    turn("Water", 0, 0, [(0, 0.573), (1.26, 0.573)], 48, smooth=False)
    turn("Lichen", 0, 0, [(0, 0.49), (0.55, 0.55), (0.39, 0.75), (0.24, 1.46), (0.37, 1.58), (0, 1.67)], 16)
    turn("Brass", 0, 0, [(0, 1.58), (0.25, 1.61), (0.22, 1.79), (0.08, 1.95), (0, 2.04)], 12)
    for j in range(4):
        a = j * pi / 2
        tube("Brass", [polar(a, 0.2, 1.35), polar(a, 0.51, 1.48), polar(a, 0.62, 1.42)], [0.1, 0.07, 0.095])
        tube(
            "Water",
            [polar(a, 0.62 + 0.42 * t, 1.42 - 0.85 * t * t) for t in (i / 8 for i in range(9))],
            [0.068, 0.036, 0.055],
        )
        blob("Water", polar(a, 1.04, 0.58), (0.17, 0.18, 0.059), 2)
    for i in range(24):
        a = i * tau / 24
        if i % 6 < 4:
            blob("Moss", polar(a, 1.39, 0.678), (0.24, 0.18, 0.084))
        blob("Brass", polar(a, 1.49, 0.554), (0.048, 0.048, 0.075))


def finish(name, origin=(0, 0, 0)):
    global mesh
    obj = base.create_mesh_object(name, mesh, materials)
    obj.location = origin
    mesh = bmesh.new()


def car():
    for side in (-1, 1):
        for front in (-1, 1):
            for m, r, w in [("Iron", 0.32, 0.132), ("Oak", 0.234, 0.14), ("Brass", 0.114, 0.159)]:
                rod(m, (-w, 0, 0), (w, 0, 0), r, 16)
            for j in range(6):
                a = j * pi / 3
                rod("Brass", (side * 0.142, 0, 0), (side * 0.142, 0.21 * cos(a), 0.21 * sin(a)), 0.021, 5)
            finish(
                "Wheel_" + ("F" if front < 0 else "R") + ("L" if side < 0 else "R"),
                (side * 0.64, front * 0.87, 0.32),
            )
    blob("CarPaintMat", (0, 0, 0.583), (0.748, 1.536, 0.415), 3, 0)
    blob("Glass", (0, 0.119, 0.872), (0.65, 0.97, 0.626), 2, 0)
    blob("Oak", (0, 0.23, 1.31), (0.657, 0.844, 0.257), 2, 0.02)
    for side in (-1, 1):
        x = side * 0.594
        for y in (-0.87, 0.87):
            tube(
                "Heartwood",
                [(x, y + 0.44 * cos(i * pi / 10), 0.34 + 0.401 * sin(i * pi / 10)) for i in range(11)],
                [0.081, 0.092, 0.078],
                8,
                scale_x=2.3,
            )
        tube("Brass", [(x, -0.94, 0.72), (x, 0.16, 0.827), (x, 1.04, 0.708)], [0.04, 0.046])
        rod("Oak", (x, 0.14, 0.75), (x * 0.91, 0.14, 1.34), 0.055)
        rod("Brass", (side * 0.37, -1.05, 0.72), (side * 0.37, -1.341, 0.72), 0.161, 12)
        blob("LanternGlass", (side * 0.37, -1.341, 0.72), (0.135, 0.082, 0.135), 2, 0)
        blob("Berry", (side * 0.39, 1.23, 0.61), (0.116, 0.095, 0.086))
        tube(
            "Brass",
            [(side * 0.23, -0.54, 1.32), (side * 0.34, -0.6, 1.69), (side * 0.48, -0.74, 1.79)],
            [0.027, 0.017],
            6,
        )
        blob("LanternGlass", (side * 0.48, -0.74, 1.79), (0.064,) * 3)
    for i in range(-3, 4):
        rod("Brass", (i * 0.043, -1.489, 0.48), (i * 0.043, -1.489, 0.67), 0.014, 5)


def rail():
    rod("Brass", (-2.25, 0, 0.49), (2.25, 0, 0.49), 0.06, 12)
    for x in (-1.91, 0, 1.91):
        box("Granite", (x, 0, 0.067), (0.49, 0.54, 0.134), 0.04)
        turn(
            "Oak",
            x,
            0,
            [(0, 0.13), (0.136, 0.13), (0.095, 0.22), (0.077, 0.38), (0.102, 0.47), (0, 0.47)],
            12,
            flutes=6,
            flute_amp=0.15,
            flute_z_range=(0.12, 0.47),
        )
        for h in (0.155, 0.387):
            turn("Brass", x, 0, [(0.06, h), (0.122, h + 0.012), (0.119, h + 0.048), (0.079, h + 0.06)], 10)
        for s in (-1, 1):
            rod("Heartwood", (x, 0, 0.19), (x + s * 0.238, 0, 0.455), 0.042)
            for d in (-1, 1):
                blob("Brass", (x + s * 0.17, d * 0.17, 0.136), (0.032,) * 3)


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
        for j, m in enumerate(["Oak", "Brass", "Heartwood", wood, wood, "Heartwood", "Brass", "Oak"]):
            face([a[j], a[j + 1], b[j + 1], b[j]], m, i not in lips and i + 1 not in lips)
    floors = []
    skirts = []
    for side in (-1, 1):
        rim = [row[0 if side < 0 else -1] for row in rows]
        edge = [
            v if v.co.z == 0 else mesh.verts.new((side * (half - 0.11), v.co.y, v.co.z * 0.93)) for v in rim
        ]
        floor = [v if v.co.z == 0 else mesh.verts.new((v.co.x, v.co.y, 0)) for v in edge]
        skirts.append(edge)
        floors.append(floor)
        for i, (a, b) in enumerate(itertools.pairwise(edge)):
            face(list(dict.fromkeys([rim[i], rim[i + 1], b, a])), "Heartwood")
            face(
                list(dict.fromkeys([a, b, floor[i + 1], floor[i]])),
                ("Granite", "Granite", "Slate", "Granite")[i % 4],
            )
        for j, (z, h) in enumerate(profile[1:-1], 1):
            if h < 0.32 or j % 3:
                continue
            if min(z - profile[j - 1][0], profile[j + 1][0] - z) < 0.046:
                continue
            x = side * (half - 0.068)
            box("Heartwood", (x, -z, h * 0.43), (0.102, 0.116, h * 0.86), 0.016)
            blob("Brass", (side * (half - 0.078), -z, h * 0.9), (0.037, 0.037, 0.014))
            if j % 6 == 0:
                for k in range(3):
                    blob("Moss", (side * (half - 0.066), -z + 0.117 * (k - 1), 0.093), (0.059, 0.116, 0.084))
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
        face(rows[-1] + [skirts[1][-1], floors[1][-1], floors[0][-1], skirts[0][-1]], "Heartwood")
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
        4, mirrored([(-2.2 + 2.2 * sin(i * pi / 40), 1.8 * (1 - cos(i * pi / 40))) for i in range(21)]), [20]
    )


def funbox():
    ramp(5, mirrored([(-3 + i * 0.2, 1.12 * min(1, i / 10)) for i in range(16)]), ledge=True)


def generate(name, build, folder):
    global mesh, materials, rng
    base.reset_scene()
    rng = Random(name)
    mesh = bmesh.new()
    materials = []
    for m, c in palette.items():
        metal = m in ("Brass", "Iron")
        glow = m in ("Water", "LanternGlass", "PergolaBulb")
        mat = base.make_material(
            m,
            c,
            0.32 if metal or glow or m == "Glass" else 0.74,
            0.74 if metal else 0,
            emission_hex=c if glow else None,
            emission_strength=0.16 if m == "Water" else 2.1,
        )
        materials.append(mat)
    build()
    finish(name)
    destination = models / folder / (name + ".glb")
    destination.parent.mkdir(exist_ok=True)
    path, size, _ = base.export_current_glb(str(destination))
    data = Path(path).read_bytes()
    doc = json.loads(data[20 : 20 + struct.unpack_from("<I", data, 12)[0]])
    tris = sum(
        doc["accessors"][p["indices"]]["count"] // 3 for obj in doc["meshes"] for p in obj["primitives"]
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
    print("CHECK", name, tris, low, high)
    assert 0 < size < 450000
    assert 0 < tris <= (7000 if name.startswith("tree_") else 4000)
    assert abs(low[1]) < 1e-6 and all(abs(low[i] + high[i]) < 1e-6 for i in (0, 2))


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
