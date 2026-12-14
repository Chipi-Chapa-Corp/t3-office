import sys
from math import cos, sin, pi, tau, atan2
from pathlib import Path
import bpy
from mathutils import Vector, Matrix

root = Path(__file__).resolve().parents[1] / "packages/web/public/models"
(root / "furniture").mkdir(parents=True, exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
parts = []
named_groups = []
sides = (-1, 1)

SEPARATE_MATS = (
    "monitorscreenmat",
    "lampshadeglowmat",
    "neonglowmat",
    "marqueemat",
    "jukeboxglowmat",
    "arcadescreenmat",
    "aquariumglowmat",
    "fireplaceglowmat",
    "vendingglowmat",
    "synthglowmat",
)


def srgb(h):
    def ch(v):
        c = v / 255.0
        return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4
    raw = bytes.fromhex(h.lstrip("#"))
    return (ch(raw[0]), ch(raw[1]), ch(raw[2]), 1.0)


def material(name, color, rough=0.48, metal=0.0, glow=0.0, coat=0.0, alpha=1.0, transmission=0.0):
    existing = bpy.data.materials.get(name)
    if existing is not None:
        bpy.data.materials.remove(existing)
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    p = m.node_tree.nodes["Principled BSDF"].inputs
    rgba = srgb(color)
    p["Base Color"].default_value = rgba
    p["Roughness"].default_value = rough
    p["Metallic"].default_value = metal
    if "Coat Weight" in p and coat > 0.0:
        p["Coat Weight"].default_value = coat
        p["Coat Roughness"].default_value = 0.08
    if "Transmission Weight" in p and transmission > 0.0:
        p["Transmission Weight"].default_value = transmission
    if glow > 0.0:
        p["Emission Color"].default_value = rgba
        p["Emission Strength"].default_value = glow
    if alpha < 1.0:
        p["Alpha"].default_value = alpha
        m.blend_method = "BLEND"
    return m


wood = material("OiledWalnutMat", "7D472B", 0.34)
dark_wood = material("DarkWalnutMat", "4D2918", 0.40)
oak = material("WhiteOakMat", "CCA06A", 0.40)
black = material("SlateSteelMat", "1E222B", 0.44, 0.46)
rubber = material("GraphiteMat", "14171F", 0.72)
ash = material("BasaltMat", "454E5E", 0.56)
gold = material("BrushedBrassMat", "E2AB52", 0.26, 0.86)
silver = material("BrushedAlumMat", "BEC7CE", 0.28, 0.84)
chrome = material("ChromeMat", "E3EAF0", 0.14, 0.94)
white = material("PorcelainMat", "F7F1E5", 0.22)
marble = material("HonedMarbleMat", "E6DFCE", 0.36)
terrazzo = material("DarkTerrazzoMat", "21242D", 0.54)
glass = material("SmokedGlassMat", "2E3F45", 0.08, 0.22, coat=0.6)
coffee = material("EspressoMat", "2D1813", 0.24)
boucle = material("PetrolBoucleMat", "415370", 0.88)
slate = material("DeepSlateBoucleMat", "2A3346", 0.88)
cognac = material("CognacLeatherMat", "9E4A26", 0.38, coat=0.12)
sage = material("SageVelvetMat", "3C6658", 0.86)
terra = material("TerracottaMat", "C25D40", 0.76)
ochre = material("SaffronMat", "DC9634", 0.78)
oat = material("AcousticOatMat", "E2D8C7", 0.86)
midnight = material("MidnightLacquerMat", "161A28", 0.22, 0.18, coat=0.55)
vinyl_black = material("VinylBlackMat", "101217", 0.14, 0.10, coat=0.7)
ruby = material("CasinoRubyMat", "D62D34", 0.24, coat=0.35)
emerald = material("CasinoEmeraldMat", "1EA368", 0.26, coat=0.30)
cobalt = material("CobaltMat", "2F60A8", 0.38)
rose = material("MutedRoseMat", "CC7380", 0.62)
greens = [
    material("BotanicalDeepMat", "174837", 0.52),
    material("BotanicalMidMat", "256D4A", 0.50),
    material("BotanicalLightMat", "4C8C46", 0.54),
]
book_palette = [terra, emerald, ochre, cobalt, marble, slate, rose, oak]


def mesh(mat, verts, faces, smooth=True, bevel=0.0, sub=0, segments=2):
    data = bpy.data.meshes.new(mat.name)
    data.from_pydata(verts, [], faces)
    data.materials.append(mat)
    obj = bpy.data.objects.new(mat.name, data)
    scene.collection.objects.link(obj)
    parts.append(obj)
    if smooth:
        data.polygons.foreach_set("use_smooth", [True] * len(faces))
    if bevel > 0.0:
        b = obj.modifiers.new("Radius", "BEVEL")
        b.width = bevel
        b.segments = segments
        if not sub:
            obj.modifiers.new("Normals", "WEIGHTED_NORMAL").weight = 80
    if sub > 0:
        obj.modifiers.new("SmoothSub", "SUBSURF").levels = sub
    return obj


def loft(mat, rings, closed=True, caps=True, **kwargs):
    n = len(rings[0])
    faces = []
    for j in range(len(rings) - 1):
        for i in range(n if closed else n - 1):
            a, b = j * n + i, j * n + (i + 1) % n
            faces.append((a, b, b + n, a + n))
    if caps:
        faces.extend([tuple(reversed(range(n))), tuple(range((len(rings) - 1) * n, len(rings) * n))])
    return mesh(mat, [v for ring in rings for v in ring], faces, **kwargs)


def box(mat, pos, size, r=0.010, tilt=0.0, roll=0.0, yaw=0.0, sub=0, segments=2):
    x, y, z = (v / 2.0 for v in size)
    o = loft(
        mat,
        [[(-x, -y, h), (x, -y, h), (x, y, h), (-x, y, h)] for h in (-z, z)],
        bevel=min(r, x * 0.94, y * 0.94, z * 0.94) if r > 0.0 else 0.0,
        sub=sub,
        segments=segments,
    )
    o.location = pos
    o.rotation_euler = (tilt, roll, yaw)
    return o


def angles(n):
    return [tau * i / n for i in range(n)]


def lathe(mat, pos, profile, n=20, **kwargs):
    o = loft(mat, [[(r * cos(t), r * sin(t), z) for t in angles(n)] for z, r in profile], **kwargs)
    o.location = pos
    return o


def rod(mat, a, b, r, end=None, n=12, rim=0.0):
    d = Vector(b) - Vector(a)
    o = lathe(mat, a, [(0.0, r), (d.length, r if end is None else end)], n, bevel=rim)
    o.rotation_euler = d.to_track_quat("Z", "Y").to_euler()
    return o


def ball(mat, pos, size, n=14):
    o = lathe(mat, pos, [(sin(t), cos(t)) for t in [pi * (i / 9.0 - 0.5) for i in range(1, 9)]], n)
    o.scale = size
    return o


def pipe(mat, points, r, n=8, closed=False):
    pts = list(map(Vector, points))
    rings = []
    normal = (pts[1] - pts[0]).orthogonal().normalized()
    for i, p in enumerate(pts):
        p_prev = pts[(i - 1) % len(pts)] if closed else pts[max(i - 1, 0)]
        p_next = pts[(i + 1) % len(pts)] if closed else pts[min(i + 1, len(pts) - 1)]
        tangent = (p_next - p_prev).normalized()
        axis = tangent.cross(normal).normalized()
        normal = axis.cross(tangent)
        rings.append([p + r * (normal * cos(t) + axis * sin(t)) for t in angles(n)])
    if closed:
        rings.append(rings[0])
        return loft(mat, rings, caps=False)
    return loft(mat, rings)


def brass_leg(a, b, r_bot, r_top, brass_frac=0.22, n=12):
    va, vb = Vector(a), Vector(b)
    vm = va.lerp(vb, brass_frac)
    rm = r_bot + (r_top - r_bot) * brass_frac
    rod(gold, va, vm, r_bot, rm, n=n)
    rod(wood, vm, vb, rm, r_top, n=n)


def cup(x, y, z, s, saucer=False):
    if saucer:
        lathe(white, (x, y, z), [(0.0, s * 1.15), (s * 0.14, s * 1.52), (s * 0.22, s * 1.48), (s * 0.10, s * 0.95)], n=18)
        z += s * 0.12
    lathe(white, (x, y, z), [(0.0, s * 0.68), (0.24 * s, 0.92 * s), (1.55 * s, s), (1.58 * s, 0.85 * s), (0.26 * s, 0.72 * s)], n=18)
    rod(coffee, (x, y, z + s * 1.32), (x, y, z + s * 1.37), s * 0.84, n=14)
    pipe(white, [(x + s * (0.82 + 0.68 * sin(i * pi / 8)), y, z + s * (0.82 + 0.46 * cos(i * pi / 8))) for i in range(9)], s * 0.11, n=6)


def notebook(x, y, z, w, d, h, cover_mat, yaw=0.0, pen=False):
    box(cover_mat, (x, y, z + h * 0.5), (w, d, h), r=0.004, yaw=yaw, segments=1)
    box(white, (x + cos(yaw) * 0.006, y + sin(yaw) * 0.006, z + h * 0.5), (w - 0.014, d - 0.014, h * 0.72), r=0.001, yaw=yaw, segments=1)
    if pen:
        px = x + cos(yaw + 0.25) * (w * 0.64)
        py = y + sin(yaw + 0.25) * (w * 0.64)
        dx, dy = -sin(yaw + 0.18) * (d * 0.42), cos(yaw + 0.18) * (d * 0.42)
        rod(gold, (px - dx, py - dy, z + 0.007), (px + dx, py + dy, z + 0.007), 0.006, n=8)


def named_node(node_name, pivot_pos, fn):
    start_idx = len(parts)
    fn()
    sub_parts = parts[start_idx:]
    del parts[start_idx:]
    named_groups.append((node_name, Vector(pivot_pos), sub_parts))


def leaf(start, end, t, width, length, idx):
    base = Vector(end)
    out = Vector((cos(t), sin(t), 0.0))
    across = Vector((-sin(t), cos(t), 0.0))
    pipe(greens[0], [start, base - out * length * 0.16 - Vector((0.0, 0.0, length * 0.18)), base], width * 0.055, n=6)

    def blade(u, v):
        w = width * (0.04 + sin(pi * u) ** 0.62) * (1.0 + 0.10 * sin(5 * pi * u + idx))
        h = length * (0.24 * sin(pi * u) - 0.26 * u) + width * (0.28 * v * v - 0.18 * abs(v) + 0.12 * v * sin(u * 5.0))
        return base + out * (length * u - 0.16 * length * abs(v) * sin(pi * u) ** 0.5) + across * w * v + Vector((0.0, 0.0, h))

    loft(greens[idx % 3], [[blade(i / 8.0, v) for v in (1.0, 0.55, 0.0, -0.55, -1.0)] for i in range(9)], False, False)
    pipe(greens[2], [blade(i / 8.0, 0.0) for i in range(8)], width * 0.022, n=5)


def desk():
    box(wood, (0, 0, 0.802), (3.8, 1.3, 0.076), 0.024, segments=3)
    box(dark_wood, (0, 0, 0.758), (3.71, 1.21, 0.025))
    box(black, (0, 0.38, 0.68), (2.99, 0.18, 0.13))
    for side in sides:
        x = side * 1.48
        box(black, (x, 0, 0.726), (0.15, 1.08, 0.06))
        for sign in sides:
            for a, b, mat in [(0, 0.08, gold), (0.08, 0.75, black)]:
                loft(mat, [[(x + dx, sign * (0.536 - 0.47 * z) + dy, z) for dx, dy in
                           [(-0.054, -0.046), (0.054, -0.046), (0.054, 0.046), (-0.054, 0.046)]] for z in (a, b)], bevel=0.008)
        box(black, (x, 0, 0.38), (0.055, 0.71, 0.062))
    box(rubber, (0, -0.268, 0.848), (1.67, 0.63, 0.016))
    cup(1.17, -0.23, 0.84, 0.105)


def monitor():
    box(silver, (0, 0, 0.014), (0.5, 0.36, 0.028), 0.012, segments=3)
    loft(silver, [[(-w, y, z), (w, y, z), (w, y + 0.043, z), (-w, y + 0.043, z)] for w, y, z in
                  [(0.181, 0.133, 0.012), (0.162, 0.133, 0.06), (0.105, 0.077, 0.395), (0.105, 0.021, 0.445)]], bevel=0.010, segments=3)
    box(silver, (0, 0.004, 0.419), (1.3, 0.077, 0.682), 0.032, segments=3)
    box(black, (0, -0.037, 0.419), (1.296, 0.014, 0.678), 0.006)
    display = material("MonitorScreenMat", "173C56", 0.29, glow=0.22)
    o = mesh(display, [(-0.632, -0.048, 0.101), (0.632, -0.048, 0.101),
             (0.632, -0.048, 0.742), (-0.632, -0.048, 0.742)], [(0, 1, 2, 3)])
    uv = o.data.uv_layers.new()
    for loop, coord in zip(uv.data, [(0, 1), (1, 1), (1, 0), (0, 0)]):
        loop.uv = coord


def caster(x, y, r):
    rod(black, (x, y, r), (x, y, 2.5 * r), 0.34 * r, n=8)
    for s in sides:
        rod(rubber, (x + 0.08 * r * s, y, r), (x + 0.62 * r * s, y, r), r, n=12, rim=r * 0.12)
        rod(silver, (x + 0.62 * r * s, y, r), (x + 0.66 * r * s, y, r), r * 0.42, n=8)


def ergo_chair():
    for t in angles(5):
        x, y = 0.318 * sin(t), 0.318 * cos(t)
        caster(x, y, 0.036)
        pipe(ash, [(u * x, u * y, 0.159 - 0.071 * u * u) for u in (0, 0.5, 1)], 0.024)
    rod(black, (0, 0, 0.092), (0, 0, 0.284), 0.058, 0.047)
    rod(chrome, (0, 0, 0.276), (0, 0, 0.41), 0.033)
    box(ash, (0, -0.023, 0.43), (0.576, 0.545, 0.096), 0.044, sub=1)


def sofa():
    for s in sides:
        for t in sides:
            brass_leg((s * 1.24, t * 0.38, 0.0), (s * 1.15, t * 0.32, 0.185), 0.022, 0.036, brass_frac=0.28, n=12)
    box(wood, (0.0, 0.01, 0.205), (2.68, 0.90, 0.070), r=0.016, segments=2)
    box(dark_wood, (0.0, 0.01, 0.168), (2.56, 0.80, 0.024), r=0.008, segments=1)
    box(slate, (0.0, 0.01, 0.295), (2.62, 0.92, 0.135), r=0.040, sub=1)
    box(slate, (0.0, 0.405, 0.545), (2.62, 0.185, 0.495), r=0.052, sub=1)
    for s in sides:
        box(slate, (s * 1.30, 0.01, 0.455), (0.19, 0.94, 0.445), r=0.055, sub=1)
        box(wood, (s * 1.325, -0.455, 0.415), (0.048, 0.028, 0.35), r=0.008, segments=1)
    for x in (-0.80, 0.0, 0.80):
        box(boucle, (x, -0.065, 0.415), (0.785, 0.78, 0.155), r=0.052, sub=1)
        for dx in (-0.21, 0.21):
            for dy in (-0.20, 0.12):
                ball(slate, (x + dx, dy - 0.04, 0.490), (0.016, 0.016, 0.008), n=8)
        box(boucle, (x, 0.255, 0.625), (0.78, 0.21, 0.405), r=0.068, tilt=-0.20, sub=1)
        for dx in (-0.18, 0.18):
            ball(slate, (x + dx, 0.145, 0.635), (0.016, 0.010, 0.016), n=8)
    for s, mat in ((-1, terra), (1, ochre)):
        box(mat, (s * 1.02, -0.03, 0.615), (0.34, 0.15, 0.33), r=0.068, tilt=-0.28, roll=s * 0.34, yaw=s * 0.46, sub=1)


def armchair():
    rod(chrome, (0.0, 0.0, 0.070), (0.0, 0.0, 0.285), 0.044, 0.034, n=16)
    for t in angles(5):
        x, y = 0.40 * sin(t), 0.38 * cos(t)
        rod(silver, (0.0, 0.0, 0.125), (x, y, 0.032), 0.038, 0.016, n=10)
        rod(rubber, (x, y, 0.0), (x, y, 0.032), 0.028, n=10)
    box(wood, (0.0, 0.0, 0.285), (0.94, 0.88, 0.075), r=0.032, tilt=-0.11, sub=1)
    box(cognac, (0.0, -0.045, 0.385), (0.84, 0.80, 0.155), r=0.068, tilt=-0.11, sub=1)
    for s in sides:
        pipe(silver, [(s * 0.32, 0.18, 0.24), (s * 0.35, 0.40, 0.34), (s * 0.36, 0.48, 0.72)], 0.022, n=8)
        loft(
            wood,
            [[(s * x, y, z - 0.095 * y) for x, z in
             [(0.32, 0.25), (0.43, 0.26), (0.49, 0.35), (0.51, 0.51), (0.46, 0.53), (0.44, 0.38), (0.39, 0.32), (0.32, 0.31)]][::s]
             for y in (-0.36, -0.33, 0.25, 0.28)],
            bevel=0.014,
            sub=1,
        )
        box(cognac, (s * 0.455, -0.04, 0.535), (0.16, 0.68, 0.115), r=0.048, tilt=-0.10, sub=1)
        for y in (-0.18, 0.12):
            ball(dark_wood, (s * 0.18, y, 0.462 - 0.10 * y), (0.018, 0.018, 0.008), n=8)
    for z, y, h in ((0.56, 0.38, 0.28), (0.785, 0.46, 0.195)):
        box(wood, (0.0, y, z), (0.90, 0.068, h), r=0.026, tilt=-0.29, sub=1)
        box(cognac, (0.0, y - 0.088, z + 0.015), (0.86, 0.155, h * 0.96), r=0.062, tilt=-0.29, sub=1)
        for s in sides:
            ball(dark_wood, (s * 0.19, y - 0.165, z + 0.018), (0.018, 0.009, 0.018), n=8)


def beanbag():
    lathe(wood, (0.0, 0.0, 0.0), [(0.0, 0.34), (0.036, 0.36), (0.048, 0.35)], n=28, bevel=0.006)
    rod(gold, (0.0, 0.0, 0.038), (0.0, 0.0, 0.050), 0.362, n=28)
    profile = [
        (0.046, 0.355),
        (0.075, 0.425),
        (0.155, 0.472),
        (0.265, 0.478),
        (0.375, 0.455),
        (0.450, 0.398),
        (0.490, 0.305),
        (0.486, 0.185),
        (0.462, 0.075),
        (0.452, 0.018),
    ]
    n_seg = 40
    rings = []
    for i, (z, r) in enumerate(profile):
        rib_amp = 0.011 * sin(pi * i / (len(profile) - 1))
        ring = []
        for j, t in enumerate(angles(n_seg)):
            flute = 1.0 + (rib_amp / max(r, 0.05)) * cos(8.0 * t)
            rr = r * flute
            dish = -0.014 * (1.0 - min(1.0, r / 0.36)) if i >= 6 else 0.0
            ring.append(Vector((rr * cos(t), rr * sin(t), z + dish)))
        rings.append(ring)
    loft(sage, rings, caps=True)
    for k in range(8):
        idx = k * (n_seg // 8)
        seam_pts = [ring[idx] * 1.003 for ring in rings[1:-1]]
        pipe(oat, seam_pts, 0.0055, n=6)
    for ring_idx in (1, 5):
        pipe(oat, [v * 1.004 for v in rings[ring_idx]], 0.007, n=6, closed=True)
    ball(cognac, (0.0, 0.0, 0.452), (0.036, 0.036, 0.015), n=12)


def coffee_table():
    for s in sides:
        brass_leg((s * 0.56, -0.34, 0.0), (s * 0.46, -0.26, 0.385), 0.018, 0.032, brass_frac=0.22, n=12)
        brass_leg((s * 0.56, 0.34, 0.0), (s * 0.46, 0.26, 0.385), 0.018, 0.032, brass_frac=0.22, n=12)
        rod(wood, (s * 0.51, -0.30, 0.16), (s * 0.51, 0.30, 0.16), 0.022, n=10)
    rod(wood, (-0.51, -0.24, 0.16), (0.51, -0.24, 0.16), 0.020, n=10)
    rod(wood, (-0.51, 0.24, 0.16), (0.51, 0.24, 0.16), 0.020, n=10)
    for i in range(9):
        x = -0.44 + i * 0.11
        box(dark_wood, (x, 0.0, 0.172), (0.052, 0.50, 0.016), r=0.004, segments=1)
    n_oval = 40
    rim_outer = []
    for dz in (-0.026, 0.026):
        rim_outer.append([(0.725 * cos(t), 0.475 * sin(t), 0.402 + dz) for t in angles(n_oval)])
    loft(wood, rim_outer, bevel=0.010, segments=2)
    glass_rings = []
    for dz in (-0.008, 0.008):
        glass_rings.append([(0.665 * cos(t), 0.418 * sin(t), 0.432 + dz) for t in angles(n_oval)])
    loft(glass, glass_rings, bevel=0.004, segments=1)
    for s in sides:
        for t in sides:
            ball(gold, (s * 0.46, t * 0.26, 0.428), (0.014, 0.014, 0.005), n=8)
    box(cobalt, (-0.26, -0.05, 0.456), (0.36, 0.26, 0.034), r=0.005, yaw=-0.12, segments=1)
    box(white, (-0.255, -0.05, 0.456), (0.346, 0.246, 0.024), r=0.001, yaw=-0.12, segments=1)
    box(terra, (-0.23, -0.03, 0.486), (0.31, 0.22, 0.026), r=0.004, yaw=0.09, segments=1)
    cup(0.28, -0.10, 0.440, 0.068, saucer=True)
    notebook(0.24, 0.16, 0.440, 0.24, 0.17, 0.018, oat, yaw=0.22, pen=True)


def plant():
    for t in angles(4):
        x, y = 0.21 * cos(t + pi / 4), 0.21 * sin(t + pi / 4)
        rod(gold, (x, y, 0.0), (x * 0.96, y * 0.96, 0.44), 0.013, n=10)
    pipe(gold, [(0.205 * cos(t), 0.205 * sin(t), 0.18) for t in angles(28)], 0.011, n=6, closed=True)
    pipe(gold, [(0.225 * cos(t), 0.225 * sin(t), 0.435) for t in angles(28)], 0.012, n=6, closed=True)
    lathe(
        terra,
        (0.0, 0.0, 0.18),
        [(0.0, 0.175), (0.04, 0.195), (0.36, 0.225), (0.41, 0.225), (0.425, 0.208), (0.35, 0.196)],
        n=28,
    )
    for t in angles(24):
        rod(terra, (0.196 * cos(t), 0.196 * sin(t), 0.21), (0.224 * cos(t), 0.224 * sin(t), 0.58), 0.010, n=6)
    pipe(gold, [(0.224 * cos(t), 0.224 * sin(t), 0.592) for t in angles(28)], 0.008, n=6, closed=True)
    rod(coffee, (0.0, 0.0, 0.555), (0.0, 0.0, 0.585), 0.198, n=22)
    stems = [
        [(0.0, 0.0, 0.57), (0.02, -0.02, 0.90), (-0.03, 0.01, 1.24), (0.01, -0.02, 1.48)],
        [(0.0, 0.0, 0.58), (-0.06, 0.05, 0.86), (-0.11, 0.08, 1.15)],
        [(0.0, 0.0, 0.58), (0.07, 0.04, 0.82), (0.12, 0.06, 1.08)],
    ]
    for pts in stems:
        pipe(dark_wood, pts, 0.016, n=7)
    for i in range(15):
        t = i * 2.39996
        z_start = 0.72 + i * 0.054
        r_out = 0.21 - 0.007 * i
        origin = (0.02 * cos(t), 0.02 * sin(t), z_start)
        tip_base = (r_out * cos(t), r_out * sin(t), z_start + 0.16)
        leaf(origin, tip_base, t, 0.135 - 0.0025 * i, 0.275 - 0.004 * i, i)


def bookshelf():
    for s in sides:
        x = s * 0.72
        for y in (-0.23, 0.23):
            rod(gold, (x, y, 0.0), (x, y, 0.045), 0.018, n=10)
            rod(black, (x, y, 0.045), (x, y, 1.85), 0.016, n=10)
        for z in (0.12, 0.52, 0.92, 1.32, 1.72):
            rod(black, (x, -0.23, z), (x, 0.23, z), 0.012, n=8)
    rod(black, (-0.72, 0.23, 0.52), (0.72, 0.23, 1.72), 0.008, n=6)
    rod(black, (0.72, 0.23, 0.52), (-0.72, 0.23, 1.72), 0.008, n=6)
    box(wood, (0.0, 0.0, 0.32), (1.40, 0.44, 0.36), r=0.012, segments=2)
    box(dark_wood, (0.0, -0.222, 0.32), (0.014, 0.008, 0.34), r=0.002, segments=1)
    for s in sides:
        rod(gold, (s * 0.055, -0.235, 0.26), (s * 0.055, -0.235, 0.38), 0.008, n=8)
    shelf_zs = (0.52, 0.92, 1.32, 1.72)
    for idx, z in enumerate(shelf_zs):
        box(wood, (0.0, 0.0, z), (1.46, 0.48, 0.036), r=0.008, segments=1)
        if idx == 3:
            break
        n_books = (9, 7, 8)[idx]
        for j in range(n_books):
            bh = 0.20 + 0.08 * ((j * 5 + idx * 3) % 7) / 6.0
            bx = -0.62 + j * 0.088
            lean = -0.20 if j == n_books - 1 else 0.0
            bx -= lean * bh * 0.45
            by = -0.02 + 0.015 * sin(j + idx)
            box(book_palette[(j * 3 + idx * 2) % 8], (bx, by, z + 0.018 + bh * 0.5), (0.074, 0.28, bh), r=0.006, roll=lean, segments=1)
            box(gold if j % 2 == 0 else marble, (bx + lean * bh * 0.25, by - 0.141, z + 0.018 + bh * 0.74), (0.052, 0.004, 0.010), r=0.001, roll=lean, segments=1)
    lathe(marble, (0.44, -0.02, 0.538), [(0.0, 0.068), (0.04, 0.112), (0.14, 0.122), (0.21, 0.086), (0.26, 0.044), (0.31, 0.050), (0.31, 0.038), (0.25, 0.034)], n=20)
    for j in range(3):
        box(book_palette[j + 1], (0.42, -0.02, 0.954 + j * 0.042), (0.32, 0.24, 0.038), r=0.005, yaw=0.08 * j, segments=1)
    pipe(gold, [(0.42 + 0.095 * cos(t), -0.02, 1.16 + 0.095 * sin(t)) for t in angles(24)], 0.011, n=7, closed=True)
    pipe(gold, [(0.42 + 0.065 * cos(t), -0.02 + 0.065 * sin(t), 1.16) for t in angles(20)], 0.009, n=7, closed=True)
    lathe(terra, (0.42, -0.04, 1.338), [(0.0, 0.068), (0.125, 0.096), (0.132, 0.082), (0.105, 0.072)], n=16)
    for i, t in enumerate(angles(7)):
        leaf((0.42, -0.04, 1.44), (0.42 + 0.06 * cos(t), -0.04 + 0.05 * sin(t), 1.50 + 0.04 * cos(i * 3)), t, 0.038, 0.095, i)
    box(black, (-0.36, -0.02, 1.795), (0.24, 0.18, 0.11), r=0.008, yaw=0.14, segments=1)
    lathe(emerald, (0.24, -0.02, 1.738), [(0.0, 0.055), (0.06, 0.085), (0.14, 0.065), (0.19, 0.042)], n=18)


def espresso_bar():
    box(black, (0.0, 0.01, 0.045), (1.52, 0.72, 0.090), r=0.006, segments=1)
    box(dark_wood, (0.0, 0.0, 0.475), (1.60, 0.76, 0.78), r=0.018, segments=2)
    for i in range(29):
        box(wood, ((i - 14) * 0.053, -0.388, 0.475), (0.036, 0.026, 0.74), r=0.006, segments=1)
    for s in sides:
        rod(gold, (s * 0.065, -0.415, 0.52), (s * 0.065, -0.415, 0.72), 0.009, n=8)
    box(marble, (0.0, 0.0, 0.892), (1.65, 0.82, 0.062), r=0.016, segments=2)
    box(black, (-0.18, 0.01, 0.960), (0.82, 0.52, 0.072), r=0.018, segments=2)
    box(silver, (-0.18, -0.15, 0.998), (0.74, 0.16, 0.012), r=0.003, segments=1)
    box(black, (-0.18, 0.18, 1.155), (0.82, 0.19, 0.35), r=0.022, segments=2)
    box(chrome, (-0.18, 0.02, 1.275), (0.84, 0.48, 0.155), r=0.024, segments=2)
    box(black, (-0.18, -0.222, 1.275), (0.76, 0.022, 0.095), r=0.004, segments=1)
    pipe(chrome, [(-0.56, 0.22, 1.37), (-0.56, -0.16, 1.37), (0.20, -0.16, 1.37), (0.20, 0.22, 1.37)], 0.008, n=6)
    for x in (-0.38, 0.02):
        rod(chrome, (x, -0.11, 1.135), (x, -0.11, 1.205), 0.068, n=16, rim=0.008)
        rod(wood, (x, -0.12, 1.150), (x + 0.08, -0.34, 1.132), 0.018, 0.025, n=10)
        for k in range(3):
            rod(gold, (x - 0.055 + 0.055 * k, -0.242, 1.278), (x - 0.055 + 0.055 * k, -0.226, 1.278), 0.012, n=8)
        cup(x, -0.13, 1.005, 0.044)
        cup(x, 0.04, 1.355, 0.048)
        cup(x, 0.04, 1.420, 0.048)
    rod(gold, (-0.18, -0.252, 1.275), (-0.18, -0.218, 1.275), 0.058, n=20)
    rod(white, (-0.18, -0.256, 1.275), (-0.18, -0.250, 1.275), 0.048, n=20)
    rod(ruby, (-0.18, -0.260, 1.275), (-0.205, -0.260, 1.305), 0.004, n=6)
    pipe(chrome, [(0.20, -0.18, 1.22), (0.22, -0.24, 1.15), (0.31, -0.30, 1.04)], 0.010, n=7)
    lathe(black, (0.52, 0.06, 0.923), [(0.0, 0.145), (0.04, 0.145), (0.07, 0.085), (0.24, 0.102), (0.29, 0.112), (0.31, 0.088)], n=18)
    lathe(glass, (0.52, 0.06, 1.233), [(0.0, 0.062), (0.11, 0.132), (0.21, 0.132)], n=18)
    rod(coffee, (0.52, 0.06, 1.26), (0.52, 0.06, 1.37), 0.118, n=16)
    rod(black, (0.52, 0.06, 1.438), (0.52, 0.06, 1.462), 0.138, n=18)
    box(chrome, (0.52, -0.04, 1.14), (0.095, 0.12, 0.085), r=0.008, segments=1)
    lathe(glass, (-0.68, -0.02, 0.923), [(0.0, 0.086), (0.03, 0.104), (0.15, 0.088), (0.20, 0.056), (0.25, 0.066), (0.25, 0.056), (0.20, 0.046)], n=16)
    pipe(chrome, [(-0.75, -0.02, 1.12), (-0.81, -0.02, 1.10), (-0.82, -0.02, 1.02), (-0.76, -0.02, 0.98)], 0.009, n=6)


def arcade():
    arcade_screen = material("ArcadeScreenMat", "1DE4EA", 0.12, glow=1.65, coat=0.7)
    marquee_mat = material("MarqueeMat", "FFC25E", 0.18, glow=2.4)
    profile = [
        (-0.36, 0.0), (0.45, 0.0), (0.45, 1.72), (0.34, 1.82), (-0.34, 1.82),
        (-0.42, 1.63), (-0.21, 1.56), (-0.33, 1.12), (-0.47, 1.03), (-0.47, 0.90), (-0.36, 0.80),
    ]
    for s in sides:
        loft(midnight, [[(x, y, z) for y, z in profile] for x in sorted([0.41 * s, 0.47 * s])], bevel=0.018, segments=2)
        pipe(gold, [(0.472 * s, y, z) for y, z in profile[3:]], 0.011, n=7)
        box(wood, (0.472 * s, 0.08, 0.56), (0.012, 0.42, 0.68), r=0.004, segments=1)
    box(midnight, (0.0, 0.04, 0.46), (0.83, 0.78, 0.92), r=0.024, segments=2)
    box(midnight, (0.0, 0.20, 1.36), (0.82, 0.50, 0.82), r=0.026, segments=2)
    box(black, (0.0, -0.10, 1.34), (0.80, 0.26, 0.56), r=0.036, tilt=-0.26, segments=2)
    box(arcade_screen, (0.0, -0.235, 1.355), (0.68, 0.08, 0.44), r=0.032, tilt=-0.26, segments=2)
    box(midnight, (0.0, -0.16, 1.705), (0.84, 0.46, 0.22), r=0.020, tilt=-0.24, segments=2)
    box(marquee_mat, (0.0, -0.39, 1.745), (0.76, 0.035, 0.13), r=0.010, tilt=-0.24, segments=1)
    for i in range(5):
        box(midnight, ((i - 2) * 0.12, -0.412, 1.742), (0.045, 0.014, 0.085), r=0.003, tilt=-0.24, roll=0.35, segments=1)
    box(wood, (0.0, -0.27, 0.985), (0.86, 0.43, 0.13), r=0.022, tilt=0.14, segments=2)
    rod(chrome, (-0.23, -0.37, 1.03), (-0.23, -0.37, 1.155), 0.014, n=10)
    ball(ruby, (-0.23, -0.37, 1.168), (0.044, 0.044, 0.044), n=12)
    for j in range(2):
        for i in range(3):
            x, y = 0.04 + i * 0.115 + j * 0.022, -0.40 + j * 0.105
            rod([ruby, ochre, emerald][i], (x, y, 1.02), (x, y, 1.06 + j * 0.014), 0.036, n=12, rim=0.006)
    box(black, (0.0, -0.365, 0.56), (0.34, 0.04, 0.32), r=0.010, segments=1)
    box(gold, (0.0, -0.386, 0.56), (0.30, 0.012, 0.28), r=0.004, segments=1)
    for x in (-0.075, 0.075):
        box(ruby, (x, -0.398, 0.61), (0.068, 0.025, 0.095), r=0.004, segments=1)
        box(rubber, (x, -0.412, 0.61), (0.014, 0.010, 0.062), r=0.002, segments=1)
        box(black, (x, -0.398, 0.49), (0.072, 0.024, 0.045), r=0.003, segments=1)


def floor_lamp():
    lamp_glow = material("LampShadeGlowMat", "FFD599", 0.30, glow=2.6)
    lathe(marble, (0.0, 0.21, 0.0), [(0.0, 0.165), (0.018, 0.178), (0.28, 0.178), (0.305, 0.165)], n=28, bevel=0.006)
    rod(gold, (0.0, 0.21, 0.30), (0.0, 0.21, 0.355), 0.064, 0.048, n=20)
    arch_pts = [(0.0, 0.21, 0.34), (0.0, 0.21, 1.56)]
    for i in range(19):
        a = pi * i / 18.0
        arch_pts.append((0.0, -0.015 + 0.225 * cos(a), 1.805 + 0.235 * sin(a)))
    arch_pts.append((0.0, -0.24, 1.72))
    pipe(gold, arch_pts, 0.015, n=10)
    rod(gold, (0.0, -0.24, 1.63), (0.0, -0.24, 1.76), 0.042, 0.028, n=18)
    lathe(
        gold,
        (0.0, -0.24, 1.54),
        [(0.0, 0.168), (0.045, 0.150), (0.088, 0.105), (0.115, 0.045)],
        n=24,
    )
    lathe(
        lamp_glow,
        (0.0, -0.24, 1.36),
        [(0.0, 0.125), (0.045, 0.168), (0.110, 0.180), (0.165, 0.166), (0.195, 0.132)],
        n=24,
    )
    pipe(gold, [(0.176 * cos(t), -0.24 + 0.176 * sin(t), 1.54) for t in angles(28)], 0.007, n=6, closed=True)


def whiteboard():
    for s in sides:
        x = s * 0.75
        box(black, (x, 0.0, 0.105), (0.055, 0.48, 0.048), r=0.008, segments=1)
        for y in (-0.19, 0.19):
            caster(x, y, 0.036)
            rod(wood, (x, y, 0.12), (x, 0.0, 0.72), 0.024, n=10)
        box(wood, (x, 0.0, 0.96), (0.056, 0.058, 1.68), r=0.010, segments=1)
        rod(silver, (x, -0.06, 0.64), (x, 0.055, 0.64), 0.028, n=12)
    box(black, (0.0, 0.0, 0.18), (1.48, 0.032, 0.032), r=0.005, segments=1)
    box(silver, (0.0, 0.0, 1.26), (1.56, 0.068, 1.14), r=0.016, segments=2)
    box(white, (0.0, -0.032, 1.26), (1.49, 0.024, 1.07), r=0.006, segments=1)
    box(silver, (0.0, -0.095, 0.675), (1.50, 0.135, 0.032), r=0.006, segments=1)
    for i, mat in enumerate((cobalt, ruby, black)):
        x = -0.52 + i * 0.21
        rod(white, (x, -0.125, 0.706), (x + 0.16, -0.125, 0.706), 0.013, n=10)
        rod(mat, (x, -0.125, 0.706), (x + 0.042, -0.125, 0.706), 0.015, n=10)
    box(wood, (0.48, -0.12, 0.715), (0.20, 0.088, 0.044), r=0.008, segments=1)
    for i, mat in enumerate((emerald, rose, ochre, cobalt, terra)):
        box(mat, (0.18 + 0.16 * (i % 3), -0.048, 1.58 - 0.18 * (i // 3)), (0.13, 0.008, 0.13), r=0.002, roll=0.09 * cos(i * 4), segments=1)
        h = (0.17, 0.28, 0.22, 0.38, 0.45)[i]
        box((emerald, cobalt)[i % 2], (-0.56 + i * 0.12, -0.046, 0.96 + h * 0.5), (0.076, 0.005, h), r=0.001, segments=1)
    box(ash, (-0.32, -0.047, 0.945), (0.68, 0.006, 0.010), r=0.001, segments=1)
    pipe(ash, [(-0.62, -0.052, 1.32), (-0.42, -0.052, 1.46), (-0.28, -0.052, 1.41), (-0.06, -0.052, 1.60)], 0.007, n=6)


def lounge_bench():
    for s in sides:
        for t in sides:
            brass_leg((s * 0.92, t * 0.34, 0.0), (s * 0.82, t * 0.28, 0.275), 0.020, 0.032, brass_frac=0.26, n=12)
        rod(black, (s * 0.85, -0.30, 0.17), (s * 0.85, 0.30, 0.17), 0.014, n=8)
    rod(black, (-0.85, 0.0, 0.17), (0.85, 0.0, 0.17), 0.015, n=8)
    box(wood, (0.0, 0.0, 0.295), (2.08, 0.84, 0.058), r=0.014, segments=2)
    for i in range(11):
        box(dark_wood, (-0.90 + i * 0.18, 0.0, 0.330), (0.11, 0.78, 0.016), r=0.004, segments=1)
    for sx in (-0.495, 0.495):
        box(cognac, (sx, 0.0, 0.398), (0.955, 0.79, 0.125), r=0.044, sub=1)
        for dx in (-0.22, 0.0, 0.22):
            pipe(dark_wood, [(sx + dx, -0.36, 0.456), (sx + dx, 0.36, 0.456)], 0.004, n=5)
        for dy in (-0.18, 0.18):
            pipe(dark_wood, [(sx - 0.44, dy, 0.456), (sx + 0.44, dy, 0.456)], 0.004, n=5)
        for dx in (-0.22, 0.22):
            for dy in (-0.18, 0.18):
                ball(dark_wood, (sx + dx, dy, 0.458), (0.015, 0.015, 0.007), n=8)
    for s in sides:
        box(wood, (s * 1.025, 0.0, 0.355), (0.036, 0.82, 0.115), r=0.010, segments=1)


def meeting_table():
    lathe(gold, (0.0, 0.0, 0.0), [(0.0, 0.26), (0.025, 0.27), (0.035, 0.24)], n=28)
    lathe(oak, (0.0, 0.0, 0.032), [(0.0, 0.22), (0.06, 0.17), (0.62, 0.15), (0.68, 0.23)], n=24)
    for t in angles(18):
        rod(dark_wood, (0.165 * cos(t), 0.165 * sin(t), 0.07), (0.155 * cos(t), 0.155 * sin(t), 0.64), 0.011, n=6)
    lathe(oak, (0.0, 0.0, 0.695), [(0.0, 0.59), (0.012, 0.62), (0.038, 0.62), (0.045, 0.60)], n=36, bevel=0.006)
    rod(slate, (0.0, 0.0, 0.739), (0.0, 0.0, 0.744), 0.22, n=24)
    lathe(gold, (0.0, 0.0, 0.744), [(0.0, 0.075), (0.018, 0.105), (0.042, 0.115), (0.042, 0.104), (0.016, 0.088)], n=20)
    seat_angles = (-pi / 2.0, pi / 6.0, 5.0 * pi / 6.0)
    for ang in seat_angles:
        ca, sa = cos(ang), sin(ang)
        tx, ty = -sa, ca
        cx, cy = 0.76 * ca, 0.76 * sa
        yaw = atan2(-cy, -cx) + pi / 2.0
        for s in sides:
            for d_out, d_back in ((-0.16, 0.0), (0.16, 0.0)):
                lx = cx + tx * (s * 0.19) + ca * d_out
                ly = cy + ty * (s * 0.19) + sa * d_out
                top_x = cx + tx * (s * 0.17) + ca * (d_out * 0.82)
                top_y = cy + ty * (s * 0.17) + sa * (d_out * 0.82)
                rod(gold, (lx, ly, 0.0), (lx * 0.2 + top_x * 0.8, ly * 0.2 + top_y * 0.8, 0.065), 0.014, 0.016, n=8)
                rod(oak, (lx * 0.2 + top_x * 0.8, ly * 0.2 + top_y * 0.8, 0.065), (top_x, top_y, 0.42), 0.016, 0.020, n=8)
        box(oak, (cx, cy, 0.425), (0.44, 0.42, 0.036), r=0.012, yaw=yaw, segments=1)
        box(cognac, (cx, cy, 0.460), (0.41, 0.39, 0.048), r=0.020, yaw=yaw, segments=2)
        for s in sides:
            bx = cx + tx * (s * 0.18) + ca * 0.17
            by = cy + ty * (s * 0.18) + sa * 0.17
            rod(oak, (bx, by, 0.42), (bx + ca * 0.05, by + sa * 0.05, 0.76), 0.018, 0.015, n=8)
        arc_pts = []
        for k in range(11):
            u = (k / 10.0) * 2.0 - 1.0
            px = cx + tx * (u * 0.23) + ca * (0.215 - 0.095 * u * u)
            py = cy + ty * (u * 0.23) + sa * (0.215 - 0.095 * u * u)
            pz = 0.77 - 0.04 * u * u
            arc_pts.append((px, py, pz))
        pipe(oak, arc_pts, 0.028, n=8)
        nb_x, nb_y = 0.40 * ca - tx * 0.05, 0.40 * sa - ty * 0.05
        notebook(nb_x, nb_y, 0.741, 0.17, 0.125, 0.015, oat, yaw=yaw + 0.12)
        cup_x, cup_y = 0.42 * ca + tx * 0.13, 0.42 * sa + ty * 0.13
        cup(cup_x, cup_y, 0.741, 0.044)


def slot_machine():
    marquee_mat = material("MarqueeMat", "FFBE4A", 0.16, glow=2.8)
    spin_glow = material("SpinGlowMat", "24EB8A", 0.22, glow=1.6)
    bet_glow = material("BetGlowMat", "FFB838", 0.22, glow=1.4)
    box(dark_wood, (0.0, 0.03, 0.06), (0.82, 0.74, 0.12), r=0.016, segments=2)
    box(gold, (0.0, 0.03, 0.135), (0.84, 0.76, 0.032), r=0.008, segments=1)
    box(midnight, (0.0, 0.04, 0.56), (0.80, 0.70, 0.84), r=0.024, segments=2)
    for i in range(9):
        box(gold, (-0.32 + i * 0.08, -0.315, 0.34), (0.016, 0.016, 0.32), r=0.003, segments=1)
    box(silver, (0.0, -0.34, 0.57), (0.58, 0.16, 0.14), r=0.016, segments=2)
    box(black, (0.0, -0.355, 0.60), (0.50, 0.11, 0.08), r=0.010, segments=1)
    box(gold, (0.0, -0.33, 0.645), (0.60, 0.03, 0.024), r=0.005, segments=1)
    box(midnight, (0.0, -0.18, 0.90), (0.82, 0.54, 0.16), r=0.022, tilt=0.18, segments=2)
    box(gold, (0.0, -0.445, 0.865), (0.82, 0.035, 0.048), r=0.010, segments=1)
    for bx, bmat in ((-0.22, cobalt), (-0.07, bet_glow), (0.08, ruby), (0.24, spin_glow)):
        rod(bmat, (bx, -0.35, 0.945), (bx, -0.35, 0.978), 0.038, n=12, rim=0.006)
    box(midnight, (0.0, 0.12, 1.24), (0.80, 0.54, 0.62), r=0.028, segments=2)
    for s in sides:
        box(gold, (s * 0.405, -0.02, 1.02), (0.026, 0.54, 1.22), r=0.010, segments=1)
        box(midnight, (s * 0.34, -0.20, 1.24), (0.12, 0.22, 0.44), r=0.014, segments=1)
    box(black, (0.0, -0.02, 1.24), (0.58, 0.06, 0.38), r=0.008, segments=1)
    box(gold, (0.0, -0.285, 1.44), (0.68, 0.05, 0.042), r=0.008, segments=1)
    box(gold, (0.0, -0.285, 1.04), (0.68, 0.05, 0.042), r=0.008, segments=1)
    for s in sides:
        box(gold, (s * 0.32, -0.285, 1.24), (0.042, 0.05, 0.42), r=0.008, segments=1)
    box(ruby, (0.0, -0.325, 1.24), (0.58, 0.008, 0.012), r=0.002, segments=1)
    reel_ivory = material("ReelDrumMat", "FFF8EC", 0.26, glow=0.22)
    reel_mats = (ruby, gold, emerald, cobalt, ruby, gold, emerald, ochre)
    for idx, rx in enumerate((-0.175, 0.0, 0.175)):
        def build_reel(cx=rx, ridx=idx):
            rod(reel_ivory, (cx - 0.068, -0.17, 1.24), (cx + 0.068, -0.17, 1.24), 0.138, n=20, rim=0.005)
            for s_side in sides:
                rod(gold, (cx + s_side * 0.066, -0.17, 1.24), (cx + s_side * 0.072, -0.17, 1.24), 0.141, n=20)
            for k in range(8):
                ang = k * tau / 8.0 + ridx * 0.4
                sy = -0.17 - 0.140 * cos(ang)
                sz = 1.24 + 0.140 * sin(ang)
                box(reel_mats[(k + ridx) % len(reel_mats)], (cx, sy, sz), (0.092, 0.014, 0.052), r=0.003, tilt=ang, segments=1)
        named_node(f"Reel_{idx}", (rx, -0.17, 1.24), build_reel)
    def build_lever():
        rod(gold, (0.40, -0.04, 1.02), (0.48, -0.04, 1.02), 0.062, 0.052, n=16, rim=0.006)
        pipe(chrome, [(0.46, -0.04, 1.02), (0.52, -0.04, 1.04), (0.535, -0.06, 1.24), (0.525, -0.08, 1.48)], 0.016, n=10)
        ball(ruby, (0.525, -0.085, 1.52), (0.056, 0.056, 0.056), n=14)
    named_node("LeverPivot", (0.42, -0.04, 1.02), build_lever)
    arch_pts_outer = []
    for k in range(15):
        a = pi * k / 14.0
        arch_pts_outer.append((0.36 * cos(a), -0.14, 1.54 + 0.32 * sin(a)))
    pipe(gold, arch_pts_outer, 0.032, n=10)
    box(midnight, (0.0, 0.08, 1.66), (0.74, 0.42, 0.28), r=0.04, segments=2)
    marquee_ring = [(-0.33, 1.54)] + [(0.33 * cos(pi * (1.0 - k / 16.0)), 1.54 + 0.29 * sin(pi * (1.0 - k / 16.0))) for k in range(17)] + [(0.33, 1.54)]
    loft(marquee_mat, [[(px, py, pz) for px, pz in marquee_ring] for py in (-0.21, -0.13)], closed=True, caps=True, bevel=0.008, segments=1)
    for k in range(7):
        a = pi * (k + 1) / 8.0
        ball(gold, (0.35 * cos(a), -0.17, 1.54 + 0.31 * sin(a)), (0.015, 0.015, 0.015), n=8)


def neon_sign():
    neon_cyan = material("NeonGlowMat", "22F0FF", 0.08, glow=3.4)
    neon_magenta = material("NeonGlowMatMagenta", "FF30AA", 0.08, glow=3.0)
    box(terrazzo, (0.0, 0.0, 0.165), (0.72, 0.50, 0.33), r=0.018, segments=2)
    box(gold, (0.0, 0.0, 0.338), (0.68, 0.46, 0.018), r=0.004, segments=1)
    for s in sides:
        rod(silver, (s * 0.32, 0.0, 0.34), (s * 0.32, 0.0, 1.72), 0.018, n=12)
        for z in (0.64, 1.05, 1.46):
            rod(gold, (s * 0.31, 0.0, z), (s * 0.25, -0.02, z), 0.008, n=8)
    rod(silver, (-0.33, 0.0, 1.72), (0.33, 0.0, 1.72), 0.018, n=12)
    rod(silver, (-0.33, 0.0, 0.38), (0.33, 0.0, 0.38), 0.018, n=12)
    box(glass, (0.0, 0.015, 1.05), (0.60, 0.016, 1.28), r=0.004, segments=1)
    outer_arch = [(-0.22, -0.025, 0.52), (-0.22, -0.025, 1.26)]
    for k in range(13):
        a = pi - pi * k / 12.0
        outer_arch.append((0.22 * cos(a), -0.025, 1.26 + 0.22 * sin(a)))
    outer_arch.append((0.22, -0.025, 0.52))
    outer_arch.append((-0.22, -0.025, 0.52))
    pipe(neon_cyan, outer_arch, 0.014, n=8)
    diamond = [
        (0.0, -0.042, 1.38),
        (0.15, -0.042, 1.06),
        (0.0, -0.042, 0.74),
        (-0.15, -0.042, 1.06),
        (0.0, -0.042, 1.38),
    ]
    pipe(neon_magenta, diamond, 0.013, n=8)
    ring_pts = [(0.08 * cos(t), -0.052, 1.06 + 0.08 * sin(t)) for t in angles(24)]
    pipe(neon_cyan, ring_pts, 0.011, n=8, closed=True)
    for z in (0.62, 1.56):
        pipe(neon_magenta, [(-0.14, -0.036, z), (0.14, -0.036, z)], 0.010, n=7)


def table_lamp():
    lamp_glow = material("LampShadeGlowMat", "FFC978", 0.28, glow=2.8)
    lathe(black, (0.0, 0.0, 0.0), [(0.0, 0.27), (0.045, 0.27), (0.055, 0.29)], n=28)
    lathe(dark_wood, (0.0, 0.0, 0.052), [(0.0, 0.295), (0.65, 0.295), (0.665, 0.305)], n=28)
    for t in angles(28):
        rod(wood, (0.302 * cos(t), 0.302 * sin(t), 0.060), (0.302 * cos(t), 0.302 * sin(t), 0.700), 0.018, n=6)
    lathe(wood, (0.0, 0.0, 0.700), [(0.0, 0.335), (0.025, 0.340), (0.040, 0.332)], n=32, bevel=0.005)
    rod(marble, (0.0, 0.0, 0.736), (0.0, 0.0, 0.746), 0.305, n=28)
    lathe(
        gold,
        (0.0, 0.0, 0.746),
        [(0.0, 0.125), (0.025, 0.120), (0.11, 0.065), (0.24, 0.028), (0.34, 0.024)],
        n=24,
    )
    rod(gold, (0.06, -0.09, 0.768), (0.06, -0.09, 0.785), 0.012, n=10)
    lathe(
        lamp_glow,
        (0.0, 0.0, 1.055),
        [
            (0.0, 0.145),
            (0.012, 0.235),
            (0.045, 0.268),
            (0.115, 0.258),
            (0.185, 0.212),
            (0.232, 0.132),
            (0.252, 0.048),
        ],
        n=28,
    )
    lathe(gold, (0.0, 0.0, 1.300), [(0.0, 0.042), (0.016, 0.024), (0.024, 0.008)], n=16)


def jukebox():
    vu_glow = material("JukeboxGlowMat", "FFB648", 0.18, glow=2.6)
    for s in sides:
        for t in sides:
            brass_leg((s * 0.56, t * 0.25, 0.0), (s * 0.50, t * 0.21, 0.22), 0.018, 0.030, brass_frac=0.28, n=12)
    box(wood, (0.0, 0.0, 0.56), (1.24, 0.62, 0.68), r=0.018, segments=2)
    box(dark_wood, (0.0, -0.295, 0.56), (1.16, 0.04, 0.60), r=0.008, segments=1)
    for s in sides:
        box(gold, (s * 0.39, -0.312, 0.58), (0.34, 0.016, 0.50), r=0.006, segments=1)
        box(oat, (s * 0.39, -0.318, 0.58), (0.31, 0.014, 0.47), r=0.004, segments=1)
        for k in range(5):
            box(dark_wood, (s * 0.39, -0.326, 0.40 + k * 0.09), (0.30, 0.005, 0.008), r=0.001, segments=1)
    box(silver, (0.0, -0.312, 0.72), (0.36, 0.018, 0.22), r=0.006, segments=1)
    box(vu_glow, (0.0, -0.322, 0.765), (0.28, 0.012, 0.085), r=0.004, segments=1)
    for s in sides:
        rod(black, (s * 0.065, -0.330, 0.732), (s * 0.088, -0.330, 0.790), 0.0035, n=6)
    for kx in (-0.12, -0.04, 0.04, 0.12):
        rod(gold, (kx, -0.340, 0.665), (kx, -0.315, 0.665), 0.020, n=12, rim=0.003)
    box(black, (0.0, -0.18, 0.43), (0.36, 0.28, 0.28), r=0.006, segments=1)
    for j in range(10):
        bx = -0.145 + j * 0.031
        lean = -0.12 if j >= 8 else 0.0
        box(book_palette[j % 8], (bx, -0.20, 0.42), (0.018, 0.24, 0.25), r=0.002, roll=lean, segments=1)
    box(black, (-0.12, 0.0, 0.925), (0.58, 0.46, 0.052), r=0.010, segments=2)
    rod(silver, (-0.17, 0.0, 0.948), (-0.17, 0.0, 0.972), 0.195, n=28, rim=0.004)
    def build_vinyl():
        rod(vinyl_black, (-0.17, 0.0, 0.972), (-0.17, 0.0, 0.980), 0.186, n=28)
        for gr in (0.155, 0.120, 0.088):
            pipe(ash, [(-0.17 + gr * cos(t), gr * sin(t), 0.981) for t in angles(24)], 0.002, n=4, closed=True)
        rod(terra, (-0.17, 0.0, 0.979), (-0.17, 0.0, 0.983), 0.062, n=20)
        rod(gold, (-0.17, 0.0, 0.982), (-0.17, 0.0, 0.985), 0.024, n=14)
        rod(chrome, (-0.17, 0.0, 0.972), (-0.17, 0.0, 1.005), 0.006, n=8)
    named_node("VinylDisc", (-0.17, 0.0, 0.976), build_vinyl)
    rod(silver, (0.08, 0.14, 0.95), (0.08, 0.14, 1.015), 0.032, n=14)
    pipe(chrome, [(0.08, 0.19, 1.005), (0.08, 0.14, 1.005), (0.06, -0.02, 1.005), (0.01, -0.10, 0.996)], 0.006, n=7)
    box(black, (0.002, -0.115, 0.992), (0.024, 0.042, 0.016), r=0.003, yaw=0.45, segments=1)
    rod(gold, (0.10, -0.16, 0.95), (0.10, -0.16, 0.972), 0.018, n=12)
    box(glass, (-0.12, 0.22, 1.045), (0.58, 0.012, 0.22), r=0.003, tilt=-0.42, segments=1)
    box(wood, (0.42, 0.02, 0.945), (0.28, 0.36, 0.090), r=0.010, segments=1)
    for k in range(3):
        box(book_palette[(k + 2) % 8], (0.42, 0.02, 0.998 + k * 0.014), (0.25, 0.25, 0.010), r=0.002, yaw=0.06 * k, segments=1)


def ping_pong():
    table_top_mat = material("PingPongTopMat", "202630", 0.56)
    net_mesh_mat = material("PingPongNetMat", "1A1F28", 0.68, alpha=0.34)
    ball_mat = material("PingPongBallMat", "FF8B2E", 0.20, coat=0.45)

    box(table_top_mat, (0.0, 0.0, 0.758), (2.35, 1.38, 0.044), r=0.008, segments=2)
    box(dark_wood, (0.0, 0.0, 0.730), (2.28, 1.31, 0.016), r=0.004, segments=1)
    box(wood, (0.0, 0.0, 0.698), (2.22, 1.24, 0.056), r=0.012, segments=2)

    for s in sides:
        box(white, (0.0, s * 0.664, 0.7815), (2.304, 0.018, 0.003), r=0.0, segments=1)
        box(white, (s * 1.148, 0.0, 0.7815), (0.018, 1.346, 0.003), r=0.0, segments=1)
    box(white, (0.0, 0.0, 0.7815), (2.30, 0.009, 0.003), r=0.0, segments=1)

    for s in sides:
        for t in sides:
            rod(gold, (s * 0.86, t * 0.54, 0.0), (s * 0.86, t * 0.54, 0.022), 0.024, n=12)
            brass_leg((s * 0.86, t * 0.54, 0.014), (s * 0.72, t * 0.36, 0.685), 0.023, 0.036, brass_frac=0.14, n=12)
            rod(wood, (s * 0.80, t * 0.45, 0.24), (s * 0.36, t * 0.26, 0.685), 0.020, 0.022, n=10)
        box(wood, (s * 0.72, 0.0, 0.665), (0.068, 0.84, 0.054), r=0.010, segments=1)
        rod(gold, (s * 0.815, -0.49, 0.215), (s * 0.815, 0.49, 0.215), 0.014, n=12)
        for t in sides:
            rod(gold, (s * 0.815, t * 0.23, 0.215), (s * 0.815, t * 0.25, 0.215), 0.022, n=12)
    for t in sides:
        rod(gold, (-0.815, t * 0.24, 0.215), (0.815, t * 0.24, 0.215), 0.013, n=12)

    for t in sides:
        box(black, (0.0, t * 0.706, 0.760), (0.044, 0.052, 0.072), r=0.006, segments=1)
        rod(silver, (0.0, t * 0.710, 0.768), (0.0, t * 0.710, 0.922), 0.009, n=10)
        rod(gold, (0.0, t * 0.726, 0.742), (0.0, t * 0.748, 0.742), 0.012, n=10)
    box(white, (0.0, 0.0, 0.910), (0.010, 1.42, 0.016), r=0.002, segments=1)
    box(net_mesh_mat, (0.0, 0.0, 0.844), (0.004, 1.39, 0.118), r=0.0, segments=1)
    for k in range(5):
        z = 0.798 + k * 0.024
        rod(ash, (0.0, -0.705, z), (0.0, 0.705, z), 0.0022, n=6)
    for k in range(21):
        y = -0.66 + k * 0.066
        rod(ash, (0.0, y, 0.785), (0.0, y, 0.905), 0.0020, n=5)

    def paddle(px, py, yaw, top_mat, bot_mat):
        ca, sa = cos(yaw), sin(yaw)
        hx = px - ca * 0.125
        hy = py - sa * 0.125
        rod(wood, (hx, hy, 0.794), (px - ca * 0.03, py - sa * 0.03, 0.794), 0.014, 0.011, n=10)
        o_core = lathe(oak, (px, py, 0.784), [(0.0, 0.076), (0.008, 0.078), (0.012, 0.076)], n=20)
        o_core.scale = (1.12, 0.98, 1.0)
        o_core.rotation_euler = (0.0, 0.0, yaw)
        o_top = lathe(top_mat, (px, py, 0.794), [(0.0, 0.075), (0.004, 0.075)], n=20)
        o_top.scale = (1.10, 0.96, 1.0)
        o_top.rotation_euler = (0.0, 0.0, yaw)
        o_bot = lathe(bot_mat, (px, py, 0.781), [(0.0, 0.075), (0.003, 0.075)], n=20)
        o_bot.scale = (1.10, 0.96, 1.0)
        o_bot.rotation_euler = (0.0, 0.0, yaw)

    paddle(-0.90, -0.34, 0.48, ruby, rubber)
    paddle(0.92, 0.30, -2.52, rubber, ruby)

    def build_ball():
        ball(ball_mat, (0.0, 0.0, 0.92), (0.024, 0.024, 0.024), n=16)
        pipe(white, [(0.0245 * cos(t), 0.0245 * sin(t), 0.92) for t in angles(18)], 0.0022, n=5, closed=True)

    named_node("PingPongBall", (0.0, 0.0, 0.92), build_ball)


def aquarium():
    aq_glow = material("AquariumGlowMat", "24E4EE", 0.14, glow=2.6)
    aq_glass = material("AquariumGlassMat", "D4F5F8", 0.04, 0.04, coat=0.85, alpha=0.18, transmission=0.35)
    aq_water = material("AquariumWaterMat", "4AE0EC", 0.06, 0.02, coat=0.90, alpha=0.22, transmission=0.35)
    sand_mat = material("AquariumSandMat", "EBE3D2", 0.78)
    coral_pink = material("CoralRoseMat", "E26A7C", 0.56)
    coral_gold = material("CoralGoldMat", "F0A838", 0.50)

    box(black, (0.0, 0.0, 0.036), (1.38, 0.54, 0.072), r=0.008, segments=1)
    box(gold, (0.0, 0.0, 0.080), (1.44, 0.59, 0.016), r=0.003, segments=1)
    box(dark_wood, (0.0, 0.0, 0.418), (1.44, 0.58, 0.66), r=0.012, segments=2)
    for i in range(25):
        box(wood, ((i - 12) * 0.056, -0.296, 0.418), (0.036, 0.024, 0.625), r=0.006, segments=1)
    for s in sides:
        for j in range(9):
            box(wood, (s * 0.726, (j - 4) * 0.062, 0.418), (0.024, 0.038, 0.625), r=0.006, segments=1)
        rod(gold, (s * 0.048, -0.320, 0.46), (s * 0.048, -0.320, 0.64), 0.008, n=8)
    box(terrazzo, (0.0, 0.0, 0.768), (1.48, 0.62, 0.038), r=0.008, segments=2)
    box(gold, (0.0, 0.0, 0.790), (1.456, 0.596, 0.010), r=0.002, segments=1)

    box(aq_glass, (0.0, -0.286, 1.106), (1.44, 0.010, 0.624), r=0.002, segments=1)
    box(aq_glass, (0.0, 0.286, 1.106), (1.44, 0.010, 0.624), r=0.002, segments=1)
    for s in sides:
        box(aq_glass, (s * 0.715, 0.0, 1.106), (0.010, 0.562, 0.624), r=0.002, segments=1)
        pipe(silver, [(s * 0.48, 0.285, 1.32), (s * 0.48, 0.285, 1.418), (s * 0.48, 0.02, 1.418)], 0.010, n=7)
    box(black, (0.0, 0.01, 1.412), (1.18, 0.056, 0.020), r=0.006, segments=1)
    box(aq_glow, (0.0, 0.01, 1.398), (1.12, 0.034, 0.008), r=0.002, segments=1)
    box(aq_glow, (0.0, 0.268, 1.102), (1.36, 0.010, 0.50), r=0.003, segments=1)
    box(aq_water, (0.0, 0.0, 1.348), (1.41, 0.545, 0.008), r=0.001, segments=1)

    nx, ny = 10, 5
    sand_rings = []
    for iy in range(ny):
        v = iy / (ny - 1)
        y = -0.265 + 0.53 * v
        ring = []
        for ix in range(nx):
            u = ix / (nx - 1)
            x = -0.69 + 1.38 * u
            h = 0.822 + 0.045 * v + 0.018 * sin(u * pi * 2.2) * (0.4 + 0.6 * v)
            ring.append((x, y, h))
        sand_rings.append(ring)
    loft(sand_mat, sand_rings, closed=False, caps=False)
    box(sand_mat, (0.0, 0.0, 0.808), (1.40, 0.54, 0.034), r=0.0, segments=1)

    rocks = [
        (-0.42, 0.08, 0.88, (0.14, 0.10, 0.08)),
        (-0.26, 0.14, 0.90, (0.11, 0.09, 0.11)),
        (0.34, 0.10, 0.89, (0.15, 0.11, 0.09)),
        (0.50, 0.04, 0.86, (0.10, 0.08, 0.07)),
        (0.06, 0.14, 0.87, (0.09, 0.07, 0.06)),
    ]
    for rx, ry, rz, rsc in rocks:
        ball(ash, (rx, ry, rz), rsc, n=8)

    drift_branches = [
        [(-0.46, 0.06, 0.84), (-0.32, 0.08, 0.96), (-0.12, 0.04, 1.08), (0.10, -0.02, 1.14)],
        [(-0.28, 0.08, 0.98), (-0.18, -0.04, 1.12), (-0.06, -0.08, 1.24)],
        [(-0.18, 0.06, 1.05), (0.02, 0.12, 1.18), (0.16, 0.14, 1.26)],
    ]
    for pts in drift_branches:
        pipe(dark_wood, pts, 0.024, n=7)

    coral_specs = [
        (coral_pink, [(0.36, 0.08, 0.88), (0.34, 0.04, 0.98), (0.30, 0.02, 1.08)], 0.015),
        (coral_pink, [(0.36, 0.08, 0.88), (0.42, 0.06, 0.99), (0.46, 0.04, 1.10)], 0.014),
        (coral_pink, [(0.35, 0.06, 0.94), (0.38, -0.02, 1.05)], 0.011),
        (coral_gold, [(0.48, 0.02, 0.86), (0.53, -0.02, 0.95), (0.56, -0.04, 1.03)], 0.013),
        (coral_gold, [(0.48, 0.02, 0.86), (0.45, -0.05, 0.96)], 0.011),
    ]
    for cmat, cpts, cr in coral_specs:
        pipe(cmat, cpts, cr, n=6)
        ball(cmat, cpts[-1], (cr * 1.15, cr * 1.15, cr * 1.15), n=8)

    for idx, (px, py, ph) in enumerate((
        (-0.56, 0.16, 0.34), (-0.48, 0.18, 0.28), (-0.36, 0.17, 0.26),
        (0.22, 0.17, 0.28), (0.56, 0.16, 0.32), (0.62, 0.14, 0.24),
    )):
        for k in range(3):
            ang = idx * 0.9 + k * 2.05
            dx, dy = 0.032 * cos(ang), 0.024 * sin(ang)
            pipe(greens[(idx + k) % 3], [(px, py, 0.84), (px + dx * 0.6, py + dy * 0.6, 0.84 + ph * 0.55), (px + dx, py + dy, 0.84 + ph)], 0.010, n=5)

    def build_fish(fx, fy, fz, scale, direction, body_mat, accent_mat, fin_mat):
        d = direction
        profile = [
            (-0.072, 0.004, 0.004),
            (-0.048, 0.014, 0.024),
            (-0.015, 0.020, 0.036),
            (0.020, 0.018, 0.034),
            (0.052, 0.010, 0.018),
            (0.074, 0.005, 0.010),
        ]
        rings = []
        for x_off, ry, rz in profile:
            ring = [(fx + d * x_off * scale, fy + ry * scale * cos(t), fz + rz * scale * sin(t)) for t in angles(10)]
            rings.append(ring)
        loft(body_mat, rings, closed=True, caps=True)
        tail_x = fx + d * 0.072 * scale
        tail_end = fx + d * 0.118 * scale
        mesh(
            fin_mat,
            [
                (tail_x, fy, fz + 0.008 * scale),
                (tail_x, fy, fz - 0.008 * scale),
                (tail_end, fy, fz - 0.036 * scale),
                (tail_x + d * 0.026 * scale, fy, fz),
                (tail_end, fy, fz + 0.036 * scale),
            ],
            [(0, 1, 3), (1, 2, 3), (0, 3, 4)],
            smooth=False,
        )
        mesh(
            fin_mat,
            [
                (fx - d * 0.028 * scale, fy, fz + 0.032 * scale),
                (fx + d * 0.036 * scale, fy, fz + 0.024 * scale),
                (fx + d * 0.024 * scale, fy, fz + 0.056 * scale),
                (fx - d * 0.010 * scale, fy, fz + 0.052 * scale),
            ],
            [(0, 1, 2, 3)],
            smooth=False,
        )
        box(accent_mat, (fx + d * 0.004 * scale, fy, fz), (0.016 * scale, 0.042 * scale, 0.062 * scale), r=0.002, segments=1)
        for ey in sides:
            ball(black, (fx - d * 0.046 * scale, fy + ey * 0.013 * scale, fz + 0.008 * scale), (0.005 * scale, 0.004 * scale, 0.005 * scale), n=6)

    named_node("Fish_0", (-0.30, -0.06, 1.16), lambda: build_fish(-0.30, -0.06, 1.16, 1.15, -1, terra, white, black))
    named_node("Fish_1", (0.24, 0.03, 1.07), lambda: build_fish(0.24, 0.03, 1.07, 1.05, 1, cobalt, ochre, ochre))
    named_node("Fish_2", (-0.02, -0.08, 1.24), lambda: build_fish(-0.02, -0.08, 1.24, 0.95, -1, ochre, coral_pink, white))


def fireplace():
    travertine = material("TravertineMat", "DFD4BE", 0.48)
    fire_glow = material("FireplaceGlowMat", "FF8A22", 0.14, glow=3.8)
    fire_glass = material("FireplaceGlassMat", "E8F2F5", 0.04, 0.05, coat=0.85, alpha=0.16, transmission=0.30)

    obsidian = material("ObsidianHearthMat", "101218", 0.78, 0.18)

    box(obsidian, (0.0, 0.0, 0.022), (1.30, 0.56, 0.044), r=0.006, segments=1)
    box(travertine, (0.0, 0.0, 0.128), (1.36, 0.62, 0.172), r=0.014, segments=2)
    box(gold, (0.0, 0.0, 0.220), (1.32, 0.58, 0.012), r=0.003, segments=1)

    for s in sides:
        box(travertine, (s * 0.54, 0.01, 0.690), (0.26, 0.54, 0.92), r=0.014, segments=2)
        for k in range(3):
            box(oat, (s * (0.475 + k * 0.062), -0.262, 0.690), (0.022, 0.012, 0.84), r=0.004, segments=1)
    box(travertine, (0.0, 0.18, 0.690), (0.86, 0.20, 0.92), r=0.012, segments=2)
    box(travertine, (0.0, 0.0, 1.185), (1.36, 0.60, 0.110), r=0.016, segments=2)
    box(gold, (0.0, -0.292, 1.124), (1.28, 0.016, 0.012), r=0.003, segments=1)

    box(obsidian, (0.0, -0.02, 0.365), (0.86, 0.48, 0.11), r=0.010, segments=1)
    box(obsidian, (0.0, -0.02, 1.005), (0.86, 0.48, 0.11), r=0.010, segments=1)
    for s in sides:
        box(obsidian, (s * 0.415, -0.02, 0.685), (0.046, 0.48, 0.56), r=0.008, segments=1)
    box(obsidian, (0.0, 0.175, 0.685), (0.80, 0.04, 0.56), r=0.004, segments=1)
    for k in range(13):
        box(rubber, (-0.36 + k * 0.06, 0.150, 0.685), (0.024, 0.018, 0.51), r=0.003, segments=1)

    box(gold, (0.0, -0.258, 0.958), (0.83, 0.016, 0.016), r=0.003, segments=1)
    box(gold, (0.0, -0.258, 0.418), (0.83, 0.016, 0.016), r=0.003, segments=1)
    for s in sides:
        box(gold, (s * 0.408, -0.258, 0.688), (0.016, 0.016, 0.55), r=0.003, segments=1)

    box(silver, (0.0, -0.02, 0.430), (0.58, 0.13, 0.026), r=0.005, segments=1)
    box(black, (0.0, -0.02, 0.444), (0.50, 0.056, 0.010), r=0.002, segments=1)

    box(fire_glass, (0.0, -0.228, 0.520), (0.76, 0.010, 0.190), r=0.002, segments=1)
    for s in sides:
        box(gold, (s * 0.34, -0.228, 0.446), (0.036, 0.028, 0.044), r=0.004, segments=1)

    stones = [
        (-0.30, -0.06, 0.445, (0.046, 0.036, 0.024)),
        (-0.22, 0.06, 0.448, (0.042, 0.034, 0.026)),
        (-0.12, -0.10, 0.446, (0.048, 0.032, 0.022)),
        (0.00, 0.09, 0.448, (0.044, 0.038, 0.024)),
        (0.11, -0.09, 0.445, (0.042, 0.034, 0.022)),
        (0.24, 0.07, 0.448, (0.048, 0.036, 0.026)),
        (0.31, -0.05, 0.446, (0.044, 0.032, 0.022)),
        (-0.06, 0.07, 0.446, (0.038, 0.030, 0.020)),
        (0.16, 0.06, 0.446, (0.036, 0.032, 0.022)),
    ]
    for idx, (sx, sy, sz, sc) in enumerate(stones):
        ball(rubber if idx % 2 == 0 else ash, (sx, sy, sz), sc, n=8)

    rod(dark_wood, (-0.29, 0.05, 0.465), (-0.04, -0.04, 0.535), 0.034, 0.028, n=10)
    rod(coffee, (0.28, 0.04, 0.465), (0.03, -0.05, 0.540), 0.032, 0.026, n=10)
    rod(dark_wood, (-0.18, -0.09, 0.462), (0.14, 0.07, 0.515), 0.028, 0.024, n=10)
    rod(coffee, (0.18, -0.08, 0.462), (-0.08, 0.09, 0.520), 0.026, 0.022, n=10)

    def build_flame(fx, fy, fz, h, w, lean):
        steps = 8
        rings = []
        for k in range(steps):
            u = k / (steps - 1)
            r = w * (sin(pi * (u ** 0.72)) * (1.0 - 0.55 * u) + 0.04 * (1.0 - u))
            cx = fx + lean * (u * u) + 0.012 * sin(u * pi * 2.0)
            cy = fy + 0.008 * cos(u * pi * 1.5)
            cz = fz + h * u
            rings.append([(cx + r * cos(t), cy + r * 0.68 * sin(t), cz) for t in angles(10)])
        loft(fire_glow, rings, closed=True, caps=True)
        side_rings = []
        for k in range(6):
            u = k / 5.0
            r = w * 0.56 * sin(pi * (u ** 0.75)) * (1.0 - 0.5 * u) + 0.003
            cx = fx - lean * 0.7 * u + (0.032 if lean >= 0 else -0.032) * (0.4 + 0.6 * u)
            cy = fy - 0.014
            cz = fz + h * 0.68 * u
            side_rings.append([(cx + r * cos(t), cy + r * 0.65 * sin(t), cz) for t in angles(8)])
        loft(fire_glow, side_rings, closed=True, caps=True)
        ball(fire_glow, (fx, fy - 0.01, fz + 0.008), (w * 0.95, 0.024, 0.014), n=8)

    named_node("Flame_0", (-0.16, -0.01, 0.455), lambda: build_flame(-0.16, -0.01, 0.455, 0.25, 0.056, -0.035))
    named_node("Flame_1", (0.0, -0.01, 0.455), lambda: build_flame(0.0, -0.01, 0.455, 0.33, 0.072, 0.018))
    named_node("Flame_2", (0.16, -0.01, 0.455), lambda: build_flame(0.16, -0.01, 0.455, 0.24, 0.054, 0.034))


def chess_table():
    for s in sides:
        for t in sides:
            brass_leg((s * 0.28, t * 0.36, 0.0), (s * 0.22, t * 0.29, 0.665), 0.018, 0.028, brass_frac=0.22, n=10)
    rod(gold, (-0.25, -0.325, 0.18), (0.25, 0.325, 0.18), 0.011, n=8)
    rod(gold, (-0.25, 0.325, 0.18), (0.25, -0.325, 0.18), 0.011, n=8)
    ball(gold, (0.0, 0.0, 0.18), (0.022, 0.022, 0.016), n=10)

    box(dark_wood, (0.0, 0.0, 0.668), (0.64, 0.80, 0.064), r=0.010, segments=1)
    for t in sides:
        rod(gold, (-0.045, t * 0.412, 0.668), (0.045, t * 0.412, 0.668), 0.007, n=8)
    box(wood, (0.0, 0.0, 0.708), (0.74, 0.94, 0.036), r=0.012, segments=2)
    box(gold, (0.0, 0.0, 0.727), (0.584, 0.584, 0.006), r=0.002, segments=1)

    sq = 0.070
    b_verts = [((c - 4) * sq, (r - 4) * sq, 0.7305) for r in range(9) for c in range(9)]
    b_faces = [(r * 9 + c, r * 9 + c + 1, (r + 1) * 9 + c + 1, (r + 1) * 9 + c) for r in range(8) for c in range(8)]
    board_obj = mesh(marble, b_verts, b_faces, smooth=False)
    board_obj.data.materials.append(terrazzo)
    for r in range(8):
        for c in range(8):
            if (r + c) % 2 == 1:
                board_obj.data.polygons[r * 8 + c].material_index = 1

    box(wood, (0.0, 0.385, 0.752), (0.16, 0.056, 0.052), r=0.006, segments=1)
    for s in sides:
        rod(white, (s * 0.038, 0.355, 0.752), (s * 0.038, 0.360, 0.752), 0.019, n=12)
        rod(gold, (s * 0.038, 0.385, 0.778), (s * 0.038, 0.385, 0.788), 0.010, n=8)

    def piece(mat, px, py, kind, z0=0.731):
        if kind == "king":
            lathe(mat, (px, py, z0), [(0.0, 0.022), (0.008, 0.020), (0.018, 0.012), (0.048, 0.010), (0.056, 0.017), (0.068, 0.015), (0.074, 0.006)], n=10)
            box(mat, (px, py, z0 + 0.080), (0.005, 0.005, 0.014), r=0.001, segments=1)
            box(mat, (px, py, z0 + 0.082), (0.013, 0.005, 0.005), r=0.001, segments=1)
        elif kind == "queen":
            lathe(mat, (px, py, z0), [(0.0, 0.021), (0.008, 0.019), (0.018, 0.011), (0.044, 0.010), (0.055, 0.018), (0.064, 0.014), (0.068, 0.008)], n=10)
            ball(mat, (px, py, z0 + 0.072), (0.007, 0.007, 0.007), n=8)
        elif kind == "rook":
            lathe(mat, (px, py, z0), [(0.0, 0.020), (0.008, 0.018), (0.016, 0.012), (0.042, 0.011), (0.048, 0.016), (0.058, 0.016), (0.058, 0.011)], n=10)
        elif kind == "bishop":
            lathe(mat, (px, py, z0), [(0.0, 0.019), (0.008, 0.017), (0.016, 0.010), (0.038, 0.009), (0.050, 0.014), (0.062, 0.007), (0.066, 0.003)], n=10)
        elif kind == "knight":
            lathe(mat, (px, py, z0), [(0.0, 0.019), (0.008, 0.017), (0.018, 0.012), (0.034, 0.013)], n=10)
            box(mat, (px, py, z0 + 0.044), (0.018, 0.024, 0.026), r=0.005, tilt=0.22, segments=1)
            box(mat, (px, py - 0.009, z0 + 0.052), (0.014, 0.020, 0.014), r=0.004, tilt=-0.32, segments=1)
        else:
            lathe(mat, (px, py, z0), [(0.0, 0.016), (0.007, 0.014), (0.014, 0.008), (0.030, 0.007), (0.034, 0.010)], n=10)
            ball(mat, (px, py, z0 + 0.040), (0.010, 0.010, 0.010), n=8)

    board_pieces = [
        (oak, 0, 3, "king"), (oak, 0, 5, "rook"), (oak, 1, 2, "bishop"),
        (oak, 1, 1, "pawn"), (oak, 2, 3, "pawn"), (oak, 2, 5, "pawn"), (oak, 3, 2, "pawn"),
        (dark_wood, 7, 4, "king"), (dark_wood, 7, 1, "rook"), (dark_wood, 6, 5, "queen"),
        (dark_wood, 5, 3, "bishop"), (dark_wood, 5, 6, "knight"),
        (dark_wood, 6, 2, "pawn"), (dark_wood, 5, 4, "pawn"), (dark_wood, 4, 5, "pawn"),
    ]
    for pmat, col, row, kind in board_pieces:
        piece(pmat, (col - 3.5) * sq, (row - 3.5) * sq, kind)

    piece(dark_wood, -0.14, -0.39, "pawn")
    piece(oak, 0.12, -0.39, "pawn")

    hero_x, hero_y = 0.5 * sq, -0.5 * sq
    def build_hero_piece():
        rod(gold, (hero_x, hero_y, 0.731), (hero_x, hero_y, 0.736), 0.021, n=12)
        piece(gold, hero_x, hero_y, "knight", z0=0.734)
    named_node("ChessPiece", (hero_x, hero_y, 0.731), build_hero_piece)

    for s in sides:
        cx = s * 0.56
        for dx, dy in ((-0.13, -0.16), (-0.13, 0.16), (0.11, -0.17), (0.11, 0.17)):
            lx = cx + s * dx
            brass_leg((lx + s * 0.015 * (1 if dx > 0 else -1), dy * 1.06, 0.0), (lx, dy, 0.42), 0.014, 0.020, brass_frac=0.22, n=8)
        box(wood, (cx - s * 0.01, 0.0, 0.425), (0.30, 0.40, 0.032), r=0.010, segments=1)
        box(cognac, (cx - s * 0.01, 0.0, 0.456), (0.28, 0.37, 0.044), r=0.018, segments=2)
        for dy in (-0.16, 0.16):
            rod(wood, (cx + s * 0.11, dy, 0.42), (cx + s * 0.135, dy, 0.74), 0.016, 0.014, n=8)
        arc_pts = []
        for k in range(11):
            u = (k / 10.0) * 2.0 - 1.0
            px = cx + s * (0.135 - 0.075 * u * u)
            py = u * 0.21
            pz = 0.752 - 0.036 * u * u
            arc_pts.append((px, py, pz))
        pipe(wood, arc_pts, 0.024, n=8)
        box(cognac, (cx + s * 0.115, 0.0, 0.635), (0.038, 0.28, 0.15), r=0.014, segments=1)


def vending_machine():
    vend_glow = material("VendingGlowMat", "D4F5FF", 0.14, glow=2.4)
    vend_glass = material("VendingGlassMat", "E2F4FA", 0.04, 0.05, coat=0.85, alpha=0.14, transmission=0.25)

    box(rubber, (0.0, 0.0, 0.030), (0.90, 0.74, 0.060), r=0.008, segments=1)
    box(black, (0.0, 0.14, 0.968), (0.96, 0.52, 1.824), r=0.020, segments=2)
    box(black, (0.0, -0.25, 1.795), (0.96, 0.28, 0.170), r=0.014, segments=1)
    box(black, (0.0, -0.25, 0.675), (0.96, 0.28, 0.230), r=0.012, segments=1)
    box(black, (0.0, -0.25, 0.175), (0.96, 0.28, 0.230), r=0.012, segments=1)
    box(black, (-0.445, -0.25, 1.245), (0.070, 0.28, 0.94), r=0.010, segments=1)
    box(black, (0.330, -0.25, 1.245), (0.300, 0.28, 0.94), r=0.012, segments=1)
    for s in sides:
        box(black, (s * 0.435, -0.25, 0.43), (0.090, 0.28, 0.30), r=0.008, segments=1)
        box(silver, (s * 0.474, -0.378, 0.968), (0.022, 0.032, 1.80), r=0.006, segments=1)

    box(silver, (0.0, -0.382, 1.818), (0.92, 0.028, 0.100), r=0.008, segments=1)
    box(vend_glow, (-0.12, -0.398, 1.818), (0.50, 0.008, 0.032), r=0.003, segments=1)
    box(gold, (0.31, -0.398, 1.818), (0.18, 0.008, 0.024), r=0.003, segments=1)

    box(silver, (-0.115, -0.384, 1.712), (0.62, 0.028, 0.030), r=0.005, segments=1)
    box(silver, (-0.115, -0.384, 0.778), (0.62, 0.028, 0.030), r=0.005, segments=1)
    box(silver, (-0.410, -0.384, 1.245), (0.030, 0.028, 0.96), r=0.005, segments=1)
    box(silver, (0.180, -0.384, 1.245), (0.030, 0.028, 0.96), r=0.005, segments=1)

    box(vend_glow, (-0.115, -0.128, 1.245), (0.55, 0.012, 0.88), r=0.002, segments=1)
    box(vend_glow, (-0.115, -0.25, 1.692), (0.54, 0.20, 0.010), r=0.002, segments=1)

    shelf_zs = (0.88, 1.15, 1.42)
    can_mats = (
        (emerald, ochre, white, cobalt, terra),
        (ruby, ochre, emerald, rose, cobalt),
        (slate, terra, white, gold, cobalt),
    )
    for row_idx, sz in enumerate(shelf_zs):
        box(silver, (-0.115, -0.245, sz), (0.56, 0.22, 0.016), r=0.003, segments=1)
        box(black, (-0.115, -0.356, sz), (0.55, 0.012, 0.022), r=0.002, segments=1)
        for col_idx in range(5):
            cx = -0.315 + col_idx * 0.10
            mat = can_mats[row_idx][col_idx]
            box(vend_glow, (cx, -0.364, sz), (0.044, 0.006, 0.009), r=0.001, segments=1)
            if row_idx == 1:
                lathe(mat, (cx, -0.24, sz + 0.008), [(0.0, 0.031), (0.105, 0.031), (0.150, 0.013), (0.188, 0.012)], n=10)
                rod(white, (cx, -0.24, sz + 0.046), (cx, -0.24, sz + 0.090), 0.032, n=10)
                rod(silver, (cx, -0.24, sz + 0.192), (cx, -0.24, sz + 0.206), 0.014, n=10)
            elif row_idx == 0:
                rod(mat, (cx, -0.24, sz + 0.008), (cx, -0.24, sz + 0.168), 0.032, n=10)
                rod(silver, (cx, -0.24, sz + 0.166), (cx, -0.24, sz + 0.176), 0.029, n=10)
                rod(white, (cx, -0.24, sz + 0.072), (cx, -0.24, sz + 0.108), 0.033, n=10)
            else:
                rod(mat, (cx, -0.24, sz + 0.008), (cx, -0.24, sz + 0.136), 0.033, n=10)
                rod(silver, (cx, -0.24, sz + 0.134), (cx, -0.24, sz + 0.144), 0.030, n=10)
                rod(gold, (cx, -0.24, sz + 0.056), (cx, -0.24, sz + 0.080), 0.034, n=10)

    box(vend_glass, (-0.115, -0.380, 1.245), (0.56, 0.008, 0.90), r=0.0, segments=1)

    box(wood, (0.330, -0.386, 1.245), (0.21, 0.018, 0.94), r=0.006, segments=1)
    box(silver, (0.330, -0.396, 1.265), (0.175, 0.014, 0.66), r=0.005, segments=1)
    box(midnight, (0.330, -0.404, 1.49), (0.14, 0.010, 0.095), r=0.003, segments=1)
    box(vend_glow, (0.330, -0.409, 1.49), (0.115, 0.006, 0.062), r=0.002, segments=1)
    for r in range(4):
        for c in range(3):
            bx = 0.285 + c * 0.045
            bz = 1.36 - r * 0.048
            bmat = vend_glow if (r == 0 and c == 1) or (r == 2 and c == 2) else black
            box(bmat, (bx, -0.406, bz), (0.028, 0.012, 0.028), r=0.002, segments=1)
    box(midnight, (0.330, -0.404, 1.07), (0.12, 0.012, 0.11), r=0.004, segments=1)
    box(gold, (0.330, -0.411, 1.07), (0.072, 0.006, 0.010), r=0.001, segments=1)
    box(gold, (0.330, -0.406, 0.965), (0.032, 0.012, 0.046), r=0.003, segments=1)

    box(gold, (0.0, -0.382, 0.562), (0.82, 0.028, 0.032), r=0.005, segments=1)
    box(gold, (0.0, -0.382, 0.298), (0.82, 0.028, 0.032), r=0.005, segments=1)
    for s in sides:
        box(gold, (s * 0.395, -0.382, 0.43), (0.032, 0.028, 0.295), r=0.005, segments=1)
    box(rubber, (0.0, -0.145, 0.43), (0.76, 0.03, 0.25), r=0.002, segments=1)
    box(gold, (0.0, -0.345, 0.465), (0.73, 0.016, 0.175), r=0.004, tilt=0.20, segments=1)
    rod(gold, (-0.31, -0.388, 0.415), (0.31, -0.388, 0.415), 0.011, n=10)
    for k in range(5):
        box(rubber, (0.0, -0.392, 0.13 + k * 0.024), (0.72, 0.008, 0.010), r=0.001, segments=1)


def synth_station():
    synth_glow = material("SynthGlowMat", "2AF4D8", 0.14, glow=2.8)
    theta = 0.46
    ct, st = cos(theta), sin(theta)

    def panel_pt(x, u, h_off):
        return (x, 0.085 + u * ct - h_off * st, 0.895 + u * st + h_off * ct)

    for s in sides:
        x = s * 0.48
        box(black, (x, 0.0, 0.036), (0.048, 0.56, 0.036), r=0.008, segments=1)
        for y in (-0.25, 0.25):
            rod(gold, (x, y, 0.0), (x, y, 0.028), 0.018, n=10)
        rod(black, (x, -0.16, 0.044), (x, 0.04, 0.74), 0.022, 0.020, n=10)
        rod(black, (x, 0.22, 0.044), (x, 0.08, 0.74), 0.022, 0.020, n=10)
        box(black, (x, 0.02, 0.736), (0.046, 0.52, 0.032), r=0.006, segments=1)
    rod(black, (-0.48, 0.08, 0.34), (0.48, 0.08, 0.34), 0.016, n=10)
    for s in sides:
        rod(gold, (s * 0.45, 0.08, 0.34), (s * 0.49, 0.08, 0.34), 0.022, n=10)

    box(black, (0.14, -0.06, 0.014), (0.095, 0.18, 0.028), r=0.005, segments=1)
    box(gold, (0.14, -0.08, 0.034), (0.062, 0.14, 0.014), r=0.003, tilt=0.16, segments=1)

    cheek_profile = [
        (-0.27, 0.745),
        (0.27, 0.745),
        (0.27, 1.015),
        (0.18, 1.015),
        (-0.07, 0.875),
        (-0.27, 0.818),
    ]
    for s in sides:
        xs = sorted([s * 0.562, s * 0.610])
        loft(wood, [[(x, y, z) for y, z in cheek_profile] for x in xs], bevel=0.008, segments=2)

    box(black, (0.0, 0.0, 0.772), (1.13, 0.52, 0.056), r=0.008, segments=1)
    box(midnight, panel_pt(0.0, 0.0, -0.048), (1.124, 0.36, 0.096), r=0.008, tilt=theta, segments=1)
    box(silver, panel_pt(0.0, 0.0, 0.004), (1.09, 0.32, 0.010), r=0.003, tilt=theta, segments=1)
    box(black, (0.0, 0.255, 0.885), (1.124, 0.030, 0.24), r=0.006, segments=1)

    box(black, (-0.49, -0.155, 0.798), (0.11, 0.165, 0.030), r=0.004, segments=1)
    for wx in (-0.515, -0.465):
        rod(rubber, (wx - 0.011, -0.155, 0.812), (wx + 0.011, -0.155, 0.812), 0.026, n=12)
        rod(gold, (wx - 0.013, -0.155, 0.812), (wx - 0.010, -0.155, 0.812), 0.024, n=12)

    def build_keys():
        n_white = 21
        kw = 0.042
        x0 = -0.375
        for i in range(n_white):
            kx = x0 + i * kw
            box(white, (kx, -0.152, 0.805), (kw - 0.0035, 0.168, 0.024), r=0.0, segments=1)
        black_pattern = (0, 1, 3, 4, 5)
        for i in range(n_white - 1):
            if (i % 7) in black_pattern:
                kx = x0 + (i + 0.52) * kw
                box(vinyl_black, (kx, -0.112, 0.822), (kw * 0.60, 0.104, 0.022), r=0.0, segments=1)

    named_node("SynthKeys", (0.04, -0.152, 0.805), build_keys)

    box(midnight, panel_pt(-0.02, 0.035, 0.014), (0.26, 0.125, 0.014), r=0.003, tilt=theta, segments=1)
    box(synth_glow, panel_pt(-0.02, 0.035, 0.022), (0.225, 0.096, 0.006), r=0.001, tilt=theta, segments=1)
    wave_pts = [panel_pt(-0.11 + 0.18 * (k / 16.0), 0.035 + 0.028 * sin((k / 16.0) * tau * 2.0), 0.028) for k in range(17)]
    pipe(white, wave_pts, 0.0030, n=5)

    pad_colors = (synth_glow, terra, synth_glow, white, ochre, synth_glow, cobalt, white, synth_glow, synth_glow, terra, white, synth_glow, ochre, synth_glow, synth_glow)
    for k in range(16):
        px = -0.45 + k * 0.060
        box(pad_colors[k], panel_pt(px, -0.108, 0.016), (0.040, 0.038, 0.014), r=0.002, tilt=theta, segments=1)

    knob_xs = (-0.46, -0.37, -0.28, -0.19, 0.17, 0.26, 0.35, 0.44)
    for u_row in (-0.015, 0.075):
        for kx in knob_xs:
            p0 = panel_pt(kx, u_row, 0.008)
            p1 = panel_pt(kx, u_row, 0.024)
            p2 = panel_pt(kx, u_row, 0.044)
            rod(black, p0, p1, 0.020, 0.018, n=10)
            rod(gold, p1, p2, 0.015, 0.014, n=10)

    for k in range(4):
        fx = -0.45 + k * 0.052
        box(rubber, panel_pt(fx, 0.132, 0.010), (0.008, 0.056, 0.006), r=0.0, tilt=theta, segments=1)
        pos_u = 0.132 + ((0.2, 0.78, 0.42, 0.86)[k] - 0.5) * 0.042
        box(terra if k == 0 else gold, panel_pt(fx, pos_u, 0.018), (0.020, 0.016, 0.016), r=0.002, tilt=theta, segments=1)

    for jx in (-0.36, -0.26, -0.16, 0.16, 0.26, 0.36):
        rod(gold, (jx, 0.262, 0.935), (jx, 0.280, 0.935), 0.011, n=8)
        rod(black, (jx, 0.278, 0.935), (jx, 0.284, 0.935), 0.006, n=6)


desk_catalog = [
    (desk, 3.8, 1.3, None),
    (monitor, 1.3, 0.36, 0.76),
    (ergo_chair, 0.72, None, 1.18),
]

furniture_catalog = [
    (sofa, 2.80, 1.00, 0.84),
    (armchair, 1.05, 1.00, 0.90),
    (beanbag, 0.95, 0.95, 0.50),
    (coffee_table, 1.45, 0.95, 0.50),
    (plant, 0.85, 0.85, 1.65),
    (bookshelf, 1.50, 0.52, 1.85),
    (espresso_bar, 1.65, 0.82, 1.48),
    (arcade, 0.95, 0.95, 1.82),
    (floor_lamp, None, 0.75, 2.05),
    (whiteboard, 1.60, 0.50, 1.85),
    (lounge_bench, 2.10, 0.85, 0.46),
    (meeting_table, 2.00, 2.00, 0.80),
    (slot_machine, 0.92, 0.86, 1.88),
    (neon_sign, 0.75, 0.55, 1.75),
    (table_lamp, 0.68, 0.68, 1.32),
    (jukebox, 1.25, 0.65, 1.12),
    (ping_pong, 2.35, 1.38, None),
    (aquarium, 1.48, 0.62, 1.42),
    (fireplace, 1.36, 0.62, 1.24),
    (chess_table, 1.40, 0.96, 0.78),
    (vending_machine, 0.96, 0.80, 1.88),
    (synth_station, 1.22, 0.64, 1.02),
]


def is_separate_mat(obj):
    if not obj.data.materials:
        return False
    mname = obj.data.materials[0].name.lower()
    return any(k in mname for k in SEPARATE_MATS)


def join_objects(objs, target_name):
    bpy.ops.object.select_all(action="DESELECT")
    bpy.context.view_layer.objects.active = objs[0]
    for o in objs:
        o.select_set(True)
    bpy.ops.object.convert(target="MESH")
    if len(objs) > 1:
        bpy.ops.object.join()
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    obj = bpy.context.object
    obj.name = target_name
    return obj


def bounds(objects):
    points = [obj.matrix_world @ v.co for obj in objects for v in obj.data.vertices]
    return [Vector(f(axis) for axis in zip(*points)) for f in (min, max)]


def export(builder, w, d, h):
    parts.clear()
    named_groups.clear()
    builder()
    bpy.context.view_layer.update()
    name = "ergo-chair" if builder == ergo_chair else builder.__name__

    body_parts = []
    separate_parts = []
    for o in parts:
        if is_separate_mat(o):
            separate_parts.append(o)
        else:
            body_parts.append(o)

    export_objs = []
    pivot_objs = []

    if body_parts:
        export_objs.append(join_objects(body_parts, name))

    separate_by_mat = {}
    for sp in separate_parts:
        mname = sp.data.materials[0].name
        separate_by_mat.setdefault(mname, []).append(sp)

    for mname, sp_list in separate_by_mat.items():
        sname = "MonitorScreen" if mname == "MonitorScreenMat" else f"{name}_{mname}"
        export_objs.append(join_objects(sp_list, sname))

    for node_name, pivot_pos, sub_parts in named_groups:
        grp_obj = join_objects(sub_parts, node_name)
        grp_obj.data.transform(Matrix.Translation(-pivot_pos))
        grp_obj.data.update()
        grp_obj.location = pivot_pos
        export_objs.append(grp_obj)
        pivot_objs.append(grp_obj)

    bpy.context.view_layer.update()
    low, high = bounds(export_objs)
    center = (low + high) * 0.5
    center.z = low.z
    span = high - low
    sx = w / span.x if w else (d / span.y if d else 1.0)
    sy = d / span.y if d else (w / span.x if w else 1.0)
    sz = h / span.z if h else 1.0
    scale_mat = Matrix.Diagonal(Vector((sx, sy, sz, 1.0)))

    pivot_set = set(pivot_objs)
    bpy.ops.object.select_all(action="DESELECT")
    for o in export_objs:
        if o in pivot_set:
            p = o.location
            o.data.transform(scale_mat)
            o.data.update()
            o.location = Vector(((p.x - center.x) * sx, (p.y - center.y) * sy, (p.z - center.z) * sz))
        else:
            o.data.transform(scale_mat @ Matrix.Translation(-center))
            o.data.update()
        o.select_set(True)

    folder = root if builder in (desk, monitor, ergo_chair) else root / "furniture"
    path = folder / (name + ".glb")
    bpy.ops.export_scene.gltf(
        filepath=str(path),
        use_selection=True,
        export_yup=True,
        export_format="GLB",
        export_materials="EXPORT",
    )
    size = path.stat().st_size
    print(f"EXPORTED {path} {size}", flush=True)
    bpy.ops.object.delete()
    return path


def main():
    args = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
    only_furniture = "--furniture-only" in args
    catalog = furniture_catalog if only_furniture else (desk_catalog + furniture_catalog)
    only_arg = next((a.split("=", 1)[1] for a in args if a.startswith("--only=")), None)
    if only_arg is not None:
        wanted = {item.strip() for item in only_arg.split(",") if item.strip()}
        catalog = [
            entry
            for entry in catalog
            if ("ergo-chair" if entry[0] == ergo_chair else entry[0].__name__) in wanted
        ]
    for entry in catalog:
        export(*entry)


if __name__ == "__main__":
    main()
