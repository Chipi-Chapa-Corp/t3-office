import itertools
import json
import struct
import subprocess
import sys
from math import cos, pi, sin, tau
from pathlib import Path
from random import Random
from tempfile import TemporaryDirectory

import bmesh
import bpy
import numpy as np
from mathutils import Vector

bpy.ops.wm.read_factory_settings(use_empty=True)
output = Path(__file__).resolve().parents[1] / "packages/web/public/models/vakhter_booth.glb"
rng = Random(87)
jitter = rng.uniform
parts = {}


def finish(name, color="ffffff", metal=0, glow=0, alpha=1):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    shader = mat.node_tree.nodes["Principled BSDF"].inputs
    rgba = [(c / 255) ** 2.2 for c in bytes.fromhex(color)] + [1]
    shader["Base Color"].default_value = rgba
    shader["Roughness"].default_value = 0.29 if metal or glow or alpha < 1 else 0.76
    shader["Metallic"].default_value = metal
    if glow:
        shader["Emission Color"].default_value = rgba
        shader["Emission Strength"].default_value = glow
    if alpha < 1:
        mat.surface_render_method = "BLENDED"
        shader["Alpha"].default_value = alpha
    parts[mat] = ([], [], [], [])
    return mat


paint = finish("Botanicals")
stone = finish("Fieldstone")
wood = finish("SplitCedar")
planed = finish("HoneyOak")
moss = finish("Bryophytes")
foliage = finish("WoodlandLeaves")
conks = finish("Polypores")
brass = (finish("AntiqueBrass", metal=0.72), "ffc16b")
iron = finish("ForgedIron", "72504a", metal=0.62)
glass = finish("SeaGlass", "91e2d6", alpha=0.23)
light = finish("LanternGlow", "ffb437", glow=3)
mint = finish("FireflyGlow", "91ffad", glow=2)
dark, bark, cedar, oak = (wood, "633938"), (wood, "aa6241"), (wood, "d0804d"), (planed, "ffb65c")
vellum, hide = "ffde9e", "922337"
uv_rng = Random(173)


def loft(color, rings, tones=(), loop=False, uv=None, shade=()):
    mat, tint = color if isinstance(color, tuple) else (paint, color) if isinstance(color, str) else (color, None)
    vertices, faces, colors, coords = parts[mat]
    u, v = (0, 0) if mat == conks else (uv_rng.random(), uv_rng.random())
    n = len(rings[0])
    start = len(vertices)
    for row, ring in enumerate(rings):
        vertices.extend((x, -z, y) for x, z, y in ring)
        if tint:
            tone = tones[row] if tones else 1
            for i in range(n):
                intensity = tone * (shade[i] if shade else 1)
                colors.append([min(1, c * intensity / 255) for c in bytes.fromhex(tint)] + [1])
        if mat not in (light, mint):
            for i, p in enumerate(ring):
                s, t = uv(row, i, p) if uv else (i / n, row / (len(rings) - 1))
                coords.append((u + s, v + t))
        if row:
            base = start + (row - 1) * n
            for i in range(n):
                a, b = base + i, base + (i + 1) % n
                faces.append((a, b, b + n, a + n))
    if loop:
        end = len(vertices) - n
        for i in range(n):
            j = (i + 1) % n
            faces.append((end + i, end + j, start + j, start + i))
    else:
        faces.extend([tuple(range(start, start + n)), tuple(range(len(vertices) - n, len(vertices)))])


def angles(n):
    return [tau * i / n for i in range(n)]


def lathe(color, x, z, profile, n=10):
    loft(color, [[(x + r * cos(a), z + r * sin(a), y) for a in angles(n)] for y, r in profile])


def sweep(color, path, n=7, loop=False):
    points = [Vector(p[:3]) for p in path]
    rings = []
    for i, (p, (_, _, _, radius)) in enumerate(zip(points, path)):
        axis = (
            points[(i + 1) % len(points)] - points[i - 1]
            if loop
            else points[min(i + 1, len(points) - 1)] - points[max(i - 1, 0)]
        ).normalized()
        if loop:
            u = (points[1] - points[0]).cross(points[-1] - points[0]).normalized()
        elif not i:
            u = axis.orthogonal().normalized()
        v = axis.cross(u).normalized()
        u = v.cross(axis)
        rings.append([p + radius * (cos(a) * u + sin(a) * v) for a in angles(n)])
    distances = [0]
    for a, b in itertools.pairwise(points):
        distances.append(distances[-1] + (b - a).length)
    loft(color, rings, loop=loop, uv=lambda j, i, p: (i / n, distances[j] * 1.8))


def oval(a):
    return sin(a) * (1 + 0.41 * cos(a) ** 2), cos(a) * (1 + 0.41 * sin(a) ** 2)


def wall(a, offset, y):
    x, z = oval(a)
    return (1 + offset) * x, (0.72 + offset) * z, y


def course(color, profile):
    loft(
        color,
        [[wall(a + pi, d, y) for a in angles(40)] for y, d in profile],
        loop=True,
        uv=lambda j, i, p: (j / len(profile), i * 0.22),
    )


course((stone, "62564a"), [(0, -0.115), (0, 0.023), (0.06, 0.031), (0.86, 0.025), (0.89, -0.115)])
stones = ["bbb2a1", "a79f95", "c5b299", "929292", "b9b4a9", "998f80", "b7a593"]


def joint(row, a):
    return row * 0.213 + (0.017 * sin(a * 7 + row) + 0.009 * cos(a * 13 - row) if 0 < row < 4 else 0)


