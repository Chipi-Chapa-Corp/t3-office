import importlib.util
import math
import os

import bmesh
import bpy
from mathutils import Vector
from mathutils.bvhtree import BVHTree

SCRIPTS_DIR = os.path.dirname(os.path.abspath(__file__))

spec = importlib.util.spec_from_file_location("stylized_robots", os.path.join(SCRIPTS_DIR, "generate-stylized-robots.py"))
kit = importlib.util.module_from_spec(spec)
spec.loader.exec_module(kit)

SIDES = (("Left", -1.0), ("Right", 1.0))
FRONT = -1.0
BACK = 1.0
SHOULDER_SLOPE = 0.75
SHARP_ANGLE = math.radians(58.0)

SHOULDER = (0.225179, 0.0045, 1.266)
ELBOW = (0.020893, -0.00675, -0.255)
HAND_ATTACH = (-0.003482, -0.054, -0.276)
HIP = (0.095179, 0.0, 0.82)
KNEE = (0.0, -0.00675, -0.385)
ANKLE = (0.0, 0.0135, -0.35)
HEAD = (0.0, 0.0, 1.395)
MOUTH = (0.0, -0.1085, 0.05)

HEAD_LEVELS = [
    (-0.004, 0.022, -0.070, 0.004),
    (0.002, 0.044, -0.088, 0.024),
    (0.014, 0.064, -0.099, 0.046),
    (0.034, 0.084, -0.106, 0.070),
    (0.062, 0.101, -0.109, 0.092),
    (0.095, 0.111, -0.110, 0.108),
    (0.130, 0.114, -0.110, 0.115),
    (0.165, 0.111, -0.106, 0.115),
    (0.198, 0.099, -0.095, 0.104),
    (0.224, 0.079, -0.076, 0.084),
    (0.242, 0.052, -0.050, 0.056),
    (0.252, 0.022, -0.021, 0.024),
]


def spline(rows, t):
    position = min(max(t, 0.0), 1.0) * (len(rows) - 1)
    i = min(int(position), len(rows) - 2)
    f = position - i
    before, a, b, after = rows[max(i - 1, 0)], rows[i], rows[i + 1], rows[min(i + 2, len(rows) - 1)]
    return tuple(
        0.5 * (2 * q + (r - p) * f + (2 * p - 5 * q + 4 * r - s) * f * f + (3 * q - p - 3 * r + s) * f**3)
        for p, q, r, s in zip(before, a, b, after)
    )


def rounded(value, power):
    return math.copysign(abs(value) ** power, value)


def even_angles(count):
    return [2.0 * math.pi * i / count for i in range(count)]


def add_loft(bm, rings, mat_index=0, column_mats=None, band_mats=None):
    loops = [[bm.verts.new(point) for point in ring] for ring in rings]
    count = len(loops[0])
    for band, (lower, upper) in enumerate(zip(loops, loops[1:])):
        for i in range(count):
            face = bm.faces.new((lower[i], lower[(i + 1) % count], upper[(i + 1) % count], upper[i]))
            band_mat = (band_mats or {}).get(band, mat_index)
            face.material_index = (column_mats or {}).get(i, band_mat)
    for loop, band in ((loops[0], 0), (loops[-1], len(loops) - 2)):
        center = bm.verts.new(sum((v.co for v in loop), Vector()) / count)
        for i in range(count):
            face = bm.faces.new((loop[i], loop[(i + 1) % count], center))
            face.material_index = (band_mats or {}).get(band, mat_index)


def body_ring(z, half_width, front, back, power, angles, center=(0.0, 0.0), relief=lambda angle: 0.0):
    ring = []
    for angle in angles:
        side, ahead = math.sin(angle), math.cos(angle)
        grow = 1.0 + relief(angle)
        depth = front if ahead > 0 else back
        ring.append(
            Vector(
                (
                    center[0] + rounded(side, power) * half_width * grow,
                    center[1] - rounded(ahead, power) * depth * grow,
                    z,
                )
            )
        )
    return ring


def limb_rings(levels, angles, end, start_round=0.0, end_round=0.0, relief=lambda z, angle: 0.0):
    rows = [(z, radius) for z, radius in levels]
    if start_round:
        rows = [(rows[0][0] + start_round * math.sin(a), rows[0][1] * math.cos(a)) for a in (1.35, 0.95, 0.5)] + rows
    if end_round:
        rows += [(rows[-1][0] - end_round * math.sin(a), rows[-1][1] * math.cos(a)) for a in (0.5, 0.95, 1.35)]
    rings = []
    for z, radius in rows:
        along = min(max(z / end[2], 0.0), 1.0)
        rings.append(
            body_ring(
                z,
                radius,
                radius * 1.04,
                radius * 1.04,
                1.0,
                angles,
                (end[0] * along, end[1] * along),
                lambda angle, z=z: relief(z, angle),
            )
        )
    return rings


