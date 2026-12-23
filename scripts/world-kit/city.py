import math
import os
import sys

import bmesh
from mathutils import Vector

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import TAU, Asset, blend, export_kit
from palette import *

UP = math.pi / 2
FONT = os.environ["WORLD_FONT"]
FLOOR = 2.15


def awning(a, w, z, c1, c2=WHITE, out=0.75, drop=0.32, n=None):
    n = n or max(4, round(w / 0.42))
    s = w / n
    for i in range(n):
        x = -w / 2 + (i + 0.5) * s
        c = c1 if i % 2 == 0 else c2
        a.box((s, math.hypot(out, drop), 0.04), (x, -out / 2, z - drop / 2), c, 0, rot=(math.atan2(drop, out), 0, 0))
        a.box((s, 0.03, 0.15), (x, -out, z - drop - 0.07), c, 0)


def window(a, x, z, w, h, trim=CREAM, bars=(1, 1), sill=True, shutters=None, box=False, arch=False, lintel=None):
    a.quad(w, h, (x, -0.025, z), GLASS, glass=True, color2="#5F97CB")
    t = 0.07
    a.box((w + 2 * t, 0.1, t), (x, -0.03, z + h / 2 + t / 2), trim, 0)
    for s in (-1, 1):
        a.box((t, 0.1, h), (x + s * (w / 2 + t / 2), -0.03, z), trim, 0)
    if sill:
        a.box((w + 0.26, 0.2, 0.08), (x, -0.07, z - h / 2 - 0.04), trim, 0)
    for i in range(bars[0]):
        a.box((0.035, 0.05, h), (x + (i + 1) / (bars[0] + 1) * w - w / 2, -0.04, z), trim, 0)
    for i in range(bars[1]):
        a.box((w, 0.05, 0.035), (x, -0.04, z + (0.62 if bars[1] == 1 else (i + 1) / (bars[1] + 1)) * h - h / 2), trim, 0)
    if lintel:
        a.box((w + 0.34, 0.16, 0.12), (x, -0.06, z + h / 2 + 0.14), lintel, 0)
    if shutters:
        for s in (-1, 1):
            a.box((w * 0.42, 0.06, h + 0.06), (x + s * (w * 0.71 + t), -0.04, z), shutters, 0)
            for k in range(4):
                a.box((w * 0.32, 0.03, 0.03), (x + s * (w * 0.71 + t), -0.08, z - h * 0.36 + k * h * 0.24), blend(shutters, INK, 0.25), 0)
    if box:
        a.box((w + 0.1, 0.22, 0.16), (x, -0.16, z - h / 2 + 0.02), ORANGE, 0)
        for i in range(max(3, round(w / 0.16))):
            px = x - w / 2 + 0.06 + i * 0.16
            a.ball(0.085, (px, -0.17, z - h / 2 + 0.15 + a.rng.uniform(0, 0.04)), (LEAF, LIME, DEEP)[i % 3], 1, rough=0.3)
            if i % 2:
                a.ball(0.045, (px + 0.04, -0.23, z - h / 2 + 0.21), (PINK, LEMON, WHITE)[i // 2 % 3], 0)


def door(a, x, w=0.95, h=1.75, color=ORANGE, lamp=True):
    a.box((w + 0.2, 0.14, h + 0.1), (x, -0.03, h / 2 + 0.05), CREAM, 0)
    a.box((w, 0.1, h), (x, -0.08, h / 2), color, 0)
    a.quad(w * 0.6, h * 0.42, (x, -0.135, h * 0.66), GLASS, glass=True)
    a.box((0.05, 0.06, 0.2), (x + w * 0.36, -0.16, h * 0.42), LEMON, 0)
    a.box((w + 0.4, 0.4, 0.1), (x, -0.2, 0.05), STONE, 0)
    if lamp:
        a.box((0.14, 0.14, 0.2), (x, -0.16, h + 0.26), WARM, 0.02, 1, glow=True)


def shopfront(a, w, sign, color, accent, door_at=1, height=FLOOR, letters=0.42):
    a.box((w, 0.16, 0.42), (0, -0.06, 0.21), blend(color, INK, 0.3), 0)
    a.box((w, 0.16, 0.5), (0, -0.08, height - 0.2), color, 0.02, 1)
    a.text(sign, letters, 0.05, (0, -0.19, height - 0.2), WHITE, (UP, 0, 0), FONT)
    span = w - 1.5
    cx = -door_at * 0.7
    panes = max(2, round(span / 1.2))
    for i in range(panes):
        x = cx + (i + 0.5) / panes * span - span / 2
        a.quad(span / panes - 0.1, height - 0.98, (x, -0.05, 0.42 + (height - 0.9) / 2), GLASS, glass=True, color2="#FFE3AE")
        a.box((0.09, 0.14, height - 0.86), (x - span / panes / 2, -0.06, 0.42 + (height - 0.86) / 2), color, 0)
    a.box((0.09, 0.14, height - 0.86), (cx + span / 2, -0.06, 0.42 + (height - 0.86) / 2), color, 0)
    door(a, door_at * (w / 2 - 0.68), color=accent, lamp=False)
    for s in (-1, 1):
        a.box((0.18, 0.2, height), (s * (w / 2 - 0.09), -0.05, height / 2), color, 0)


def balcony(a, x, z, w, rail=NAVY, plants=True):
    a.box((w, 0.8, 0.1), (x, -0.4, z), CREAM, 0)
    for i in range(round(w / 0.17) + 1):
        a.box((0.03, 0.03, 0.62), (x - w / 2 + 0.03 + i * (w - 0.06) / round(w / 0.17), -0.77, z + 0.34), rail, 0)
    for s in (-1, 1):
        for k in range(4):
            a.box((0.03, 0.03, 0.62), (x + s * (w / 2 - 0.02), -0.1 - k * 0.19, z + 0.34), rail, 0)
        a.box((0.06, 0.8, 0.05), (x + s * (w / 2 - 0.02), -0.4, z + 0.67), rail, 0)
    a.box((w, 0.07, 0.06), (x, -0.77, z + 0.67), rail, 0)
    if plants:
        for i in range(3):
            a.cyl(0.1, 0.18, (x - w * 0.3 + i * w * 0.28, -0.6, z + 0.05), BRICK, 0, 7)
            a.ball(0.17, (x - w * 0.3 + i * w * 0.28, -0.6, z + 0.34), (LEAF, DEEP, LIME)[i], 1, rough=0.35)


def aircon(a, x, z):
    a.box((0.55, 0.3, 0.38), (x, -0.17, z), WHITE, 0.03, 1)
    a.cyl(0.13, 0.03, (x - 0.08, -0.31, z), SLATE, 0, 10, (UP, 0, 0))


def pipe(a, x, z0, z1, color=SLATE):
    a.box((0.09, 0.09, z1 - z0), (x, -0.07, (z0 + z1) / 2), color, 0)
    for k in range(int((z1 - z0) / 1.6)):
        a.box((0.15, 0.12, 0.05), (x, -0.07, z0 + 0.8 + k * 1.6), color, 0)


def gable(a, w, d, z, h, color, over=0.32, along=False):
    edge = blend(color, INK, 0.35)
    span, run = (d, w) if along else (w, d)
    with a.push((0, d / 2, z), (0, 0, UP if along else 0)):
        slope = math.hypot(span / 2 + over, h * (span / 2 + over) / (span / 2))
        tilt = math.atan2(h, span / 2)
        for s in (-1, 1):
            rows = max(4, round(slope / 0.42))
            for r in range(rows):
                t = (r + 0.5) / rows * (span / 2 + over)
                a.box((slope / rows + 0.05, run + 2 * over, 0.09), (s * t, 0, h - t * h / (span / 2) + 0.03), blend(color, WHITE, 0.09 * (r % 2)), 0, rot=(0, s * tilt + s * 0.06, 0))
        a.box((0.22, run + 2 * over + 0.05, 0.16), (0, 0, h + 0.08), edge, 0)
        for s in (-1, 1):
            a.poly([(-span / 2, 0), (span / 2, 0), (0, h)], 0.1, (0, s * (run / 2 - 0.05) + 0.05, 0), PLASTER, (UP, 0, 0), bevel=0, paint=True)
        a.caster().poly([(-span / 2, 0), (span / 2, 0), (0, h)], run, (0, run / 2, 0), rot=(UP, 0, 0), bevel=0)


def chimney(a, x, y, z, h=1.0, color=BRICK):
    a.box((0.5, 0.5, h), (x, y, z + h / 2), color, 0)
    a.box((0.62, 0.62, 0.12), (x, y, z + h), CREAM, 0)
    for s in (-1, 1):
        a.cyl(0.1, 0.26, (x + s * 0.12, y, z + h + 0.06), ORANGE, 0, 7)


def mansard(a, w, d, z, h, color, dormers=2):
    k = 0.42
    pts = [(-w / 2 - 0.14, -0.14, 0), (w / 2 + 0.14, -0.14, 0), (w / 2 + 0.14, d + 0.14, 0), (-w / 2 - 0.14, d + 0.14, 0)]
    bm = bmesh.new()
    low = [bm.verts.new((x, y, z)) for x, y, _ in pts]
    top = [bm.verts.new((x * (1 - k * 2 / w), d / 2 + (y - d / 2) * (1 - k * 2 / d), z + h)) for x, y, _ in pts]
    for i in range(4):
        bm.faces.new((low[i], low[(i + 1) % 4], top[(i + 1) % 4], top[i]))
    bm.faces.new(top)
    a.emit(bm, color, blend(color, INK, 0.3), angle=20)
    a.box((w + 0.5, d + 0.5, 0.16), (0, d / 2, z), CREAM, 0)
    a.box((w - 0.6, d - 0.6, 0.12), (0, d / 2, z + h + 0.04), CREAM, 0)
    for side in range(2):
        with a.push((0, 0 if side == 0 else d, 0), (0, 0, 0 if side == 0 else math.pi)):
            for i in range(dormers):
                x = (i + 0.5) / dormers * w * 0.86 - w * 0.43
                a.box((0.95, 0.7, 1.0), (x, 0.3, z + 0.62), CREAM, 0)
                with a.push((x, -0.05, 0)):
                    window(a, 0, z + 0.62, 0.62, 0.72, WHITE, (1, 0), False)
                    a.poly([(-0.6, 0), (0.6, 0), (0, 0.42)], 0.8, (0, 0.72, z + 1.1), color, (UP, 0, 0), bevel=0)
    a.caster().box((w, d, h), (0, d / 2, z + h / 2), bevel=0)


def flat_roof(a, w, d, z, trim=CREAM, floor="#C9C3BA"):
    a.box((w + 0.3, d + 0.3, 0.2), (0, d / 2, z), trim, 0)
    for s in (-1, 1):
        a.box((0.16, d + 0.2, 0.42), (s * (w / 2 + 0.02), d / 2, z + 0.25), trim, 0)
        a.box((w + 0.2, 0.16, 0.42), (0, d / 2 + s * (d / 2 + 0.02), z + 0.25), trim, 0)
    a.quad(w - 0.1, d - 0.1, (0, d / 2, z + 0.11), floor, (-UP, 0, 0))


def water_tower(a, x, y, z, s=1.0):
    with a.push((x, y, z), scale=s):
        for i in range(4):
            t = i / 4 * TAU + 0.78
            a.box((0.09, 0.09, 1.2), (math.cos(t) * 0.55, math.sin(t) * 0.55, 0.6), INK, 0)
        a.cyl(0.85, 1.25, (0, 0, 1.15), OAK, 0.02, 14, color2=WALNUT)
        for k in (1.4, 1.85, 2.25):
            a.torus(0.86, 0.025, (0, 0, k), INK, 14, 4)
        a.lathe([(1.0, 0), (0.0, 0.62)], (0, 0, 2.4), NAVY, 14, angle=20)
        a.caster().cyl(0.85, 1.7, (0, 0, 1.15), seg=8, bevel=0)


def roof_garden(a, w, d, z):
    a.quad(w - 0.5, d - 0.5, (0, d / 2, z + 0.14), "#8CCB68", (-UP, 0, 0))
    for i in range(7):
        a.ball(a.rng.uniform(0.28, 0.5), (a.rng.uniform(-0.42, 0.42) * w, d / 2 + a.rng.uniform(-0.42, 0.42) * d, z + 0.3), (LEAF, LIME, DEEP, BLOSSOM)[i % 4], 1, rough=0.3)
    a.box((1.3, 0.6, 0.08), (0, d / 2, z + 0.5), OAK, 0)
    for s in (-1, 1):
        a.box((1.3, 0.26, 0.07), (0, d / 2 + s * 0.55, z + 0.32), OAK, 0)
    a.cyl(0.03, 1.7, (0, d / 2, z + 0.2), INK, 0, 6)
    a.lathe([(1.0, 0), (0.0, 0.4)], (0, d / 2, z + 1.7), ORANGE, 8, angle=20)


def laundry(a, x0, x1, z, y=-0.55):
    a.box((x1 - x0, 0.02, 0.02), ((x0 + x1) / 2, y, z), INK, 0)
    n = int((x1 - x0) / 0.38)
    for i in range(n):
        h = a.rng.uniform(0.3, 0.52)
        a.box((0.3, 0.02, h), (x0 + 0.2 + i * 0.38, y, z - h / 2), (WHITE, SKY, LEMON, PINK, RED, MINT)[a.rng.randrange(6)], 0, sway=0.25)


def body(a, w, d, h, base=None):
    a.box((w, d, h), (0, d / 2, h / 2), PLASTER, 0, paint=True, color2=blend(PLASTER, "#C9B9A6", 0.35))
    a.caster().box((w, d, h), (0, d / 2, h / 2), bevel=0)
    if base:
        a.box((w + 0.08, d + 0.08, 0.5), (0, d / 2, 0.25), base, 0)


def sides(a, w, d):
    yield "front", w, a.push((0, 0, 0))
    yield "right", d, a.push((w / 2, d / 2, 0), (0, 0, UP))
    yield "back", w, a.push((0, d, 0), (0, 0, math.pi))
    yield "left", d, a.push((-w / 2, d / 2, 0), (0, 0, -UP))


def facade(a, w, d, floors, bays, ground=0, trim=CREAM, size=(0.85, 1.25), floor=FLOOR, front=None, **kw):
    for side, span, ctx in sides(a, w, d):
        with ctx:
            n = bays if side in ("front", "back") else max(2, round(bays * d / w))
            for f in range(floors):
                if side == "front" and f < ground:
                    continue
                z = f * floor + floor * 0.55
                for i in range(n):
                    x = (i + 0.5) / n * span * 0.94 - span * 0.47
                    if side == "front" and front and front(a, f, i, x, z):
                        continue
                    options = dict(kw) if side == "front" else {k: v for k, v in kw.items() if k in ("bars", "lintel")}
                    if side != "front" and f == 0 and side == "back" and i == n // 2:
                        door(a, x, color=TEAL)
                        continue
                    window(a, x, z, size[0], size[1], trim, **options)
                    if side == "back" and a.rng.random() < 0.3:
                        aircon(a, x, z - size[1] * 0.75)
            if side in ("right", "back"):
                pipe(a, span / 2 - 0.2, 0, floors * floor)


def bands(a, w, d, levels, color=CREAM, h=0.14):
    for z in levels:
        a.box((w + 0.14, d + 0.14, h), (0, d / 2, z), color, 0)


def bakery():
    a = Asset("shop_bakery", 11, reach=1.0)
    w, d = 6.4, 6.0
    body(a, w, d, FLOOR * 2, STONE)
    facade(a, w, d, 2, 3, 1, shutters=TEAL, box=True)
    shopfront(a, w, "BYTE & BUN", ORANGE, TEAL, 1)
    awning(a, w - 0.3, FLOOR - 0.42, ORANGE)
    gable(a, w, d, FLOOR * 2, 2.5, BRICK)
    with a.push((0, -0.02, 0)):
        window(a, 0, FLOOR * 2 + 0.95, 0.8, 0.9, CREAM, (1, 1), lintel=OAK)
    chimney(a, 1.9, 4.2, FLOOR * 2 + 0.6, 1.7)
    with a.push((-1.9, -1.35, 0)):
        table(a)
    with a.push((-2.4, -0.42, FLOOR + 0.55)):
        a.torus(0.26, 0.09, (0, 0, 0), OAK, 12, 6, (UP, 0, 0), color2=WALNUT)
    return a


def table(a):
    a.cyl(0.4, 0.05, (0, 0, 0.68), WHITE, 0, 12)
    a.cyl(0.035, 0.68, (0, 0, 0), INK, 0, 6)
    for s in (-1, 1):
        with a.push((s * 0.72, 0, 0), (0, 0, s * UP)):
            a.box((0.42, 0.42, 0.05), (0, 0, 0.42), ORANGE, 0)
            a.box((0.42, 0.05, 0.45), (0, -0.2, 0.66), ORANGE, 0)
            for x in (-0.17, 0.17):
                for y in (-0.17, 0.17):
                    a.box((0.04, 0.04, 0.42), (x, y, 0.21), INK, 0)


def books():
    a = Asset("shop_books", 12, reach=1.0)
    w, d = 5.8, 6.2
    body(a, w, d, FLOOR * 3, SLATE)
    facade(a, w, d, 3, 3, 1, lintel=NAVY, bars=(1, 2), front=lambda a, f, i, x, z: (balcony(a, x, z - 0.95, 1.7), window(a, x, z - 0.1, 0.9, 1.6, CREAM, (1, 1), False)) if f == 2 and i == 1 else None)
    shopfront(a, w, "BOOKS", NAVY, AMBER, -1, letters=0.5)
    bands(a, w, d, [FLOOR, FLOOR * 2])
    mansard(a, w, d, FLOOR * 3, 1.7, NAVY)
    chimney(a, -2.1, 4.6, FLOOR * 3 + 1.4)
    with a.push((1.4, -0.7, 0)):
        for k in range(2):
            a.box((1.0, 0.5, 0.1), (0, -k * 0.05, 0.35 + k * 0.35), OAK, 0)
            for i in range(8):
                a.box((0.1, 0.3, 0.24), (-0.4 + i * 0.115, -k * 0.05, 0.52 + k * 0.35), (RED, TEAL, AMBER, NAVY, CREAM, ORANGE)[(i + k) % 6], 0)
        for s in (-1, 1):
            a.box((0.06, 0.5, 0.75), (s * 0.5, 0, 0.38), OAK, 0)
    return a


def ramen():
    a = Asset("shop_ramen", 13, reach=1.0)
    w, d = 5.2, 5.6
    body(a, w, d, FLOOR * 2 + 0.3, INK)
    facade(a, w, d, 2, 2, 1, trim=WALNUT, size=(1.4, 1.1), bars=(3, 1))
    shopfront(a, w, "RAMEN", RED, INK, 1, letters=0.5)
    for i in range(5):
        x = -2.0 + i * 0.72
        a.ball(0.2, (x, -0.55, FLOOR - 0.62), "#FF8A5C", 1, scale=(1, 1, 1.2), glow=True)
        a.cyl(0.09, 0.05, (x, -0.55, FLOOR - 0.38), INK, 0, 7)
    awning(a, w, FLOOR + 0.25, RED, RED, 0.9, 0.25)
    flat_roof(a, w, d, FLOOR * 2 + 0.3, WALNUT)
    water_tower(a, 1.0, 3.8, FLOOR * 2 + 0.4, 0.95)
    with a.push((-1.0, 0.7, FLOOR * 2 + 0.5)):
        a.lathe([(0.25, 0), (0.5, 0.12), (0.85, 0.75), (0.8, 0.75), (0.5, 0.35), (0, 0.35)], color=RED, seg=16, angle=40)
        a.cyl(0.76, 0.05, (0, 0, 0.66), LEMON, 0, 16)
        a.cyl(0.2, 0.05, (0.25, -0.2, 0.7), WHITE, 0, 10)
        a.ball(0.13, (0.25, -0.2, 0.72), AMBER, 1, scale=(1, 1, 0.6))
        a.box((0.2, 0.5, 0.05), (-0.3, 0.1, 0.72), TEAL, 0)
        for s in (0, 0.14):
            a.box((0.05, 0.05, 1.7), (-0.15 + s, 0.3, 1.2), OAK, 0, rot=(-0.4, 0.5, 0))
    return a


def cafe():
    a = Asset("shop_cafe", 14, reach=1.0)
    w, d = 7.4, 6.8
    body(a, w, d, FLOOR * 3, TEAL)
    facade(a, w, d, 3, 4, 1, box=True, bars=(1, 1), lintel=CREAM)
    shopfront(a, w, "CAFE", TEAL, ORANGE, -1, letters=0.55)
    awning(a, w - 1.6, FLOOR - 0.42, TEAL, CREAM, 1.0, 0.36)
    bands(a, w, d, [FLOOR, FLOOR * 3])
    gable(a, w, d, FLOOR * 3, 2.3, TEAL, along=True)
    r = 1.25
    with a.push((w / 2 - 0.35, 0.35, 0)):
        a.cyl(r, FLOOR * 3 + 0.9, (0, 0, 0), PLASTER, 0, 14, paint=True)
        a.caster().cyl(r, FLOOR * 3 + 0.9, seg=8, bevel=0)
        for f in range(4):
            for k in range(5):
                t = -2.35 + k * 0.78
                with a.push((math.cos(t) * r, math.sin(t) * r, 0), (0, 0, t + UP)):
                    window(a, 0, f * FLOOR + 1.05 if f < 3 else FLOOR * 3 + 0.35, 0.55, 1.2 if f < 3 else 0.5, CREAM, (0, 1 if f < 3 else 0), True)
            a.torus(r + 0.03, 0.07, (0, 0, (f + 1) * FLOOR if f < 3 else FLOOR * 3 + 0.9), CREAM, 14, 4)
        a.lathe([(r + 0.3, 0), (r * 0.72, 0.7), (r * 0.3, 1.9), (0.05, 3.0)], (0, 0, FLOOR * 3 + 0.9), ORANGE, 14, angle=30, color2=BRICK)
        a.caster().lathe([(r, 0), (0.05, 3.0)], (0, 0, FLOOR * 3 + 0.9), seg=8)
        a.ball(0.14, (0, 0, FLOOR * 3 + 3.95), LEMON, 1)
    for x in (-2.6, -1.0, 0.6):
        with a.push((x, -1.7, 0)):
            table(a)
            a.cyl(0.03, 2.0, (0, 0, 0), WHITE, 0, 6)
            a.lathe([(1.0, 0), (0.0, 0.36)], (0, 0, 1.8), TEAL if x != -1.0 else CREAM, 8, angle=20)
    return a


def records():
    a = Asset("shop_records", 15, reach=1.0)
    w, d = 5.6, 6.4
    body(a, w, d, FLOOR * 4, BRICK)
    facade(a, w, d, 4, 3, 1, lintel=CREAM, bars=(1, 1), trim=INK)
    shopfront(a, w, "RECORDS", "#6C5BB8", LEMON, 1, letters=0.44)
    for f in range(1, 4):
        z = f * FLOOR + 0.12
        a.box((2.5, 0.75, 0.05), (-0.9, -0.4, z), INK, 0)
        a.box((2.5, 0.03, 0.04), (-0.9, -0.76, z + 0.6), INK, 0)
        for i in range(8):
            a.box((0.025, 0.025, 0.6), (-2.1 + i * 0.34, -0.76, z + 0.3), INK, 0)
        if f < 3:
            a.box((0.32, 0.05, 2.5), (-0.9 + (0.5 if f % 2 else -0.5), -0.5, z + FLOOR / 2), INK, 0, rot=(0, 0.55 if f % 2 else -0.55, 0))
    flat_roof(a, w, d, FLOOR * 4, INK)
    with a.push((0, 1.3, FLOOR * 4 + 0.2)):
        for s in (-1, 1):
            a.box((0.1, 0.1, 1.1), (s * 1.6, 0, 0.5), INK, 0)
            a.box((0.08, 1.2, 0.08), (s * 1.6, 0.5, 0.75), INK, 0, rot=(0.8, 0, 0))
        a.cyl(1.35, 0.12, (0, 0.06, 1.75), INK, 0.02, 28, (UP, 0, 0))
        for r in (1.1, 0.9, 0.7):
            a.torus(r, 0.018, (0, -0.07, 1.75), SLATE, 28, 4, (UP, 0, 0))
        a.cyl(0.42, 0.14, (0, 0.06, 1.75), ORANGE, 0.01, 18, (UP, 0, 0), glow=True)
        a.cyl(0.08, 0.16, (0, 0.06, 1.75), CREAM, 0, 10, (UP, 0, 0))
        a.caster().box((2.7, 0.2, 2.7), (0, 0, 1.75), bevel=0)
    return a


def flowers():
    a = Asset("shop_flowers", 16, reach=1.0)
    w, d = 5.2, 5.6
    body(a, w, d, FLOOR * 2, MINT)
    facade(a, w, d, 2, 2, 1, box=True, shutters=PINK, size=(1.0, 1.2))
    shopfront(a, w, "FLOWERS", "#D8698A", MINT, -1)
    awning(a, w - 0.3, FLOOR - 0.42, "#E27F9B")
    flat_roof(a, w, d, FLOOR * 2)
    with a.push((0, 2.9, FLOOR * 2 + 0.1)):
        a.box((3.6, 3.4, 1.5), (0, 0, 0.75), "#BFE3EE", 0, color2="#8FCBC2")
        a.poly([(-1.95, 0), (1.95, 0), (0, 1.1)], 3.6, (0, 1.8, 1.5), "#CDEBF2", (UP, 0, 0), bevel=0)
        for x in (-1.8, -0.6, 0.6, 1.8):
            for s in (-1, 1):
                a.box((0.07, 0.07, 1.5), (x, s * 1.72, 0.75), WHITE, 0)
        for s in (-1, 1):
            for y in (-1.8, 0, 1.8):
                a.box((2.25, 0.07, 0.07), (s * 0.97, y, 2.08), WHITE, 0, rot=(0, s * 0.515, 0))
        a.caster().box((3.6, 3.4, 2.0), (0, 0, 1.0), bevel=0)
    for i in range(10):
        x, y = -0.6 + (i % 5) * 0.58, -0.6 - (i // 5) * 0.45
        a.cyl(0.17, 0.3, (x, y, 0.42 - (i // 5) * 0.28), (SLATE, BRICK, CREAM)[i % 3], 0, 8, r2=0.2)
        for k in range(5):
            t = k * 1.3 + i
            a.ball(0.1, (x + math.cos(t) * 0.12, y + math.sin(t) * 0.12, 0.84 - (i // 5) * 0.28 + 0.05 * (k % 2)), (PINK, LEMON, WHITE, RED, LILAC)[(i + k) % 5] if k % 3 else LEAF, 0)
    a.box((3.0, 0.5, 0.42), (0.55, -0.62, 0.21), OAK, 0)
    return a


def cinema():
    a = Asset("shop_cinema", 17, reach=1.2)
    w, d = 9.4, 7.6
    h = FLOOR * 3
    body(a, w, d, h, RED)
    facade(a, w, d, 3, 4, 3, lintel=AMBER, bars=(1, 0))
    for i in range(5):
        a.box((0.5, 0.25, h - FLOOR), (-3.6 + i * 1.8, -0.1, FLOOR + (h - FLOOR) / 2), CREAM if i % 2 else blend(RED, CREAM, 0.25), 0)
    for i in range(4):
        door(a, -1.8 + i * 1.2, 1.0, 1.8, RED, False)
    for s in (-1, 1):
        a.box((1.3, 0.1, 1.5), (s * 3.7, -0.05, 1.15), AMBER, 0.02, 1)
        a.quad(1.1, 1.3, (s * 3.7, -0.12, 1.15), (TEAL, "#6C5BB8")[(s + 1) // 2], color2=ORANGE)
    a.box((7.2, 1.7, 0.75), (0, -0.85, FLOOR + 0.35), RED, 0.04, 1)
    a.quad(6.8, 0.5, (0, -1.72, FLOOR + 0.35), "#FFF2CF", glow=True)
    a.text("MERGE CONFLICT", 0.42, 0.03, (0, -1.74, FLOOR + 0.35), INK, (UP, 0, 0), FONT)
    for i in range(19):
        for z in (0.02, 0.68):
            a.ball(0.055, (-3.5 + i * 0.389, -1.72, FLOOR + z), WARM, 0, glow=True)
    with a.push((0, -0.5, FLOOR + 1.0)):
        a.box((1.35, 0.36, 5.4), (0, 0, 2.4), NAVY, 0.05, 1)
        for k, ch in enumerate("KINO"):
            for s in (-1, 1):
                a.text(ch, 1.0, 0.05, (0, s * 0.21, 4.2 - k * 1.12), WARM, (UP, 0, 0 if s < 0 else math.pi), FONT, glow=True)
        a.torus(0.6, 0.12, (0, 0, 5.4), AMBER, 16, 6, (UP, 0, 0), glow=True)
        a.caster().box((1.35, 0.36, 5.4), (0, 0, 2.4), bevel=0)
    flat_roof(a, w, d, h, AMBER)
    for x in (-3.2, 2.8):
        a.box((1.2, 1.2, 0.8), (x, 5.2, h + 0.5), WHITE, 0.03, 1)
        a.cyl(0.4, 0.05, (x, 5.2, h + 0.9), SLATE, 0, 12)
    return a


def hotel():
    a = Asset("shop_hotel", 18, reach=1.0)
    w, d = 7.2, 6.8
    body(a, w, d, FLOOR * 5, NAVY)
    facade(a, w, d, 5, 4, 1, lintel=AMBER, bars=(1, 1), front=lambda a, f, i, x, z: (balcony(a, x, z - 0.95, 1.6, INK), window(a, x, z - 0.12, 0.85, 1.6, CREAM, (1, 1), False)) if f in (2, 4) and i in (1, 2) else None)
    shopfront(a, w, "HOTEL", NAVY, RED, 1, letters=0.5)
    a.box((2.2, 1.4, 0.16), (2.4, -0.7, FLOOR - 0.35), AMBER, 0.03, 1)
    bands(a, w, d, [FLOOR, FLOOR * 3, FLOOR * 5 - 0.1])
    mansard(a, w, d, FLOOR * 5, 1.9, SLATE, 3)
    with a.push((-w / 2 - 0.55, -0.15, FLOOR * 2.4)):
        a.box((0.9, 0.24, 4.6), (0, 0, 2.0), INK, 0.04, 1)
        for k, ch in enumerate("HOTEL"):
            for s in (-1, 1):
                a.text(ch, 0.74, 0.04, (0, s * 0.14, 3.8 - k * 0.88), "#FF9D6B", (UP, 0, 0 if s < 0 else math.pi), FONT, glow=True)
        a.box((0.5, 0.08, 0.08), (0.5, 0, 0.6), INK, 0)
        a.box((0.5, 0.08, 0.08), (0.5, 0, 3.4), INK, 0)
    return a


def pizza():
    a = Asset("shop_pizza", 19, reach=1.0)
    w, d = 5.4, 5.8
    body(a, w, d, FLOOR * 3, BRICK)
    facade(a, w, d, 3, 2, 1, shutters="#4F8A5B", size=(0.95, 1.25), box=True)
    shopfront(a, w, "PIZZA", "#4F8A5B", RED, 1, letters=0.5)
    awning(a, w - 0.2, FLOOR - 0.42, RED)
    gable(a, w, d, FLOOR * 3, 2.2, SLATE)
    chimney(a, -1.5, 3.9, FLOOR * 3 + 0.5, 1.7)
    with a.push((-2.0, -0.6, FLOOR + 0.7), (0, 0.3, 0)):
        a.poly([(-0.5, 0.45), (0.5, 0.45), (0, -0.75)], 0.1, (0, 0.05, 0), LEMON, (UP, 0, 0))
        a.box((1.1, 0.16, 0.18), (0, 0, 0.48), WALNUT, 0.04, 1)
        for x, z in ((-0.15, 0.2), (0.2, 0.12), (0.02, -0.25)):
            a.cyl(0.11, 0.03, (x, -0.05, z), RED, 0, 9, (UP, 0, 0))
    return a


def arcade():
    a = Asset("shop_arcade", 20, reach=1.0)
    w, d = 6.2, 6.0
    body(a, w, d, FLOOR * 3, INK)
    facade(a, w, d, 3, 3, 1, trim=INK, size=(1.2, 1.1), bars=(2, 0))
    shopfront(a, w, "PIXEL", INK, "#6C5BB8", -1, letters=0.6)
    flat_roof(a, w, d, FLOOR * 3, INK)
    shape = ["00100000100", "00010001000", "00111111100", "01101110110", "11111111111", "10111111101", "10100000101", "00011011000"]
    with a.push((0, 0.6, FLOOR * 3 + 0.5)):
        for r, row in enumerate(shape):
            for c, bit in enumerate(row):
                if bit == "1":
                    a.box((0.3, 0.32, 0.3), ((c - 5) * 0.3, 0, (7 - r) * 0.3 + 0.2), "#7CF0C5", 0, glow=True)
        for s in (-1, 1):
            a.box((0.1, 0.1, 1.0), (s * 0.7, 0.2, 0), INK, 0)
        a.caster().box((3.0, 0.3, 2.0), (0, 0, 1.2), bevel=0)
    for k, c in enumerate(("#FF7DA6", "#7CF0C5", LEMON)):
        a.box((w + 0.06, 0.06, 0.06), (0, -0.2, FLOOR + 0.1 + k * 0.14), c, 0, glow=True)
    return a


def flats():
    a = Asset("flats_a", 21, reach=1.0)
    w, d = 8.4, 6.6
    body(a, w, d, FLOOR * 4, SLATE)

    def front(a, f, i, x, z):
        if i in (1, 3):
            balcony(a, x, z - 0.95, 1.55, SLATE, plants=(f + i) % 2 == 0)
            window(a, x, z - 0.12, 1.0, 1.6, CREAM, (1, 0), False)
            if (f + i) % 3 == 0:
                laundry(a, x - 0.75, x + 0.75, z + 0.35, -0.72)
            return True

    facade(a, w, d, 4, 5, 0, bars=(1, 0), front=lambda *q: front(*q) if q[1] > 0 else (door(q[0], q[3], color=ORANGE) or True) if q[2] == 2 else None)
    bands(a, w, d, [FLOOR * 4 - 0.1])
    flat_roof(a, w, d, FLOOR * 4)
    roof_garden(a, w, d, FLOOR * 4)
    return a


def flats_b():
    a = Asset("flats_b", 22, reach=1.0)
    w, d = 6.8, 6.4
    body(a, w, d, FLOOR * 4, BRICK)
    facade(a, w, d, 4, 3, 0, lintel=BRICK, shutters=NAVY, front=lambda a, f, i, x, z: (door(a, x, color=NAVY) or True) if f == 0 and i == 1 else None)
    bands(a, w, d, [FLOOR, FLOOR * 4 - 0.1])
    gable(a, w, d, FLOOR * 4, 2.0, ORANGE, along=True)
    chimney(a, -2.3, 2.1, FLOOR * 4 + 0.6, 1.8)
    chimney(a, 2.0, 4.6, FLOOR * 4 + 0.6, 1.6)
    return a


def house():
    a = Asset("house", 23, reach=1.0)
    w, d = 5.0, 5.0
    body(a, w, d, FLOOR * 2, STONE)
    facade(a, w, d, 2, 2, 0, shutters=ORANGE, box=True, front=lambda a, f, i, x, z: (door(a, x, color=NAVY) or True) if f == 0 and i == 1 else None)
    gable(a, w, d, FLOOR * 2, 2.3, NAVY)
    chimney(a, 1.5, 3.4, FLOOR * 2 + 0.7, 1.5)
    return a


def townhall():
    a = Asset("townhall", 24, reach=1.2)
    w, d = 11.0, 7.4
    body(a, w, d, FLOOR * 3, STONE)
    facade(a, w, d, 3, 7, 0, lintel=AMBER, bars=(1, 2), size=(0.8, 1.4), front=lambda a, f, i, x, z: f < 2 and i in (2, 3, 4))
    for i in range(4):
        x = -1.95 + i * 1.3
        a.cyl(0.2, FLOOR * 2 - 0.5, (x, -1.1, 0.35), CREAM, 0.02, 10)
        a.box((0.55, 0.55, 0.16), (x, -1.1, FLOOR * 2 - 0.1), CREAM, 0)
    a.box((5.0, 1.6, 0.35), (0, -0.7, 0.17), STONE, 0)
    a.box((5.4, 2.0, 0.17), (0, -0.8, 0.08), STONE, 0)
    door(a, 0, 1.4, 2.6, NAVY, False)
    a.poly([(-2.7, 0), (2.7, 0), (0, 1.3)], 1.5, (0, 0.0, FLOOR * 2 + 0.05), CREAM, (UP, 0, 0), bevel=0)
    bands(a, w, d, [FLOOR * 3 - 0.06], h=0.24)
    mansard(a, w, d, FLOOR * 3, 1.9, NAVY, 5)
    with a.push((0, 2.6, FLOOR * 3)):
        a.box((3.0, 3.0, 6.0), (0, 0, 3.0), PLASTER, 0, paint=True)
        a.caster().box((3.0, 3.0, 6.0), (0, 0, 3.0), bevel=0)
        a.box((3.4, 3.4, 0.25), (0, 0, 3.2), CREAM, 0)
        a.box((3.5, 3.5, 0.3), (0, 0, 6.0), CREAM, 0)
        for k in range(4):
            with a.push((0, 0, 0), (0, 0, k * UP)):
                a.cyl(1.05, 0.12, (0, -1.5, 4.6), AMBER, 0.02, 24, (UP, 0, 0))
                a.cyl(0.92, 0.14, (0, -1.5, 4.6), "#FFF3D2", 0, 24, (UP, 0, 0), glow=True)
                for h in range(12):
                    t = h / 12 * TAU
                    a.box((0.06, 0.03, 0.16), (math.sin(t) * 0.76, -1.66, 4.6 + math.cos(t) * 0.76), INK, 0, rot=(0, t, 0))
                a.box((0.09, 0.04, 0.55), (0.17, -1.68, 4.76), INK, 0, rot=(0, 0.8, 0))
                a.box((0.07, 0.04, 0.75), (-0.2, -1.68, 4.88), INK, 0, rot=(0, -0.6, 0))
        a.lathe([(2.3, 0), (1.55, 1.0), (0.75, 3.0), (0.06, 4.8)], (0, 0, 6.15), NAVY, 4, (0, 0, math.pi / 4), angle=20, color2=SLATE)
        a.caster().lathe([(2.1, 0), (0.06, 4.8)], (0, 0, 6.15), seg=4, rot=(0, 0, math.pi / 4))
        a.ball(0.2, (0, 0, 11.0), LEMON, 1)
        a.box((0.06, 0.06, 1.2), (0, 0, 11.5), INK, 0)
        a.poly([(0, 0), (0.95, 0.24), (0, 0.5)], 0.03, (0.03, 0, 11.55), ORANGE, (UP, 0, 0), bevel=0)
    return a


def strip_windows(a, w, d, z0, floors, floor, inset=0.3, color=GLASS, cols=5):
    for side, span, ctx in sides(a, w, d):
        with ctx:
            for f in range(floors):
                for i in range(cols if span == w else max(2, round(cols * d / w))):
                    n = cols if span == w else max(2, round(cols * d / w))
                    pane = (span - inset * 2) / n
                    a.quad(pane - 0.14, floor * 0.6, (-span / 2 + inset + pane * (i + 0.5), -0.03, z0 + floor * (f + 0.52)), color, glass=True, color2="#5B93CC")


def tower_a():
    a = Asset("tower_a", 25, reach=1.6, ao=0.5)
    w, d = 8.0, 7.6
    n = 8
    body(a, w, d, FLOOR * n, NAVY)
    strip_windows(a, w, d, 0.1, n, FLOOR, cols=5)
    for f in range(n + 1):
        a.box((w + 0.24, d + 0.24, 0.16), (0, d / 2, f * FLOOR), CREAM, 0)
    for side, span, ctx in sides(a, w, d):
        with ctx:
            for s in (-1, 1):
                a.box((0.36, 0.24, FLOOR * n), (s * (span / 2 - 0.12), 0, FLOOR * n / 2), CREAM, 0)
    flat_roof(a, w, d, FLOOR * n)
    a.box((4.0, 3.6, 1.6), (0, d / 2, FLOOR * n + 0.9), SLATE, 0)
    water_tower(a, -2.4, 2.0, FLOOR * n + 0.2, 1.1)
    a.box((0.09, 0.09, 3.4), (1.2, d / 2, FLOOR * n + 3.2), INK, 0)
    a.ball(0.16, (1.2, d / 2, FLOOR * n + 4.95), "#FF6B57", 1, glow=True)
    return a


def tower_b():
    a = Asset("tower_b", 26, reach=1.6, ao=0.5)
    z = 0
    for k, (w, d, n) in enumerate(((8.4, 8.0, 5), (6.6, 6.2, 4), (4.6, 4.4, 2))):
        h = n * FLOOR
        with a.push((0, 4.0 - d / 2, z)):
            body(a, w, d, h)
            strip_windows(a, w, d, 0, n, FLOOR, cols=(6, 5, 3)[k])
            for side, span, ctx in sides(a, w, d):
                with ctx:
                    c = (6, 5, 3)[k] if span == w else max(2, round((6, 5, 3)[k] * d / w))
                    for i in range(c + 1):
                        a.box((0.2, 0.2, h + 0.3), (-span / 2 + 0.3 + i * (span - 0.6) / c, -0.03, h / 2 + 0.1), CREAM, 0)
            a.box((w + 0.2, d + 0.2, 0.24), (0, d / 2, h), AMBER if k == 1 else CREAM, 0)
        z += h
    a.lathe([(3.0, 0), (1.9, 0.9), (0.8, 2.8), (0.07, 5.6)], (0, 4.0, z + 0.1), NAVY, 8, (0, 0, math.pi / 8), angle=20, color2=TEAL)
    a.caster().lathe([(2.6, 0), (0.07, 5.6)], (0, 4.0, z + 0.1), seg=6)
    a.ball(0.2, (0, 4.0, z + 5.8), WARM, 1, glow=True)
    return a


def tower_c():
    a = Asset("tower_c", 27, reach=1.6, ao=0.5)
    r, n = 4.0, 9
    with a.push((0, r, 0)):
        a.cyl(r - 0.12, FLOOR * n, (0, 0, 0), PLASTER, 0, 20, paint=True)
        a.caster().cyl(r, FLOOR * n, seg=10, bevel=0)
        for f in range(n):
            a.cyl(r + 0.1, 0.22, (0, 0, f * FLOOR), CREAM, 0, 20)
            for k in range(20):
                t = (k + 0.5) / 20 * TAU
                with a.push((math.cos(t) * (r - 0.1), math.sin(t) * (r - 0.1), 0), (0, 0, t + UP)):
                    a.quad(1.05, 1.3, (0, -0.02, f * FLOOR + 1.2), GLASS, glass=True, color2="#5B93CC")
        a.cyl(r + 0.15, 0.4, (0, 0, FLOOR * n), ORANGE, 0, 20)
        for i in range(9):
            t = i / 9 * TAU
            a.ball(0.6, (math.cos(t) * 2.8, math.sin(t) * 2.8, FLOOR * n + 0.6), (LEAF, DEEP, LIME)[i % 3], 1, rough=0.3)
        a.cyl(1.7, 1.8, (0, 0, FLOOR * n + 0.4), "#BFE3EE", 0, 14)
        a.lathe([(2.0, 0), (1.5, 0.8), (0, 1.5)], (0, 0, FLOOR * n + 2.2), TEAL, 14, angle=30)
    return a


def skyline(name, seed, w, d, h, color, top):
    a = Asset(name, seed, ao=0)
    a.box((w, d, h), (0, d / 2, h / 2), color, 0, paint=True, color2=blend(color, "#7E93B8", 0.3))
    n = int(h / 2.4)
    strip_windows(a, w, d, 0, n, h / n, cols=4)
    if top == "spire":
        a.lathe([(w * 0.7, 0), (0.05, h * 0.3)], (0, d / 2, h), NAVY, 4, (0, 0, math.pi / 4), angle=20)
    elif top == "step":
        a.box((w * 0.6, d * 0.6, h * 0.18), (0, d / 2, h * 1.09), color, 0, paint=True)
        a.box((0.14, 0.14, h * 0.2), (0, d / 2, h * 1.28), INK, 0)
        a.ball(0.24, (0, d / 2, h * 1.39), "#FF6B57", 1, glow=True)
    else:
        a.lathe([(w * 0.5, 0), (w * 0.42, w * 0.25), (0, w * 0.45)], (0, d / 2, h), TEAL, 12, angle=40)
    return a


def wheel(a, x, y, r=0.3):
    a.cyl(r, 0.2, (x, y - 0.1, r), INK, 0.03, 12, (-UP, 0, 0))
    a.cyl(r * 0.55, 0.22, (x, y - 0.11, r), CREAM, 0, 8, (-UP, 0, 0))


def car(name, style):
    a = Asset(name, 31, reach=0.6)
    length, w = {"hatch": (2.9, 1.42), "wagon": (3.3, 1.46), "taxi": (3.3, 1.46), "van": (3.5, 1.55)}[style]
    with a.push((0, 0, 0), (0, 0, UP)):
        hood = 0.36 if style != "van" else 0.12
        tint = dict(paint=True) if style != "taxi" else {}
        color = PLASTER if style != "taxi" else AMBER
        a.box((length, w, 0.5), (0, 0, 0.56), color, 0.13, 3, **tint)
        cab = length * (0.56 if style == "hatch" else 0.6 if style in ("wagon", "taxi") else 0.86)
        cx = {"hatch": 0.2, "wagon": 0.3, "taxi": 0.1, "van": 0.22}[style]
        ch = 0.56 if style != "van" else 0.95
        a.box((cab, w * 0.9, ch), (cx, 0, 0.78 + ch / 2), GLASS, 0.12, 2, taper=0.84 if style != "van" else 0.95, color2="#4E79AD")
        a.box((cab * 0.82, w * 0.79, 0.09), (cx, 0, 0.78 + ch), color if style != "wagon" else CREAM, 0.04, 2, **(tint if style != "wagon" else {}))
        for x in (-cab * 0.42, 0.06, cab * 0.43):
            a.box((0.09, w * 0.92, ch), (cx + x * 0.92, 0, 0.78 + ch / 2), color, 0, **tint)
        if style == "van":
            a.box((cab * 0.66, w * 0.96, 0.98), (cx + 0.36, 0, 1.24), CREAM, 0.08, 2)
            a.box((cab * 0.67, w * 0.97, 0.16), (cx + 0.36, 0, 1.2), ORANGE, 0)
        for x in (-length * 0.31, length * 0.31):
            for y in (-w / 2 + 0.04, w / 2 - 0.04):
                wheel(a, x, y)
        a.box((0.1, w * 0.94, 0.16), (-length / 2, 0, 0.42), CREAM, 0.03, 1)
        a.box((0.1, w * 0.94, 0.16), (length / 2, 0, 0.42), CREAM, 0.03, 1)
        for y in (-0.48, 0.48):
            a.ball(0.12, (-length / 2 - 0.01, y, 0.62), "#FFF3C4", 1, scale=(0.5, 1, 1), glow=True)
            a.box((0.05, 0.2, 0.12), (length / 2 + 0.01, y, 0.62), "#FF5A4A", 0, glow=True)
        if style == "taxi":
            a.box((0.24, 0.5, 0.18), (cx, 0, 1.48), "#FFF0B8", 0.03, 1, glow=True)
            for k in range(10):
                a.box((0.14, w + 0.02, 0.09), (-length * 0.36 + k * 0.26, 0, 0.62 + 0.09 * (k % 2)), INK, 0)
        if style == "wagon":
            for y in (-0.4, 0.4):
                a.box((cab * 0.8, 0.05, 0.05), (cx, y, 1.44), INK, 0)
            a.box((1.7, 0.42, 0.1), (cx, -0.12, 1.54), TEAL, 0.05, 2)
            a.box((0.7, 0.5, 0.3), (cx + 0.2, 0.32, 1.62), ORANGE, 0.05, 1)
    return a


def tram():
    a = Asset("tram", 35, reach=0.8)
    with a.push((0, 0, 0), (0, 0, UP)):
        for k in (-1, 1):
            with a.push((k * 3.05, 0, 0)):
                a.box((5.7, 1.9, 0.9), (0, 0, 0.75), ORANGE, 0.12, 2)
                a.box((5.6, 1.84, 0.95), (0, 0, 1.6), GLASS, 0.1, 2, color2="#4E79AD")
                a.box((5.7, 1.9, 0.34), (0, 0, 2.2), CREAM, 0.12, 2)
                a.box((5.72, 1.92, 0.14), (0, 0, 1.17), CREAM, 0)
                for i in range(7):
                    a.box((0.1, 1.9, 0.9), (-2.7 + i * 0.9, 0, 1.6), CREAM, 0)
                for x in (-1.8, 1.8):
                    for y in (-0.8, 0.8):
                        wheel(a, x, y, 0.32)
                a.box((1.6, 0.9, 0.24), (0, 0, 2.48), SLATE, 0.05, 1)
        a.box((0.5, 1.6, 1.6), (0, 0, 1.3), INK, 0)
        for s in (-1, 1):
            for y in (-0.55, 0.55):
                a.ball(0.14, (s * 5.92, y, 0.8), "#FFF3C4" if s < 0 else "#FF5A4A", 1, scale=(0.4, 1, 1), glow=True)
        a.box((0.04, 1.1, 0.42), (-5.92, 0, 2.18), "#FFC860", 0, glow=True)
        a.box((0.05, 0.05, 1.0), (3.0, 0, 3.0), INK, 0, rot=(0, 0.7, 0))
        a.box((0.06, 1.3, 0.05), (3.35, 0, 3.4), INK, 0)
        a.caster().box((11.8, 1.9, 2.0), (0, 0, 1.4), bevel=0)
    return a


def person(name, seed, hair, extra):
    a = Asset(name, seed, reach=0.4)
    skin = ("#F2C6A0", "#C98A5E", "#8A5A3C", "#F6D5B5")[seed % 4]
    for s in (-1, 1):
        a.box((0.17, 0.2, 0.62), (s * 0.12, 0, 0.33), NAVY if seed % 2 else WALNUT, 0.05, 1)
        a.box((0.18, 0.32, 0.12), (s * 0.12, -0.05, 0.06), WHITE, 0.04, 1)
        a.box((0.14, 0.17, 0.55), (s * 0.31, 0, 0.88), PLASTER, 0.05, 1, rot=(0, -s * 0.14, 0), paint=True)
        a.ball(0.085, (s * 0.35, -0.01, 0.58), skin, 1)
    a.box((0.5, 0.32, 0.66), (0, 0, 0.9), PLASTER, 0.11, 2, paint=True)
    a.ball(0.3, (0, 0, 1.5), skin, 2, scale=(1, 0.95, 1))
    a.ball(0.325, (0, 0.05, 1.56), hair, 2, scale=(1, 0.96, 0.9), rough=0.14)
    for s in (-1, 1):
        a.ball(0.035, (s * 0.11, -0.28, 1.47), INK, 0, scale=(1, 0.5, 1.5))
    if extra == "bag":
        a.box((0.4, 0.2, 0.5), (0, 0.25, 0.95), ORANGE, 0.08, 1)
    elif extra == "hat":
        a.cyl(0.42, 0.05, (0, 0.02, 1.68), LEMON, 0.01, 12)
        a.cyl(0.25, 0.2, (0, 0.02, 1.7), LEMON, 0.04, 12)
    elif extra == "coffee":
        a.cyl(0.07, 0.17, (0.36, -0.12, 0.56), WHITE, 0, 8)
    elif extra == "umbrella":
        a.cyl(0.02, 1.3, (0.36, -0.1, 0.6), INK, 0, 5)
        a.lathe([(0.72, 0), (0.5, 0.2), (0, 0.32)], (0.36, -0.1, 1.85), RED, 8, angle=20)
    return a


def lamp():
    a = Asset("lamp", 41)
    a.cyl(0.17, 0.35, (0, 0, 0), INK, 0.03, 8)
    a.cyl(0.06, 3.0, (0, 0, 0.3), NAVY, 0, 8)
    a.torus(0.12, 0.03, (0, 0, 2.6), AMBER, 10, 5)
    for s in (-1, 1):
        a.tube([(0, 0, 2.9), (s * 0.3, 0, 3.15), (s * 0.55, 0, 3.05)], 0.035, NAVY, 5)
        a.lathe([(0.05, 0.34), (0.2, 0.26), (0.22, 0.2)], (s * 0.55, 0, 2.76), NAVY, 8, angle=30)
        a.ball(0.17, (s * 0.55, 0, 2.86), WARM, 1, glow=True)
    a.ball(0.09, (0, 0, 3.36), AMBER, 1)
    return a


def bench():
    a = Asset("bench", 42)
    for k in range(3):
        a.box((1.7, 0.14, 0.05), (0, -0.2 + k * 0.17, 0.45), OAK, 0.012, 1)
        a.box((1.7, 0.05, 0.13), (0, 0.26 + k * 0.03, 0.62 + k * 0.17), OAK, 0.012, 1)
    for s in (-1, 1):
        a.box((0.07, 0.55, 0.45), (s * 0.7, 0, 0.22), NAVY, 0.02, 1)
        a.box((0.07, 0.07, 0.66), (s * 0.7, 0.3, 0.7), NAVY, 0, rot=(-0.17, 0, 0))
    return a


def hydrant():
    a = Asset("hydrant", 43)
    a.lathe([(0.2, 0), (0.2, 0.06), (0.14, 0.08), (0.14, 0.5), (0.18, 0.54), (0.14, 0.62), (0.05, 0.72), (0, 0.73)], color=RED, seg=10, angle=40)
    for s in (-1, 1):
        a.cyl(0.07, 0.12, (s * 0.12, 0, 0.38), LEMON, 0, 8, (0, s * UP, 0))
    return a


def mailbox():
    a = Asset("mailbox", 44)
    a.box((0.5, 0.45, 0.75), (0, 0, 0.62), NAVY, 0.1, 3)
    a.box((0.36, 0.05, 0.06), (0, -0.22, 0.8), INK, 0)
    a.box((0.3, 0.02, 0.2), (0, -0.23, 0.58), AMBER, 0)
    for x in (-0.18, 0.18):
        for y in (-0.15, 0.15):
            a.box((0.07, 0.07, 0.28), (x, y, 0.14), INK, 0)
    return a


def bus_stop():
    a = Asset("bus_stop", 45, reach=1.0)
    a.box((3.6, 1.5, 0.12), (0, 0, 2.35), ORANGE, 0.05, 1)
    a.box((3.3, 0.05, 1.7), (0, 0.6, 1.35), "#C9E6F0", 0)
    for x in (-1.65, 1.65):
        a.box((0.08, 0.08, 2.3), (x, 0.6, 1.15), NAVY, 0)
        a.box((0.08, 0.08, 2.3), (x, -0.5, 1.15), NAVY, 0)
    a.box((2.3, 0.45, 0.08), (-0.3, 0.3, 0.5), OAK, 0.02, 1)
    for x in (-1.2, 0.6):
        a.box((0.08, 0.35, 0.48), (x, 0.3, 0.24), NAVY, 0)
    a.box((0.1, 1.0, 1.5), (1.7, 0.05, 1.3), NAVY, 0)
    for s in (-1, 1):
        a.quad(0.84, 1.3, (1.7 + s * 0.06, 0.05, 1.3), "#FFE9B8", (0, 0, s * UP), glow=True, color2="#FF9D6B")
    a.cyl(0.04, 2.9, (-2.2, -0.4, 0), NAVY, 0, 6)
    a.cyl(0.3, 0.06, (-2.2, -0.4, 2.75), AMBER, 0, 14, (UP, 0, 0))
    a.text("T", 0.42, 0.03, (-2.2, -0.48, 2.75), INK, (UP, 0, 0), FONT)
    return a


def traffic_light():
    a = Asset("traffic_light", 46)
    a.cyl(0.07, 2.7, (0, 0, 0), NAVY, 0, 7)
    a.box((0.34, 0.26, 0.95), (0, -0.1, 2.7), INK, 0.05, 1)
    for k, c in enumerate(("#FF5A4A", "#FFC04A", "#5CE08A")):
        a.cyl(0.1, 0.05, (0, -0.22, 2.99 - k * 0.28), c, 0, 10, (UP, 0, 0), glow=k == 2)
    return a


def stall(name, seed, c1, goods):
    a = Asset(name, seed, reach=0.9)
    w = 2.6
    a.box((w, 1.1, 0.8), (0, 0, 0.4), OAK, 0.02, 1)
    for i in range(7):
        a.box((0.05, 1.12, 0.74), (-w / 2 + 0.17 + i * 0.375, 0, 0.4), WALNUT, 0)
    for x in (-w / 2 + 0.06, w / 2 - 0.06):
        for y in (-0.52, 0.55):
            a.box((0.08, 0.08, 2.3 if y > 0 else 2.0), (x, y, 1.1), WALNUT, 0)
    with a.push((0, 0.75, 0)):
        awning(a, w + 0.3, 2.5, c1, WHITE, 1.75, 0.5)
    for i in range(6):
        for k in range(2):
            x, y = -1.0 + i * 0.4, -0.25 + k * 0.45
            a.box((0.36, 0.4, 0.12), (x, y, 0.86 + k * 0.08), WALNUT, 0)
            for j in range(4):
                a.ball(0.085, (x - 0.08 + (j % 2) * 0.16, y - 0.08 + (j // 2) * 0.16, 0.95 + k * 0.08), goods[(i + k) % len(goods)], 1)
    a.caster().box((w, 1.6, 0.2), (0, 0, 2.2), bevel=0)
    a.caster().box((w, 1.0, 0.9), (0, 0, 0.45), bevel=0)
    return a


def food_truck():
    a = Asset("food_truck", 49, reach=0.9)
    a.box((4.2, 1.9, 1.7), (0.2, 0, 1.35), TEAL, 0.14, 2)
    a.box((4.22, 1.92, 0.3), (0.2, 0, 0.7), CREAM, 0)
    a.box((1.1, 1.8, 0.85), (-2.2, 0, 0.9), TEAL, 0.16, 2)
    a.box((0.8, 1.7, 0.7), (-2.05, 0, 1.6), GLASS, 0.1, 1, color2="#4E79AD")
    a.quad(2.2, 0.8, (0.5, -0.96, 1.5), "#FFE3AE", glow=True)
    a.box((2.5, 0.42, 0.08), (0.5, -1.12, 1.05), OAK, 0)
    with a.push((0.5, -0.95, 0)):
        awning(a, 2.6, 2.3, ORANGE, WHITE, 1.0, 0.3)
    a.text("TACOS", 0.42, 0.05, (0.4, -0.98, 2.55), CREAM, (UP, 0, 0), FONT)
    a.box((1.9, 0.1, 0.6), (0.4, -0.9, 2.55), RED, 0.03, 1)
    for x in (-1.6, 1.5):
        for y in (-0.9, 0.9):
            wheel(a, x, y, 0.38)
    a.torus(0.5, 0.13, (1.4, 0.3, 2.45), LEMON, 14, 6, (UP, 0, 0.5), arc=math.pi)
    a.caster().box((4.6, 1.9, 2.0), (0, 0, 1.2), bevel=0)
    return a


def fountain():
    a = Asset("fountain", 50, reach=1.0)
    a.lathe([(2.6, 0), (2.6, 0.5), (2.45, 0.6), (2.25, 0.6), (2.2, 0.2), (0, 0.2)], color=CREAM, seg=28, angle=40)
    a.cyl(2.25, 0.02, (0, 0, 0.42), "#6CC7E8", 0, 28)
    a.lathe([(0.5, 0), (0.3, 0.5), (0.25, 1.0), (1.2, 1.25), (1.25, 1.4), (1.1, 1.4), (0.3, 1.3), (0.22, 1.9), (0.6, 2.1), (0.62, 2.2), (0, 2.15)], (0, 0, 0.2), CREAM, 18, angle=40)
    a.cyl(1.1, 0.02, (0, 0, 1.56), "#8AD8F0", 0, 18)
    a.ball(0.34, (0, 0, 2.7), "#F6C64B", 2, scale=(1, 1.15, 0.9))
    a.ball(0.22, (0, -0.24, 3.0), "#F6C64B", 2)
    a.poly([(-0.1, 0), (0.1, 0), (0, 0.16)], 0.05, (0, -0.44, 3.0), ORANGE, (0, 0, 0), bevel=0)
    for i in range(10):
        t = i / 10 * TAU
        pts = [(math.cos(t) * r, math.sin(t) * r, z) for r, z in ((1.15, 1.62), (1.4, 1.7), (1.65, 1.4), (1.8, 0.85), (1.85, 0.44))]
        a.tube(pts, 0.05, "#D4F2FB", 4, sway=0.12)
    return a


def bandstand():
    a = Asset("bandstand", 51, reach=1.2)
    a.cyl(2.6, 0.45, (0, 0, 0), CREAM, 0.03, 8)
    a.cyl(2.45, 0.04, (0, 0, 0.45), OAK, 0, 8)
    for i in range(8):
        t = i / 8 * TAU
        x, y = math.cos(t) * 2.35, math.sin(t) * 2.35
        a.cyl(0.08, 2.3, (x, y, 0.45), NAVY, 0, 6)
        if i != 6:
            t2 = (i + 1) / 8 * TAU
            x2, y2 = math.cos(t2) * 2.35, math.sin(t2) * 2.35
            a.box((1.75, 0.06, 0.06), ((x + x2) / 2, (y + y2) / 2, 1.1), NAVY, 0, rot=(0, 0, math.atan2(y2 - y, x2 - x)))
        a.ball(0.1, (x * 0.96, y * 0.96, 2.6), WARM, 1, glow=True)
    a.lathe([(3.0, 0), (1.6, 0.8), (0.4, 1.5), (0, 1.9)], (0, 0, 2.7), ORANGE, 8, angle=20, color2=BRICK)
    a.caster().lathe([(3.0, 0), (0, 1.9)], (0, 0, 2.7), seg=8)
    a.ball(0.2, (0, 0, 4.7), LEMON, 1)
    return a


def hoop():
    a = Asset("hoop", 52)
    a.cyl(0.1, 3.2, (0, 0.6, 0), NAVY, 0.02, 8)
    a.box((0.1, 0.7, 0.1), (0, 0.3, 3.0), NAVY, 0)
    a.box((1.8, 0.07, 1.15), (0, 0, 3.1), WHITE, 0.03, 1)
    a.box((0.62, 0.08, 0.46), (0, -0.01, 2.95), ORANGE, 0)
    a.box((0.5, 0.09, 0.34), (0, -0.01, 2.95), WHITE, 0)
    a.torus(0.26, 0.025, (0, -0.34, 2.7), ORANGE, 14, 5)
    for i in range(10):
        t = i / 10 * TAU
        a.tube([(math.cos(t) * 0.26, -0.34 + math.sin(t) * 0.26, 2.7), (math.cos(t + 0.3) * 0.15, -0.34 + math.sin(t + 0.3) * 0.15, 2.3)], 0.01, WHITE, 3, sway=0.2)
    return a


def swing_set():
    a = Asset("swing_set", 53)
    for x in (-1.5, 1.5):
        for s in (-1, 1):
            a.tube([(x, s * 0.75, 0), (x, 0, 2.4)], 0.06, ORANGE, 6)
    a.tube([(-1.6, 0, 2.4), (1.6, 0, 2.4)], 0.07, NAVY, 6)
    for x in (-0.7, 0.7):
        for s in (-0.22, 0.22):
            a.tube([(x + s, 0, 2.4), (x + s, 0.1, 0.6)], 0.015, INK, 3)
        a.box((0.56, 0.24, 0.05), (x, 0.1, 0.58), RED if x < 0 else TEAL, 0.01, 1)
    return a


def slide():
    a = Asset("slide", 54)
    for x in (-0.5, 0.5):
        for y in (0.2, 1.2):
            a.box((0.1, 0.1, 2.9), (x, y, 1.45), NAVY, 0)
    a.box((1.1, 1.1, 0.1), (0, 0.7, 1.5), OAK, 0)
    a.lathe([(1.0, 0), (0, 0.9)], (0, 0.7, 2.8), RED, 4, (0, 0, math.pi / 4), angle=20)
    a.box((0.7, 2.6, 0.07), (0, -0.95, 0.85), LEMON, 0, rot=(0.55, 0, 0))
    for s in (-1, 1):
        a.box((0.07, 2.6, 0.22), (s * 0.36, -0.95, 0.93), AMBER, 0, rot=(0.55, 0, 0))
    for k in range(5):
        a.box((0.7, 0.06, 0.06), (0, 1.3, 0.3 + k * 0.28), ORANGE, 0)
    return a


def bike_rack():
    a = Asset("bike_rack", 55)
    for i, c in enumerate((RED, TEAL, AMBER)):
        x = -0.9 + i * 0.9
        a.torus(0.36, 0.035, (x, 0, 0.36), SLATE, 14, 5, (0, UP, 0), arc=math.pi)
        with a.push((x + 0.28, 0, 0.36), (0.0, 0.16, 0)):
            for y in (-0.52, 0.52):
                a.torus(0.34, 0.03, (0, y, 0), INK, 16, 4, (0, UP, 0))
            for p, q in (((0, -0.52, 0), (0, -0.36, 0.5)), ((0, 0.52, 0), (0, 0.12, 0.02)), ((0, 0.12, 0.02), (0, -0.38, 0.4)), ((0, 0.12, 0.02), (0, 0.26, 0.5)), ((0, 0.24, 0.42), (0, -0.38, 0.42)), ((0, 0.52, 0), (0, 0.24, 0.42))):
                a.tube([p, q], 0.028, c, 4)
            a.box((0.1, 0.26, 0.06), (0, 0.27, 0.53), INK, 0)
            a.box((0.44, 0.04, 0.04), (0, -0.36, 0.56), INK, 0)
    return a


def signpost():
    a = Asset("office_sign", 56, reach=0.8)
    a.box((3.4, 0.5, 0.35), (0, 0, 0.17), STONE, 0.05, 1)
    for x in (-1.3, 1.3):
        a.box((0.16, 0.16, 1.1), (x, 0, 0.8), NAVY, 0)
    a.box((3.5, 0.2, 1.05), (0, 0, 1.55), NAVY, 0.08, 2)
    a.box((3.28, 0.22, 0.83), (0, 0, 1.55), CREAM, 0.04, 1)
    for s in (-1, 1):
        a.text("T3 OFFICE", 0.56, 0.05, (0, s * 0.13, 1.55), NAVY, (UP, 0, 0 if s < 0 else math.pi), FONT)
    for i in range(9):
        a.ball(0.17, (-1.5 + i * 0.37, -0.32, 0.3), (LEAF, LIME, PINK, DEEP)[i % 4], 1, rough=0.3)
    a.box((3.5, 0.06, 0.06), (0, 0, 2.15), WARM, 0, glow=True)
    return a


def crane():
    a = Asset("crane", 57, reach=1.0)
    for z in range(9):
        for x, y in ((-0.4, -0.4), (0.4, -0.4), (0.4, 0.4), (-0.4, 0.4)):
            a.box((0.09, 0.09, 1.0), (x, y, 0.5 + z), AMBER, 0)
        for k in range(4):
            with a.push((0, 0, z + 0.5), (0, 0, k * UP)):
                a.box((1.25, 0.05, 0.05), (0, -0.4, 0), AMBER, 0, rot=(0, 0.9 if z % 2 else -0.9, 0))
    a.box((1.2, 1.2, 0.3), (0, 0, 0.15), STONE, 0)
    a.box((1.1, 1.1, 0.24), (0, 0, 9.1), INK, 0)
    a.box((0.8, 0.9, 1.0), (0.65, 0, 9.6), CREAM, 0.05, 1)
    a.quad(0.7, 0.6, (0.65, -0.46, 9.7), GLASS, glass=True)
    for i in range(9):
        x = -0.6 - i * 0.85
        for y in (-0.3, 0.3):
            a.box((0.86, 0.07, 0.07), (x - 0.42, y, 10.0), AMBER, 0)
        a.box((0.86, 0.07, 0.07), (x - 0.42, 0, 10.6), AMBER, 0)
        a.box((1.05, 0.05, 0.05), (x - 0.42, 0.15, 10.3), AMBER, 0, rot=(0, 0.62 if i % 2 else -0.62, 0))
        a.box((1.05, 0.05, 0.05), (x - 0.42, -0.15, 10.3), AMBER, 0, rot=(0, -0.62 if i % 2 else 0.62, 0))
    a.box((3.0, 0.6, 0.2), (2.0, 0, 10.1), AMBER, 0)
    a.box((1.0, 0.9, 1.1), (3.1, 0, 9.7), SLATE, 0.04, 1)
    a.box((0.12, 0.12, 1.9), (0, 0, 11.0), AMBER, 0)
    a.tube([(0, 0, 11.9), (-5.5, 0, 10.65)], 0.025, INK, 3)
    a.tube([(0, 0, 11.9), (3.2, 0, 10.2)], 0.025, INK, 3)
    a.ball(0.12, (0, 0, 12.0), "#FF6B57", 1, glow=True)
    with a.push((-5.4, 0, 0)):
        a.tube([(0, 0, 10.0), (0, 0, 6.3)], 0.02, INK, 3)
        for s in (-1, 1):
            a.tube([(0, 0, 6.3), (s * 0.9, 0, 5.3)], 0.018, INK, 3)
        a.box((2.2, 0.16, 1.7), (0, 0, 4.45), CREAM, 0.02, 1)
        a.box((2.3, 0.2, 0.12), (0, 0, 5.3), NAVY, 0)
        a.box((2.3, 0.2, 0.12), (0, 0, 3.6), AMBER, 0)
        a.quad(1.2, 0.9, (0, -0.1, 4.5), GLASS, glass=True)
    c = a.caster()
    c.box((0.7, 0.7, 9.0), (0, 0, 4.5), bevel=0)
    c.box((9.0, 0.5, 0.4), (-4.0, 0, 10.2), bevel=0)
    c.box((2.2, 0.2, 1.7), (-5.4, 0, 4.45), bevel=0)
    return a


def frame():
    a = Asset("site_frame", 58, reach=0.9)
    w = 3.2
    for i in range(5):
        a.box((0.11, 0.11, 2.3), (-w / 2 + i * w / 4, 0, 1.15), OAK, 0)
    for z in (0.06, 1.2, 2.3):
        a.box((w + 0.1, 0.13, 0.11), (0, 0, z), OAK, 0)
    a.box((1.6, 0.08, 1.1), (-0.8, 0.02, 0.62), CREAM, 0)
    a.box((0.8, 0.08, 1.0), (1.2, 0.02, 1.75), SKY, 0)
    return a


def scaffold():
    a = Asset("scaffold", 59, reach=0.9)
    for x in (-1.2, 1.2):
        for y in (-0.5, 0.5):
            a.box((0.06, 0.06, 3.1), (x, y, 1.55), SLATE, 0)
    for z in (1.2, 2.4):
        a.box((2.6, 1.1, 0.07), (0, 0, z), OAK, 0)
        a.box((2.5, 0.05, 0.05), (0, -0.5, z + 0.55), ORANGE, 0)
        a.box((2.5, 0.05, 0.05), (0, 0.5, z + 0.55), ORANGE, 0)
    a.box((2.8, 0.04, 0.05), (0, 0.5, 0.6), SLATE, 0, rot=(0, 0.45, 0))
    a.cyl(0.16, 0.24, (0.6, 0, 1.24), AMBER, 0, 9)
    a.box((0.5, 0.3, 0.22), (-0.6, 0.1, 2.55), RED, 0.03, 1)
    return a


def site_supplies():
    a = Asset("site_supplies", 60, reach=0.8)
    for z in range(3):
        for i in range(4 - z):
            a.box((2.2, 0.22, 0.12), (0, -0.4 + i * 0.26, 0.08 + z * 0.14), (OAK, SAND, OAK)[z], 0)
    with a.push((1.9, 0, 0)):
        for z in range(4):
            for i in range(3):
                for k in range(2):
                    a.box((0.32, 0.2, 0.13), (-0.34 + i * 0.34, -0.12 + k * 0.24, 0.07 + z * 0.14), blend(BRICK, ORANGE, 0.5 * ((i + z + k) % 3) / 2), 0)
    with a.push((-1.9, 0.1, 0)):
        for i in range(3):
            a.box((0.62, 0.4, 0.17), ((i % 2) * 0.1, 0, 0.09 + i * 0.17), CREAM, 0.06, 2)
    a.lathe([(0.3, 0), (0.3, 0.04), (0.16, 0.05), (0.05, 0.62), (0, 0.62)], (0.4, -1.0, 0), ORANGE, 10, angle=30)
    a.cyl(0.125, 0.1, (0.4, -1.0, 0.24), WHITE, 0, 10)
    return a


def blueprint():
    a = Asset("blueprint_table", 61, reach=0.8)
    for s in (-1, 1):
        for y in (-0.35, 0.35):
            a.tube([(s * 0.75, y, 0), (s * 0.55, 0, 0.8)], 0.035, WALNUT, 5)
    a.box((1.8, 1.0, 0.06), (0, 0, 0.83), OAK, 0.01, 1)
    a.box((1.35, 0.78, 0.012), (-0.08, 0, 0.87), "#2F63B0", 0)
    for p in ((-0.3, 0, 0.5, 0.02), (-0.3, 0.2, 0.5, 0.02), (0.15, 0.1, 0.02, 0.42), (-0.55, 0.05, 0.02, 0.4), (0.35, -0.1, 0.4, 0.02)):
        a.box((p[2], p[3], 0.006), (p[0], p[1], 0.879), WHITE, 0)
    a.cyl(0.05, 0.9, (-0.45, 0.42, 0.92), "#2F63B0", 0, 8, (0, UP, 0))
    a.lathe([(0.24, 0), (0.2, 0.02), (0.19, 0.12), (0.1, 0.2), (0, 0.21)], (0.66, -0.22, 0.86), AMBER, 12, angle=50)
    a.cyl(0.06, 0.12, (0.7, 0.25, 0.86), WHITE, 0, 8)
    return a


def barrier():
    a = Asset("barrier", 62)
    for z in (0.5, 0.85):
        for i in range(6):
            a.box((0.32, 0.06, 0.2), (-0.8 + i * 0.32, 0, z), ORANGE if i % 2 else WHITE, 0)
    for x in (-0.75, 0.75):
        a.box((0.07, 0.07, 1.0), (x, 0.05, 0.5), SLATE, 0)
        a.box((0.09, 0.6, 0.07), (x, 0.05, 0.04), SLATE, 0)
    a.ball(0.11, (-0.75, 0.05, 1.1), "#FFB03A", 1, glow=True)
    return a


def windmill():
    a = Asset("windmill", 63, reach=1.4)
    a.lathe([(2.3, 0), (1.45, 6.0), (1.5, 6.2), (1.3, 6.3), (0, 7.8)], color=CREAM, seg=8, angle=20, color2=SAND)
    a.lathe([(1.75, 0), (1.3, 0.9), (0, 1.9)], (0, 0, 6.1), NAVY, 8, angle=20)
    a.caster().lathe([(2.3, 0), (1.45, 6.0), (0, 8)], seg=6)
    with a.push((0, -2.28, 0)):
        door(a, 0, 1.0, 1.8, ORANGE)
    for z in (3.0, 4.8):
        with a.push((0, -2.25 + z * 0.13, 0)):
            window(a, 0, z, 0.6, 0.8, WALNUT)
    with a.push((0, -1.9, 6.6), (0, 0.5, 0)):
        a.cyl(0.2, 0.6, (0, 0.4, 0), WALNUT, 0, 8, (UP, 0, 0))
        for k in range(4):
            with a.push((0, 0, 0), (0, k * UP, 0)):
                a.box((0.12, 0.1, 4.4), (0, -0.1, 2.2), WALNUT, 0)
                a.box((0.95, 0.04, 3.3), (0.5, -0.1, 2.6), WHITE, 0)
                for j in range(6):
                    a.box((1.0, 0.06, 0.06), (0.5, -0.12, 1.1 + j * 0.6), OAK, 0)
    return a


def balloon():
    a = Asset("balloon", 64, ao=0)
    n = 12
    profile = [(0.45, -1.6), (1.0, -0.9), (1.75, 0.2), (1.95, 1.1), (1.7, 2.1), (0.95, 2.9), (0, 3.2)]
    for i in range(n):
        pts = []
        c = (ORANGE, CREAM, NAVY, CREAM)[i % 4]
        for (r1, z1), (r2, z2) in zip(profile, profile[1:]):
            t1, t2 = i / n * TAU, (i + 1) / n * TAU
            p = [(math.cos(t1) * r1, math.sin(t1) * r1, z1), (math.cos(t2) * r1, math.sin(t2) * r1, z1), (math.cos(t2) * r2, math.sin(t2) * r2, z2), (math.cos(t1) * r2, math.sin(t1) * r2, z2)]
            bm = bmesh.new()
            vs = [bm.verts.new(q) for q in (p if r2 > 0 else p[:3])]
            bm.faces.new(vs)
            bm.normal_update()
            ns = []
            for q in (p if r2 > 0 else p[:3]):
                ns.append(Vector((q[0], q[1], (q[2] - 0.9) * 0.7)).normalized())
            bm.verts.index_update()
            a.emit(bm, c, normals=ns)
    a.box((0.7, 0.7, 0.55), (0, 0, -2.7), OAK, 0.05, 1)
    for x in (-0.3, 0.3):
        for y in (-0.3, 0.3):
            a.tube([(x, y, -2.45), (x * 1.3, y * 1.3, -1.55)], 0.015, INK, 3)
    return a


def fence():
    a = Asset("fence", 65)
    for i in range(3):
        a.box((0.11, 0.11, 0.95), (-1.0 + i, 0, 0.47), WHITE, 0.02, 1)
    for z in (0.4, 0.72):
        a.box((3.0, 0.06, 0.12), (0, 0, z), WHITE, 0)
    return a


def hay():
    a = Asset("hay", 66)
    a.cyl(0.6, 1.0, (0, 0.5, 0.6), "#E9C468", 0.05, 14, (UP, 0, 0))
    a.torus(0.35, 0.03, (0, -0.51, 0.6), WALNUT, 14, 4, (UP, 0, 0))
    return a


def bird():
    a = Asset("bird", 67, ao=0)
    a.ball(0.12, (0, 0, 0), WHITE, 1, scale=(0.8, 1.6, 0.8))
    for s in (-1, 1):
        a.poly([(0, -0.1), (s * 0.55, 0.05), (s * 0.5, 0.14), (0, 0.12)][:: s], 0.015, (0, 0, 0.03), WHITE, (0, -s * 0.3, 0), bevel=0, color2=SLATE)
    return a


KIT = [
    bakery, books, ramen, cafe, records, flowers, cinema, hotel, pizza, arcade, flats, flats_b, house, townhall, tower_a, tower_b, tower_c,
    lambda: skyline("far_a", 71, 7, 7, 22, PLASTER, "spire"),
    lambda: skyline("far_b", 72, 9, 8, 17, PLASTER, "step"),
    lambda: skyline("far_c", 73, 6, 6, 21, PLASTER, "step"),
    lambda: skyline("far_d", 74, 10, 8, 13, PLASTER, "dome"),
    lambda: car("car_hatch", "hatch"), lambda: car("car_wagon", "wagon"), lambda: car("car_taxi", "taxi"), lambda: car("car_van", "van"), tram,
    lambda: person("person_a", 80, "#4A3226", "bag"), lambda: person("person_b", 81, "#E7B65A", "hat"), lambda: person("person_c", 82, "#2B2B3A", "coffee"), lambda: person("person_d", 83, "#B5533C", "none"),
    lamp, bench, hydrant, mailbox, bus_stop, traffic_light,
    lambda: stall("stall_fruit", 47, ORANGE, (RED, LEMON, "#8CC859", ORANGE)), lambda: stall("stall_craft", 48, TEAL, (LILAC, CREAM, PINK, SKY)),
    food_truck, fountain, bandstand, hoop, swing_set, slide, bike_rack, signpost, crane, frame, scaffold, site_supplies, blueprint, barrier, windmill, balloon, fence, hay, bird,
]

if __name__ == "__main__":
    export_kit(KIT, sys.argv[sys.argv.index("--") + 1])
