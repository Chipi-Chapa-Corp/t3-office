import sys
from importlib import import_module
from math import cos, pi, sin, tau
from pathlib import Path

import bpy
from mathutils import Matrix, Vector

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
    if min(size) <= 0.026 or size[:2] == (0.074, 0.28):
        r = 0
    elif min(size) < 0.06:
        segments = 1
    obj = box(mat, pos, size, r, tilt, roll, yaw, sub, segments)
    if not r:
        for face in obj.data.polygons:
            face.use_smooth = False
    return obj


def turned_rod(mat, a, b, r, end=None, n=12, rim=0):
    return rod(mat, a, b, r, end, min(6, n) if r < 0.024 else n)


def small_lathe(mat, pos, profile, n=20, **kwargs):
    radius = max(r for z, r in profile)
    return lathe(mat, pos, profile, min(n, 10 if radius < 0.12 else 16) if radius < 0.16 else n, **kwargs)


base.box = small_box
base.rod = turned_rod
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
    lathe(
        pine, (0, 0, 0), [(0, 0.19), (0.03, 0.23), (0.3, 0.28), (0.42, 0.25), (0.44, 0.27), (0.47, 0.26)], 18
    )
    for t in angles(14):
        pipe(
            walnut,
            [
                (0.21 * cos(t), 0.21 * sin(t), 0.04),
                (0.25 * cos(t), 0.25 * sin(t), 0.26),
                (0.24 * cos(t), 0.24 * sin(t), 0.41),
            ],
            0.038,
            6,
        )
    for z, r in [(0.06, 0.258), (0.395, 0.284)]:
        rod(brass, (0, 0, z), (0, 0, z + 0.028), r, n=18)
    pebble(moss, (0, 0, 0.457), (0.27, 0.27, 0.078), 16)
    for i, t in enumerate(angles(12)):
        v = Vector((cos(t), sin(t), 0))
        side = Vector((-sin(t), cos(t), 0))
        h = (0.36, 0.76, 1.13, 0.6)[i % 4]

        def stem(u, v=v, h=h):
            return v * (0.036 + (0.54 - 0.31 * h) * u) + Vector((0, 0, 0.51 + h * u + 0.22 * sin(pi * u)))

        pipe(fern, [stem(j / 8) for j in range(9)], 0.009, 4)
        for j in range(1, 8):
            u = j / 8
            for s in sides:
                tip = stem(u + 0.12) + side * s * (0.025 + 0.11 * sin(pi * u))
                leaf(
                    (fern, moss, lime)[(i + j // 4) % 3],
                    stem(u),
                    tip,
                    0.042 - 0.016 * u,
                    (v + Vector((0, 0, 1))).normalized(),
                )
        leaf(lime, stem(0.91), stem(1.09), 0.024, side)
    for x, y, r in [(-0.13, -0.17, 0.071), (0.035, -0.21, 0.05), (0.19, 0.08, 0.062)]:
        mushroom(x, y, 0.49, r)


def seat(count):
    half = 0.4 * count
    for s in sides:
        x = s * (half + 0.064)
        for t in sides:
            rod(walnut, (x, t * 0.39, 0.025), (x, t * 0.32, 0.275), 0.044, 0.067, 10)
            rod(brass, (x, t * 0.396, 0), (x, t * 0.38, 0.065), 0.047, n=10)
        pipe(
            walnut,
            [
                (x, -0.39, 0.21),
                (x, -0.42, 0.49),
                (x, -0.38, 0.575),
                (x, -0.28, 0.6),
                (x, 0.21, 0.6),
                (x, 0.32, 0.71),
                (x, 0.35, 0.79),
            ],
            0.073,
            10,
        )
        pebble(brass, (x, -0.49, 0.47), (0.036, 0.015, 0.036))
        box(pine, (x, 0, 0.42), (0.112, 0.76, 0.32), 0.054)
        box(
            base.ochre if s > 0 else base.terra,
            (s * (half - 0.13), -0.09, 0.585),
            (0.282, 0.156, 0.31),
            0.075,
            tilt=-0.24,
            roll=s * 0.28,
            yaw=s * 0.4,
            sub=1,
            segments=1,
        )
    box(walnut, (0, 0, 0.235), (2 * half + 0.26, 0.95, 0.155), 0.055, segments=3)
    box(bark, (0, 0.38, 0.53), (half * 2 + 0.14, 0.14, 0.56), 0.065)
    for i in range(count):
        x = 0.8 * i - half + 0.4
        box(moss, (x, -0.064, 0.382), (0.798, 0.816, 0.194), 0.081, sub=1, segments=1)
        box(fern, (x, 0.225, 0.606), (0.794, 0.24, 0.47), 0.098, tilt=-0.21, sub=1, segments=1)
        for dx in (-0.166, 0.166):
            pebble(linen, (x + dx, 0.103, 0.621), (0.021, 0.016, 0.021), 6)
        garland(x, -0.478, 0.217, 0.254)


def lamp(floor):
    glow = material("LampShadeGlowMat", "FFB951", 0.25, glow=2.1)
    y = 0.21 if floor else 0
    lathe(walnut, (0, y, 0), [(0, 0.15), (0.022, 0.17), (0.073, 0.17), (0.11, 0.125), (0.14, 0.062)], 20)
    rod(brass, (0, y, 0.048), (0, y, 0.072), 0.173, n=20)
    if floor:
        points = [(0, y, 0.1), (0, y, 0.57), (0.037, y, 1.28), (0, y, 1.73)]
        points += [(0, -0.015 + 0.225 * cos(i * pi / 14), 1.79 + 0.225 * sin(i * pi / 14)) for i in range(15)]
        points.append((0, -0.24, 1.66))
        pipe(walnut, points, 0.035, 10)
        y = -0.24
        z, r = 1.31, 0.17
    else:
        lathe(walnut, (0, 0, 0.1), [(0, 0.09), (0.15, 0.128), (0.29, 0.067), (0.49, 0.042), (0.56, 0.12)], 16)
        z, r = 0.62, 0.33
    lathe(
        glow, (0, y, z), [(0, 0.39 * r), (0.34 * r, 0.72 * r), (1.1 * r, 0.86 * r), (1.64 * r, 0.68 * r)], 20
    )
    lathe(pine, (0, y, z), [(1.48 * r, r), (1.75 * r, 0.88 * r), (2 * r, 0.43 * r), (2.14 * r, 0.18 * r)], 20)
    for h, w in [(0, 0.44), (1.48, 1.02), (2.08, 0.29)]:
        rod(brass, (0, y, z + h * r), (0, y, z + (h + 0.09) * r), w * r, n=20)
    for t in angles(8):
        pipe(
            brass,
            [
                (r * w * cos(t), y + r * w * sin(t), z + h * r)
                for h, w in [(0, 0.4), (0.34, 0.73), (1.1, 0.87), (1.52, 0.8)]
            ],
            0.026 * r,
            5,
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
    box(pine, (0, 0, 0.799), (0.67, 0.142, 1.16), 0.07)
    rod(pine, (0, -0.071, 1.36), (0, 0.071, 1.36), 0.335, n=32)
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
    for z in (0.189, 0.757):
        box(walnut, (0, 0, z), (1.168, 0.47, 0.108), 0.032)
        box(oak, (0, -0.235, z), (1.06, 0.014, 0.036), 0.006)
        for s in sides:
            pipe(
                brass,
                [
                    (s * 0.52, 0.15, z + 0.016),
                    (s * 0.52, -0.168, z + 0.016),
                    (s * 0.52, -0.168, z + 0.107),
                    (s * 0.52, 0.15, z + 0.107),
                ],
                0.016,
                6,
            )
    for i, color in enumerate(("EF4444", "38BDF8", "4ADE80", "FACC15", "E879F9")):
        x = (-0.32, 0, 0.32, -0.17, 0.17)[i]
        z = 0.243 if i < 3 else 0.811
        pigment = material(f"Elixir {i}", color, 0.14, glow=0.18, coat=0.8, alpha=0.89)
        lathe(
            pigment,
            (x, 0, z),
            [(0.023, 0.095), (0.055, 0.108), (0.333, 0.108), (0.39, 0.091), (0.423, 0.042)],
            16,
        )
        for h, r in [(0, 0.111), (0.31, 0.111), (0.414, 0.047)]:
            rod(brass, (x, 0, z + h), (x, 0, z + h + 0.033), r, n=16)
        rod(bark, (x, 0, z + 0.444), (x, 0, z + 0.493), 0.03, n=10)
        rod(brass, (x, -0.049, z + 0.472), (x, 0, z + 0.472), 0.016, n=8)
        rod(brass, (x, -0.116, z + 0.18), (x, -0.092, z + 0.18), 0.058, n=10)
        leaf(linen, (x - 0.026, -0.118, z + 0.15), (x + 0.026, -0.118, z + 0.21), 0.021, (0, -1, 0))


def wheel(x, y, z, r):
    rod(pine, (x, y - 0.025, z), (x, y + 0.025, z), r, n=12)
    rod(brass, (x, y - 0.032, z), (x, y + 0.032, z), r * 0.54, n=10)


def ride_rack():
    rack(0.75)
    box(walnut, (-0.454, 0.015, 0.356), (0.44, 0.38, 0.064), 0.023)
    pipe(brass, [(-0.67, 0.164, 0.19), (-0.67, -0.113, 0.325), (-0.67, 0.164, 0.325)], 0.023, 8)
    for x in (-0.556, -0.355):
        for j in range(3):
            wheel(x, -0.094 + j * 0.094, 0.43, 0.037)
        box(brass, (x, 0, 0.473), (0.063, 0.304, 0.033), 0.012)
        box(base.terra, (x, 0, 0.546), (0.156, 0.332, 0.141), 0.066, segments=3)
        box(bark, (x, 0.068, 0.642), (0.159, 0.178, 0.204), 0.065, segments=3)
        box(oak, (x, 0.068, 0.718), (0.168, 0.188, 0.064), 0.028)
        for j in range(3):
            rod(
                linen,
                (x - 0.055, -0.113 + j * 0.032, 0.61),
                (x + 0.055, -0.113 + j * 0.032, 0.61),
                0.007,
                n=5,
            )
    box(oak, (0, 0.106, 0.791), (0.27, 0.066, 1.017), 0.032)
    for z in (0.29, 1.286):
        rod(oak, (0, 0.073, z), (0, 0.139, z), 0.135, n=16)
    box(pine, (0, 0.068, 0.788), (0.22, 0.015, 0.94), 0.007)
    for z in (0.426, 1.148):
        rod(brass, (-0.145, 0.006, z), (0.145, 0.006, z), 0.019, n=8)
        box(bark, (0, 0.035, z), (0.084, 0.071, 0.084))
        for s in sides:
            rod(base.terra, (s * 0.096, 0.006, z), (s * 0.151, 0.006, z), 0.061, n=12)
    for s in sides:
        leaf(moss, (0, 0.054, 0.655), (s * 0.092, 0.054, 0.892), 0.047, (0, -1, 0))
    box(walnut, (0, 0.166, 0.801), (1.35, 0.065, 0.105), 0.024)
    for x in (0.277, 0.591):
        wheel(x, -0.114, 0.206, 0.076)
    box(fern, (0.414, -0.114, 0.266), (0.358, 0.128, 0.057), 0.027)
    pipe(walnut, [(0.59, -0.114, 0.206), (0.534, -0.114, 0.375), (0.423, -0.114, 1.148)], 0.031, 10)
    rod(brass, (0.244, -0.114, 1.148), (0.6, -0.114, 1.148), 0.024, n=10)
    for s in sides:
        rod(base.terra, (0.423 + s * 0.097, -0.114, 1.148), (0.423 + s * 0.192, -0.114, 1.148), 0.033, n=10)
    rod(brass, (0.484, -0.114, 0.72), (0.484, 0.157, 0.72), 0.02, n=8)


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
        a = i * tau / 18

        def corner(t, r, z):
            return (1.38 * r * cos(t), r * sin(t), z)

        base.loft(
            walnut if i % 3 else oak,
            [
                [
                    corner(a + delta, r + dr, z)
                    for delta, dr in [(-0.169, 0), (-0.169, 0.012), (0.169, 0.012), (0.169, 0)]
                ]
                for z, r in [(0.092, 0.173), (0.448, 0.208)]
            ],
            bevel=0.002,
            segments=1,
        )
    for z, r in [(0.113, 0.19), (0.35, 0.214), (0.416, 0.222)]:
        lathe(
            brass,
            (0, 0, 0),
            [(z, r), (z + 0.026, r + 0.003), (z + 0.026, r - 0.013), (z, r - 0.016), (z, r)],
            18,
            caps=False,
        ).scale.x = 1.38
    tub(water, [(0.15, 0.161), (0.388, 0.19)])
    for j in range(16):
        t, r = j * 2.4, 0.011 + 0.013 * (j % 4) / 3
        pebble(foam, (0.194 * cos(t), 0.145 * sin(t), 0.39 + 0.009 * sin(j)), (r, r, r), 7)
    for y in (-0.14, 0.14):
        box(walnut, (-0.182, y, 0.497), (0.207, 0.035, 0.174), 0.017)
        for x in (-0.235, -0.136):
            rod(brass, (x, y - 0.023, 0.537), (x, y + 0.023, 0.537), 0.021, n=10)
    for x in (-0.235, -0.136):
        rod(oak, (x, -0.123, 0.537), (x, 0.123, 0.537), 0.046, n=14)
    pipe(brass, [(-0.235, -0.169, 0.537), (-0.312, -0.169, 0.612), (-0.407, -0.169, 0.81)], 0.016, 8)
    rod(bark, (-0.384, -0.169, 0.758), (-0.447, -0.169, 0.875), 0.026, n=10)

    def mop():
        box(linen, (0.085, 0, 0.393), (0.207, 0.108, 0.045), 0.021)
        box(pine, (0.085, 0, 0.423), (0.182, 0.086, 0.026), 0.011)
        rod(oak, (0.085, 0, 0.425), (0.321, 0.067, 1.754), 0.017, n=12)
        rod(brass, (0.085, 0, 0.425), (0.099, 0.004, 0.504), 0.023, n=12)
        rod(fern, (0.305, 0.062, 1.665), (0.329, 0.069, 1.8), 0.024, n=12)

    base.named_node("BucketMop", (0.085, 0, 0.393), mop)


def decorate(name):
    trims = {
        "bookshelf": [(-0.36, -0.23, 0.316, 0.25), (0.36, -0.23, 0.316, 0.25)],
        "arcade": [(0, -0.355, 0.216, 0.318)],
        "slot_machine": [(0, -0.329, 0.743, 0.26)],
        "espresso_bar": [(-0.418, -0.405, 0.5, 0.31), (0.418, -0.405, 0.5, 0.31)],
        "jukebox": [(-0.39, -0.335, 0.567, 0.134), (0.39, -0.335, 0.567, 0.134)],
        "vending_machine": [(0, -0.399, 0.143, 0.34)],
        "whiteboard": [(0, -0.055, 1.816, 0.325)],
        "fireplace": [(0, -0.308, 1.17, 0.302)],
        "lounge_bench": [(0, -0.423, 0.286, 0.19)],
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
    elif name == "fireplace":
        for s in sides:
            for j in range(5):
                pebble(
                    stone if j % 2 else base.oat,
                    (s * 0.54, -0.27, 0.316 + j * 0.18),
                    (0.13, 0.054, 0.099),
                    10,
                )
        box(walnut, (0, 0, 1.264), (1.418, 0.654, 0.078), 0.031)
    elif name == "synth_station":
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
    elif name == "aquarium":
        for s in sides:
            rod(walnut, (s * 0.701, -0.279, 0.055), (s * 0.701, -0.279, 1.398), 0.037, n=10)
    elif name in ("coffee_table", "meeting_table", "chess_table"):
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


def export(builder, width, depth, height):
    name = builder.__name__
    base.parts.clear()
    base.named_groups.clear()
    custom = {
        "sofa": lambda: seat(3),
        "armchair": lambda: seat(1),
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
        key = name + "_" + part.data.materials[0].name if base.is_separate_mat(part) else name
        groups.setdefault(key, []).append(part)
    objects = [base.join_objects(parts, key) for key, parts in groups.items()]
    pivots = {}
    for key, pivot, parts in base.named_groups:
        obj = base.join_objects(parts, key)
        pivots[obj] = pivot
        objects.append(obj)
    triangles = sum(len(o.data.loop_triangles) for o in objects)
    assert 800 <= triangles <= 4500, (name, triangles)
    bpy.context.view_layer.update()
    low, high = base.bounds(objects)
    center = (low + high) * 0.5
    center.z = low.z
    scale = Matrix.Diagonal(Vector([a / b for a, b in zip((width, depth, height), high - low)] + [1]))
    for obj in objects:
        origin = pivots.get(obj, center)
        obj.data.transform(scale @ Matrix.Translation(-origin))
        obj.location = scale @ (origin - center)
        obj.data.update()
        obj.select_set(True)
    path = base.root / "furniture" / (name + ".glb")
    bpy.ops.export_scene.gltf(
        filepath=str(path),
        use_selection=True,
        export_yup=True,
        export_apply=True,
        export_normals=True,
        export_format="GLB",
        export_materials="EXPORT",
    )
    assert 0 < path.stat().st_size < 350000
    print("GNOME", name, path.stat().st_size, triangles)
    bpy.ops.object.delete()


catalog = [
    *base.furniture_catalog,
    (spray_rack, 1.24, 0.56, 1.64),
    (ride_rack, 1.5, 0.620782486, 1.57),
    (mop_bucket, 0.817502678, 0.4542, 1.802378901),
]
for builder, w, d, h in catalog:
    export(builder, w or 0.338225618, d, h or 0.94455266)