def add_tube(bm, points, radii, segments=6, mat_index=0, flat=1.0, outward=None):
    rings = []
    for i, point in enumerate(points):
        tangent = (points[min(i + 1, len(points) - 1)] - points[max(i - 1, 0)]).normalized()
        guide = outward[i] if outward else Vector((0.0, 1.0, 0.0)) if abs(tangent.y) < 0.9 else Vector((0.0, 0.0, 1.0))
        across = tangent.cross(guide).normalized()
        normal = across.cross(tangent).normalized()
        rings.append(
            [
                point + across * math.cos(a) * radii[i] + normal * math.sin(a) * radii[i] * flat
                for a in even_angles(segments)
            ]
        )
    add_loft(bm, rings, mat_index)


def surface_of(bm):
    bm.normal_update()
    return BVHTree.FromBMesh(bm)


def on_surface(surface, x, z, facing):
    point, normal, _, _ = surface.ray_cast(Vector((x, facing * 1.0, z)), Vector((0.0, -facing, 0.0)))
    return point, normal


def add_stroke(bm, surface, points, half_width, facing, mat_index, lift=0.002, step=0.016, taper=False):
    path = [Vector(points[0])]
    for start, end in zip(map(Vector, points), map(Vector, points[1:])):
        pieces = max(1, round((end - start).length / step))
        path += [start.lerp(end, (i + 1) / pieces) for i in range(pieces)]
    hits = [on_surface(surface, p.x, p.y, facing) for p in path]
    last = len(path) - 1
    widths = [half_width * (math.sin(math.pi * (0.12 + 0.76 * i / last)) if taper else 1.0) for i in range(last + 1)]
    outward = [normal for _, normal in hits]
    add_tube(bm, [p + n * lift * 0.4 for p, n in hits], widths, 6, mat_index, lift / half_width, outward)


def add_spot(bm, surface, center, size, mat_index, lift, tilt=0.0, segments=16, facing=FRONT):
    rings = []
    for scale, height in ((1.0, -0.003), (0.94, lift * 0.75), (0.6, lift), (0.2, lift)):
        ring = []
        for angle in even_angles(segments):
            u, v = math.cos(angle) * size[0] * scale, math.sin(angle) * size[1] * scale
            x = center[0] + u * math.cos(tilt) - v * math.sin(tilt)
            z = center[1] + u * math.sin(tilt) + v * math.cos(tilt)
            point, normal = on_surface(surface, x, z, facing)
            ring.append(point + normal * height)
        rings.append(ring)
    add_loft(bm, rings, mat_index)


def finish(name, bm, materials, parent):
    obj, _ = kit.finalize_mesh(name, bm, materials, parent=parent, smooth=True)
    obj.data.set_sharp_from_angle(angle=SHARP_ANGLE)
    return obj


def mirrored(point, side):
    return (point[0] * side, point[1], point[2])


def head_outline(z):
    heights = [level[0] for level in HEAD_LEVELS]
    z = min(max(z, heights[0]), heights[-1])
    i = max(k for k, height in enumerate(heights[:-1]) if height <= z)
    t = (i + (z - heights[i]) / (heights[i + 1] - heights[i])) / (len(heights) - 1)
    _, half_width, front, back = spline(HEAD_LEVELS, t)
    return half_width, front, back


def head_point(turn, z, lift):
    half_width, front, back = head_outline(z)
    middle = (front + back) / 2 if z < 0.03 else 0.0
    side, ahead = math.sin(turn), math.cos(turn)
    reach = middle - front if ahead > 0 else back - middle
    crown = max(0.0, (z - 0.13) / 0.122)
    out = Vector((side * (1.0 - 0.75 * crown), -ahead * (1.0 - 0.75 * crown), crown)).normalized()
    return Vector((side * half_width, middle - ahead * reach, z)) + out * lift, out


def hairline(turn):
    around = abs(math.degrees(turn))
    marks = [(0, 0.212), (35, 0.206), (58, 0.172), (72, 0.118), (84, 0.112), (96, 0.146), (118, 0.140), (132, 0.066), (180, 0.040)]
    for (a, low), (b, high) in zip(marks, marks[1:]):
        if a <= around <= b:
            return low + (high - low) * (around - a) / (b - a)


def add_lock(bm, path, width, mat_index):
    points, outward, widths = [], [], []
    for i in range(8):
        t = i / 7
        turn, z, lift = spline(path, t)
        point, out = head_point(math.radians(turn), z, lift)
        points.append(point)
        outward.append(out)
        widths.append(width * (0.35 + 0.65 * math.sin(math.pi * min(1.0, 0.18 + t * 0.62))) * (1.0 - t**4 * 0.93))
    add_tube(bm, points, widths, 6, mat_index, 0.5, outward)


