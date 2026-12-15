import json
import struct
import sys
from functools import cache
from importlib import import_module
from math import cos, exp, pi, sin, sqrt, tau
from pathlib import Path

import bmesh
import bpy
import numpy as np
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree

sys.path.insert(0, str(Path(__file__).parent))
sys.dont_write_bytecode = True
base = import_module("generate-blender-furniture")
box, rod, pipe, lathe = base.box, base.rod, base.pipe, base.lathe
angles, sides, material = base.angles, base.sides, base.material
walnut = material("Chestnut", "884727", 0.41)
bark = material("Smoked oak", "512C21", 0.45)
oak = material("Honey oak", "DB9650", 0.44)
brass = material("Antique brass", "E6AD54", 0.32, 0.69)
pine = material("Pine enamel", "18483B", 0.33, coat=0.22)
moss = material("Moss velvet", "789447", 0.89)
linen = material("Flax", "FFE2AC", 0.81)
amber = material("LanternBulb", "FFB53D", 0.23, glow=1.6)
fern = material("Fern", "488348", 0.66)
lime = material("New growth", "AED05D", 0.68)
stone = material("River stone", "857766", 0.7)
hide = material("Saddle leather", "AB5130", 0.53)
cord = material("Waxed thread", "E6B875", 0.76)
lichen = material("Lichen", "91A544", 0.95)
base.wood, base.dark_wood, base.oak = walnut, bark, oak
base.silver = base.chrome = base.gold = brass
base.black, base.midnight, base.terrazzo = bark, walnut, pine
base.slate, base.boucle, base.sage = pine, moss, fern
base.oat, base.glass, base.ash = linen, pine, stone
base.book_palette = [base.terra, pine, oak, fern, linen, bark, base.ochre, moss]


def forest_material(name, color, *args, **kwargs):
    colors = {
        "ArcadeScreenMat": "30C28B",
        "SynthGlowMat": "6DE5A2",
        "VendingGlowMat": "FFBE52",
        "AquariumGlowMat": "54C098",
        "PingPongTopMat": "246253",
        "TravertineMat": "998671",
        "SpinGlowMat": "53C789",
        "CoralRoseMat": "ED7754",
    }
    return material(name, colors.get(name, color), *args, **kwargs)


base.material = forest_material


def pebble(mat, pos, size, n=8):
    obj = lathe(mat, pos, [(-0.98, 0.25), (-0.58, 0.82), (0, 1), (0.58, 0.82), (0.98, 0.25)], n)
    obj.scale = size
    return obj


def small_box(mat, pos, size, r=0.01, tilt=0, roll=0, yaw=0, sub=0, segments=2):
    if size == (1.46, 0.48, 0.036):
        size = (1.348, 0.44, 0.036)
        for s in sides:
            box(walnut, (s * 0.687, 0, pos[2] - 0.036), (0.068, 0.412, 0.036), 0.006, segments=1)
    if size == (0.32, 0.24, 0.038):
        x, y, z = pos
        pos = x, y, 0.957 + 0.038 * round((z - 0.954) / 0.042)
    if size == (0.052, 0.004, 0.010) and roll:
        pos = pos[0], pos[1], pos[2] + 0.004
    if size[:2] == (0.074, 0.28):
        x, y, z = pos
        h = size[2]
        if roll:
            z += 0.028 * abs(sin(roll)) - (h / 2 - 0.009) * (1 - cos(roll))
            pos = x, y, z
        for u in (-0.36, 0.18 + 0.067 * cos(17 * x), 0.38):
            box(
                brass if u < 0 else cord,
                (x + h * u * sin(roll), y - 0.142, z + h * u * cos(roll)),
                (0.071, 0.009, 0.006),
                0,
                roll=roll,
            )
        return box(mat, pos, size, 0.009, roll=roll, segments=1)
    if min(size) <= 0.026:
        r = 0
    elif min(size) < 0.06:
        segments = 1
    obj = box(mat, pos, size, r, tilt, roll, yaw, sub, segments)
    if not r:
        for face in obj.data.polygons:
            face.use_smooth = False
    return obj


def turned_rod(mat, a, b, r, end=None, n=12, rim=0):
    if r == 0.016 and b[2] == 1.85 and abs(a[0]) == 0.72:
        b = b[0], b[1], 1.738
    if r == 0.012 and abs(a[0]) == 0.72 and a[1] == -0.23:
        a = a[0], a[1], a[2] - 0.036
        b = b[0], b[1], b[2] - 0.036
    return rod(mat, a, b, r, end, min(6, n) if r < 0.024 else n)


def cabriole(a, b, r_bot, r_top, brass_frac, n):
    start, end = Vector(a), Vector(b)
    delta = end - start
    axis = delta.to_track_quat("Z", "Y")

    def turning(mat, profile):
        obj = lathe(mat, start, [(u * delta.length, r) for u, r in profile], n)
        obj.rotation_euler = axis.to_euler()

    turning(
        brass, [(0, r_bot), (0.034, r_bot * 1.36), (brass_frac, r_bot), (brass_frac + 0.022, r_bot * 1.31)]
    )
    turning(
        walnut,
        [
            (brass_frac, r_bot),
            (0.37, r_bot * 1.51),
            (0.56, r_bot * 1.15),
            (0.73, r_top * 1.18),
            (0.84, r_top * 1.66),
            (0.94, r_top * 1.25),
            (1, r_top * 1.52),
        ],
    )
    turning(brass, [(0.892, r_top * 1.54), (0.92, r_top * 1.48)])


def small_lathe(mat, pos, profile, n=20, **kwargs):
    radius = max(r for z, r in profile)
    return lathe(mat, pos, profile, min(n, 10 if radius < 0.12 else 16) if radius < 0.16 else n, **kwargs)


base.box = small_box
base.rod = turned_rod
base.brass_leg = cabriole
base.lathe = small_lathe
base.pipe = lambda mat, points, r, n=8, closed=False: pipe(
    mat, points, r, min(n, 5) if r < 0.015 else n, closed
)
base.ball = lambda mat, pos, size, n=14: pebble(mat, pos, size, min(n, 6 if max(size) < 0.02 else 8))


def leaf(mat, start, end, width, normal=(0, 0, 1)):
    a, b, up = map(Vector, (start, end, normal))
    mid = a.lerp(b, 0.43)
    side = up.cross(b - a).normalized() * width
    ridge = mid + up * width * 0.55
    base.mesh(
        mat,
        [a, mid - side, b, mid + side, ridge, mid - up * width * 0.24],
        [(i, (i + 1) % 4, 4) for i in range(4)] + [((i + 1) % 4, i, 5) for i in range(4)],
    )


def garland(x, y, z, radius):
    for s in sides:

        def point(t, s=s):
            return (x + s * radius * t, y, z + radius * (0.12 * sin(t * pi) - 0.04 * t))

        pipe(brass, [point(i / 6) for i in range(7)], radius * 0.022, 5)
        for i in range(5):
            a, b, c = point(0.12 + i * 0.16)
            leaf(
                (lime, moss, fern)[i % 3],
                (a, b, c),
                (a + s * 0.24 * radius, b, c + (-1) ** i * 0.19 * radius),
                0.081 * radius,
                (0, -1, 0),
            )
    pebble(brass, (x, y, z), (radius * 0.12, radius * 0.07, radius * 0.14))


def mushroom(x, y, z, r):
    lathe(linen, (x, y, z), [(0, 0.36 * r), (0.62 * r, 0.26 * r), (1.2 * r, 0.38 * r)], 8)
    lathe(amber, (x, y, z + r), [(0, 0.38 * r), (0.12 * r, 0.96 * r), (0.3 * r, 0.86 * r)], 10)
    lathe(
        base.terra,
        (x, y, z + r),
        [(0.16 * r, r), (0.48 * r, 0.83 * r), (0.78 * r, 0.5 * r), (0.86 * r, 0.18 * r)],
        10,
    )
    for t in angles(4):
        pebble(
            linen,
            (x + 0.6 * r * cos(t), y + 0.6 * r * sin(t), z + 1.68 * r),
            (0.13 * r, 0.13 * r, 0.09 * r),
            5,
        )


