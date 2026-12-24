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


KIT = [
    lambda: car("car_hatch", "hatch"), lambda: car("car_wagon", "wagon"), lambda: car("car_taxi", "taxi"), lambda: car("car_van", "van"), tram,
    lamp, bench, hydrant, mailbox, traffic_light,
    lambda: stall("stall_fruit", 47, ORANGE, (RED, LEMON, "#8CC859", ORANGE)), lambda: stall("stall_craft", 48, TEAL, (LILAC, CREAM, PINK, SKY)),
    food_truck, fountain, bandstand, hoop, swing_set, slide, bike_rack, signpost, crane, frame, scaffold, site_supplies, blueprint, barrier, windmill, balloon, fence, hay,
]

if __name__ == "__main__":
    export_kit(KIT, sys.argv[sys.argv.index("--") + 1])