def build_head(body, m):
    pivot = kit.make_empty("HeadPivot", HEAD, body)
    bm = bmesh.new()
    skull = [spline(HEAD_LEVELS, i / 18) for i in range(19)]
    add_loft(
        bm,
        [
            [head_point(angle, z, 0.0)[0] for angle in even_angles(28)]
            for z, *_ in skull
        ],
        0,
    )
    face = surface_of(bm)
    add_loft(bm, [body_ring(z, r, r, r, 1.0, even_angles(16), (0.0, 0.012)) for z, r in ((-0.09, 0.056), (-0.05, 0.05), (0.0, 0.049), (0.03, 0.052))], 0)

    kit.bm_add_sphere(bm, (0.0, -0.113, 0.081), 0.0125, 12, 8, 0, scale=(0.95, 0.9, 1.0))

    for _, side in SIDES:
        eye = (side * 0.0415, 0.116)
        add_spot(bm, face, eye, (0.0205, 0.0215), 2, 0.0022)
        add_spot(bm, face, (eye[0] - side * 0.0015, eye[1] - 0.001), (0.0152, 0.0182), 3, 0.0034)
        add_spot(bm, face, (eye[0] - side * 0.0015, eye[1] - 0.001), (0.0088, 0.0112), 4, 0.0044)
        add_spot(bm, face, (eye[0] + 0.0045, eye[1] + 0.0075), (0.0044, 0.005), 5, 0.0056, segments=8)
        add_spot(bm, face, (eye[0] - 0.0055, eye[1] - 0.0085), (0.0022, 0.0025), 5, 0.0052, segments=6)
        lash = [(eye[0] + side * x, eye[1] + 0.0205 - 24.0 * (x - 0.001) ** 2) for x in (-0.021, -0.014, -0.007, 0.0, 0.008, 0.016, 0.0235)]
        add_stroke(bm, face, lash, 0.0036, FRONT, 4, lift=0.0045, step=0.008, taper=True)
        brow = [(eye[0] + side * x, eye[1] + 0.0415 - 11.0 * (x - 0.003) ** 2) for x in (-0.021, -0.013, -0.005, 0.003, 0.011, 0.019, 0.026)]
        add_stroke(bm, face, brow, 0.0052, FRONT, 6, lift=0.0045, step=0.008, taper=True)
        add_spot(bm, face, (side * 0.066, 0.076), (0.0150, 0.0085), 8, 0.0006, segments=12)

        ear = Vector((side * 0.116, 0.012, 0.101))
        kit.bm_add_sphere(bm, ear, 0.03, 12, 8, 0, scale=(0.42, 0.72, 1.0))
        kit.bm_add_sphere(bm, ear + Vector((side * 0.0075, -0.004, 0.002)), 0.018, 8, 6, 1, scale=(0.4, 0.62, 1.0))

    smile = [(-0.026, 0.056), (-0.016, 0.0495), (-0.004, 0.047), (0.009, 0.0475), (0.019, 0.0515), (0.027, 0.058)]
    add_stroke(bm, face, smile, 0.0027, FRONT, 7, lift=0.003, step=0.01, taper=True)

    columns = even_angles(36)
    signed = [angle if angle <= math.pi else angle - 2.0 * math.pi for angle in columns]
    cap = [[head_point(a, hairline(a), 0.0)[0] for a in signed]]
    for t, lift in ((0.0, 0.007), (0.12, 0.010), (0.35, 0.011), (0.6, 0.011), (0.82, 0.011), (1.0, 0.011)):
        cap.append([head_point(a, hairline(a) + (0.250 - hairline(a)) * t, lift)[0] for a in signed])
    add_loft(bm, cap, 6)

    back_low = [
        ([(turn * 0.82, 0.150, 0.020), (turn * 0.94, 0.100, 0.024), (turn, 0.056, 0.020), (turn + 3, 0.018 + drop, 0.020)], 0.034)
        for turn, drop in ((-172, 0.004), (-150, 0.010), (150, 0.012), (172, -0.002), (-133, 0.026), (133, 0.024))
    ]
    back_high = [
        ([(turn * 0.8, 0.236, 0.016), (turn * 0.92, 0.196, 0.026), (turn, 0.142, 0.031), (turn + 5, 0.088 + drop, 0.030)], 0.038)
        for turn, drop in ((-158, 0.0), (-122, 0.020), (182, -0.008), (158, 0.006), (124, 0.018))
    ]
    sides = [
        ([(-46, 0.236, 0.016), (-68, 0.206, 0.026), (-80, 0.160, 0.024), (-80, 0.100, 0.012)], 0.030),
        ([(-60, 0.238, 0.018), (-92, 0.212, 0.028), (-108, 0.172, 0.030), (-114, 0.122, 0.028)], 0.034),
        ([(66, 0.236, 0.016), (74, 0.206, 0.026), (80, 0.160, 0.024), (78, 0.098, 0.012)], 0.030),
        ([(70, 0.238, 0.018), (92, 0.212, 0.028), (106, 0.172, 0.030), (114, 0.124, 0.028)], 0.034),
    ]
    fringe = [
        ([(-60, 0.246, 0.018), (-54, 0.224, 0.030), (-56, 0.192, 0.028), (-66, 0.142, 0.018)], 0.028),
        ([(-70, 0.248, 0.020), (-44, 0.230, 0.034), (-38, 0.200, 0.032), (-47, 0.158, 0.020)], 0.031),
        ([(-90, 0.249, 0.022), (-34, 0.234, 0.038), (-19, 0.206, 0.036), (-24, 0.168, 0.022)], 0.033),
        ([(-100, 0.249, 0.022), (-20, 0.236, 0.041), (2, 0.208, 0.040), (7, 0.170, 0.026)], 0.035),
        ([(-110, 0.249, 0.022), (-4, 0.237, 0.042), (24, 0.208, 0.041), (34, 0.162, 0.026)], 0.036),
        ([(-130, 0.248, 0.022), (20, 0.238, 0.040), (46, 0.206, 0.038), (60, 0.148, 0.022)], 0.035),
    ]
    crown = [
        ([(-150, 0.244, 0.018), (150, 0.249, 0.034), (100, 0.240, 0.040), (84, 0.200, 0.036)], 0.036),
        ([(160, 0.236, 0.020), (-150, 0.248, 0.034), (-104, 0.240, 0.038), (-88, 0.202, 0.034)], 0.036),
        ([(20, 0.249, 0.018), (150, 0.247, 0.034), (172, 0.226, 0.038), (178, 0.180, 0.036)], 0.036),
        ([(-160, 0.236, 0.016), (-170, 0.250, 0.030), (120, 0.252, 0.044), (90, 0.246, 0.046)], 0.026),
    ]
    for path, width in back_low:
        add_lock(bm, path, width, 6)
    top = bmesh.new()
    for path, width in back_high + sides + fringe + crown:
        add_lock(top, path, width, 0)
    finish("HairTop", top, [m["HairMat"]], pivot)

    finish("Head", bm, [m["SkinMat"], m["EarInnerMat"], m["EyeWhiteMat"], m["EyeIrisMat"], m["EyeMat"], m["GlintMat"], m["HairMat"], m["MouthMat"], m["SkinBlushMat"]], pivot)

    shout = bmesh.new()
    add_spot(shout, face, (0.001, MOUTH[2]), (0.0235, 0.014), 0, 0.006)
    add_spot(shout, face, (0.0, MOUTH[2] - 0.006), (0.011, 0.005), 1, 0.008, segments=10)
    for vert in shout.verts:
        vert.co -= Vector(MOUTH)
    finish("Mouth", shout, [m["MouthMat"], m["TongueMat"]], pivot).location = MOUTH