for row, count in enumerate([17, 20, 16, 19]):
    cuts = [(i + 0.48 * (row % 2) + jitter(-0.2, 0.2)) * tau / count for i in range(count)]
    for left, right in zip(cuts, cuts[1:] + [cuts[0] + tau]):
        depth = jitter(0.069, 0.096)
        tilt = jitter(-0.011, 0.011)
        profile = [
            (0, 0),
            (0, depth - 0.025),
            (0.075, depth),
            (jitter(0.27, 0.72), depth + 0.006),
            (0.935, depth),
            (1, depth - 0.018),
            (1, 0),
        ]
        chips = [jitter(0.009, 0.039) for _ in profile]
        rings = []
        for h in [0, 0.14, 0.86, 1]:
            ring = []
            for i, (t, d) in enumerate(profile):
                edge = 0.006 + (chips[i] * 0.62 if h in (0, 1) else jitter(0, 0.005))
                a = left + edge + (right - left - 2 * edge) * t
                y = joint(row, a) * (1 - h) + joint(row + 1, a) * h
                y += (0.5 - h) * (0.009 if row or h else 0) + (tilt + jitter(-0.01, 0.01) if 0 < h < 1 else 0)
                ring.append(wall(a, d - (chips[i] if h in (0, 1) else jitter(-0.007, 0.007)), y))
            rings.append(ring)
        loft(
            (stone, rng.choice(stones)),
            rings,
            [0.53, 0.92, 1.09, 0.77],
            uv=lambda j, i, p, face=profile, width=right - left: (face[i][0] * width * 2.1, p[2] * 2.1),
            shade=[0.46, 0.78, 1, 1, 0.98, 0.79, 0.47],
        )

course(bark, [(0.85, -0.117), (0.85, 0.055), (0.88, 0.095), (0.94, 0.093), (0.975, 0.051), (0.975, -0.117)])
course(oak, [(0.969, -0.122), (0.969, 0.06), (0.99, 0.112), (1.019, 0.114), (1.034, 0.092), (1.034, -0.122)])


def counter(color, profile):
    loft(
        color,
        [
            [(x, 0.684 + d * (1 - 0.18 * x * x - 0.48 * x**12) - 0.11 * x * x, y) for d, y in profile]
            for x in [i * 0.061 for i in range(-16, 17)]
        ],
        uv=lambda j, i, p: ((p[1] + p[2] * 0.86) * 1.6, p[0] * 1.25),
    )


counter(
    oak,
    [
        (-0.24, 0.963),
        (0.23, 0.963),
        (0.26, 0.985),
        (0.26, 1.03),
        (0.24, 1.05),
        (0.23, 1.05),
        (-0.24, 1.05),
        (-0.26, 1.025),
    ],
)
counter(bark, [(0.252, 0.994), (0.264, 0.998), (0.264, 1.009), (0.252, 1.013)])


def canopy(a, r):
    x, z = oval(a)
    wave = 0.046 * sin(5 * a + 0.6) + 0.022 * sin(8 * a)
    return (1.195 * x * r, 0.962 * z * r, 2.286 - 0.63 * r**1.87 + r**3 * (0.302 * z**4 + wave))


def roof_point(a, r, lift):
    x, z, y = canopy(a, r)
    return x, z, y + lift


course_angles = [a + pi for a in angles(48)]
loft(
    (wood, "492a24"),
    [
        [roof_point(a, r, h) for a in course_angles]
        for r, h in [
            (0.12, -0.115),
            (0.48, -0.115),
            (0.76, -0.105),
            (0.95, -0.09),
            (0.985, -0.045),
            (0.998, 0.008),
            (0.93, 0.023),
            (0.82, 0.016),
            (0.71, 0.012),
            (0.57, 0.012),
            (0.4, 0.012),
            (0.24, 0.012),
            (0.12, 0.012),
        ]
    ],
)
sweep(bark, [(*roof_point(a, 0.959, -0.059), 0.047) for a in course_angles], 8, True)

for s in [-1, 1]:
    for f in [-1, 1]:
        path = [
            (0.845, 0.581, 1.037, 0.117),
            (0.89, 0.5, 1.28, 0.092),
            (0.85, 0.54, 1.49, 0.12),
            (0.72, 0.63, 1.69, 0.122),
            (0.52, 0.72, 1.828, 0.099),
            (0.29, 0.77, 1.883, 0.082),
            (0, 0.78, 1.923, 0.077),
        ]
        sweep(bark, [(s * x, f * z, y, r) for x, z, y, r in path], 9)
        for j, vein in enumerate((cedar, dark)):
            root = []
            phase = jitter(-0.4, 0.4) + j * 2.1
            for i, (x, z, y, r) in enumerate(path):
                a = phase + (i + 4) * 0.79
                root.append((s * (x + 0.93 * r * sin(a)), f * (z + 0.94 * r * cos(a)), y, r * 0.33))
            sweep(vein, root, 5)
        for branch, drift in enumerate([jitter(-0.66, -0.48), jitter(0.47, 0.68), jitter(-0.34, -0.16)]):
            path = []
            phase = jitter(0, tau)
            for i in range(14):
                t = i / 13
                y = 0.966 - 0.951 * t
                angle = 0.822 + drift * t**1.36 + 0.061 * sin(t * 12 + phase) * t
                radius = (0.082 if branch < 2 else 0.046) * (1 - 0.91 * t) + 0.006 * sin(t * 14) ** 2
                depth = 0.091 + radius * 0.38 + 0.004 * sin(18 * t + phase) - 0.048 * (1 - t) ** 9
                x, z, _ = wall(angle, depth, y)
                path.append((x * s, z * f, y, radius))
            path.append((x * s, z * f, 0, 0.004))
            sweep((wood, ["975739", "814632", "bf7443"][branch]), path, 6)
        sweep(
            bark,
            [
                (s * x, f * z, y, r)
                for x, z, y, r in [
                    (0.87, 0.5, 1.3, 0.09),
                    (0.96, 0.38, 1.5, 0.075),
                    (1, 0.19, 1.64, 0.063),
                    (1, 0, 1.68, 0.06),
                ]
            ],
        )

