import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import TAU, Asset, blend, export_kit
from palette import *

UP = math.pi / 2
FONT = os.environ["WORLD_FONT"]
W = 1.6
BOOKS = (RED, TEAL, AMBER, NAVY, CREAM, ORANGE, "#7D6BC4", MINT, PINK)


def skirt(a):
    a.box((W, 0.2, 0.44), (0, 0, 0.22), CREAM, 0)
    a.box((W, 0.25, 0.1), (0, 0, 0.05), NAVY, 0)
    for s in (-1, 1):
        a.box((W - 0.24, 0.02, 0.2), (0, s * 0.105, 0.26), PLASTER, 0)


def low():
    a = Asset("wall_low", 1)
    skirt(a)
    a.box((W, 0.24, 0.045), (0, 0, 0.455), AMBER, 0)
    a.box((W, 0.3, 0.08), (0, 0, 0.515), NAVY, 0.015, 1)
    return a


def mid():
    a = Asset("wall_mid", 2)
    skirt(a)
    a.box((W, 0.24, 0.045), (0, 0, 0.455), AMBER, 0)
    for i in range(8):
        a.box((0.055, 0.1, 0.42), (-W / 2 + (i + 0.5) * W / 8, 0, 0.68), NAVY, 0)
    a.box((W, 0.26, 0.09), (0, 0, 0.92), OAK, 0.02, 1)
    return a


def tall_shell(a):
    a.box((W, 0.2, 0.78), (0, 0, 0.39), "#DCE6EE", 0)
    a.box((W, 0.26, 0.13), (0, 0, 0.065), NAVY, 0)
    n = 4
    for i in range(n):
        x = -W / 2 + (i + 0.5) * W / n
        for s in (-1, 1):
            a.box((W / n - 0.09, 0.02, 0.46), (x, s * 0.108, 0.43), "#EEF3F5", 0)
    a.box((W, 0.27, 0.07), (0, 0, 0.81), AMBER, 0)
    a.box((W, 0.26, 0.2), (0, 0, 2.42), NAVY, 0)
    a.box((W, 0.34, 0.08), (0, 0, 2.54), CREAM, 0.02, 1)
    a.box((W, 0.3, 0.035), (0, 0, 2.31), AMBER, 0)


def tall():
    a = Asset("wall_tall", 3)
    tall_shell(a)
    a.box((W, 0.17, 1.5), (0, 0, 1.58), CREAM, 0, color2="#EFDDBF")
    return a


def tall_window():
    a = Asset("wall_window", 4)
    tall_shell(a)
    w, z0, z1 = 1.24, 0.98, 2.2
    a.box((W, 0.17, z0 - 0.84), (0, 0, (z0 + 0.84) / 2), CREAM, 0)
    a.box((W, 0.17, 2.32 - z1), (0, 0, (2.32 + z1) / 2), CREAM, 0)
    for s in (-1, 1):
        a.box(((W - w) / 2, 0.17, z1 - z0), (s * (W + w) / 4, 0, (z0 + z1) / 2), CREAM, 0)
        a.box((0.07, 0.24, z1 - z0 + 0.1), (s * w / 2, 0, (z0 + z1) / 2), NAVY, 0)
    for s, side in ((-1, 0), (1, math.pi)):
        a.quad(w, z1 - z0, (0, s * 0.012, (z0 + z1) / 2), "#BFE2F5", (0, 0, side), glass=True, color2="#8CC4EA")
    for z in (z0, z1):
        a.box((w + 0.12, 0.24, 0.07), (0, 0, z), NAVY, 0)
    for x in (-w / 6, w / 6):
        a.box((0.04, 0.08, z1 - z0), (x, 0, (z0 + z1) / 2), NAVY, 0)
    a.box((w, 0.08, 0.04), (0, 0, z0 + 0.8), NAVY, 0)
    a.box((w + 0.2, 0.3, 0.06), (0, -0.12, z0 - 0.02), OAK, 0.015, 1)
    c = a.caster()
    c.box((W, 0.2, z0), (0, 0, z0 / 2), bevel=0)
    c.box((W, 0.2, 2.54 - z1), (0, 0, (2.54 + z1) / 2), bevel=0)
    for x, t in ((-0.71, 0.18), (0.71, 0.18), (-w / 6, 0.06), (w / 6, 0.06)):
        c.box((t, 0.2, 1.3), (x, 0, 1.6), bevel=0)
    return a