TORSO_LEVELS = [
    (0.826, 0.172, 0.108, 0.108),
    (0.842, 0.187, 0.119, 0.117),
    (0.870, 0.192, 0.124, 0.120),
    (0.910, 0.189, 0.123, 0.117),
    (0.970, 0.185, 0.120, 0.113),
    (1.040, 0.187, 0.121, 0.115),
    (1.110, 0.196, 0.125, 0.121),
    (1.170, 0.207, 0.126, 0.125),
    (1.220, 0.214, 0.122, 0.124),
    (1.262, 0.214, 0.112, 0.116),
    (1.294, 0.194, 0.098, 0.104),
    (1.318, 0.146, 0.084, 0.092),
    (1.336, 0.086, 0.066, 0.076),
]


def torso_relief(z):
    slack = math.exp(-(((z - 0.875) / 0.045) ** 2)) * 0.022
    return lambda angle: slack * math.sin(angle * 8.0 + z * 40.0) * abs(math.sin(angle))


def build_torso(body, m):
    bm = bmesh.new()
    zipper = 0.022
    columns = [-zipper, zipper] + [zipper + (2.0 * math.pi - 2.0 * zipper) * i / 31 for i in range(1, 31)]
    add_loft(
        bm,
        [body_ring(z, w, f, b, 0.82, columns, relief=torso_relief(z)) for z, w, f, b in TORSO_LEVELS],
        0,
        column_mats={0: 1},
    )
    shell = surface_of(bm)

    ribs = even_angles(56)
    add_loft(
        bm,
        [
            body_ring(z, w, f, f, 0.82, ribs, relief=lambda angle: 0.014 * math.cos(angle * 28.0))
            for z, w, f in ((0.770, 0.170, 0.104), (0.778, 0.180, 0.112), (0.820, 0.180, 0.112), (0.832, 0.170, 0.106))
        ],
        0,
    )
    add_loft(
        bm,
        [body_ring(z, w, d, d, 0.84, even_angles(20)) for z, w, d in ((0.742, 0.110, 0.074), (0.756, 0.148, 0.098), (0.80, 0.158, 0.103))],
        6,
    )

    collar = []
    for i in range(25):
        turn = math.radians(-164.0 + 328.0 * i / 24)
        behind = (1.0 + math.cos(turn)) / 2.0
        center = Vector((math.sin(turn) * 0.092, math.cos(turn) * 0.084 + 0.004, 1.302 + 0.018 * behind - 0.012 * (1.0 - behind)))
        out = Vector((math.sin(turn), math.cos(turn), 0.0))
        thick, tall = 0.017 + 0.016 * behind, 0.030 + 0.022 * behind
        lean = out * 0.55 * behind + Vector((0.0, 0.0, 1.0))
        collar.append(
            [center + out * math.cos(a) * thick + lean * math.sin(a) * tall for a in even_angles(10)]
        )
    add_loft(bm, collar, 0)
    add_loft(
        bm,
        [
            body_ring(z, w, f, b, 0.92, even_angles(18), (0.0, y))
            for z, w, f, b, y in (
                (1.158, 0.030, 0.012, 0.016, 0.128),
                (1.172, 0.068, 0.022, 0.030, 0.128),
                (1.205, 0.102, 0.034, 0.041, 0.126),
                (1.250, 0.120, 0.042, 0.043, 0.118),
                (1.292, 0.118, 0.046, 0.040, 0.102),
                (1.328, 0.096, 0.040, 0.032, 0.084),
                (1.346, 0.060, 0.022, 0.018, 0.074),
            )
        ],
        0,
    )
    add_loft(bm, [body_ring(z, w, d, d, 1.0, even_angles(16), (0.0, 0.006)) for z, w, d in ((1.30, 0.082, 0.076), (1.331, 0.080, 0.074))], 2)
    add_loft(bm, [body_ring(z, r, r, r, 1.0, even_angles(18), (0.0, 0.010)) for z, r in ((1.31, 0.070), (1.342, 0.066), (1.352, 0.061), (1.350, 0.054))], 3)

    puller, _ = on_surface(shell, 0.0, 1.262, FRONT)
    kit.bm_add_beveled_box(bm, puller + Vector((0.0, -0.004, 0.0)), (0.013, 0.010, 0.016), 0.003, 1, 5)
    kit.bm_add_beveled_box(bm, puller + Vector((0.0, -0.008, -0.020)), (0.008, 0.004, 0.026), 0.0015, 1, 5)

    for side, length in ((-1.0, 0.128), (1.0, 0.108)):
        eyelet = Vector((side * 0.040, -0.098, 1.292))
        fall = [eyelet]
        for drop, sway in ((0.03, 0.004), (0.07, 0.006), (length, 0.003)):
            point, _ = on_surface(shell, side * (0.040 + sway), 1.292 - drop, FRONT)
            fall.append(point + Vector((0.0, -0.006, 0.0)))
        add_tube(bm, fall, [0.0042] * 4, 6, 4)
        tip = fall[-1]
        add_tube(bm, [tip + Vector((0.0, 0.0, 0.004)), tip - Vector((0.0, 0.0, 0.020))], [0.0058, 0.0052], 6, 5)

        opening = [(side * 0.146, 0.868), (side * 0.112, 0.990)]
        add_stroke(bm, shell, opening, 0.0072, FRONT, 1, lift=0.005)
        stitch = [(side * 0.100, 0.990), (side * 0.040, 0.990), (side * 0.034, 0.982), (side * 0.034, 0.850)]
        add_stroke(bm, shell, stitch, 0.0028, FRONT, 1, lift=0.002)

    add_stroke(bm, shell, [(0.086, 1.196), (0.102, 1.183), (0.086, 1.170)], 0.0038, FRONT, 3)
    add_stroke(bm, shell, [(0.110, 1.168), (0.130, 1.168)], 0.0038, FRONT, 3)

    print_mark(bm, shell)
    finish(
        "Torso",
        bm,
        [m["HoodieMat"], m["ZipperMat"], m["HoodInnerMat"], m["TeeMat"], m["CordMat"], m["AgletMat"], m["PantsMat"]],
        body,
    )