greens = ["78834c", "919955", "607041", "a7a95e", "52643b"]


def blade(origin, tip, width, facing, *, heart=False, sprout=False):
    base = Vector(origin)
    axis = Vector(tip) - base
    normal = Vector(facing).normalized()
    side = axis.cross(normal).normalized() * width
    normal = side.cross(axis).normalized()
    curl = jitter(0.24, 0.74)
    leaf = bytes.fromhex(rng.choice(["85ad4a", "aac453", "689b46", "b6c957", "62954b"]))
    twist = botany.uniform(-0.54, 0.54)
    vertices, faces, colors, coords = parts[foliage]
    profile = (
        [(0, 0), (0.042, 0.31), (0.09, 0.59), (0.15, 0.79), (0.22, 0.93), (0.3, 1),
         (0.4, 0.94), (0.5, 0.78), (0.58, 0.73), (0.71, 0.49), (0.86, 0.21), (1, 0)]
        if heart else [(0, 0), (0.19, 0.79), (0.44, 1), (0.73, 0.79), (0.91, 0.43), (1, 0)]
    )
    steps = 2 if heart else 1
    if sprout:
        profile = [(0, 0), (0.26, 0.92), (0.54, 1), (0.8, 0.62), (1, 0)]
    for row, (t, w) in enumerate(profile):
        start = len(vertices)
        for i in range(-steps, steps + 1) if w else [0]:
            k = i / steps
            lobe = abs(k) * w * max(0, 1 - t * 2) * 0.45 if heart else 0
            relief = curl * sin(pi * t) + w * (twist * k * (2 * t - 1) - 0.29 * abs(k) + 0.16 * k**4)
            x, z, y = base + axis * (t - lobe) + side * k * w + normal * width * relief
            vertices.append((x, -z, y))
            coords.append((0.5 + 0.48 * k * w, 0.96 - 0.92 * t))
            tone = 0.72 + 0.34 * t + 0.08 * abs(k)
            colors.append([min(1, c * tone / 255) for c in leaf] + [1])
        if row:
            for j in range(2 * steps):
                a, b = previous + j, start + j
                if row == 1:
                    faces.append((previous, b, b + 1))
                elif not w:
                    faces.append((a, start, a + 1))
                else:
                    faces.append((a, b, b + 1, a + 1))
        previous = start


botany = Random(541)


def carpet(previous, rings):
    bias = jitter(-0.36, 0.36)
    span = jitter(0.32, 0.87)
    extent = jitter(0.27, 0.74)
    patch = []
    for j in range(7):
        t = 0.24 + j * extent / 6
        k = min(int(t * 2), 1)
        w = span * (1 - 0.74 * (j / 6) ** 2) * jitter(0.83, 1.16)
        section = []
        for i in range(5):
            offset = w * ((i * 0.5 - 1) * (1 + bias * (i - 2) * 0.5) + jitter(-0.08, 0.08))
            if previous is None:
                offset = 0.5 + offset * 0.48
            tile = previous if offset < 0 else rings
            u = max(0, min(1, 1 + offset if offset < 0 else offset))
            m = min(int(u * 2), 1) + 1
            a, b = [Vector(r[m]).lerp(Vector(r[m + 1]), u * 2 - m + 1) for r in tile[k : k + 2]]
            p = a.lerp(b, t * 2 - k)
            if i in (1, 2, 3) and j in range(1, 6):
                p.z += jitter(0.009, 0.019) * sin(pi * i / 4) * sin(pi * j / 6)**0.5
            else:
                p.z -= 0.009
            section.append(p)
        patch.append(section)
    for section in patch:
        section.append(section[2] - Vector((0, 0, 0.036)))
    loft(
        (moss, rng.choice(greens)),
        patch,
        [0.42, 0.84, 0.96, 1.08, 1, 0.76, 0.45],
        shade=[0.45, 0.95, 1.1, 0.94, 0.46, 0.4],
    )
    for j in (3, 5):
        p = patch[j][rng.randrange(1, 4)]
        blade(
            p - Vector((0, 0, 0.003)),
            p + Vector((jitter(-0.038, 0.038), jitter(-0.042, 0.042), jitter(0.019, 0.043))),
            0.012,
            (0, 0, 1),
            sprout=True,
        )


shades = ["ac4628", "dc6b32", "c55630", "a3402d", "d25b31", "e67a3d", "af4328"]
for row, (outer, count) in enumerate([(1, 30), (0.797, 25), (0.584, 19), (0.377, 13)]):
    previous = None
    cuts = [(i + 0.48 * (row % 2) + jitter(-0.1, 0.1)) * tau / count for i in range(count)]
    for left, right in zip(cuts, cuts[1:] + [cuts[0] + tau]):
        reach = jitter(0.974, 1)
        skew = jitter(-0.023, 0.023)
        rings = []
        for t, cut in [(0, 0.012), (0.51, 0.012), (0.91, 0.033), (1, jitter(0.1, 0.22))]:
            ring = []
            for u, h in [(0, -0.038), (0, -0.003), (0.5, 0.008), (1, -0.003), (1, -0.038), (0.5, -0.043)]:
                a = left + (right - left) * (cut + u * (1 - 2 * cut)) + skew * (1 - t)
                r = outer * reach - (1 - t) * 0.271
                ring.append(roof_point(a, r, 0.022 + t * 0.047 + h))
            rings.append(ring)
        loft(
            (wood, rng.choice(shades)),
            rings,
            [0.5, 0.87, 1.1, 1.02],
            uv=lambda j, i, p: ([0.05, 0, 0.4, 0.8, 0.85, 0.4][i], j * 0.25),
            shade=[0.46, 1, 1.08, 1, 0.46, 0.39],
        )
        if row < 3 and any(
            abs((left + right) * 0.5 - a) < w
            for a, w in [(0.88, 0.4), (2.65, 0.39), (4.1, 0.3), (5.38, 0.37), (0.11, 0.15)]
        ):
            carpet(previous, rings)
        previous = rings