def post():
    a = Asset("post", 5)
    a.box((0.3, 0.3, 1.02), (0, 0, 0.51), NAVY, 0.03, 1)
    a.box((0.36, 0.36, 0.12), (0, 0, 0.06), INK, 0)
    a.box((0.36, 0.36, 0.06), (0, 0, 1.03), AMBER, 0.01, 1)
    a.box((0.2, 0.2, 0.2), (0, 0, 1.17), WARM, 0.04, 1, glow=True)
    a.box((0.26, 0.26, 0.05), (0, 0, 1.29), NAVY, 0.01, 1)
    return a


def portal():
    a = Asset("portal", 6)
    for s in (-1, 1):
        a.box((0.26, 0.34, 2.5), (s * 1.28, 0, 1.25), NAVY, 0.02, 1)
        a.box((0.32, 0.4, 0.16), (s * 1.28, 0, 0.08), INK, 0)
        a.box((0.06, 0.36, 2.2), (s * 1.12, 0, 1.2), AMBER, 0)
        for y in (-1, 1):
            a.box((0.13, 0.12, 0.3), (s * 1.28, y * 0.23, 1.75), WARM, 0.03, 1, glow=True)
            a.box((0.17, 0.14, 0.05), (s * 1.28, y * 0.23, 1.93), INK, 0)
    a.box((2.9, 0.38, 0.36), (0, 0, 2.5), NAVY, 0.03, 1)
    a.box((3.02, 0.46, 0.08), (0, 0, 2.72), CREAM, 0.02, 1)
    a.box((2.9, 0.4, 0.04), (0, 0, 2.33), AMBER, 0)
    return a


def books(a, x0, x1, y, z, h=0.3, depth=0.2):
    x = x0
    while x < x1 - 0.05:
        t = a.rng.uniform(0.045, 0.085)
        if a.rng.random() < 0.09:
            x += 0.1
            continue
        k = a.rng.uniform(0.68, 1.0) * h
        a.box((t - 0.006, depth, k), (x + t / 2, y, z + k / 2), BOOKS[a.rng.randrange(len(BOOKS))], 0)
        x += t


def wall_books():
    a = Asset("wall_books", 7, reach=0.5)
    for k in range(2):
        z = 1.2 + k * 0.52
        a.box((1.5, 0.27, 0.05), (0, -0.1, z), OAK, 0.01, 1)
        for s in (-1, 1):
            a.box((0.04, 0.2, 0.16), (s * 0.55, -0.07, z - 0.1), NAVY, 0)
        books(a, -0.7, 0.25 if k else 0.7, -0.1, z + 0.025, 0.34)
    a.ball(0.12, (0.5, -0.1, 1.87), "#7CF0C5", 2)
    a.box((0.22, 0.2, 0.05), (0.5, -0.1, 1.77), INK, 0)
    return a


def frame(a, x, z, w, h, color, art):
    a.box((w, 0.05, h), (x, -0.02, z), color, 0)
    a.box((w - 0.08, 0.055, h - 0.08), (x, -0.025, z), WHITE, 0)
    with a.push((x, -0.055, z)):
        art(w - 0.16, h - 0.16)


def wall_gallery():
    a = Asset("wall_gallery", 8, reach=0.4)

    def sunset(w, h):
        a.quad(w, h, color="#FFC46B", color2=PINK)
        a.cyl(min(w, h) * 0.24, 0.01, (0, 0, 0.02), CREAM, 0, 18, (UP, 0, 0))
        a.quad(w, h * 0.3, (0, -0.012, -h * 0.35), NAVY)

    def blocks(w, h):
        a.quad(w, h, color=SKY)
        for i in range(4):
            k = (0.5, 0.8, 0.62, 0.4)[i] * h
            a.quad(w / 4 - 0.015, k, (-w * 0.375 + i * w / 4, -0.01, k / 2 - h / 2), (NAVY, ORANGE, TEAL, AMBER)[i])

    def rings(w, h):
        a.quad(w, h, color=NAVY)
        for i, c in enumerate((ORANGE, CREAM, TEAL)):
            a.cyl(min(w, h) * (0.44 - i * 0.13), 0.008 + i * 0.004, color=c, bevel=0, seg=18, rot=(UP, 0, 0))

    frame(a, -0.42, 1.62, 0.62, 0.82, OAK, sunset)
    frame(a, 0.22, 1.84, 0.54, 0.42, INK, blocks)
    frame(a, 0.2, 1.36, 0.44, 0.44, AMBER, rings)
    return a