def plant():
    base.loft(
        walnut,
        [
            [(r * cos(t + z * 0.4), r * sin(t + z * 0.4), z + 0.03 * z * sin(5 * t)) for t in angles(24)]
            for z, r in [(0, 0.27), (0.06, 0.28), (0.13, 0.25), (0.38, 0.243), (0.46, 0.275)]
        ],
    )
    for i, t in enumerate(angles(15)):
        pipe(
            bark if i % 3 else oak,
            [
                (r * cos(t + z * 0.4), r * sin(t + z * 0.4), z)
                for r, z in [(0.272, 0.013), (0.25, 0.131), (0.238, 0.27 + 0.04 * sin(i)), (0.26, 0.429)]
            ],
            0.014 + 0.006 * cos(i),
            6,
        )
    for z, r in [(0.091, 0.287), (0.38, 0.271)]:
        lathe(brass, (0, 0, z), [(0, r - 0.007), (0.005, r), (0.029, r), (0.033, r - 0.008)], 24)
    pebble(lichen, (0, 0, 0.457), (0.27, 0.27, 0.078), 16)
    up = Vector((0, 0, 1))
    for i, t in enumerate(angles(11)):
        v = Vector((cos(t), sin(t), 0))
        side = Vector((-sin(t), cos(t), 0))
        h = 0.26 + 0.69 * (0.5 + 0.5 * cos(2.4 * i)) + 0.084 * sin(i)

        def stem(u, v=v, h=h, side=side, i=i):
            return (
                v * (0.024 + (0.508 - 0.35 * h) * u**1.4)
                + up * (0.51 + h * u + 0.235 * sin(pi * u))
                + side * 0.04 * sin(i + u * 3) * u
            )

        pipe(fern, [stem(j / 8) for j in range(9)], 0.009, 4)
        for j in range(1, 8):
            u = j / 8
            for s in sides:
                start = stem(u + 0.016 * s)
                tangent = (stem(u + 0.08) - stem(u)).normalized()
                length = (0.039 + 0.099 * sin(pi * u)) * (1 + 0.11 * sin(i + j * s))
                normal = side.cross(tangent)
                delta = (side * s + tangent * (0.52 + 0.44 * u)) * length
                span = (tangent - side * s * 0.44) * (0.036 - 0.013 * u)
                a = start + 0.35 * delta - normal * 0.009
                b = start + 0.76 * delta - up * 0.012
                tip = start + delta - up * (0.019 + 0.011 * cos(j + i))
                verts = [
                    start,
                    a - span,
                    b - span * 0.78,
                    tip,
                    b + span * 0.78,
                    a + span,
                    a - normal * 0.016,
                    b - normal * 0.014,
                ]
                faces = [(0, 1, 6), (1, 2, 7, 6), (2, 3, 7), (3, 4, 7), (4, 5, 6, 7), (5, 0, 6)]
                base.mesh(
                    (fern, moss, lichen, lime)[min(3, (j + i % 3) // 3)],
                    verts,
                    faces if s < 0 else [f[::-1] for f in faces],
                )
        leaf(lime, stem(0.91), stem(1.09), 0.024, side)
    for x, y, r in [(-0.13, -0.17, 0.071), (0.035, -0.21, 0.05), (0.19, 0.08, 0.062)]:
        mushroom(x, y, 0.49, r)
    for i, t in enumerate((-2.64, -1.89, -0.79, -0.36, 0.93)):
        v = Vector((cos(t), sin(t), 0))
        p = v * 0.278 + up * (0.64 + 0.077 * sin(4 * i))
        pipe(fern, [v * 0.15 + up * 0.48, v * 0.21 + up * 0.605, p], 0.006, 5)
        for a in angles(5):
            direction = Vector((cos(a), sin(a) * 0.63, sin(a) * 0.78))
            petal = pebble(base.white, p + direction * 0.037, (0.022, 0.015, 0.038), 6)
            petal.rotation_euler = direction.to_track_quat("Z", "Y").to_euler()
        pebble(base.ochre, p + Vector((0, -0.009, 0.009)), (0.019,) * 3)


def beanbag():
    def point(t, r, h):
        fold = sin(9 * t + 1.8 * h + sin(3 * t)) + 0.55 * sin(17 * t - 3 * h)
        pinch = exp(-4 * (fold - 1.25) ** 2)
        radius = r * (1 + 0.037 * sin(3 * t + h) + 0.018 * cos(5 * t) - 0.054 * pinch)
        lift = (0.105 * sin(t) + 0.018 * fold - 0.029 * pinch) * r * h * 5
        return (radius * cos(t), radius * sin(t) + 0.065 * h, h + lift)

    profile = [
        (0.23, 0),
        (0.36, 0),
        (0.419, 0.038),
        (0.462, 0.122),
        (0.475, 0.187),
        (0.461, 0.247),
        (0.437, 0.284),
        (0.427, 0.295),
        (0.422, 0.31),
        (0.415, 0.339),
        (0.392, 0.373),
        (0.35, 0.401),
        (0.296, 0.408),
        (0.24, 0.39),
        (0.18, 0.365),
        (0.108, 0.344),
        (0.059, 0.332),
        (0.026, 0.314),
    ]
    base.loft(moss, [[point(t, r, h) for t in angles(80)] for r, h in profile])
    for r, h, mat in [(0.43, 0.295, cord), (0.425, 0.309, hide), (0.419, 0.038, hide)]:
        pipe(mat, [point(t, r, h) for t in angles(80)], 0.007, 5, True)
    for t in angles(64):
        rod(linen, point(t, 0.44, 0.282), point(t + 0.052, 0.44, 0.282), 0.0026, n=4)
    pebble(hide, (0, 0.021, 0.323), (0.04, 0.04, 0.013), 16)
    for s in sides:
        rod(cord, (s * 0.007, 0.015, 0.335), (s * 0.007, 0.027, 0.335), 0.002, n=5)


def cushion(mat, center, size, back=False, columns=2):
    a, b, c = size
    origin = Vector(center)

    def place(x, y, z):
        return origin + Vector((x, 0.22 * y - z, y + 0.22 * z) if back else (x, y, z))

    def edge(t, r, z):
        x, y = cos(t), sin(t)
        scale = r / (x**6 + y**6) ** (1 / 6)
        return place(a * x * scale, b * y * scale, c * z)

    rings = [
        [edge(t, r, z) for t in angles(32)]
        for r, z in [(0.83, -0.98), (0.966, -0.81), (1, -0.35), (1, 0.22), (0.98, 0.61)]
    ]
    for i in range(10, 0, -1):
        ring = []
        for t in angles(32):
            u, v = cos(t), sin(t)
            k = 0.93 * i / 10 / (u**6 + v**6) ** (1 / 6)
            x, y = u * k, v * k
            dx = x * columns - 2 * round((x * columns - 1) / 2) - 1
            dy = y * (1 if back else 2)
            if not back:
                dy -= 1 if y > 0 else -1
            d = dx * dx + dy * dy
            crease = exp(-16 * (abs(dx) - abs(dy)) ** 2 - 2 * d)
            z = 1.15 - 0.39 * (i / 10) ** 4 - 0.43 * exp(-6 * d) - 0.115 * crease
            ring.append(place(a * x, b * y, c * z))
        rings.append(ring)
    base.loft(mat, rings)
    pipe(cord if back else hide, [edge(t, 1.003, 0.19) for t in angles(32)], 0.006, 5, True)
    for j in range(columns):
        for y in [0] if back else [-0.5, 0.5]:
            p = place(a * ((2 * j + 1) / columns - 1), b * y, c * 0.72)
            pebble(brass if back else hide, p, (0.022, 0.014, 0.022) if back else (0.02, 0.02, 0.013), 7)


def seat(count):
    bench = count == 0
    if bench:
        count = 2
    half = 0.4 * count
    rail = [(half * u / 12, 0.369, 0.763 + 0.079 * cos(u * pi / 24)) for u in range(-12, 13)]
    for s in sides:
        x = s * (half + 0.064)
        for t in sides:
            lathe(walnut, (x, t * 0.37, 0), [(0, 0.043), (0.05, 0.055), (0.109, 0.037), (0.18, 0.072)], 10)
            rod(brass, (x, t * 0.37, 0.031), (x, t * 0.37, 0.057), 0.056, n=10)
        path = [
            (-0.4, 0.21),
            (-0.33, 0.32),
            (-0.28, 0.45),
            (-0.29, 0.55),
            (-0.36, 0.58),
            (-0.425, 0.55),
            (-0.442, 0.49),
            (-0.41, 0.45),
            (-0.37, 0.47),
        ]
        for curve in (
            path,
            [(-0.354, 0.58), (-0.22, 0.59), (0, 0.535), (0.16, 0.55), (0.29, 0.645), (0.35, 0.716)]
            if not bench
            else [(-0.35, 0.58), (-0.14, 0.51), (0.15, 0.51), (0.36, 0.565), (0.41, 0.46), (0.35, 0.21)],
        ):
            pts = [(x, y, z * (0.79 if bench else 1)) for y, z in curve]
            if bench or curve is path:
                pipe(walnut, pts, 0.057, 9)
            else:
                arm = [*pts, (s * (half + 0.043), 0.366, 0.754)]
                rail = arm + rail if s < 0 else rail + arm[::-1]
            pipe(oak, [(u + s * 0.055, v, w) for u, v, w in pts], 0.009, 5)
        pebble(brass, (x + s * 0.057, -0.367, 0.403 if bench else 0.51), (0.016, 0.036, 0.036))
    box(walnut, (0, 0, 0.219), (2 * half + 0.26, 0.95, 0.14), 0.055, segments=3)
    if not bench:
        pipe(walnut, rail, 0.057, 9)
        box(bark, (0, 0.384, 0.51), (half * 2 + 0.08, 0.129, 0.495), 0.06)
    for i in range(count):
        x = 0.8 * i - half + 0.4
        cushion(
            hide if bench else moss,
            (x, 0 if bench else -0.15, 0.38),
            (0.398, 0.455 if bench else 0.334, 0.098),
        )
        if not bench:
            cushion(hide if count == 1 else moss, (x, 0.214, 0.653), (0.39, 0.202, 0.098), True)
        garland(x, -0.478, 0.217, 0.254)


def lamp(floor):
    glow = material("LampShadeGlowMat", "FFB951", 0.25, glow=2.1)
    y = 0.21 if floor else 0
    lathe(walnut, (0, y, 0), [(0, 0.15), (0.022, 0.17), (0.073, 0.17), (0.11, 0.125), (0.14, 0.062)], 20)
    rod(brass, (0, y, 0.048), (0, y, 0.072), 0.173, n=20)
    if floor:
        points = [
            (0.039 * sin(z * 4), y + 0.036 * sin(5 * z), z)
            for z in [0.1, 0.18, 0.32, 0.58, 0.88, 1.14, 1.41, 1.62, 1.76]
        ]
        points += [(0, 0.182, 1.836), (0, 0.088, 1.89), (0, -0.134, 1.925), (0, -0.32, 1.878)]
        pipe(walnut, points, 0.044, 10)
        for t in angles(4):
            pipe(
                bark if t else oak,
                [(x + 0.042 * cos(t + 5 * z), v + 0.042 * sin(t + 5 * z), z) for x, v, z in points[:9]],
                0.012,
                6,
            )
        for i in range(5):
            a = -0.04 + i * 0.018
            pipe(brass, [(0.051 * cos(t), a, 1.91 + 0.051 * sin(t)) for t in angles(12)], 0.009, 5, True)
        pipe(brass, [(0.065 * cos(t), -0.24, 1.808 + 0.093 * sin(t)) for t in angles(20)], 0.011, 6, True)
        y = -0.24
        z, r = 1.269, 0.21
    else:
        lathe(walnut, (0, 0, 0.1), [(0, 0.09), (0.15, 0.128), (0.29, 0.067), (0.49, 0.042), (0.56, 0.12)], 16)
        z, r = 0.62, 0.33
    lathe(
        brass,
        (0, y, z),
        [
            (h * r, w * r)
            for h, w in [
                (-0.2, 0.76),
                (-0.16, 0.86),
                (-0.09, 0.86),
                (-0.06, 0.71),
                (0.04, 0.67),
                (0.13, 0.78),
                (0.18, 0.77),
            ]
        ],
        24,
    )
    profile = [(0.17, 0.63), (0.29, 0.739), (0.59, 0.805), (0.79, 0.791), (1.36, 0.65), (1.52, 0.66)]
    lathe(glow, (0, y, z), [(h * r, w * r) for h, w in profile], 24)
    lathe(pine, (0, y, z), [(1.48 * r, r), (1.75 * r, 0.88 * r), (2 * r, 0.43 * r), (2.14 * r, 0.18 * r)], 20)
    for h, w in [(0, 0.44), (1.48, 1.02), (2.08, 0.29)]:
        rod(brass, (0, y, z + h * r), (0, y, z + (h + 0.09) * r), w * r, n=20)
    for t in angles(6):
        pipe(
            brass,
            [(r * w * cos(t), y + r * w * sin(t), z + h * r) for h, w in profile],
            0.049 * r,
            7,
        )
        leaf(
            moss,
            (r * 0.26 * cos(t), y + r * 0.26 * sin(t), z + 2.12 * r),
            (r * cos(t), y + r * sin(t), z + 1.52 * r),
            r * 0.19,
        )


def neon_sign():
    green = material("NeonGlowMat", "58E8A6", 0.2, glow=2.3)
    honey = material("NeonGlowMatMagenta", "FFB13A", 0.2, glow=2.6)
    lathe(walnut, (0, 0, 0), [(0, 0.34), (0.07, 0.37), (0.17, 0.31), (0.26, 0.26)], 20).scale.y = 0.74
    rod(brass, (0, 0, 0.09), (0, 0, 0.12), 0.36, n=20).scale.y = 0.74
    profile = [(-0.335, 0.213), (0.335, 0.213)] + [
        (0.335 * cos(t * pi / 20), 1.35 + 0.335 * sin(t * pi / 20)) for t in range(21)
    ]
    base.loft(pine, [[(x, y, z) for x, z in profile] for y in (0.071, -0.071)], bevel=0.019)
    for r, mat, width in [(0.337, walnut, 0.046), (0.276, green, 0.012)]:
        pts = [(-r, -0.08, 0.22)] + [
            (r * cos(t * pi / 20), -0.08, 1.35 + r * sin(t * pi / 20)) for t in range(20, -1, -1)
        ]
        pipe(mat, pts + [(r, -0.08, 0.22)], width, 8)
    pipe(
        honey,
        [(0.218 * cos(i * pi / 16), -0.124, 1 + 0.29 * sin(i * pi / 16)) for i in range(17)],
        0.021,
        8,
        True,
    )
    pipe(
        honey,
        [
            (-0.056, -0.124, 0.99),
            (-0.063, -0.124, 0.83),
            (-0.11, -0.124, 0.68),
            (0, -0.124, 0.65),
            (0.11, -0.124, 0.68),
            (0.063, -0.124, 0.83),
            (0.056, -0.124, 0.99),
        ],
        0.016,
        7,
    )
    for x, z in [(-0.1, 1.1), (0.015, 1.19), (0.123, 1.08), (0, 1.466)]:
        pebble(green, (x, -0.13, z), (0.032, 0.025, 0.035))
    garland(0, -0.093, 0.48, 0.241)


def rack(half):
    box(bark, (0, 0, 0.065), (2 * half, 0.56, 0.13), 0.04)
    box(brass, (0, 0, 0.106), (2 * half - 0.012, 0.556, 0.018), 0.008)
    for s in sides:
        x = s * (half - 0.071)
        lathe(
            walnut,
            (x, 0.164, 0.124),
            [(0, 0.068), (0.095, 0.064), (0.15, 0.046), (1.19, 0.042), (1.24, 0.06), (1.39, 0.06)],
            12,
        )
        for z in (0.229, 1.35):
            rod(brass, (x, 0.164, z), (x, 0.164, z + 0.048), 0.064, n=12)
        pebble(oak, (x, 0.164, 1.51), (0.065, 0.065, 0.09))
    box(walnut, (0, 0.155, 1.452), (half * 2 - 0.026, 0.15, 0.166), 0.05)
    garland(0, 0.071, 1.438, half * 0.74)


def spray_rack():
    rack(0.62)
    box(pine, (0, 0.219, 0.744), (1.05, 0.05, 1.27), 0.02)
    for z in (0.189, 0.809):
        box(walnut, (0, -0.021, z), (1.002, 0.428, 0.108), 0.022)
        box(oak, (0, -0.235, z), (1.06, 0.014, 0.036), 0.006)
        for s in sides:
            pipe(
                brass,
                [
                    (s * 0.476, 0.15, z + 0.054),
                    (s * 0.476, -0.168, z + 0.054),
                    (s * 0.476, -0.168, z + 0.107),
                    (s * 0.476, 0.15, z + 0.107),
                ],
                0.016,
                6,
            )
    for i, color in enumerate(("EF4444", "38BDF8", "4ADE80", "FACC15", "E879F9")):
        x = (-0.32, 0, 0.32, -0.17, 0.17)[i]
        z = 0.243 if i < 3 else 0.863
        pigment = material(f"Elixir {i}", color, 0.14, glow=0.18, coat=0.8, alpha=0.89)
        lathe(
            pigment,
            (x, 0, z),
            [
                (0.023, 0.095),
                (0.061, 0.115),
                (0.145, 0.115),
                (0.21, 0.099 + 0.013 * cos(3 * i)),
                (0.306, 0.106),
                (0.353, 0.105),
                (0.39 + 0.006 * sin(i), 0.084),
                (0.417, 0.043),
            ],
            16,
        )
        for h, r in [(0, 0.111), (0.31, 0.111), (0.414, 0.047)]:
            rod(brass, (x, 0, z + h), (x, 0, z + h + 0.033), r, n=16)
        rod(bark, (x, 0, z + 0.444), (x, 0, z + 0.493), 0.03, n=10)
        rod(brass, (x, -0.072, z + 0.472), (x, 0, z + 0.472), 0.024, 0.016, n=10)
        rod(pine, (x, -0.074, z + 0.472), (x, -0.071, z + 0.472), 0.012, n=8)
        pipe(
            brass,
            [(x, 0.018, z + 0.472), (x + 0.069, 0.036, z + 0.483), (x + 0.112, 0.024, z + 0.455)],
            0.009,
            6,
        )
        pebble(hide, (x + 0.111, 0.022, z + 0.424), (0.034, 0.037, 0.051), 9)
        for s in sides:
            pipe(
                brass,
                [
                    (x + s * w, -d, z + h)
                    for w, d, h in [
                        (0.04, 0.106, 0.175),
                        (0.079, 0.076, 0.21),
                        (0.077, 0.071, 0.261),
                        (0.036, 0.101, 0.319),
                    ]
                ],
                0.006,
                5,
            )
        rod(brass, (x, -0.116, z + 0.18), (x, -0.092, z + 0.18), 0.058, n=10)
        leaf(linen, (x - 0.026, -0.118, z + 0.15), (x + 0.026, -0.118, z + 0.21), 0.021, (0, -1, 0))


def wheel(x, y, z, r):
    rod(pine, (x, y - 0.025, z), (x, y + 0.025, z), r, n=12)
    rod(brass, (x, y - 0.032, z), (x, y + 0.032, z), r * 0.54, n=10)


def ride_rack():
    rack(0.75)
    box(walnut, (-0.431, 0.015, 0.356), (0.402, 0.38, 0.064), 0.023)
    pipe(
        brass,
        [(-0.67, 0.164, 0.19), (-0.602, -0.113, 0.301), (-0.602, 0.164, 0.301), (-0.649, 0.164, 0.301)],
        0.023,
        8,
    )
    for x in (-0.556, -0.355):
        for j in range(3):
            y = -0.094 + j * 0.094
            rod(pine, (x - 0.027, y, 0.426), (x + 0.027, y, 0.426), 0.038, n=10)
            rod(brass, (x - 0.032, y, 0.426), (x + 0.032, y, 0.426), 0.018, n=8)
        box(brass, (x, 0, 0.473), (0.063, 0.304, 0.033), 0.012)
        base.loft(
            hide,
            [
                [(x + w * cos(t), y + d * sin(t), z) for t in angles(16)]
                for z, w, y, d in [
                    (0.483, 0.073, -0.011, 0.162),
                    (0.521, 0.087, -0.017, 0.17),
                    (0.562, 0.083, -0.008, 0.159),
                    (0.593, 0.077, 0.027, 0.124),
                    (0.651, 0.068, 0.054, 0.085),
                    (0.728, 0.083, 0.061, 0.087),
                    (0.735, 0.064, 0.061, 0.067),
                    (0.68, 0.058, 0.061, 0.058),
                ]
            ],
        )
        for z, y, w, d in [(0.499, -0.013, 0.084, 0.17), (0.718, 0.061, 0.082, 0.087)]:
            pipe(oak, [(x + w * cos(t), y + d * sin(t), z) for t in angles(16)], 0.011, 6, True)
        for j, (y, z) in enumerate([(-0.141, 0.58), (-0.096, 0.604), (-0.049, 0.644), (-0.031, 0.679)]):
            pipe(linen, [(x - 0.042, y + 0.016, z), (x, y, z + 0.006), (x + 0.042, y + 0.016, z)], 0.006, 5)
    for mat, w, y, d in [(oak, 0.138, 0.102, 0.031), (pine, 0.123, 0.072, 0.013)]:
        base.loft(
            mat,
            [
                [(r * w * cos(t), y + d * sin(t) - 0.073 * u**6, 0.768 + 0.592 * u) for t in angles(12)]
                for u, r in [
                    (-1, 0.21),
                    (-0.97, 0.65),
                    (-0.89, 0.97),
                    (-0.74, 1),
                    (-0.48, 0.936),
                    (0, 0.88),
                    (0.56, 0.94),
                    (0.83, 1),
                    (0.94, 0.83),
                    (0.99, 0.45),
                    (1, 0.17),
                ]
            ],
        )
    for z in (0.426, 1.148):
        rod(brass, (-0.145, 0.006, z), (0.145, 0.006, z), 0.019, n=8)
        box(bark, (0, 0.035, z), (0.084, 0.071, 0.084))
        for s in sides:
            rod(base.terra, (s * 0.096, 0.006, z), (s * 0.151, 0.006, z), 0.061, n=12)
    for s in sides:
        leaf(moss, (0, 0.054, 0.655), (s * 0.092, 0.054, 0.892), 0.047, (0, -1, 0))
    box(walnut, (0, 0.166, 0.801), (1.274, 0.065, 0.105), 0.024)
    box(oak, (0, 0.032, 0.153), (0.19, 0.125, 0.046), 0.012)
    for s in sides:
        rod(brass, (0.095 * s, 0.17, 0.801), (0.095 * s, 0.053, 0.801), 0.013, n=8)
    for x in (0.277, 0.591):
        wheel(x, -0.114, 0.206, 0.076)
    box(fern, (0.414, -0.114, 0.31), (0.358, 0.128, 0.056), 0.022)
    pipe(brass, [(0.59, -0.114, 0.206), (0.534, -0.114, 0.375), (0.423, -0.114, 1.148)], 0.025, 10)
    rod(pine, (0.53, -0.114, 0.401), (0.485, -0.114, 0.717), 0.033, n=12)
    rod(brass, (0.244, -0.114, 1.148), (0.6, -0.114, 1.148), 0.024, n=10)
    for s in sides:
        rod(base.terra, (0.423 + s * 0.097, -0.114, 1.148), (0.423 + s * 0.192, -0.114, 1.148), 0.033, n=10)
    rod(brass, (0.478, -0.094, 0.76), (0.478, 0.14, 0.76), 0.02, n=8)


def mop_bucket():
    water = material("SpringWater", "49C6BA", 0.12, alpha=0.69, coat=0.64)
    foam = material("Foam", "D6FFF3", 0.16, alpha=0.82, coat=0.8)
    for s in sides:
        for t in sides:
            x, y = s * 0.179, t * 0.118
            wheel(x, y, 0.043, 0.043)
            rod(brass, (x, y, 0.054), (x, y, 0.11), 0.019, n=8)

    def tub(mat, profile):
        lathe(mat, (0, 0, 0), profile, 18).scale.x = 1.38

    tub(bark, [(0.088, 0.177), (0.443, 0.212), (0.443, 0.197), (0.134, 0.162)])
    for i in range(18):
        a = (i + 0.5) * tau / 18

        def corner(t, r, z):
            return (1.38 * r * cos(t), r * sin(t), z)

        base.loft(
            (walnut, oak, walnut, bark)[i % 4],
            [
                [
                    corner(a + delta, r + dr, z)
                    for delta, dr in [(-0.169, 0), (-0.169, 0.012), (0.169, 0.012), (0.169, 0)]
                ]
                for z, r in [(0.092, 0.173), (0.254, 0.197), (0.448 + 0.004 * cos(i), 0.208)]
            ],
            bevel=0.002,
            segments=1,
        )
    for z, r in [(0.113, 0.193), (0.35, 0.219), (0.416, 0.223)]:
        lathe(
            brass,
            (0, 0, 0),
            [(z, r), (z + 0.026, r + 0.003), (z + 0.026, r - 0.004), (z, r - 0.007), (z, r)],
            18,
            caps=False,
        ).scale.x = 1.38
    tub(water, [(0.15, 0.161), (0.388, 0.19)])
    for j in range(16):
        t, r = j * 2.4, 0.011 + 0.013 * (j % 4) / 3
        pebble(foam, (0.194 * cos(t), 0.145 * sin(t), 0.39 + 0.009 * sin(j)), (r, r, r), 7)
    for y in (-0.14, 0.14):
        box(brass, (-0.225, y, 0.447), (0.062, 0.035, 0.01), 0.003)
        box(walnut, (-0.182, y, 0.518), (0.207, 0.035, 0.132), 0.017)
        for x in (-0.235, -0.136):
            rod(brass, (x, y - 0.023, 0.537), (x, y + 0.023, 0.537), 0.021, n=10)
    for x in (-0.235, -0.136):
        roller = lathe(
            oak,
            (x, -0.123, 0.537),
            [
                (0, 0.034),
                (0.012, 0.046),
                (0.034, 0.046),
                (0.123, 0.042),
                (0.212, 0.046),
                (0.234, 0.046),
                (0.246, 0.034),
            ],
            14,
        )
        roller.rotation_euler.x = -pi / 2
        for t in angles(7):
            pipe(
                walnut,
                [
                    (x + 0.044 * cos(t + u), u * 0.20 - 0.10, 0.537 + 0.044 * sin(t + u))
                    for u in (0, 0.33, 0.67, 1)
                ],
                0.003,
                4,
            )
    pipe(brass, [(-0.235, -0.169, 0.537), (-0.312, -0.169, 0.612), (-0.407, -0.169, 0.81)], 0.016, 8)
    rod(bark, (-0.384, -0.169, 0.758), (-0.447, -0.169, 0.875), 0.026, n=10)

    def mop():
        for i in range(16):
            t = i * tau / 16
            pipe(
                linen if i % 3 else cord,
                [
                    (0.085 + r * cos(t + u), 0.61 * r * sin(t + u), z)
                    for r, u, z in [
                        (0.061, 0, 0.41),
                        (0.104, 0, 0.398),
                        (0.123, 0.09, 0.369),
                        (0.126, 0.19, 0.337 + 0.018 * cos(i)),
                    ]
                ],
                0.012,
                5,
            )
        box(linen, (0.085, 0, 0.393), (0.207, 0.108, 0.045), 0.021)
        box(pine, (0.085, 0, 0.423), (0.182, 0.086, 0.026), 0.011)
        rod(oak, (0.085, 0, 0.425), (0.321, 0.067, 1.754), 0.017, n=12)
        rod(brass, (0.085, 0, 0.425), (0.099, 0.004, 0.504), 0.023, n=12)
        rod(fern, (0.305, 0.062, 1.665), (0.329, 0.069, 1.8), 0.024, n=12)

    base.named_node("BucketMop", (0.085, 0, 0.393), mop)


def aquarium():
    glass = material("AquariumGlassMat", "9FDFD6", 0.15, coat=0.56, alpha=0.11)
    water = material("AquariumWaterMat", "22BCA2", 0.19, alpha=0.36)
    glow = material("AquariumGlowMat", "278E7B", 0.16, glow=0.69)
    sand = material("AquariumSandMat", "DEBC7A", 0.85)

    def outline(w, d, h):
        return [
            (w * cos(t) / k, d * sin(t) / k, h)
            for t in angles(40)
            for k in [(cos(t) ** 4 + sin(t) ** 4) ** 0.25]
        ]

    def shell(mat, profile, caps=True):
        base.loft(mat, [outline(*p) for p in profile], caps=caps)

    shell(
        walnut,
        [
            (0.68, 0.27, 0),
            (0.73, 0.31, 0.049),
            (0.72, 0.30, 0.113),
            (0.662, 0.267, 0.165),
            (0.65, 0.245, 0.53),
            (0.698, 0.296, 0.68),
            (0.727, 0.30, 0.747),
        ],
    )
    for z, w, d in [(0.081, 0.724, 0.306), (0.686, 0.71, 0.302), (0.751, 0.729, 0.309), (1.389, 0.708, 0.29)]:
        pipe(brass, outline(w, d, z), 0.015, 6, True)
    for s in sides:
        for j in range(7):
            u = s * (0.059 + 0.135 * j)
            pipe(
                oak if j % 2 else bark,
                [
                    (w * u, -d * (1 - u**4) ** 0.25, h)
                    for w, d, h in [
                        (0.676, 0.28, 0.145),
                        (0.654, 0.26, 0.31),
                        (0.65, 0.245, 0.53),
                        (0.698, 0.296, 0.68),
                    ]
                ],
                0.014,
                6,
            )
        garland(s * 0.302, -0.27, 0.42, 0.247)
        for t in sides:
            pipe(
                walnut,
                [
                    (s * x, t * y, z)
                    for x, y, z in [
                        (0.596, 0.247, 0.735),
                        (0.642, 0.236, 0.88),
                        (0.66, 0.224, 1.173),
                        (0.611, 0.228, 1.397),
                    ]
                ],
                0.027,
                8,
            )
    shell(glass, [(0.724, 0.305, 0.752), (0.754, 0.342, 1.061), (0.71, 0.289, 1.389)], False)
    shell(sand, [(0.72, 0.3, 0.749), (0.719, 0.30, 0.769), (0.65, 0.265, 0.787)])
    shell(water, [(0.711, 0.291, 1.335), (0.71, 0.29, 1.341)])
    pipe(glow, outline(0.711, 0.293, 1.367), 0.008, 5, True)
    for i in range(13):
        x = 0.53 * sin(i * 2.39)
        y = 0.213 + 0.012 * cos(i)
        h = 0.16 + 0.26 * (0.5 + 0.5 * cos(1.7 * i))
        pipe(fern, [(x + 0.031 * sin(j + i), y, 0.78 + h * j / 6) for j in range(7)], 0.009, 5)
        for j in range(1, 6):
            p = (x + 0.031 * sin(j + i), y, 0.78 + h * j / 6)
            leaf(
                (lime, fern, moss)[i % 3],
                p,
                (p[0] + (-1) ** j * 0.063, y - 0.018, p[2] + h * 0.19),
                0.022,
                (0, -1, 0),
            )
        pebble(stone if i % 2 else bark, (x, y, 0.786), (0.072, 0.04, 0.045 + 0.026 * cos(i)), 7)

    def fish(i, x, y, z):
        body, fin, d = [(base.terra, linen, 1), (base.cobalt, base.ochre, -1), (base.ochre, hide, 1)][i]
        rings = []
        for u, r in [
            (-0.109, 0.012),
            (-0.07, 0.047),
            (-0.023, 0.062),
            (0.03, 0.051),
            (0.088, 0.014),
            (0.102, 0.012),
        ]:
            rings.append(
                [(x + d * u, y + d * 0.54 * r * cos(t), z + r * (1 - 0.12 * i) * sin(t)) for t in angles(12)]
            )
        base.loft(body, rings)
        for s in sides:
            leaf(
                fin,
                (x + d * 0.094, y, z),
                (x + d * (0.156 + 0.01 * i), y + 0.016 * s, z + s * 0.056),
                0.028,
                (0, -1, 0),
            )
            pebble(bark, (x - d * 0.072, y + s * 0.022, z + 0.01), (0.009, 0.006, 0.01), 6)
            leaf(
                fin,
                (x - d * 0.022, y + s * 0.031, z),
                (x + d * 0.042, y + s * 0.047, z - 0.029),
                0.015,
                (0, s, 0),
            )
        leaf(fin, (x - d * 0.03, y, z + 0.04), (x + d * 0.046, y, z + 0.077 - 0.009 * i), 0.025, (0, -1, 0))

    for i, p in enumerate([(-0.30, -0.06, 1.16), (0.24, 0.03, 1.07), (-0.02, -0.08, 1.24)]):
        base.named_node(f"Fish_{i}", p, lambda i=i, p=p: fish(i, *p))


def overgrowth(side):
    rings = []
    for i in range(24):
        u = i / 23
        t = 0.045 + (0.98 + side * 0.1) * u
        width = (0.014 + 0.986 * sin(pi * u)) ** 0.48 * (1 + 0.16 * sin(23 * u + side) + 0.12 * cos(39 * u))
        rings.append(
            [
                (side * (0.659 + offset * width) * cos(t), y, 0.727 + (0.459 + offset * width) * sin(t))
                for offset, y in [
                    (-0.065, -0.276),
                    (-0.018, -0.279 + 0.17 * width),
                    (0.012, -0.279 + 0.125 * width),
                    (0.023 + 0.009 * sin(i * 1.7), -0.249),
                    (0.011, -0.29),
                    (-0.027, -0.303),
                    (-0.081 + 0.018 * cos(i * 2), -0.295),
                ]
            ][::side]
        )
    base.loft(lichen, rings)
    for j in range(3):
        t = 0.29 + 0.248 * j + 0.044 * side
        length = (0.23, 0.16, 0.20)[j] + side * 0.026

        def stem(u, t=t, j=j, length=length):
            return Vector(
                (
                    side * (0.634 * cos(t) + (0.061 - 0.048 * j) * u + 0.014 * sin(u * 5)),
                    -0.293 - 0.035 * sin(u * 2.7),
                    0.727 + 0.436 * sin(t) - length * u,
                )
            )

        pipe(fern, [stem(k / 6) for k in range(7)], 0.003, 4)
        for k in range(6):
            for d in sides:
                u = (k + 0.55 + d * 0.15) / 7
                p = stem(u)
                w = 0.044 * (1 - 0.75 * u * u) * (1 + 0.15 * sin(7 * k + j + d))
                leaf(
                    lime if k > 3 else fern,
                    p,
                    p + Vector((w * d, -0.012, -0.026 - u * 0.015)),
                    0.011 - 0.004 * u,
                    (0, -1, 0),
                )


def hearth():
    coal = material("Charcoal", "241C22", 0.9)
    basalt = material("Basalt", "645C60", 0.86)
    box(basalt, (0, 0, 0.095), (1.41, 0.704, 0.19), 0.065, segments=3)
    base.loft(
        coal,
        [
            [
                ((0.42 + 0.22 * k) * cos(t), y, 0.727 + (0.236 + 0.207 * k) * sin(t))
                for k, y in [(0, -0.248), (0, 0.25), (1, 0.25), (1, -0.248)]
            ]
            for t in reversed(angles(36)[:19])
        ],
    )
    for s in sides:
        box(coal, (s * 0.538, 0, 0.458), (0.217, 0.49, 0.538), 0.012)
        for i in range(3):
            x = s * (0.538 + 0.009 * sin(i * 3 + s))
            box(
                (stone, basalt, base.ash)[i],
                (x, 0, 0.279 + i * 0.18),
                (0.259, 0.572 + 0.025 * cos(i + s), 0.17),
                0.041,
                roll=0.019 * sin(i),
                segments=3,
            )
    for i in range(9):

        def corner(t, outer, y):
            return ((0.405 + 0.254 * outer) * cos(t), y, 0.727 + (0.224 + 0.235 * outer) * sin(t))

        a, b = (i + 0.029) * pi / 9, (i + 0.971) * pi / 9
        base.loft(
            (stone, basalt, stone)[i % 3],
            [
                [
                    corner(t, k, y)
                    for k, y in [(0, -0.287), (0, 0.28), (1, 0.28), (1, -0.287 - 0.049 * (i == 4))]
                ]
                for t in (b, a)
            ],
            bevel=0.025,
            segments=2,
        )
    for s in sides:
        overgrowth(s)
    for x, y, z, r in [
        (-0.49, -0.232, 1.038, 0.071),
        (-0.578, -0.214, 0.951, 0.046),
        (0.54, -0.2, 0.993, 0.06),
    ]:
        mushroom(x, y, z, r)
    box(coal, (0, 0.201, 0.556), (0.866, 0.135, 0.818), 0.057)
    rng = np.random.default_rng(413)
    iron = material("Forged iron", "393434", 0.77, 0.64)
    ash = material("Wood ash", "77685D", 1)
    weathering = dict(zip(swatch("enamel"), swatch("stone")))
    for mat in (iron, ash):
        texture(mat)
        for node in mat.node_tree.nodes:
            if node.type == "TEX_IMAGE":
                node.image = weathering[node.image]

    for s in sides:
        x = s * 0.328
        lathe(
            iron,
            (x, -0.237, 0.19),
            [
                (0, 0.034),
                (0.012, 0.034),
                (0.033, 0.018),
                (0.158, 0.014),
                (0.18, 0.018),
                (0.2, 0.029),
                (0.23, 0.005),
            ],
            6,
        )
        pipe(iron, [(x, -0.237, 0.246), (x, 0.045, 0.246), (x, 0.075, 0.224), (x, 0.075, 0.19)], 0.016, 6)
    for y in (-0.195, 0.044):
        rod(iron, (-0.328, y, 0.247), (0.328, y, 0.247), 0.014, n=7)
    bearing = 0.281
    cradle = [
        (-0.272, 0.324),
        (-0.257, 0.278),
        (-0.224, 0.26),
        (0.081, 0.26),
        (0.122, 0.299),
        (0.109, 0.314),
        (0.078, bearing),
        (-0.22, bearing),
        (-0.24, 0.294),
        (-0.254, 0.33),
    ]
    for x in (-0.235, -0.078, 0.078, 0.235):
        base.loft(iron, [[(x + dx, y, z) for y, z in cradle] for dx in (-0.012, 0.012)], smooth=False)
    base.loft(
        ash,
        [
            [(0.36 * r * cos(t), -0.076 + 0.196 * r * sin(t), z + 0.006 * sin(7 * t) * k) for t in angles(19)]
            for r, z, k in [(1, 0.19, 0), (0.86, 0.213, 1), (0.48, 0.224, 1)]
        ],
    )

    def packed(name, rgb, data=False):
        pixels = np.dstack(rgb)
        h, w = pixels.shape[:2]
        image = bpy.data.images.new(name, w, h, alpha=False)
        if data:
            image.colorspace_settings.name = "Non-Color"
        image.pixels.foreach_set(np.dstack((pixels, np.ones((h, w)))).astype("f").ravel())
        image.pack()
        return image

    def finish(name, rgb, relief, emission=None, strength=1):
        mat = material(name, "FFFFFF", 1, glow=strength if emission else 0)
        tree = mat.node_tree
        shader = tree.nodes["Principled BSDF"].inputs

        def link(image, socket):
            node = tree.nodes.new("ShaderNodeTexImage")
            node.image = image
            tree.links.new(node.outputs["Color"], socket)

        link(packed(name, rgb), shader["Base Color"])
        bump = tree.nodes.new("ShaderNodeNormalMap")
        if relief is None:
            _, rough, normal = swatch("enamel")
        else:
            dy, dx = np.gradient(relief)
            length = 2 * np.sqrt(1 + dx * dx + dy * dy)
            normal = packed(name + " relief", [np.round(16 * (0.5 + v / length)) / 16 for v in (-dx, -dy, 1)], True)
            rough = packed(name + " ash", [np.clip(np.round(15 - relief * 2) / 16, 0.75, 1)] * 3, True)
        link(normal, bump.inputs["Color"])
        tree.links.new(bump.outputs[0], shader["Normal"])
        link(rough, shader["Roughness"])
        if emission:
            link(packed(name + " radiance", emission), shader["Emission Color"])
        return mat

    def unwrap(obj, coords):
        uv = obj.data.uv_layers.new().data
        for loop in obj.data.loops:
            uv[loop.index].uv = coords[loop.vertex_index]

    v, u = np.indices((32, 40)) / np.array([32, 40])[:, None, None]
    grit = rng.normal(0, 0.1, u.shape)
    rows = 4 * v
    cols = 3 * u + 0.5 * np.floor(rows)
    joint = np.minimum(0.51 - abs(cols % 1 - 0.5), 0.51 - abs(rows % 1 - 0.5))
    brick = np.clip(joint * 10 + grit, 0, 1)
    patina = 0.45 + 0.2 * np.sin(23 * np.floor(cols) + 11 * np.floor(rows)) + 0.35 * brick + grit
    wall = finish("Firebrick", [0.43 * patina, 0.245 * patina, 0.16 * patina], brick + grit)
    v, u = np.indices((48, 80)) / np.array([48, 80])[:, None, None]
    noise = rng.normal(0, 0.035, u.shape)
    grain = v + 0.012 * np.sin(12 * u + 17 * v) + 0.003 * np.sin(42 * u + 30 * v) + noise * 0.035
    split = abs(np.sin(32 * grain + 1.2 * np.sin(13 * grain)))
    check = abs(np.sin(14 * u + 0.65 * np.sin(24 * grain) + noise * 2))
    fissure = np.minimum(split, 2.2 * check)
    hot = np.clip(1.28 - abs(u - 0.5) * 3.1, 0, 1)
    glow = hot * np.clip(1.26 - 4 * fissure, 0, 1)
    relief = np.minimum(1, 3 * fissure) + noise * 4 + 0.16 * np.cos(351 * grain)
    shade = (0.17 + 0.36 * relief + noise + 0.086 * np.sin(129 * grain)) * (1 - 0.68 * hot)
    embers = finish(
        "EmberMat", [shade, 0.64 * shade, 0.41 * shade], relief * 1.6, [glow, 0.47 * glow**2, 0.035 * glow], 1.65
    )
    v, u = np.indices((32, 32)) / 32 - 0.5
    radius = np.hypot(u + 0.09, v - 0.05) + rng.normal(0, 0.009, u.shape)
    rings = np.sin(95 * radius)
    grain = 0.63 + 0.11 * rings - 0.42 * radius - 0.26 * (np.cos(5 * np.arctan2(v, u)) > 0.985) * (radius > 0.18)
    end = finish("Split oak", [grain, 0.67 * grain, 0.39 * grain], 0.26 * rings)

    def fuel():
        unwrap(
            base.mesh(
                wall,
                [(-0.43, 0.133, 0.19), (0.43, 0.133, 0.19), (0.43, 0.133, 0.963), (-0.43, 0.133, 0.963)],
                [(0, 1, 2, 3)],
            ),
            [(0, 0), (1.6, 0), (1.6, 2.4), (0, 2.4)],
        )
        for i in range(24):
            angle = i * 2.4
            r = sqrt(i / 24)
            x, y = 0.29 * r * cos(angle), -0.117 + 0.149 * r * sin(angle)
            size = rng.uniform(0.031, 0.052)
            chunk = base.loft(
                embers,
                [
                    [
                        (
                            x + size * k * cos(t + i),
                            y + 0.77 * size * k * sin(t + i),
                            z + rng.uniform(-0.005, 0.005),
                        )
                        for t in angles(5)
                    ]
                    for k, z in [(1, 0.197), (0.61, 0.225 + 0.6 * size)]
                ],
            )
            unwrap(
                chunk,
                [
                    (0.5 + 4 * (p.co.x - x), 0.5 + 4 * (p.co.y - y) + 2 * (p.co.z - 0.22))
                    for p in chunk.data.vertices
                ],
            )

        thickness = 0.087

        def log(a, b, width, phase):
            axis = Vector(b) - Vector(a)
            across = Vector((-axis.y, axis.x, 0)).normalized() * width
            profile = [
                (-0.62, 0),
                (0.61, 0),
                (0.98, 0.31),
                (0.9, 0.71),
                (0.34, 1),
                (-0.32, 1),
                (-1, 0.52),
                (-0.94, 0.23),
            ]
            sections = []
            fractions = (0, 0.05, 0.31, 0.64, 0.95, 1)
            for j, f in enumerate(fractions):
                ring = []
                for i, (w, h) in enumerate(profile):
                    k = (0.91 if j in (0, 5) else 1) + 0.055 * sin(7 * i + phase + 5 * f)
                    ring.append(Vector(a) + f * axis + across * w * k + Vector((0, 0, thickness * h)))
                sections.append(ring)
            obj = base.loft(embers, sections, caps=False)
            uv = obj.data.uv_layers.new().data
            for face in obj.data.polygons:
                row, col = divmod(face.index, len(profile))
                for loop, du, dv in zip(face.loop_indices, (0, 0, 1, 1), (0, 1, 1, 0)):
                    uv[loop].uv = (0.02 + 0.96 * fractions[row + du], phase + (col + dv) / 8)
            for k in (0, -1):
                indices = list(range(8))
                if k == 0:
                    indices.reverse()
                unwrap(
                    base.mesh(end, sections[k], [indices]), [(0.5 + 0.45 * w, 0.04 + 0.91 * h) for w, h in profile]
                )

        upper = bearing + thickness
        log((-0.311, -0.162, bearing), (0.315, -0.149, bearing), 0.055, 0.2)
        log((-0.315, 0.028, bearing), (0.29, 0.012, bearing), 0.059, 0.55)
        log((-0.244, -0.253, upper), (-0.11, 0.075, upper), 0.059, 0.32)
        log((0.24, -0.248, upper), (0.135, 0.079, upper), 0.053, 0.66)

    base.named_node("Firebox", (0, 0, 0), fuel)

    v, u = np.indices((48, 20)) / np.array([47, 20])[:, None, None]
    wave = np.cos(tau * (u * 2 + 0.32 * np.sin(v * 7)))
    heat = np.clip(1 - v + 0.215 * wave + 0.06 * np.sin(2 * tau * u + 13 * v), 0, 1)

    def flame_material(name, bias):
        rgb = [
            np.interp(heat + bias, [0, 0.28, 0.59, 0.84, 1], channel)
            for channel in [
                (0.47, 0.95, 1, 1, 1),
                (0.046, 0.29, 0.58, 0.81, 0.97),
                (0.005, 0.002, 0.006, 0.04, 0.54),
            ]
        ]
        return finish(name, [c * 0.32 for c in rgb], None, rgb, 1.05)

    fire = flame_material("FireplaceGlowMat", 0)
    heart = flame_material("FireplaceGlowMatHoney", 0.12)

    def tongues(x, h, phase):
        for mat, dx, y, w, scale, bend in [
            (fire, 0, -0.055, 0.092, 1, 0.044),
            (heart, 0.017, -0.133, 0.054, 0.64, -0.036),
            (fire, -0.061, -0.099, 0.044, 0.69, -0.042),
        ]:
            rings, coords = [], []
            for u in np.linspace(0, 1, 12 if scale == 1 else 9):
                r = w * (0.012 + (1 - u) ** 0.76 * (0.55 + 0.67 * sin(4 * u)))
                cx = x * (1 - 0.39 * u) + dx + bend * (sin(7 * u + phase) * u + 0.46 * sin(5 * u))
                cy = y + 0.036 * sin(6 * u + phase) * u
                ring = []
                for t in angles(7 if scale == 1 else 5):
                    a = t + 3.1 * u + phase
                    radius = r * (1 + 0.19 * sin(3 * t + u * 5))
                    ring.append((cx + radius * cos(a), cy + 0.77 * radius * sin(a), 0.321 + h * scale * u))
                    coords.append((t / tau, 0.03 + 0.94 * u))
                rings.append(ring)
            plume = base.loft(mat, rings)
            unwrap(plume, coords)
            uv = plume.data.uv_layers.active.data
            for face in plume.data.polygons[:-2]:
                if (face.index + 1) % len(ring) == 0:
                    for loop in face.loop_indices[1:3]:
                        uv[loop].uv.x = 1

    for i, x in enumerate((-0.196, 0, 0.196)):
        base.named_node(
            f"Flame_{i}", (x, -0.07, 0.321), lambda x=x, i=i: tongues(x, (0.346, 0.548, 0.392)[i], i * 2.2)
        )


def gramophone():
    path = [
        (0.418, 0.174, 1.038, 0.033),
        (0.453, 0.188, 1.14, 0.048),
        (0.445, 0.17, 1.236, 0.071),
        (0.418, 0.126, 1.306, 0.103),
        (0.386, 0.06, 1.35, 0.163),
        (0.369, 0.01, 1.377, 0.234),
        (0.351, -0.037, 1.399, 0.295),
    ]
    rings = []
    for j, (x, y, z, r) in enumerate(path):
        axis = Vector(path[min(j + 1, 6)][:3]) - Vector(path[max(0, j - 1)][:3])
        rot = axis.to_track_quat("Z", "Y")
        rings.append(
            [
                Vector((x, y, z))
                + rot @ Vector((cos(t), sin(t), 0.064 * cos(10 * t))) * r * (1 + 0.052 * cos(10 * t))
                for t in angles(40)
            ]
        )
    base.loft(brass, rings, caps=False)
    pipe(oak, rings[-1], 0.014, 6, True)
    for i in range(2, 40, 4):
        pipe(hide, [ring[i] for ring in rings], 0.006, 5)
    for s in sides:
        x = 0.39 * s
        pipe(brass, [(x + 0.144 * cos(t), -0.342, 0.56 + 0.218 * sin(t)) for t in angles(24)], 0.012, 5, True)
        for j in range(5):
            u = (j - 2) * 0.041
            pipe(
                walnut,
                [(x + u * (1 + 0.47 * cos(k * pi / 6)), -0.341, 0.56 + k * 0.031) for k in range(-6, 7)],
                0.009,
                5,
            )


def espresso_bar():
    box(bark, (0, 0, 0.445), (1.54, 0.74, 0.872), 0.108, segments=5)
    for z in (0.093, 0.809):
        box(walnut, (0, 0, z), (1.587, 0.791, 0.128), 0.057, segments=4)
        box(brass, (0, 0, z), (1.591, 0.798, 0.021), 0.009)
    for s in sides:
        x = s * 0.371
        box(walnut, (x, -0.357, 0.453), (0.715, 0.096, 0.606), 0.042, segments=3)
        box(pine, (x, -0.4, 0.454), (0.589, 0.037, 0.464), 0.017)
        u = s * 0.125
        pipe(
            brass, [(u, -0.414, 0.518), (u, -0.452, 0.526), (u, -0.452, 0.622), (u, -0.414, 0.631)], 0.012, 7
        )
        for t in angles(10):
            leaf(
                oak,
                (x + 0.036 * cos(t), -0.424, 0.45 + 0.026 * sin(t)),
                (x + 0.213 * cos(t + 0.29), -0.424, 0.45 + 0.16 * sin(t + 0.29)),
                0.026,
                (0, -1, 0),
            )
        pebble(brass, (x, -0.429, 0.45), (0.049, 0.022, 0.049))
    box(oak, (0, 0, 0.902), (1.657, 0.843, 0.096), 0.046, segments=4)
    box(pine, (-0.171, 0, 0.991), (0.841, 0.567, 0.081), 0.037, segments=3)
    box(brass, (-0.171, -0.142, 1.035), (0.765, 0.217, 0.014), 0.006)
    for i in range(13):
        x = -0.53 + i * 0.06
        rod(bark, (x, -0.212, 1.042), (x, -0.067, 1.042), 0.005, n=5)
    copper = material("Copper boiler", "CD7140", 0.31, 0.63)
    for x in (-0.373, 0.033):
        lathe(
            copper,
            (x, 0.084, 1.026),
            [
                (0, 0.159),
                (0.051, 0.174),
                (0.289, 0.174),
                (0.365, 0.157),
                (0.418, 0.109),
                (0.44, 0.052),
                (0.453, 0.034),
            ],
            22,
        )
        for h in (1.091, 1.343):
            rod(brass, (x, 0.084, h), (x, 0.084, h + 0.022), 0.18, n=22)
        pebble(pine, (x, 0.084, 1.488), (0.041, 0.041, 0.034))
        rod(brass, (x, -0.164, 1.193), (x, -0.164, 1.28), 0.064, 0.082, n=16)
        rod(bark, (x, -0.195, 1.222), (x + 0.1, -0.376, 1.193), 0.016, 0.028, n=10)
        base.cup(x, -0.163, 1.044, 0.066)
    box(pine, (-0.17, -0.134, 1.317), (0.829, 0.21, 0.127), 0.055, segments=4)
    for x in (-0.17, 0.539):
        y = -0.25 if x < 0 else -0.111
        rod(brass, (x, y, 1.324), (x, y + 0.061, 1.324), 0.092, n=22)
        rod(linen, (x, y - 0.004, 1.324), (x, y, 1.324), 0.074, n=22)
        rod(hide, (x, y - 0.009, 1.324), (x + 0.049 * sin(11 * x), y - 0.009, 1.362), 0.006, n=6)
        for i in range(7):
            t = i * pi / 6
            pebble(bark, (x + 0.058 * cos(t), y - 0.006, 1.324 + 0.058 * sin(t)), (0.004,) * 3, 5)
    lathe(
        pine,
        (0.539, 0.059, 0.95),
        [
            (0, 0.161),
            (0.04, 0.178),
            (0.089, 0.124),
            (0.178, 0.103),
            (0.243, 0.134),
            (0.409, 0.155),
            (0.471, 0.092),
            (0.482, 0.044),
        ],
        20,
    )
    for h, r in [(0.986, 0.176), (1.18, 0.139), (1.358, 0.157)]:
        rod(brass, (0.539, 0.059, h), (0.539, 0.059, h + 0.021), r, n=20)
    pipe(
        brass,
        [(0.539, 0.059, 1.431), (0.539, 0.059, 1.477), (0.696, 0.059, 1.477), (0.696, 0.059, 1.522)],
        0.013,
        7,
    )
    pebble(bark, (0.696, 0.059, 1.53), (0.032, 0.032, 0.057))


def crown(width, y, z, rise):
    profile = [(width * u / 16, z + rise * (0.58 + 0.42 * cos(pi * u / 16)) ** 2) for u in range(-16, 17)]
    base.loft(
        walnut,
        [
            [(x, v, h) for x, h in profile] + [(width, v, z - 0.054), (-width, v, z - 0.054)]
            for v in (y, y + 0.104)
        ],
        bevel=0.012,
    )
    pipe(brass, [(x, y - 0.003, h - 0.019) for x, h in profile], 0.009, 6)
    for s in sides:
        pipe(
            oak,
            [
                (s * width * dx, y - 0.008, z + rise * dz)
                for dx, dz in [
                    (0.017, 0.099),
                    (0.154, 0.341),
                    (0.253, 0.368),
                    (0.32, 0.235),
                    (0.308, 0.04),
                    (0.227, 0.022),
                    (0.20, 0.151),
                ]
            ],
            0.011,
            6,
        )
    pebble(brass, (0, y - 0.009, z + rise * 0.271), (0.041, 0.021, 0.053))


def decorate(name):
    crowns = {
        "bookshelf": (0.772, -0.247, 1.787, 0.158),
        "whiteboard": (0.803, -0.044, 1.844, 0.116),
        "vending_machine": (0.51, -0.404, 1.918, 0.168),
        "arcade": (0.485, -0.369, 1.855, 0.136),
        "spray_rack": (0.58, 0.092, 1.559, 0.118),
        "ride_rack": (0.712, 0.092, 1.559, 0.131),
    }
    if name in crowns:
        crown(*crowns[name])
    if name in ("bookshelf", "whiteboard", "vending_machine"):
        x, y, h = {
            "bookshelf": (0.723, -0.224, 1.769),
            "whiteboard": (0.765, -0.027, 1.824),
            "vending_machine": (0.475, -0.374, 1.881),
        }[name]
        for s in sides:
            lathe(
                walnut,
                (s * x, y, 0),
                [(0, 0.04), (0.09, 0.051), (0.16, 0.037), (h - 0.206, 0.032), (h - 0.104, 0.052), (h, 0.043)],
                12,
            )
            for z in (0.114, h - 0.146):
                rod(brass, (s * x, y, z), (s * x, y, z + 0.023), 0.049, n=12)
    trims = {
        "bookshelf": [(-0.36, -0.23, 0.316, 0.25), (0.36, -0.23, 0.316, 0.25)],
        "arcade": [(0, -0.355, 0.216, 0.318)],
        "slot_machine": [(0, -0.329, 0.743, 0.26)],
        "jukebox": [(-0.39, -0.335, 0.567, 0.134), (0.39, -0.335, 0.567, 0.134)],
        "vending_machine": [(0, -0.399, 0.143, 0.34)],
    }
    for trim in trims.get(name, []):
        garland(*trim)
    if name in ("arcade", "slot_machine", "vending_machine"):
        width, depth, height = {
            "arcade": (0.484, 0.08, 0.54),
            "slot_machine": (0.418, 0.092, 1.29),
            "vending_machine": (0.482, 0.135, 1.12),
        }[name]
        for s in sides:
            for r, mat, offset in [(0.191, brass, 0.005), (0.172, pine, 0.009)]:
                rod(mat, (s * (width - 0.012), depth, height), (s * (width + offset), depth, height), r, n=20)
            for t in angles(8):
                leaf(
                    oak,
                    (s * (width + 0.011), depth, height),
                    (s * (width + 0.011), depth + 0.147 * cos(t), height + 0.147 * sin(t)),
                    0.032,
                    (s, 0, 0),
                )
            pebble(amber, (s * (width + 0.012), depth, height), (0.022, 0.034, 0.034))
        if name == "arcade":
            for i, span in enumerate((3, 5, 7, 9, 3, 3, 5)):
                offset = (3 - i) * 0.043
                small_box(
                    linen if i >= 4 else pine,
                    (0, -0.284 + offset * sin(0.26), 1.366 + offset * cos(0.26)),
                    (0.043 * span, 0.01, 0.0428),
                    tilt=-0.26,
                )
            for x in (-0.216, 0.216):
                pebble(amber, (x, -0.289, 1.35), (0.021, 0.017, 0.024))
        if name == "slot_machine":
            garland(0, -0.221, 1.635, 0.241)
    elif name == "espresso_bar":
        for x in (-0.456, 0.096):
            rod(amber, (x, -0.245, 1.274), (x, -0.226, 1.274), 0.022, n=10)
    elif name == "jukebox":
        gramophone()
    elif name == "neon_sign":
        for s in sides:
            pipe(
                brass,
                [
                    (s * x, -0.116, z)
                    for x, z in [
                        (0.335, 0.22),
                        (0.354, 0.41),
                        (0.324, 0.564),
                        (0.331, 0.786),
                        (0.357, 0.881),
                        (0.334, 0.949),
                    ]
                ],
                0.014,
                6,
            )
            for j in range(5):
                h = 0.274 + 0.131 * j
                leaf(
                    fern if j % 2 else moss,
                    (s * 0.336, -0.121, h),
                    (s * (0.39 if j % 2 else 0.243), -0.139, h + 0.123),
                    0.032,
                    (0, -1, 0),
                )
    elif name == "synth_station":
        for j in range(13):
            x = (j - 6) * 0.073
            h = 1.049 + 0.188 * (0.55 + 0.45 * cos(j * pi / 3))
            lathe(
                brass,
                (x, 0.251, 0.97),
                [
                    (0, 0.024),
                    (0.032, 0.028),
                    (h - 0.999, 0.026),
                    (h - 0.97, 0.034),
                    (h - 0.97, 0.025),
                    (h - 0.997, 0.019),
                ],
                10,
            )
        for s in sides:
            pipe(
                walnut,
                [
                    (s * 0.48, -0.17, 0.042),
                    (s * 0.48, -0.135, 0.24),
                    (s * 0.48, 0.02, 0.545),
                    (s * 0.48, 0.038, 0.721),
                ],
                0.041,
                8,
            )
        garland(0, 0.044, 0.33, 0.31)
    elif name in ("coffee_table", "meeting_table", "chess_table"):
        if name == "meeting_table":
            for t in (-pi / 2, pi / 6, 5 * pi / 6):
                for j in range(-2, 3):
                    u = j * 0.067
                    v = 0.76 + 0.215 - 0.095 * (u / 0.23) ** 2
                    pipe(
                        walnut,
                        [
                            (cos(t) * r - sin(t) * u, sin(t) * r + cos(t) * u, z)
                            for r, z in [
                                (0.932, 0.434),
                                (v - 0.018, 0.568),
                                (v, 0.766 - 0.04 * (u / 0.23) ** 2),
                            ]
                        ],
                        0.014,
                        6,
                    )
        if name in ("coffee_table", "meeting_table"):
            w, d, z = (0.694, 0.446, 0.429) if name == "coffee_table" else (0.603, 0.603, 0.741)
            pipe(brass, [(w * cos(t), d * sin(t), z) for t in angles(48)], 0.006, 5, True)
        for t in angles(12):
            if name == "meeting_table":
                leaf(
                    pine,
                    (0.487 * cos(t), 0.487 * sin(t), 0.741),
                    (0.575 * cos(t + 0.13), 0.575 * sin(t + 0.13), 0.741),
                    0.022,
                )
            elif name == "coffee_table":
                leaf(
                    brass,
                    (0.718 * cos(t), 0.453 * sin(t), 0.429),
                    (0.68 * cos(t + 0.19), 0.441 * sin(t + 0.19), 0.429),
                    0.011,
                )
            else:
                leaf(
                    brass,
                    (-0.27 + 0.045 * (t * 12 / tau), -0.403, 0.727),
                    (-0.234 + 0.045 * (t * 12 / tau), -0.363, 0.727),
                    0.012,
                )
    elif name == "ping_pong":
        for s in sides:
            for x in (-0.62, 0.62):
                box(walnut, (x, 0.653 * s, 0.691), (1.12, 0.049, 0.079), 0.018)
                if s < 0:
                    garland(x, -0.681, 0.686, 0.221)


@cache
def swatch(kind):
    size = {"stone": 112, "wood": 128, "wool": 72, "leather": 56}.get(kind, 32)
    rng = np.random.default_rng(174)
    y, x = np.indices((size, size)) / size

    def noise(cols, rows):
        samples = rng.uniform(-1, 1, (rows, cols))
        u, v = x * cols, y * rows
        i, j = u.astype(int), v.astype(int)
        a, b = u - i, v - j
        a, b = a * a * (3 - 2 * a), b * b * (3 - 2 * b)
        right, top = (i + 1) % cols, (j + 1) % rows
        return (1 - b) * ((1 - a) * samples[j, i] + a * samples[j, right]) + b * (
            (1 - a) * samples[top, i] + a * samples[top, right]
        )

    grit = noise(size, size)
    if kind == "wood":
        warp = noise(3, 5) + 0.25 * noise(5, 11)
        rings = np.sin(tau * (12 * y + 0.84 * warp + 0.08 * noise(7, 24)))
        height = 0.45 * rings - 0.7 * (rings < -0.85) + noise(4, 56) + 0.36 * noise(4, 8)
    elif kind == "stone":
        height = noise(5, 6) + noise(14, 14) + 0.65 * noise(42, 42) + 0.6 * grit
        height -= 1.1 * (grit < -0.84)
    elif kind == "wool":
        warp, weft = np.cos(tau * 12 * x), np.cos(tau * 12 * y)
        height = 0.6 * (warp + weft) + 0.7 * np.sin(tau * 6 * (x + y)) + 0.24 * grit
    elif kind == "leather":
        height = 1 - 2 * np.exp(-12 * noise(22, 22) ** 2) + 0.38 * grit
    elif kind == "metal":
        height = 0.45 * noise(3, 48) + 0.26 * noise(10, 10) + 0.1 * grit
    elif kind == "leaf":
        height = noise(4, 13) + 0.6 * np.cos(tau * (7 * y - 3 * x)) + 0.4 * grit
    elif kind == "lichen":
        height = noise(6, 6) + noise(18, 18) + grit
    else:
        height = 0.27 * grit + 0.25 * noise(7, 7)

    def packed(channel, rgb):
        image = bpy.data.images.new(f"{kind}-{channel}", size, size, alpha=False)
        if channel != "grain":
            image.colorspace_settings.name = "Non-Color"
        image.pixels.foreach_set(np.dstack((*rgb, np.ones_like(x))).astype("f").ravel())
        image.pack()
        return image

    def slope(axis):
        return np.roll(height, 1, axis) - np.roll(height, -1, axis)

    dx, dy = [np.round(slope(axis) * 2) / 10 for axis in (1, 0)]
    length = 2 * np.sqrt(1 + dx * dx + dy * dy)
    shade = np.clip(np.round(14 + 2.8 * height), 6, 16) / 16
    rough = np.clip(np.round(7 - height), 4, 8) / 8
    return (
        packed("grain", [shade] * 3),
        packed("roughness", [rough] * 3),
        packed("normal", [0.5 + v / length for v in (dx, dy, 1)]),
    )


def surface(mat):
    if mat in (walnut, bark, oak):
        return "wood"
    if mat in (hide, base.cognac):
        return "leather"
    if mat in (moss, linen, cord):
        return "wool"
    if mat in (fern, lime) or mat.name.startswith("Botanical"):
        return "leaf"
    if mat == lichen:
        return "lichen"
    if mat == stone or mat.name in ("Basalt", "Charcoal", "AquariumSandMat"):
        return "stone"
    if mat == brass or mat.name == "Copper boiler":
        return "metal"
    return "enamel"


def texture(mat):
    tree = mat.node_tree
    shader = tree.nodes["Principled BSDF"].inputs
    if shader["Normal"].is_linked:
        return
    color, roughness, normal = swatch(surface(mat))

    def connect(image, socket):
        node = tree.nodes.new("ShaderNodeTexImage")
        node.image = image
        tree.links.new(node.outputs["Color"], socket)

    tint = tree.nodes.new("ShaderNodeMix")
    tint.data_type = "RGBA"
    tint.blend_type = "MULTIPLY"
    tint.inputs[0].default_value = 1
    tint.inputs[6].default_value = shader["Base Color"].default_value
    connect(color, tint.inputs[7])
    tree.links.new(tint.outputs[2], shader["Base Color"])
    finish = tree.nodes.new("ShaderNodeMath")
    finish.operation = "MULTIPLY"
    finish.inputs[0].default_value = shader["Roughness"].default_value
    connect(roughness, finish.inputs[1])
    tree.links.new(finish.outputs[0], shader["Roughness"])
    bump = tree.nodes.new("ShaderNodeNormalMap")
    connect(normal, bump.inputs["Color"])
    tree.links.new(bump.outputs[0], shader["Normal"])


def project(obj):
    mesh = obj.data
    mat = mesh.materials[0]
    texture(mat)
    uv = mesh.uv_layers.new().data
    a, b = {"wood": (0.93, 0.38), "stone": (0.51, 0.51), "wool": (0.16, 0.16), "leather": (0.19, 0.19)}.get(
        surface(mat), (0.13, 0.13)
    )
    coords = [obj.matrix_world @ v.co for v in mesh.vertices]
    extent = np.ptp(coords, axis=0)
    direction = np.argsort(-extent)
    transform = obj.matrix_world.to_3x3().inverted_safe().transposed()
    for face in mesh.polygons:
        normal = transform @ face.normal
        axis = max(range(3), key=lambda k: abs(normal[k]))
        u, v = (int(k) for k in direction if k != axis)
        for loop in face.loop_indices:
            p = coords[mesh.loops[loop].vertex_index]
            uv[loop].uv = p[u] / a, p[v] / b


def bake_occlusion(objects):
    points, faces = [], []
    for obj in objects:
        offset = len(points)
        points.extend(v.co.copy() for v in obj.data.vertices)
        faces.extend([offset + i for i in p.vertices] for p in obj.data.polygons)
    tree = BVHTree.FromPolygons(points, faces)
    rays = []
    for i in range(24):
        t = i * 2.399963
        r = sqrt((i + 0.5) / 24)
        rays.append(Vector((r * cos(t), r * sin(t), sqrt(1 - r * r))))
    for obj in objects:
        mesh = obj.data
        layer = mesh.color_attributes.new(name="Occlusion", type="BYTE_COLOR", domain="POINT")
        for v in mesh.vertices:
            normal = v.normal
            start = v.co + normal * 0.001
            rotation = normal.to_track_quat("Z", "Y")
            shadow = 0
            for ray in rays:
                distance = tree.ray_cast(start, rotation @ ray, 0.135)[3]
                if distance is not None:
                    shadow += 1 - distance / 0.135
            shade = 1 - 0.77 * shadow / len(rays)
            layer.data[v.index].color = (shade, shade**1.12, shade**1.26, 1)


def compact(path):
    data = path.read_bytes()
    end = 20 + struct.unpack_from("<I", data, 12)[0]
    gltf = json.loads(data[20:end])
    binary = memoryview(data)[end + 8 :]
    views = gltf["bufferViews"]
    chunks = [binary[v["byteOffset"] : v["byteOffset"] + v["byteLength"]] for v in views]
    for mesh in gltf["meshes"]:
        for primitive in mesh["primitives"]:
            for key in ("NORMAL", "COLOR_0"):
                accessor = gltf["accessors"][primitive["attributes"][key]]
                index = accessor["bufferView"]
                if key == "NORMAL":
                    assert accessor["componentType"] == 5126
                    xyz = np.frombuffer(chunks[index], "<f4").reshape(-1, 3)
                    packed = np.zeros((len(xyz), 4), dtype="i1")
                    packed[:, :3] = np.rint(xyz * 127)
                    views[index]["byteStride"] = 4
                    accessor.update(componentType=5120, normalized=True)
                else:
                    assert accessor["componentType"] == 5123 and accessor["normalized"]
                    packed = np.rint(np.frombuffer(chunks[index], "<u2") / 257).astype("u1")
                    accessor["componentType"] = 5121
                chunks[index] = packed.tobytes()
    for key in ("extensionsUsed", "extensionsRequired"):
        gltf.setdefault(key, []).append("KHR_mesh_quantization")
    payload = bytearray()
    for view, chunk in zip(views, chunks):
        view.update(byteOffset=len(payload), byteLength=len(chunk))
        payload.extend(chunk)
        payload.extend(bytes(-len(payload) % 4))
    gltf["buffers"][0]["byteLength"] = len(payload)
    header = json.dumps(gltf, separators=(",", ":")).encode()
    header += b" " * (-len(header) % 4)
    path.write_bytes(
        struct.pack("<4sIII4s", b"glTF", 2, 28 + len(header) + len(payload), len(header), b"JSON")
        + header
        + struct.pack("<I4s", len(payload), b"BIN\0")
        + payload
    )


def export(builder, width, depth, height):
    name = builder.__name__
    base.parts.clear()
    base.named_groups.clear()
    custom = {
        "sofa": lambda: seat(3),
        "armchair": lambda: seat(1),
        "lounge_bench": lambda: seat(0),
        "beanbag": beanbag,
        "fireplace": hearth,
        "aquarium": aquarium,
        "espresso_bar": espresso_bar,
        "floor_lamp": lambda: lamp(True),
        "table_lamp": lambda: lamp(False),
        "plant": plant,
        "neon_sign": neon_sign,
    }
    custom.get(name, builder)()
    decorate(name)
    bpy.context.view_layer.update()
    groups = {}
    for part in base.parts:
        if name == "slot_machine" and part.data.materials[0].name == "MarqueeMat":
            mesh = bmesh.new()
            mesh.from_mesh(part.data)
            bmesh.ops.remove_doubles(mesh, verts=mesh.verts, dist=1e-6)
            mesh.to_mesh(part.data)
            mesh.free()
        project(part)
        key = name + "_" + part.data.materials[0].name if base.is_separate_mat(part) else name
        groups.setdefault(key, []).append(part)
    objects = [base.join_objects(parts, key) for key, parts in groups.items()]
    pivots = {}
    for key, pivot, parts in base.named_groups:
        for part in parts:
            project(part)
        obj = base.join_objects(parts, key)
        pivots[obj] = pivot
        objects.append(obj)
    triangles = sum(len(o.data.loop_triangles) for o in objects)
    assert 800 <= triangles <= 12000, (name, triangles)
    bake_occlusion(objects)
    bpy.context.view_layer.update()
    low, high = base.bounds(objects)
    center = (low + high) * 0.5
    center.z = low.z
    scale = Matrix.Diagonal(Vector([a / b for a, b in zip((width, depth, height), high - low)] + [1]))
    for obj in objects:
        origin = pivots.get(obj, center)
        obj.data.transform(scale @ Matrix.Translation(-origin))
        obj.location = scale @ (origin - center)
        if obj.name.startswith("Fish_"):
            heading = pi / 2 if obj.name == "Fish_1" else -pi / 2
            obj.data.transform(Matrix.Rotation(-heading, 4, "Z"))
            obj.rotation_euler.z = heading
        obj.data.update()
        obj.select_set(True)
    path = base.root / "furniture" / (name + ".glb")
    bpy.ops.export_scene.gltf(
        filepath=str(path),
        use_selection=True,
        export_yup=True,
        export_apply=True,
        export_normals=True,
        export_vertex_color="ACTIVE",
        export_format="GLB",
        export_materials="EXPORT",
    )
    compact(path)
    print("GNOME", name, path.stat().st_size, triangles)
    data = path.read_bytes()
    gltf = json.loads(data[20 : 20 + struct.unpack_from("<I", data, 12)[0]])
    assert len(gltf["images"]) >= 2 and len(gltf["textures"]) >= 2, name
    assert all(image["mimeType"] == "image/png" and "bufferView" in image for image in gltf["images"])
    assert all("TEXCOORD_0" in p["attributes"] for mesh in gltf["meshes"] for p in mesh["primitives"])
    for mat in gltf["materials"]:
        pbr = mat["pbrMetallicRoughness"]
        assert "normalTexture" in mat and "baseColorTexture" in pbr and "metallicRoughnessTexture" in pbr
    assert 0 < len(data) < 420000, (name, len(data))
    bpy.ops.object.delete()


catalog = [
    *base.furniture_catalog,
    (spray_rack, 1.24, 0.56, 1.64),
    (ride_rack, 1.5, 0.620782486, 1.57),
    (mop_bucket, 0.817502678, 0.4542, 1.802378901),
]
assert len(catalog) == 25
for builder, w, d, h in catalog:
    export(builder, w or 0.338225618, d, h or 0.94455266)