lathe((wood, "ad472b"), 0, 0, [(2.29, 0.17), (2.327, 0.21), (2.368, 0.132), (2.38, 0.05)], 16)


def ivy(s, f):
    phase = jitter(-0.5, 0.5)
    path = []
    for i in range(17):
        t = i / 16
        x = 0.886 + 0.045 * t + 0.017 * sin(phase + 8 * t)
        z = 0.738 - 0.102 * t + 0.016 * sin(4 * t)
        anchor = (1 - t)**16
        path.append((s * (x - 0.16 * anchor), f * (z - 0.09 * anchor),
                     1.719 - 0.336 * t + 0.032 * anchor, 0.008 - 0.005 * t))
    sweep((wood, "887038"), path, 5)
    for i in range(7):
        p = Vector(path[2 + 2 * i][:3])
        direction = s * (-1) ** i
        size = jitter(0.103, 0.119) * (1 - 0.052 * i)
        base = p + Vector((direction * 0.036, f * 0.056, -0.012))
        elbow = p.lerp(base, 0.52) + Vector((0, 0, 0.009))
        sweep((wood, "a5a552"), [(*p, 0.004), (*elbow, 0.003), (*base, 0.002)], 4)
        tip = base + size * Vector((direction * jitter(0.45, 0.71), f * jitter(0.14, 0.42), -0.88))
        blade(base, tip, size * jitter(0.4, 0.5), (0.25 * direction, f, 0.28), heart=True)


def polypore(s, f, x, z, y, radius):
    phase = jitter(0, tau)
    outline = []
    for a in angles(20 if y > 1 and f > 0 else 14):
        wave = sin(5 * a + phase) + 0.51 * sin(8 * a - phase)
        scale = 1 + 0.051 * wave + 0.078 * sin(3 * a + phase)
        outline.append((cos(a) * scale, sin(a) * scale, 0.047 * wave + 0.083 * cos(a + phase)))
    profile = [(0.23, -0.24), (0.71, -0.19), (0.96, -0.105), (1, -0.034),
               (0.98, 0.044), (0.83, 0.16), (0.57, 0.27), (0.23, 0.34)]
    rings = []
    for t, h in profile:
        rings.append([
            (s * (x + radius * u * t), f * (z + radius * 0.89 * v * t),
             y + radius * (h + t * (wave - 0.14 * v)))
            for u, v, wave in outline
        ])
    loft(
        (conks, rng.choice(["ffe8cf", "fffcf0", "ffd6ae"])), rings,
        uv=lambda j, i, p: (0.5 + 0.46 * cos(tau * i / len(outline)),
                            [0.04, 0.17, 0.27, 0.32, 0.38, 0.52, 0.73, 0.96][j]),
        tones=[0.78, 1, 1, 1, 1, 1, 0.91, 0.78],
    )


for s in (-1, 1):
    for f in (-1, 1):
        ivy(s, f)
        for j in range(3 if f > 0 else 1):
            start = Vector((s * (0.58 + j * 0.128), f * (0.86 - 0.018 * j), 0))
            tilt = s * ((j - 1) * 0.136 + jitter(-0.024, 0.024))
            rise = jitter(0.22, 0.26) + (0.078 if j == 1 else 0)
            frond = [
                start + Vector((tilt * t, 0.081 * f * t**1.6, rise * (1.9 * t - 1.11 * t * t)))
                for t in np.linspace(0, 1, 9)
            ]
            sweep((wood, "98ac49"), [(*start, 0.004), (*start[:2], 0.007, 0.004)]
                  + [(*p, 0.004 - 0.00031 * i) for i, p in enumerate(frond[1:], 1)], 4)
            for i, p in enumerate(frond[1:]):
                tangent = (p - frond[i]).normalized()
                lateral = tangent.cross(Vector((0, f, 0.85))).normalized()
                for sign in (-1, 1):
                    reach = jitter(0.063, 0.079) * (1 - (i / 8) ** 2)
                    tip = p + reach * (sign * lateral + tangent * 0.52) + Vector((0, f * 0.012, -0.012))
                    blade(p - tangent * 0.002 + sign * lateral * 0.001, tip,
                          min(0.017, reach * 0.31, (p - frond[i]).length * 0.43), (0, f, 0.85))
        for placement in [
            (0.888, 0.606, 1.185, 0.092),
            (0.937, 0.574, 1.259, 0.067),
            (0.853, 0.613, 1.306, 0.049),
            (0.69, 0.754, 0.416, 0.078),
            (0.73, 0.732, 0.48, 0.054),
        ]:
            polypore(s, f, *placement)