def print_mark(bm, shell):
    low, high, half = 0.955, 1.095, 0.0125
    letter_t = [[(0.108, high), (0.012, high)], [(0.060, high), (0.060, low)]]
    three = [(-0.018, high), (-0.092, high), (-0.052, 1.040)]
    three += [
        (-0.060 + 0.036 * math.sin(a), 0.998 + 0.042 * math.cos(a))
        for a in (math.radians(-d) for d in (0, 35, 70, 105, 140, 180, 220, 245))
    ]
    for stroke in (*letter_t, three):
        add_stroke(bm, shell, stroke, half, BACK, 3, lift=0.003)


def build_arm(body, m, name, side):
    pivot = kit.make_empty(f"{name}ArmPivot", mirrored(SHOULDER, side), body)
    elbow = mirrored(ELBOW, side)
    angles = even_angles(16)

    def folds(z, angle):
        near = math.exp(-(((z + 0.215) / 0.035) ** 2))
        return 0.05 * near * math.sin(z * 190.0 + math.cos(angle) * 1.6)

    upper = bmesh.new()
    levels = [(0.0, 0.057), (-0.04, 0.0595), (-0.09, 0.0575), (-0.14, 0.0535), (-0.18, 0.052), (-0.2, 0.052), (-0.22, 0.051), (-0.238, 0.049), (-0.255, 0.048)]
    add_loft(upper, limb_rings(levels, angles, elbow, 0.036, 0.048, folds), 0)
    for vert in upper.verts:
        vert.co.x -= side * SHOULDER_SLOPE * max(0.0, vert.co.z + 0.02)
    finish(f"{name}UpperArm", upper, [m["HoodieMat"]], pivot)

    joint = kit.make_empty(f"{name}ElbowPivot", elbow, pivot)
    wrist = (side * 0.0046, -0.034, -0.205)

    def bunches(z, angle):
        near = math.exp(-(((z + 0.14) / 0.032) ** 2))
        return 0.055 * near * math.sin(z * 210.0 + math.sin(angle) * 1.4)

    lower = bmesh.new()
    levels = [(0.0, 0.0498), (-0.03, 0.0485), (-0.07, 0.047), (-0.1, 0.047), (-0.118, 0.0475), (-0.134, 0.0475), (-0.15, 0.047), (-0.166, 0.044), (-0.174, 0.037)]
    add_loft(lower, limb_rings(levels, angles, wrist, 0.049, 0.0, bunches), 0)
    ribs = even_angles(28)
    cuff = limb_rings([(-0.170, 0.035), (-0.178, 0.0375), (-0.208, 0.0365), (-0.216, 0.033)], ribs, wrist, relief=lambda z, angle: 0.035 * math.cos(angle * 14.0))
    add_loft(lower, cuff, 0)
    build_hand(lower, side)
    finish(f"{name}Forearm", lower, [m["HoodieMat"], m["SkinMat"]], joint)
    kit.make_empty(f"{name}HandAttach", mirrored(HAND_ATTACH, side), joint)