def wall_cork():
    a = Asset("wall_cork", 9, reach=0.4)
    a.box((1.5, 0.05, 0.98), (0, -0.02, 1.58), OAK, 0.01, 1)
    a.box((1.38, 0.06, 0.86), (0, -0.025, 1.58), "#D9A878", 0)
    for i in range(17):
        x = -0.56 + (i % 6) * 0.222 + a.rng.uniform(-0.03, 0.03)
        z = 1.84 - (i // 6) * 0.26 + a.rng.uniform(-0.03, 0.03)
        a.box((0.16, 0.01, 0.16), (x, -0.062, z), (LEMON, PINK, MINT, SKY, WHITE, ORANGE)[a.rng.randrange(6)], 0, rot=(0, a.rng.uniform(-0.16, 0.16), 0))
        a.ball(0.014, (x, -0.075, z + 0.06), RED, 0)
    a.tube([(-0.45, -0.08, 1.84), (0.1, -0.08, 1.6), (0.52, -0.08, 1.84)], 0.007, RED, 3)
    return a


def wall_board():
    a = Asset("wall_board", 10, reach=0.4)
    a.box((2.0, 0.05, 1.12), (0, -0.02, 1.62), SLATE, 0.01, 1)
    a.box((1.9, 0.06, 1.02), (0, -0.025, 1.62), WHITE, 0)
    with a.push((0, -0.06, 1.62)):
        for x, z, c in ((-0.65, 0.28, NAVY), (0, 0.28, ORANGE), (0.65, 0.28, TEAL), (-0.32, -0.12, TEAL), (0.34, -0.12, NAVY)):
            for dx, dz, w, h in ((0, 0.11, 0.42, 0.018), (0, -0.11, 0.42, 0.018), (-0.21, 0, 0.018, 0.22), (0.21, 0, 0.018, 0.22)):
                a.box((w, 0.008, h), (x + dx, 0, z + dz), c, 0)
            a.box((0.24, 0.008, 0.02), (x, 0, z), c, 0)
        for p, q in (((-0.65, 0.17), (-0.34, -0.01)), ((0, 0.17), (-0.3, -0.01)), ((0.02, 0.17), (0.32, -0.01)), ((0.65, 0.17), (0.36, -0.01))):
            a.tube([(p[0], 0, p[1]), (q[0], 0, q[1])], 0.009, INK, 3)
        a.box((0.4, 0.008, 0.02), (0.6, 0, -0.36), RED, 0)
    a.box((1.2, 0.1, 0.04), (0, -0.07, 1.08), SLATE, 0)
    for i, c in enumerate((RED, NAVY, TEAL)):
        a.cyl(0.018, 0.13, (-0.3 + i * 0.2, -0.08, 1.11), c, 0, 6, (0, UP, 0))
    return a


def wall_clock():
    a = Asset("wall_clocks", 11, reach=0.4)
    for i, (h, m, label) in enumerate(((0.9, 2.4, "SF"), (3.4, 2.4, "KYIV"), (5.2, 2.4, "TOKYO"))):
        x = -0.55 + i * 0.55
        a.cyl(0.23, 0.07, (x, 0.0, 1.72), (NAVY, ORANGE, TEAL)[i], 0.01, 20, (UP, 0, 0))
        a.cyl(0.19, 0.075, (x, 0.0, 1.72), WHITE, 0, 20, (UP, 0, 0))
        for t, l, w in ((h, 0.1, 0.022), (m, 0.15, 0.014)):
            a.box((w, 0.008, l), (x + math.sin(t) * l / 2, -0.082, 1.72 + math.cos(t) * l / 2), INK, 0, rot=(0, t, 0))
        a.text(label, 0.13, 0.012, (x, -0.02, 1.36), NAVY, (UP, 0, 0), FONT)
    return a


def neon(name, seed, string, color, frame_color):
    a = Asset(name, seed, ao=0)
    a.text(string, 0.5, 0.05, (0, -0.07, 1.62), color, (UP, 0, 0), FONT, glow=True)
    w = 0.19 * len(string) + 0.42
    for z in (1.24, 2.0):
        a.box((w * 2, 0.035, 0.035), (0, -0.06, z), frame_color, 0, glow=True)
    for s in (-1, 1):
        a.box((0.035, 0.035, 0.76), (s * w, -0.06, 1.62), frame_color, 0, glow=True)
    return a


def wall_boards():
    a = Asset("wall_decks", 14, reach=0.4)
    for i, (c1, c2) in enumerate(((ORANGE, CREAM), (TEAL, LEMON), (NAVY, PINK))):
        x = -0.4 + i * 0.4
        with a.push((x, -0.04, 1.58), (0, 0.06 * (i - 1), 0)):
            a.box((0.24, 0.035, 1.0), (0, 0, 0), c1, 0.012, 1)
            for z in (0.5, -0.5):
                a.cyl(0.12, 0.035, (0, 0.0175, z), c1, 0, 12, (UP, 0, 0))
            a.box((0.24, 0.04, 0.16), (0, 0, 0.14), c2, 0)
            a.box((0.1, 0.045, 0.5), (0, 0, -0.18), c2, 0)
    return a


def bookcase():
    a = Asset("bookcase", 20, reach=0.6)
    w, h = 1.3, 1.95
    a.box((w, 0.4, 0.1), (0, 0.02, 0.05), INK, 0)
    a.box((w, 0.03, h), (0, 0.2, h / 2), blend(NAVY, INK, 0.3), 0)
    for s in (-1, 1):
        a.box((0.06, 0.4, h), (s * (w / 2), 0.02, h / 2), NAVY, 0)
    for k in range(5):
        a.box((w, 0.4, 0.05), (0, 0.02, 0.1 + k * 0.46), NAVY if k in (0, 4) else OAK, 0)
        if k < 4:
            if k % 2:
                books(a, -w / 2 + 0.05, 0.1, 0.0, 0.13 + k * 0.46, 0.36, 0.26)
                a.box((0.34, 0.3, 0.26), (0.36, 0.0, 0.26 + k * 0.46), (ORANGE, TEAL)[k // 2], 0.02, 1)
            else:
                books(a, -0.1, w / 2 - 0.05, 0.0, 0.13 + k * 0.46, 0.36, 0.26)
                a.ball(0.14, (-0.36, 0.0, 0.27 + k * 0.46), (AMBER, "#7CF0C5", PINK)[k // 2], 2)
    a.box((0.42, 0.3, 0.2), (-0.3, 0, h + 0.12), OAK, 0.02, 1)
    a.ball(0.16, (0.35, 0, h + 0.14), LEAF, 1, rough=0.3)
    return a


def server_rack():
    a = Asset("server_rack", 21, reach=0.5)
    a.box((0.86, 0.8, 1.9), (0, 0.1, 0.95), INK, 0.03, 1)
    a.box((0.72, 0.04, 1.72), (0, -0.31, 0.97), "#33466F", 0)
    for r in range(11):
        z = 0.2 + r * 0.15
        a.box((0.68, 0.04, 0.12), (0, -0.33, z), (SLATE, NAVY)[r % 2], 0)
        for i in range(6):
            a.box((0.026, 0.02, 0.026), (-0.29 + i * 0.05, -0.36, z), ("#7CF0C5", "#7CF0C5", "#FFB347", "#6FC8FF")[a.rng.randrange(4)], 0, glow=True)
        for i in range(5):
            a.box((0.04, 0.01, 0.06), (0.06 + i * 0.055, -0.355, z), INK, 0)
    a.tube([(0.2, 0.3, 1.9), (0.3, 0.4, 2.1), (0.5, 0.45, 1.6), (0.5, 0.42, 0.1)], 0.028, ORANGE, 5)
    a.tube([(0.1, 0.3, 1.9), (0.35, 0.36, 2.2), (0.56, 0.4, 1.5), (0.58, 0.4, 0.1)], 0.028, TEAL, 5)
    return a


def water_cooler():
    a = Asset("water_cooler", 22, reach=0.5)
    a.box((0.46, 0.44, 0.95), (0, 0, 0.48), CREAM, 0.05, 2)
    a.box((0.34, 0.03, 0.3), (0, -0.22, 0.62), SLATE, 0)
    for s, c in ((-1, "#5BB6F0"), (1, RED)):
        a.box((0.06, 0.07, 0.05), (s * 0.08, -0.25, 0.7), c, 0)
    a.lathe([(0.08, 0), (0.1, 0.08), (0.19, 0.14), (0.19, 0.5), (0.15, 0.56), (0, 0.56)], (0, 0, 0.94), "#A8DDF5", 14, angle=50, color2="#6CB9EA")
    a.cyl(0.05, 0.3, (0.3, -0.05, 0.5), WHITE, 0, 8)
    return a


def coat_rack():
    a = Asset("coat_rack", 23, reach=0.5)
    a.cyl(0.26, 0.05, (0, 0, 0), WALNUT, 0.01, 12)
    a.cyl(0.03, 1.8, (0, 0, 0.04), WALNUT, 0, 7)
    for k in range(4):
        t = k * UP + 0.4
        a.tube([(0, 0, 1.62), (math.cos(t) * 0.2, math.sin(t) * 0.2, 1.6), (math.cos(t) * 0.26, math.sin(t) * 0.26, 1.72)], 0.018, WALNUT, 5)
    for t, c, h in ((0.4, AMBER, 0.95), (0.4 + UP, TEAL, 0.8), (0.4 + math.pi, RED, 0.6)):
        a.lathe([(0.05, 0), (0.17, -0.12), (0.15, -h * 0.55), (0.2, -h), (0.0, -h)], (math.cos(t) * 0.2, math.sin(t) * 0.2, 1.68), c, 8, scale=(1, 0.75, 1), color2=blend(c, INK, 0.25), angle=60, sway=0.05)
    a.ball(0.15, (0.0, 0, 1.92), NAVY, 2, scale=(1, 1, 0.7))
    a.cyl(0.2, 0.02, (0.05, -0.02, 1.86), NAVY, 0, 12)
    return a


def boxes():
    a = Asset("boxes", 24, reach=0.6)
    for x, y, z, s, r, c in ((0, 0, 0, 0.62, 0.1, "#D7A46C"), (0.55, -0.05, 0, 0.46, -0.3, "#E0B27C"), (0.06, 0.02, 0.5, 0.44, 0.5, "#CF9A60")):
        with a.push((x, y, z), (0, 0, r)):
            a.box((s, s * 0.85, s * 0.8), (0, 0, s * 0.4), c, 0.012, 1)
            a.box((0.09, s * 0.86, 0.006), (0, 0, s * 0.8 + 0.002), CREAM, 0)
            a.box((0.09, 0.006, 0.12), (0, -s * 0.43, s * 0.74), CREAM, 0)
            a.box((0.16, 0.006, 0.1), (s * 0.2, -s * 0.43, s * 0.25), NAVY, 0)
    return a


def beanbag(name, seed, color, accent):
    a = Asset(name, seed, reach=0.6)
    a.lathe([(0, 0), (0.4, 0.01), (0.52, 0.14), (0.5, 0.32), (0.34, 0.52), (0.14, 0.7), (0.05, 0.75), (0, 0.76)], color=color, seg=14, angle=80, wobble=0.12, color2=blend(color, INK, 0.25))
    a.ball(0.3, (0, -0.16, 0.36), blend(color, WHITE, 0.12), 2, scale=(1.1, 1, 0.5))
    a.box((0.42, 0.14, 0.32), (0.05, -0.05, 0.62), accent, 0.06, 2, rot=(-0.5, 0.1, 0.1))
    return a


def bench_seat():
    a = Asset("bench_seat", 27, reach=0.5)
    a.box((1.5, 0.5, 0.34), (0, 0, 0.18), OAK, 0.02, 1)
    for i in range(3):
        a.box((0.46, 0.03, 0.24), (-0.49 + i * 0.49, -0.25, 0.17), blend(OAK, WALNUT, 0.35), 0)
        a.box((0.1, 0.03, 0.03), (-0.49 + i * 0.49, -0.27, 0.23), INK, 0)
    a.box((1.46, 0.48, 0.13), (0, 0, 0.41), NAVY, 0.05, 2)
    a.box((0.4, 0.15, 0.36), (-0.5, 0.12, 0.62), AMBER, 0.06, 2, rot=(-0.3, 0.1, 0.1))
    a.box((0.36, 0.15, 0.32), (0.45, 0.12, 0.6), CREAM, 0.06, 2, rot=(-0.3, -0.1, -0.1))
    return a


def guitar():
    a = Asset("guitar", 28, reach=0.4)
    a.tube([(-0.25, -0.12, 0), (0, 0.05, 0.42), (0.25, -0.12, 0)], 0.018, INK, 5)
    a.tube([(0, 0.05, 0.42), (0, 0.3, 0)], 0.018, INK, 5)
    with a.push((0, -0.05, 0.42), (-0.2, 0, 0)):
        for z, r in ((0, 0.22), (0.26, 0.165)):
            a.cyl(r, 0.1, (0, 0.05, z), ORANGE, 0.015, 16, (UP, 0, 0))
        a.box((0.2, 0.1, 0.2), (0, 0, 0.14), ORANGE, 0)
        a.cyl(0.07, 0.105, (0, 0.05, 0.16), INK, 0, 12, (UP, 0, 0))
        a.box((0.055, 0.045, 0.72), (0, -0.02, 0.72), WALNUT, 0)
        a.box((0.09, 0.04, 0.17), (0, -0.01, 1.12), INK, 0.01, 1)
        a.box((0.15, 0.02, 0.03), (0, -0.06, -0.06), INK, 0)
        for i in range(4):
            a.box((0.004, 0.004, 1.05), (-0.018 + i * 0.012, -0.055, 0.45), WHITE, 0)
    return a


def telescope():
    a = Asset("telescope", 29, reach=0.5)
    for k in range(3):
        t = k / 3 * TAU + 0.4
        a.tube([(0, 0, 0.95), (math.cos(t) * 0.42, math.sin(t) * 0.42, 0)], 0.022, WALNUT, 5)
    a.ball(0.07, (0, 0, 0.98), AMBER, 1)
    with a.push((0, 0, 1.05), (0.55, 0, 0)):
        a.cyl(0.09, 0.8, (0, 0.35, 0), NAVY, 0.01, 12, (UP, 0, 0))
        a.cyl(0.115, 0.18, (0, -0.42, 0), AMBER, 0.01, 12, (UP, 0, 0))
        a.cyl(0.05, 0.2, (0, 0.52, 0), INK, 0, 8, (UP, 0, 0))
    return a


def globe():
    a = Asset("globe", 30, reach=0.5)
    a.cyl(0.24, 0.05, (0, 0, 0), WALNUT, 0.01, 12)
    a.cyl(0.03, 0.5, (0, 0, 0.04), WALNUT, 0, 7)
    a.ball(0.3, (0, 0, 0.86), "#6DB9E8", 3)
    for x, y, z, s in ((0.1, -0.2, 0.95, 0.15), (-0.2, -0.12, 0.8, 0.13), (0.15, 0.2, 0.82, 0.16), (-0.1, 0.12, 1.05, 0.12)):
        a.ball(s, (x * 0.86, y * 0.86, 0.86 + (z - 0.86) * 0.86), LEAF, 2, rough=0.45, scale=(1, 1, 0.9))
    a.torus(0.36, 0.018, (0, 0, 0.86), AMBER, 20, 5, (UP, 0.4, 0), arc=math.pi * 1.2)
    return a


def duck():
    a = Asset("rubber_duck", 31, reach=0.5)
    y = "#FFCB3D"
    a.ball(0.42, (0, 0.06, 0.36), y, 3, scale=(1, 1.2, 0.8))
    a.ball(0.29, (0, -0.24, 0.86), y, 3)
    a.ball(0.17, (0, 0.54, 0.56), y, 2, scale=(0.8, 1, 0.8), rot=(0.6, 0, 0))
    for s in (-1, 1):
        a.ball(0.22, (s * 0.38, 0.14, 0.42), blend(y, ORANGE, 0.3), 2, scale=(0.35, 1.2, 0.7), rot=(-0.3, 0, 0))
        a.ball(0.045, (s * 0.13, -0.49, 0.94), INK, 1)
    a.ball(0.12, (0, -0.52, 0.82), ORANGE, 2, scale=(1.3, 1, 0.42))
    a.box((0.9, 0.9, 0.08), (0, 0.04, 0.04), NAVY, 0.02, 1)
    return a


def printer():
    a = Asset("printer", 32, reach=0.5)
    a.box((0.95, 0.55, 0.62), (0, 0, 0.32), CREAM, 0.02, 1)
    for k in range(3):
        a.box((0.86, 0.02, 0.16), (0, -0.28, 0.13 + k * 0.19), PLASTER, 0)
        a.box((0.2, 0.03, 0.025), (0, -0.3, 0.15 + k * 0.19), NAVY, 0)
    a.box((0.7, 0.48, 0.28), (0, 0, 0.78), SLATE, 0.04, 2)
    a.box((0.5, 0.3, 0.03), (0, -0.3, 0.7), WHITE, 0, rot=(0.15, 0, 0))
    a.box((0.46, 0.05, 0.36), (0, 0.18, 1.02), WHITE, 0, rot=(-0.25, 0, 0))
    a.box((0.1, 0.02, 0.04), (0.24, -0.245, 0.86), "#7CF0C5", 0, glow=True)
    return a


def vinyl():
    a = Asset("vinyl_crate", 33, reach=0.5)
    for k in range(2):
        a.box((0.56, 0.5, 0.06), (k * 0.6 - 0.3, 0, 0.03), WALNUT, 0)
        for s in (-1, 1):
            a.box((0.56, 0.035, 0.34), (k * 0.6 - 0.3, s * 0.23, 0.2), OAK, 0)
            a.box((0.035, 0.5, 0.34), (k * 0.6 - 0.3 + s * 0.27, 0, 0.2), OAK, 0)
        for i in range(8):
            a.box((0.44, 0.022, 0.44), (k * 0.6 - 0.3, -0.18 + i * 0.05, 0.28), BOOKS[(i * 3 + k) % 9], 0, rot=(-0.16, 0, 0))
    return a


def tool_cart():
    a = Asset("snack_cart", 34, reach=0.5)
    for z in (0.22, 0.58, 0.94):
        a.box((0.95, 0.5, 0.05), (0, 0, z), ORANGE, 0.01, 1)
        a.box((0.95, 0.03, 0.1), (0, -0.24, z + 0.05), ORANGE, 0)
    for x in (-0.45, 0.45):
        for y in (-0.22, 0.22):
            a.box((0.04, 0.04, 0.9), (x, y, 0.52), NAVY, 0)
            a.ball(0.055, (x, y, 0.05), INK, 1)
    for i in range(6):
        a.cyl(0.055, 0.2, (-0.36 + i * 0.14, 0.05, 0.96), (RED, LEMON, TEAL, WHITE, PINK, NAVY)[i], 0.01, 8)
        a.box((0.11, 0.2, 0.14), (-0.36 + i * 0.14, 0, 0.68), (AMBER, MINT, RED, SKY, CREAM, LILAC)[i], 0.01, 1)
    for i in range(7):
        a.ball(0.07, (-0.34 + i * 0.11, 0.02 * (i % 2), 0.31), (RED, ORANGE, "#8CC859")[i % 3], 1)
    return a


def scooter():
    a = Asset("scooter", 35, reach=0.4)
    a.box((0.17, 0.85, 0.05), (0, 0.05, 0.16), NAVY, 0.02, 1)
    for y in (-0.5, 0.52):
        a.cyl(0.11, 0.05, (-0.025, y, 0.11), INK, 0.01, 12, (0, UP, 0))
        a.cyl(0.05, 0.06, (-0.03, y, 0.11), AMBER, 0, 8, (0, UP, 0))
    a.tube([(0, -0.47, 0.12), (0, -0.36, 1.02)], 0.026, SLATE, 6)
    a.tube([(-0.26, -0.35, 1.02), (0.26, -0.35, 1.02)], 0.024, INK, 6)
    a.box((0.07, 0.05, 0.05), (0, -0.4, 0.98), WARM, 0, glow=True)
    return a


def floor_books():
    a = Asset("book_pile", 36, reach=0.4)
    for x, n in ((-0.2, 6), (0.22, 3)):
        for i in range(n):
            t = a.rng.uniform(0.05, 0.085)
            a.box((0.36, 0.27, t), (x + a.rng.uniform(-0.03, 0.03), a.rng.uniform(-0.03, 0.03), 0.045 + i * 0.075), BOOKS[(i * 2 + int(x > 0)) % 9], 0, rot=(0, 0, a.rng.uniform(-0.3, 0.3)))
    a.cyl(0.07, 0.12, (0.22, 0, 0.26), WHITE, 0.01, 10)
    return a


def easel():
    a = Asset("easel", 37, reach=0.4)
    for s in (-1, 1):
        a.tube([(s * 0.42, -0.12, 0), (s * 0.08, 0.05, 1.75)], 0.028, OAK, 5)
    a.tube([(0, 0.5, 0), (0, 0.05, 1.7)], 0.028, OAK, 5)
    with a.push((0, -0.07, 1.05), (-0.1, 0, 0)):
        a.box((1.0, 0.05, 0.75), (0, 0, 0), WHITE, 0.01, 1)
        for i in range(7):
            h = (0.12, 0.2, 0.17, 0.3, 0.38, 0.46, 0.58)[i]
            a.box((0.09, 0.012, h), (-0.37 + i * 0.122, -0.03, -0.31 + h / 2), (NAVY, NAVY, NAVY, NAVY, TEAL, TEAL, ORANGE)[i], 0)
        a.box((1.04, 0.1, 0.04), (0, -0.02, -0.4), OAK, 0)
    return a


def rocket():
    a = Asset("model_rocket", 38, reach=0.5)
    a.cyl(0.42, 0.14, (0, 0, 0), NAVY, 0.02, 14)
    a.lathe([(0.16, 0), (0.24, 0.18), (0.27, 0.6), (0.22, 1.05), (0.1, 1.4), (0, 1.5)], (0, 0, 0.36), CREAM, 14, angle=60)
    a.lathe([(0.205, 0), (0.1, 0.33), (0, 0.44)], (0, 0, 1.43), ORANGE, 14, angle=60)
    a.cyl(0.095, 0.05, (0, -0.22, 1.05), AMBER, 0, 12, (UP, 0, 0))
    a.cyl(0.07, 0.06, (0, -0.22, 1.05), GLASS, 0, 12, (UP, 0, 0))
    for k in range(3):
        with a.push((0, 0, 0.36), (0, 0, k / 3 * TAU + 0.5)):
            a.poly([(0.2, 0.42), (0.5, -0.16), (0.44, -0.2), (0.18, 0.02)], 0.05, (0, 0.025, 0), ORANGE, (UP, 0, 0), bevel=0)
    a.lathe([(0.12, 0), (0.17, -0.12), (0, -0.12)], (0, 0, 0.38), SLATE, 10)
    return a


def bunting():
    a = Asset("bunting", 40, ao=0)
    span, sag = 4.0, 0.36
    f = lambda t: (-span / 2 + span * t, 0, -sag * 4 * t * (1 - t))
    a.tube([f(i / 14) for i in range(15)], 0.012, INK, 3)
    for i in range(12):
        x, _, z = f((i + 0.5) / 12)
        a.poly([(-0.11, 0), (0.11, 0), (0, -0.24)], 0.008, (x, 0, z), (ORANGE, CREAM, NAVY, AMBER, TEAL)[i % 5], (UP, 0, 0), bevel=0, sway=0.2)
    return a


def bulbs():
    a = Asset("bulbs", 41, ao=0)
    span, sag = 4.0, 0.42
    f = lambda t: (-span / 2 + span * t, 0, -sag * 4 * t * (1 - t))
    a.tube([f(i / 14) for i in range(15)], 0.013, INK, 3)
    for i in range(9):
        x, _, z = f((i + 0.5) / 9)
        a.cyl(0.03, 0.06, (x, 0, z - 0.07), INK, 0, 5)
        a.ball(0.065, (x, 0, z - 0.12), WARM, 1, glow=True)
    return a


def pendant(name, seed, color):
    a = Asset(name, seed, ao=0.3)
    a.tube([(0, 0, 0), (0, 0, 0.7)], 0.012, INK, 3)
    a.lathe([(0.05, 0), (0.09, -0.06), (0.3, -0.24), (0.33, -0.3), (0.29, -0.3), (0, -0.12)], color=color, seg=16, angle=50, color2=blend(color, INK, 0.12))
    a.ball(0.11, (0, 0, -0.26), WARM, 1, glow=True)
    return a


def pole():
    a = Asset("pole", 44)
    a.cyl(0.045, 2.75, (0, 0, 0), NAVY, 0, 7)
    a.cyl(0.11, 0.1, (0, 0, 0), INK, 0, 8)
    a.ball(0.07, (0, 0, 2.8), AMBER, 1)
    return a


def standing_lamp():
    a = Asset("floor_lamp", 45, reach=0.4)
    a.cyl(0.2, 0.05, (0, 0, 0), INK, 0.01, 12)
    a.tube([(0, 0, 0.04), (0, 0, 1.4), (0, -0.1, 1.65), (0, -0.3, 1.72)], 0.022, AMBER, 6)
    a.lathe([(0.05, 0.12), (0.2, 0), (0.19, 0), (0, 0.05)], (0, -0.36, 1.58), ORANGE, 12, angle=40)
    a.ball(0.075, (0, -0.36, 1.6), WARM, 1, glow=True)
    return a


def pot():
    a = Asset("small_plant", 46, reach=0.5)
    a.lathe([(0.16, 0), (0.22, 0.28), (0.24, 0.3), (0.2, 0.31), (0, 0.27)], color=CREAM, seg=12, angle=40, color2="#D9CDBB")
    a.box((0.02, 0.02, 0.02), (0, 0, 0.27), INK, 0)
    for i in range(9):
        t = i * 2.4
        a.leaf(0.55, 0.15, (0, 0, 0.27), (1.05 - 0.07 * (i % 5), 0, t), "#8FCF63", "#2F8F66", segs=3, droop=0.3, sway=0.08)
    return a


KIT = [
    low, mid, tall, tall_window, post, portal, wall_books, wall_gallery, wall_cork, wall_board, wall_clock,
    lambda: neon("neon_ship", 12, "SHIP IT", "#FF9A5C", "#FFD27A"), lambda: neon("neon_play", 13, "PLAY", "#7CF0C5", "#FF7DA6"),
    wall_boards, bookcase, server_rack, water_cooler, coat_rack, boxes,
    lambda: beanbag("beanbag_a", 25, ORANGE, CREAM), lambda: beanbag("beanbag_b", 26, TEAL, AMBER),
    bench_seat, guitar, telescope, globe, duck, printer, vinyl, tool_cart, scooter, floor_books, easel, rocket,
    bunting, bulbs, lambda: pendant("pendant_a", 42, ORANGE), lambda: pendant("pendant_b", 43, NAVY), pole, standing_lamp, pot,
]

if __name__ == "__main__":
    export_kit(KIT, sys.argv[sys.argv.index("--") + 1])