for x, z, h, r in [(-0.39, 0.718, 0.182, 0.065), (-0.26, 0.782, 0.133, 0.049), (0.648, 0.61, 0.161, 0.053)]:
    neck = 1.05 + h
    lathe(
        glass,
        x,
        z,
        [
            (1.05 + h * t, r * w)
            for t, w in [
                (0, 0.7),
                (0.045, 0.92),
                (0.21, 1),
                (0.59, 0.96),
                (0.75, 0.85),
                (0.83, 0.57),
                (0.91, 0.55),
                (0.93, 0.68),
                (1, 0.68),
                (1, 0.46),
            ]
        ],
        14,
    )
    lathe(brass, x, z, [(neck - h * 0.135, r * 0.61), (neck - h * 0.091, r * 0.62)], 12)
    lathe(glass, x, z, [(1.052, r * 0.8), (1.057, r * 0.9), (1.061, r * 0.91)], 14)
    lathe(cedar, x, z, [(neck, r * 0.46), (neck + 0.014, r * 0.53), (neck + 0.022, r * 0.47)])
    sweep(
        iron,
        [
            (x + 0.63 * r * cos(a), z + 0.22 * r * sin(a), neck - 0.11 * h + r * 0.98 * sin(a), 0.0028)
            for a in np.linspace(0, pi, 13)
        ],
        4,
    )
    for i in range(7):
        a = i * 2.4
        px, pz = x + cos(a) * r * 0.52, z + sin(a) * r * 0.5
        y = 1.05 + h * (0.153 + i * 0.089)
        radius = jitter(0.004, 0.008)
        lathe(mint, px, pz, [(y + radius * sin(b), radius * cos(b)) for b in (-1.24, -0.48, 0.48, 1.24)], 6)

for s in (-1, 1):
    for color, span, depth, h, thickness in [
        (hide, 0.208, 0.151, 1.05, 0.014),
        (vellum, 0.194, 0.14, 1.064, 0.032),
    ]:
        loft(
            color,
            [
                [
                    (0.038 + s * span * t + 0.035 * z, 0.726 + z * depth - 0.029 * s * t, h + rise + v)
                    for z, v in [(-1, 0), (1, 0), (1, thickness), (-1, thickness)]
                ]
                for t, rise in [(0, 0), (0.17, 0.019), (0.52, 0.026), (0.93, 0.013), (1, 0.012)]
            ],
            shade=[0.45, 0.52, 0.85, 1.05],
        )
    for i in range(9):
        x = 0.073 + s * (0.014 + 0.021 * i)
        y = 1.071 + 0.026 * sin(pi * (i + 1) / 11)
        z = 0.876 - 0.029 * (x - 0.073) / 0.208
        sweep("f8c677", [(x, z + 0.002, y, 0.0018), (x + s * 0.011, z + 0.0005, y, 0.0018)], 4)
loft(
    "9d2032",
    [
        [(x + k, z, y + v) for k, v in [(-0.012, 0), (0.012, 0), (0.012, 0.002), (-0.012, 0.002)]]
        for x, z, y in [
            (0.058, 0.59, 1.116),
            (0.114, 0.82, 1.123),
            (0.131, 0.864, 1.12),
            (0.14, 0.907, 1.073),
            (0.145, 0.943, 1.052),
            (0.148, 0.95, 1.026),
            (0.156, 0.954, 0.943),
        ]
    ],
    shade=[0.63, 0.65, 1.27, 1],
)

hx, hz = 0.411, 0.664
lathe(
    brass,
    hx,
    hz,
    [
        (1.05, 0.098),
        (1.057, 0.11),
        (1.072, 0.106),
        (1.08, 0.079),
        (1.088, 0.078),
        (1.102, 0.045),
        (1.129, 0.033),
        (1.138, 0.041),
        (1.148, 0.041),
        (1.16, 0.029),
        (1.217, 0.028),
    ],
    16,
)
lathe(iron, hx, hz, [(1.16, 0.03), (1.169, 0.035), (1.19, 0.033), (1.202, 0.037)])
loft(
    brass,
    [
        [
            (
                hx + r * cos(a) * 0.94 - (d * 0.94 - r * 0.34 * sin(a)) * 0.342,
                hz + (d * 0.94 - r * 0.34 * sin(a)) * 0.94 + r * cos(a) * 0.342,
                1.226 + d * 0.34 + r * 0.94 * sin(a),
            )
            for a in angles(20)
        ]
        for d, r in [
            (-0.036, 0.022),
            (0, 0.043),
            (0.074, 0.05),
            (0.131, 0.081),
            (0.161, 0.119),
            (0.173, 0.127),
            (0.184, 0.126),
            (0.185, 0.113),
            (0.154, 0.085),
            (0.1, 0.046),
            (0.054, 0.024),
            (0.02, 0.012),
        ]
    ],
    tones=[0.74, 0.94, 1, 0.97, 1, 1.18, 1.22, 1, 0.78, 0.45, 0.18, 0.06],
    uv=lambda j, i, p: (i * 0.12, j * 0.11),
)

lx, lz = -0.554, 0.809
sweep(
    iron,
    [
        (-0.836, 0.599, 1.47, 0.051),
        (-0.819, 0.674, 1.498, 0.045),
        (-0.801, 0.724, 1.573, 0.033),
        (-0.732, 0.785, 1.673, 0.025),
        (-0.626, 0.809, 1.717, 0.024),
        (lx, lz, 1.721, 0.018),
        (-0.509, 0.809, 1.702, 0.016),
        (-0.503, 0.809, 1.668, 0.012),
        (-0.53, 0.809, 1.664, 0.008),
    ],
    9,
)
sweep(
    brass,
    [
        (-0.818, 0.683, 1.502, 0.014),
        (-0.766, 0.754, 1.54, 0.013),
        (-0.694, 0.801, 1.56, 0.012),
        (-0.647, 0.81, 1.604, 0.012),
        (-0.641, 0.811, 1.649, 0.011),
        (-0.664, 0.809, 1.694, 0.011),
    ],
    6,
)
for y in (1.456, 1.534):
    sweep(brass, [(-0.837, 0.657, y, 0.018), (-0.837, 0.695, y, 0.018), (-0.837, 0.702, y, 0.01)], 8)