def build_hand(bm, side):
    palm = [
        (-0.200, 0.0, 0.017, 0.021, -0.034),
        (-0.222, 0.0, 0.0165, 0.022, -0.0355),
        (-0.238, 0.001, 0.0175, 0.028, -0.037),
        (-0.256, 0.001, 0.0165, 0.0305, -0.038),
        (-0.272, 0.0, 0.0135, 0.0295, -0.038),
        (-0.279, -0.001, 0.008, 0.026, -0.038),
    ]
    add_loft(
        bm,
        [body_ring(z, thick, wide, wide, 0.85, even_angles(12), (side * (0.004 + shift), y)) for z, shift, thick, wide, y in palm],
        1,
    )
    for i, (length, curl) in enumerate(((0.048, 0.010), (0.053, 0.013), (0.050, 0.016), (0.041, 0.018))):
        y = -0.0595 + i * 0.0148
        base = Vector((side * 0.003, y, -0.268))
        spread = (1.5 - i) * -0.002
        joints = [
            base,
            base + Vector((-side * curl * 0.15, spread * 0.5, -length * 0.45)),
            base + Vector((-side * curl * 0.6, spread, -length * 0.8)),
            base + Vector((-side * curl * 1.1, spread, -length)),
        ]
        add_tube(bm, joints, [0.0082, 0.0080, 0.0072, 0.0042], 7, 1)
    thumb = [
        Vector((side * 0.002, -0.050, -0.226)),
        Vector((-side * 0.006, -0.068, -0.243)),
        Vector((-side * 0.011, -0.075, -0.260)),
        Vector((-side * 0.012, -0.076, -0.274)),
    ]
    add_tube(bm, thumb, [0.0105, 0.0098, 0.0086, 0.0045], 7, 1)