sweep(iron, [(lx, lz + 0.035 * cos(a), 1.683 + 0.061 * sin(a), 0.007) for a in angles(16)], 6, True)
lathe(iron, lx, lz, [(1.273, 0.069), (1.284, 0.111), (1.297, 0.114), (1.319, 0.084), (1.342, 0.088)], 16)
lathe(light, lx, lz, [(1.342, 0.074), (1.408, 0.098), (1.52, 0.071)], 8)
lathe(
    iron, lx, lz, [(1.52, 0.117), (1.538, 0.112), (1.556, 0.082), (1.583, 0.071), (1.6, 0.038), (1.63, 0.023)], 16
)
for y, r in [(1.29, 0.115), (1.33, 0.091), (1.52, 0.121), (1.588, 0.066), (1.621, 0.037)]:
    lathe(brass, lx, lz, [(y - 0.006, r - 0.004), (y, r), (y + 0.006, r - 0.004)], 16)
for a in angles(8):
    sweep(
        brass,
        [(lx + cos(a) * r, lz + sin(a) * r, y, 0.006) for r, y in [(0.082, 1.333), (0.104, 1.408), (0.078, 1.52)]],
        5,
    )

for mat, (vertices, faces, colors, coords) in parts.items():
    mesh = bpy.data.meshes.new(mat.name)
    mesh.from_pydata(vertices, [], faces)
    mesh.materials.append(mat)
    bm = bmesh.new()
    bm.from_mesh(mesh)
    bmesh.ops.recalc_face_normals(bm, faces=list(bm.faces))
    bm.to_mesh(mesh)
    bm.free()
    mesh.polygons.foreach_set("use_smooth", [True] * len(mesh.polygons))
    if coords:
        layer = mesh.uv_layers.new()
        layer.data.foreach_set("uv", [c for loop in mesh.loops for c in coords[loop.vertex_index]])
    if colors:
        attr = mesh.color_attributes.new(name="Patina", type="BYTE_COLOR", domain="POINT")
        attr.data.foreach_set("color_srgb", [c for color in colors for c in color])
        nodes = mat.node_tree.nodes
        tint = nodes.new("ShaderNodeVertexColor")
        tint.layer_name = attr.name
        mat.node_tree.links.new(tint.outputs[0], nodes["Principled BSDF"].inputs["Base Color"])
    obj = bpy.data.objects.new(mat.name, mesh)
    bpy.context.collection.objects.link(obj)

noise_rng = np.random.default_rng(92)


def surface(kind, size):
    y, x = np.mgrid[:size, :size] / size

    def noise(w, h):
        samples = noise_rng.standard_normal((h, w))
        i, j = (x * w).astype(int), (y * h).astype(int)
        u, v = x * w - i, y * h - j
        u, v = u * u * (3 - 2 * u), v * v * (3 - 2 * v)
        return sum(
            samples[(j + b) % h, (i + a) % w] * s * t
            for a, s in enumerate([1 - u, u])
            for b, t in enumerate([1 - v, v])
        )

    def color(value):
        return value[:, :, None]

    fleck = noise(size, size)
    cloud = noise(5, 5) + 0.52 * noise(13, 13) + 0.29 * noise(32, 32)
    if kind == "Fieldstone":
        grit = 0.53 * noise(64, 64) + 0.4 * fleck
        seam = np.maximum(0, 1 - abs(noise(6, 7) + 0.09 * noise(36, 36) + 0.04 * grit) * 32)
        scar = np.maximum(0, noise(15, 86) - 1.2)
        level = 0.15 * cloud + 0.19 * grit - 0.48 * seam - 0.25 * scar
        lichen = np.clip((noise(7, 7) + 0.52 * grit - 0.66) * 1.5, 0, 1)
        albedo = color(0.8 + level) * [1, 0.99, 0.97] + color(lichen) * [-0.21, -0.105, -0.36]
        height = level + 0.15 * lichen
        rough = 0.78 - level * 0.35
    elif kind in ("SplitCedar", "HoneyOak"):
        split = kind == "SplitCedar"
        warp = x + 0.046 * noise(4, 3) + 0.008 * noise(16, 6)
        knot = np.sin(tau * x) * np.exp(-9 * (np.sin(tau * x) ** 2 + np.sin(pi * (y - 0.52)) ** 2))
        phase = (warp + 0.3 * knot) * tau
        growth = (0.5 + 0.5 * np.cos(phase * 14)) ** 6
        strand = noise(size // 2, 8) + 0.4 * noise(size, 30)
        fiber = 0.12 * strand + 0.05 * fleck + 0.06 * np.sin(phase * 56) + 0.1 * noise(33, 3)
        level = (fiber - 0.28 * growth + 0.08 * cloud) * (1 if split else 0.71)
        albedo = color(0.84 + level) * [1, 0.98, 0.92] + color(level) * [0, 0.13, 0.24]
        height = level * (1 if split else 0.48)
        rough = (0.69 if split else 0.43) - 0.48 * level
    elif kind == "Bryophytes":
        height = 0.23 * cloud + 0.27 * noise(56, 56) + 0.24 * fleck
        albedo = color(0.76 + 0.61 * height) * [0.98, 1, 0.88]
        rough = 0.94 + 0.04 * height
    elif kind == "SeaGlass":
        height = 0.04 * noise(9, 3) + 0.008 * fleck
        albedo = color(0.96 + 0.022 * cloud) * [0.96, 1, 0.99]
        rough = 0.26 + 0.045 * cloud
    elif kind == "Botanicals":
        height = 0.064 * noise(5, 23) + 0.039 * fleck
        albedo = color(0.92 + height + 0.035 * cloud) * [1, 0.99, 0.96]
        rough = 0.79 - 0.42 * height
    elif kind == "WoodlandLeaves":
        distance = abs(x - 0.5)
        rib = np.exp(-(distance / (0.006 + 0.011 * (1 - y))) ** 2)
        arc = y - 0.48 * distance - 0.56 * distance**2 + 0.008 * cloud
        branch = np.exp(-75 * np.sin(pi * (6 * arc + 0.16 * np.sin(arc * tau))) ** 2)
        vein = rib + 0.62 * branch * (1 - distance)
        cells = np.exp(-22 * noise(39, 39)**2)
        level = 0.065 * cloud + 0.034 * fleck + 0.055 * cells
        albedo = color(0.82 + level) * [0.89, 1, 0.9] + color(vein) * [0.54, 0.31, 0.24]
        height = 0.29 * vein + 0.08 * np.cos(tau * 6 * arc) + level * 0.55
        rough = 0.47 + 0.06 * cloud + 0.15 * vein + 0.04 * fleck
    elif kind == "Polypores":
        t = 1 - y + 0.012 * cloud + 0.003 * fleck
        band = np.cos(44 * t + 0.6 * np.sin(17 * t)) + 0.43 * np.cos(121 * t)
        pores = np.clip(-fleck - 0.45, 0, 1)
        rim = np.clip((0.435 - t) * 14, 0, 1)
        level = 0.113 * band + 0.047 * cloud + 0.035 * fleck
        cap = [0.83, 0.43, 0.17] + color(level) * [0.81, 1.16, 0.79]
        albedo = cap * color(1 - rim) + color(rim * (1 - 0.18 * pores)) * [1, 0.91, 0.66]
        height = level * 0.7 - 0.23 * rim * pores
        rough = 0.74 + 0.04 * cloud + 0.07 * band + 0.11 * rim
    else:
        dent = noise(21, 21)
        height = 0.15 * dent + 0.045 * fleck
        tarnish = np.clip(0.66 * cloud + 0.25 * fleck - 0.3, 0, 1)
        albedo = color(0.9 + height * 0.68) * [1, 0.97, 0.88] + color(tarnish) * [-0.54, -0.22, -0.09]
        rough = 0.34 + 0.29 * tarnish + 0.1 * dent
    dx, dy = [np.roll(height, 1, k) - np.roll(height, -1, k) for k in (1, 0)]
    normal = np.stack((dx, -dy, np.ones_like(dx)), axis=-1)
    normal /= np.linalg.norm(normal, axis=-1, keepdims=True)
    packed = np.repeat(color(rough[::2, ::2]), 3, axis=2)
    if kind == "AntiqueBrass":
        packed[:, :, 2] = 1
    return albedo, 0.5 + 0.5 * normal, packed


def pack(doc, source):
    binary = bytearray()

    def append(blob):
        offset = len(binary)
        binary.extend(blob)
        binary.extend(bytes(-len(binary) % 4))
        return {"buffer": 0, "byteOffset": offset, "byteLength": len(blob)}

    views = doc["bufferViews"]
    for node in doc["nodes"]:
        node["scale"] = [1 / precision] * 3
    for accessor in doc["accessors"]:
        index = accessor["bufferView"]
        view = views[index]
        offset = view.get("byteOffset", 0)
        blob = source[offset : offset + view["byteLength"]]
        if index in position_views:
            values = np.frombuffer(blob, dtype="<f4").reshape(-1, 3)
            compact = np.rint(values * precision).astype("<i2")
            accessor.update(componentType=5122, min=compact.min(0).tolist(), max=compact.max(0).tolist())
            view.update(append(np.pad(compact, ((0, 0), (0, 1))).tobytes()), byteStride=8)
        elif index in plant_uvs:
            compact = np.rint(np.frombuffer(blob, dtype="<f4") * 65535).astype("<u2")
            accessor.update(componentType=5123, normalized=True)
            view.update(append(compact.tobytes()), byteStride=4)
        elif index in normals or index in colors:
            values = np.frombuffer(blob, dtype="<f4").reshape(-1, 3)
            if index in normals:
                compact = np.pad(np.rint(values * 127).astype("i1"), ((0, 0), (0, 1)))
                accessor.update(componentType=5120, normalized=True)
            else:
                compact = np.pad(np.rint(values * 255).astype("u1"), ((0, 0), (0, 1)), constant_values=255)
                accessor.update(componentType=5121, normalized=True, type="VEC4")
            view.update(append(compact.tobytes()), byteStride=4)
        else:
            view.update(append(blob))
    doc.setdefault("extensionsUsed", []).append("KHR_mesh_quantization")
    doc["extensionsRequired"] = ["KHR_mesh_quantization"]
    doc["images"], doc["textures"] = [], []

    def texture(pixels, quality):
        size = len(pixels)
        jpeg = subprocess.check_output(
            [
                "magick",
                "-size",
                f"{size}x{size}",
                "-depth",
                "8",
                "rgb:-",
                "-sampling-factor",
                "4:4:4",
                "-quality",
                str(quality),
                "jpeg:-",
            ],
            input=np.clip(pixels * 255, 0, 255).astype("u1").tobytes(),
        )
        index = len(doc["textures"])
        doc["textures"].append({"source": index})
        doc["images"].append({"bufferView": len(views), "mimeType": "image/jpeg"})
        views.append(append(jpeg))
        return {"index": index}

    for kind, size in [
        ("Fieldstone", 256),
        ("SplitCedar", 256),
        ("HoneyOak", 168),
        ("Bryophytes", 128),
        ("AntiqueBrass", 96),
        ("WoodlandLeaves", 160),
        ("Polypores", 128),
        ("Botanicals", 64),
        ("SeaGlass", 64),
    ]:
        maps = [texture(p, q) for p, q in zip(surface(kind, size), (83, 80, 68))]
        for material in doc["materials"]:
            if material["name"] == kind or kind == "AntiqueBrass" and material["name"] == "ForgedIron":
                material["normalTexture"] = maps[1]
                material["pbrMetallicRoughness"].update(
                    baseColorTexture=maps[0],
                    metallicRoughnessTexture=maps[2],
                    roughnessFactor=1,
                    metallicFactor=0.83 if kind == "AntiqueBrass" else 0,
                )
    doc["buffers"][0]["byteLength"] = len(binary)
    header = json.dumps(doc, separators=(",", ":")).encode()
    header += b" " * (-len(header) % 4)
    return (
        struct.pack("<4sIII4s", b"glTF", 2, 28 + len(header) + len(binary), len(header), b"JSON")
        + header
        + struct.pack("<I4s", len(binary), b"BIN\0")
        + binary
    )


with TemporaryDirectory() as staging:
    intermediate = Path(staging) / output.name
    bpy.ops.export_scene.gltf(filepath=str(intermediate), export_format="GLB", export_yup=True)
    raw = intermediate.read_bytes()
end = 20 + struct.unpack_from("<I", raw, 12)[0]
doc = json.loads(raw[20:end])
primitives = [p for mesh in doc["meshes"] for p in mesh["primitives"]]


def attribute_views(name):
    return {doc["accessors"][p["attributes"][name]]["bufferView"] for p in primitives if name in p["attributes"]}


normals, colors = attribute_views("NORMAL"), attribute_views("COLOR_0")
precision = 10000
position_views = attribute_views("POSITION")
plant_uvs = {
    doc["accessors"][p["attributes"]["TEXCOORD_0"]]["bufferView"] for p in primitives
    if doc["materials"][p["material"]]["name"] in (foliage.name, conks.name)
}
data = pack(doc, raw[end + 8 :])
triangles = sum(doc["accessors"][p["indices"]]["count"] for p in primitives) // 3
positions = [doc["accessors"][p["attributes"]["POSITION"]] for p in primitives]
bounds = [
    [fn(p[key][i] for p in positions) / precision for i in range(3)] for fn, key in [(min, "min"), (max, "max")]
]
print(bounds, triangles, len(data), flush=True)
assert len(data) <= 880000
for p in primitives:
    mat = doc["materials"][p["material"]]
    if not any(mat.get("emissiveFactor", [])):
        assert "TEXCOORD_0" in p["attributes"] and "normalTexture" in mat
        assert {"baseColorTexture", "metallicRoughnessTexture"} <= mat["pbrMetallicRoughness"].keys()
assert bounds[0][1] == 0 and bounds[1][1] <= 2.38
for side in bounds:
    assert abs(side[0]) <= 1.2 and abs(side[2]) <= 0.98
assert {"LanternGlow", "FireflyGlow"} <= {m["name"] for m in doc["materials"] if any(m.get("emissiveFactor", []))}
output.write_bytes(data)

if "--preview" in sys.argv:
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=str(output))
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.samples = 5
    scene.cycles.use_denoising = True
    scene.render.resolution_x = scene.render.resolution_y = 900
    scene.render.resolution_percentage = 100
    scene.world = bpy.data.worlds.new("Sky")
    scene.world.color = (0.31, 0.38, 0.49)
    bpy.ops.mesh.primitive_plane_add(size=200)
    bpy.context.object.data.materials.append(finish("Floor", "414e49"))
    for point, power, tint in [((-3, -4, 5), 570, (1, 0.81, 0.62)), ((2, 2, 4), 460, (0.72, 0.87, 1))]:
        bpy.ops.object.light_add(type="AREA", location=point)
        lamp = bpy.context.object
        lamp.rotation_euler = (Vector((0, 0, 1)) - lamp.location).to_track_quat("-Z", "Y").to_euler()
        lamp.data.energy = power
        lamp.data.color = tint
        lamp.data.size = 3
    bpy.ops.object.camera_add()
    cam = scene.camera = bpy.context.object
    cam.data.type = "ORTHO"
    for name, eye, target, size in [
        ("detail-ivy-fungi", (-2.15, -5, 3.1), (-0.84, -0.69, 1.436), 0.67),
        ("detail-fern", (2, -5, 1.8), (0.71, -0.81, 0.22), 0.72),
        ("detail-roof-moss", (-2, -5, 4.35), (-0.61, -0.65, 1.81), 1.39),
        ("front", (0, -6, 1.68), (0, 0, 1.19), 2.76),
        ("quarter-final", (4, -6, 4.6), (0, 0, 1.2), 3.29),
        ("side", (-6, 0, 2.53), (0, 0, 1.19), 2.98),
        ("detail-counter-stone", (1, -5, 2.65), (0, -0.7, 0.79), 1.94),
    ]:
        cam.location = eye
        cam.rotation_euler = (Vector(target) - cam.location).to_track_quat("-Z", "Y").to_euler()
        cam.data.ortho_scale = size
        scene.render.filepath = f"/tmp/gnome-booth-preview/{name}.png"
        bpy.ops.render.render(write_still=True)