def build_leg(body, m, name, side):
    pivot = kit.make_empty(f"{name}LegPivot", mirrored(HIP, side), body)
    outer = math.pi / 2 * side
    half_stripe = 0.13
    angles = [outer - half_stripe, outer + half_stripe]
    angles += [outer + half_stripe + (2.0 * math.pi - 2.0 * half_stripe) * i / 17 for i in range(1, 17)]
    stripe = {0: 1}

    def knee_folds(z, angle):
        near = math.exp(-(((z + 0.34) / 0.045) ** 2))
        return 0.035 * near * math.sin(z * 150.0 + math.cos(angle) * 1.5)

    thigh = bmesh.new()
    levels = [(0.0, 0.075), (-0.05, 0.076), (-0.12, 0.075), (-0.2, 0.070), (-0.27, 0.065), (-0.305, 0.063), (-0.33, 0.062), (-0.355, 0.060), (-0.385, 0.058)]
    add_loft(thigh, limb_rings(levels, angles, KNEE, 0.062, 0.059, knee_folds), 0, column_mats=stripe)
    finish(f"{name}Thigh", thigh, [m["PantsMat"], m["TeeMat"]], pivot)

    knee = kit.make_empty(f"{name}KneePivot", KNEE, pivot)
    heel = (0.0, 0.010, -0.33)

    def ankle_folds(z, angle):
        near = math.exp(-(((z + 0.25) / 0.04) ** 2))
        return 0.05 * near * math.sin(z * 170.0 + math.sin(angle) * 1.8)

    shin = bmesh.new()
    levels = [(0.0, 0.0598), (-0.04, 0.0592), (-0.1, 0.0575), (-0.16, 0.055), (-0.2, 0.054), (-0.22, 0.054), (-0.24, 0.0545), (-0.26, 0.055), (-0.28, 0.054), (-0.296, 0.049), (-0.302, 0.042)]
    add_loft(shin, limb_rings(levels, angles, heel, 0.059, 0.0, ankle_folds), 0, column_mats=stripe)
    ribs = even_angles(28)
    add_loft(shin, limb_rings([(-0.298, 0.039), (-0.304, 0.0425), (-0.330, 0.0415), (-0.336, 0.037)], ribs, heel, relief=lambda z, angle: 0.03 * math.cos(angle * 14.0)), 2)
    add_loft(shin, limb_rings([(-0.325, 0.032), (-0.350, 0.030)], even_angles(14), heel), 3)
    finish(f"{name}Shin", shin, [m["PantsMat"], m["TeeMat"], m["CuffMat"], m["SockMat"]], knee)

    ankle = kit.make_empty(f"{name}AnklePivot", ANKLE, knee)
    build_shoe(ankle, m, name, side)


SHOE_LEVELS = [
    (0.079, 0.018, -0.370),
    (0.074, 0.030, -0.349),
    (0.057, 0.037, -0.339),
    (0.030, 0.039, -0.340),
    (0.002, 0.039, -0.344),
    (-0.026, 0.0395, -0.351),
    (-0.054, 0.0415, -0.361),
    (-0.082, 0.044, -0.371),
    (-0.110, 0.0445, -0.378),
    (-0.132, 0.040, -0.382),
    (-0.147, 0.031, -0.387),
    (-0.155, 0.016, -0.394),
]
SHOE_FLOOR = -0.410


def toe_in(y, side):
    return -side * 0.010 * max(0.0, -y / 0.17) ** 2


def shoe_arch(level, side, grow=0.0):
    y, half_width, top = level
    half_width = min(half_width, sole_half_width(y) - 0.003)
    arch = []
    for i in range(13):
        angle = math.pi * i / 12
        x = rounded(math.cos(angle), 0.72) * (half_width + grow)
        z = SHOE_FLOOR + rounded(math.sin(angle), 0.85) * (top - SHOE_FLOOR + grow)
        arch.append(Vector((x + toe_in(y, side), y, z)))
    return arch


def sole_half_width(y):
    along = min(1.0, abs(y + 0.040) / 0.126) ** (1.0 / 0.86)
    return (0.0425 + 0.0085 * math.exp(-(((y + 0.095) / 0.06) ** 2))) * (1.0 - along * along) ** 0.4


def footprint(z, grow, side, spring):
    ring = []
    for angle in even_angles(28):
        along, across = math.cos(angle), math.sin(angle)
        y = -0.040 - rounded(along, 0.86) * 0.126
        x = math.copysign(sole_half_width(y), across) if abs(across) > 1e-6 else 0.0
        lift = spring * max(0.0, (-y - 0.105) / 0.061) ** 2 + spring * 0.4 * max(0.0, (y - 0.055) / 0.031) ** 2
        ring.append(Vector((x + toe_in(y, side) + across * grow, y - along * grow, z + lift)))
    return ring


def build_shoe(ankle, m, name, side):
    bm = bmesh.new()
    levels = [spline(SHOE_LEVELS, i / 16) for i in range(17)]
    add_loft(bm, [shoe_arch(level, side) for level in levels], 0, band_mats={0: 1, 1: 1, 13: 1, 14: 1, 15: 1})

    add_loft(
        bm,
        [
            footprint(z, grow, side, spring)
            for z, grow, spring in ((-0.435, -0.007, 0.011), (-0.4335, -0.002, 0.011), (-0.428, -0.0015, 0.010), (-0.4275, 0.001, 0.010), (-0.417, 0.003, 0.007), (-0.402, 0.002, 0.004), (-0.396, -0.002, 0.003), (-0.394, -0.010, 0.003))
        ],
        2,
        band_mats={0: 3, 1: 3, 2: 3},
    )

    rim = []
    for angle in even_angles(16):
        rim.append(Vector((math.sin(angle) * 0.0375, 0.018 + math.cos(angle) * 0.044, -0.342 + 0.006 * math.cos(angle))))
    rim_rings = []
    for i, point in enumerate(rim):
        out = Vector((point.x, point.y - 0.018, 0.0)).normalized()
        rim_rings.append([point + out * math.cos(a) * 0.0085 + Vector((0.0, 0.0, math.sin(a) * 0.0095)) for a in even_angles(7)])
    loops = [[bm.verts.new(p) for p in ring] for ring in rim_rings]
    for a, b in zip(loops, loops[1:] + loops[:1]):
        for i in range(7):
            bm.faces.new((a[i], a[(i + 1) % 7], b[(i + 1) % 7], b[i])).material_index = 1

    tongue = [Vector((0.0, -0.058, -0.359)), Vector((0.0, -0.038, -0.346)), Vector((0.0, -0.026, -0.328)), Vector((0.0, -0.022, -0.318))]
    add_tube(bm, tongue, [0.020, 0.0215, 0.021, 0.017], 8, 1, 0.24, [Vector((0.0, -0.6, 0.8))] * 4)

    for t in (0.44, 0.505, 0.57, 0.635):
        arch = shoe_arch(spline(SHOE_LEVELS, t), side, 0.0022)
        add_tube(bm, arch[4:9], [0.0036] * 5, 6, 2)
    bow = Vector((0.0, -0.041, -0.3515))
    for turn in (-1.0, 1.0):
        loop = [bow, bow + Vector((turn * 0.014, -0.004, 0.007)), bow + Vector((turn * 0.027, -0.008, 0.002)), bow + Vector((turn * 0.031, -0.012, -0.007))]
        add_tube(bm, loop, [0.0028, 0.0040, 0.0040, 0.0022], 6, 2)

    for wall in (-1.0, 1.0):
        for start in (0.42, 0.50):
            slash = []
            for i in range(5):
                level = spline(SHOE_LEVELS, start + 0.075 - 0.15 * i / 4)
                arch = shoe_arch(level, side, 0.0012)
                slash.append(Vector(spline(arch if wall > 0 else arch[::-1], 0.08 + 0.26 * i / 4)))
            add_tube(bm, slash, [0.0052] * 5, 6, 4, 0.35, [Vector((wall, 0.0, 0.35))] * 5)

    for vert in bm.verts:
        vert.co -= Vector(ANKLE)
    finish(f"{name}Foot", bm, [m["ShoeUpperMat"], m["ShoeAccentMat"], m["SoleMat"], m["OutsoleMat"], m["SoleHoodieMat"]], ankle)


def make_materials():
    looks = {
        "HoodieMat": ("#4F6EF7", 0.62),
        "HoodInnerMat": ("#1D2336", 0.74),
        "TeeMat": ("#F4F1EA", 0.66),
        "ZipperMat": ("#232836", 0.5),
        "CordMat": ("#F7F4EC", 0.55),
        "AgletMat": ("#CFD7E2", 0.3),
        "SkinMat": ("#F0C3A0", 0.55),
        "EarInnerMat": ("#E5A083", 0.6),
        "HairMat": ("#33241C", 0.5),
        "EyeWhiteMat": ("#FBFAF6", 0.3),
        "EyeIrisMat": ("#6B4128", 0.25),
        "EyeMat": ("#17131A", 0.2),
        "SkinBlushMat": ("#EEB396", 0.6),
        "MouthMat": ("#7E3732", 0.5),
        "TongueMat": ("#D9796F", 0.5),
        "PantsMat": ("#262B36", 0.72),
        "CuffMat": ("#1B1F28", 0.74),
        "SockMat": ("#F4F1EA", 0.66),
        "ShoeUpperMat": ("#2A3040", 0.5),
        "ShoeAccentMat": ("#48526A", 0.5),
        "SoleMat": ("#F6F3EC", 0.42),
        "OutsoleMat": ("#3A4254", 0.7),
        "SoleHoodieMat": ("#4F6EF7", 0.55),
    }
    materials = {name: kit.make_material(name, color, roughness=roughness, metallic=0.0, coat_weight=0.0) for name, (color, roughness) in looks.items()}
    materials["GlintMat"] = kit.make_material("GlintMat", "#FFFFFF", roughness=0.1, emission_hex="#FFFFFF", emission_strength=0.65)
    return materials


def main():
    kit.clear_scene()
    materials = make_materials()
    body = kit.make_empty("BodyPivot")
    build_torso(body, materials)
    build_head(body, materials)
    for name, side in SIDES:
        build_arm(body, materials, name, side)
        build_leg(body, materials, name, side)
    triangles = sum(len(p.vertices) - 2 for o in bpy.data.objects if o.type == "MESH" for p in o.data.polygons)
    path = os.path.join(kit.OUTPUT_DIR, "player.glb")
    bpy.ops.export_scene.gltf(
        filepath=path,
        export_format="GLB",
        export_yup=True,
        export_apply=True,
        export_normals=True,
        export_materials="EXPORT",
    )
    print(f"{path}: {triangles} triangles, {os.path.getsize(path)} bytes")


if __name__ == "__main__":
    main()
