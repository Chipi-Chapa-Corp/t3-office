from math import cos, sin, pi
from pathlib import Path
from runpy import run_path
from types import SimpleNamespace

import bpy


f = SimpleNamespace(**run_path(str(Path(__file__).with_name("generate-blender-furniture.py"))))
brass = f.material("Honey brass", "E6B46B", .32, .76)
walnut = f.material("Black walnut", "754029", .38)
heartwood = f.material("Ribbon grain", "A65F38", .39)
oak = f.material("Bent oak", "C88B50", .42)
moss = f.material("Cushion moss", "739440", .85)
hide = f.material("Pine leather", "25514A", .58)
saddle = f.material("Saddle leather", "AC512B", .49)
light = f.material("Firefly", "FFE092", .3, glow=2)
screen = f.material("MonitorScreenMat", "173C56", .29, glow=.22)


def oval(mat, center, size, n=10):
    obj = f.lathe(mat, center, [(-1, .24), (-.62, .8), (0, 1), (.7, .74), (1, .2)], n)
    obj.scale = size
    return obj


def trestle(x):
    f.box(walnut, (x, 0, .731), (.23, 1.12, .066), .021)
    for sign in f.sides:
        sections = [(0, .51, .093), (.066, .5, .091), (.26, .378, .068),
                    (.49, .212, .058), (.616, .19, .075), (.71, .256, .105)]
        rings = [[(x + w * cos(t), sign * y + w * .82 * sin(t), z)
                  for t in f.angles(8)] for z, y, w in sections]
        f.loft(brass, rings[:2])
        f.loft(heartwood, rings[1:])
        f.rod(brass, (x - .08, sign * .29, .38), (x + .08, sign * .29, .38), .034, n=10)
    f.box(walnut, (x, 0, .38), (.086, .61, .082), .018, segments=1)


def desk():
    def edge(inset):
        half = 1.9 - inset
        depth = .65 - inset
        line = [(half - .13, depth), (half - .044, depth - .021),
                (half, depth - .098), (half - .028, .21), (half - .011, -.14),
                (half, -.47), (half - .037, -depth + .041), (half - .131, -depth)]
        return list(reversed(line + [(-x, -y) for x, y in line]))

    f.loft(walnut, [[(x, y, z) for x, y in edge(i)] for z, i in
                    [(.762, .023), (.779, .001), (.822, .001), (.84, .017)]], smooth=False)
    f.loft(brass, [[(x, y, z) for x, y in edge(0)] for z in (.784, .792)], caps=False)
    f.box(walnut, (0, .35, .701), (3, .11, .13), .018)
    for sign in f.sides:
        trestle(sign * 1.48)
        for side in f.sides:
            x, y = sign * 1.69, side * .56
            f.box(brass, (x, y, .841), (.235, .053, .012), .005, segments=1)
            f.box(brass, (sign * 1.78, side * .459, .841), (.055, .153, .012), .005, segments=1)
            f.rod(walnut, (x, y, .847), (x, y, .85), .011, n=8)
        for i in range(4):
            y = -.49 + .24 * i
            f.mesh(heartwood, [(sign * (.89 + .083 * j), y + .021 * sin(j + i) + k * .012 * sin(pi * (j + .2) / 10.4), .8403)
                               for j in range(11) for k in (0, 1)],
                   [(j, j + 1, j + 3, j + 2)[::-sign] for j in range(0, 20, 2)])
    f.box(f.dark_wood, (0, .532, .842), (2.76, .13, .008), .003, segments=1)
    for i in range(24):
        oval(moss if i % 3 else f.greens[1], ((i - 11.5) * .112, .532 + .012 * sin(i), .846),
             (.085, .052, .029 + .014 * cos(i * 4)), 6)
    f.lathe(brass, (-1.52, .31, .84), [(0, .105), (.012, .098), (.012, .068), (.003, .064)], 16)
    f.rod(f.dark_wood, (-1.52, .31, .843), (-1.52, .31, .846), .064, n=16)
    f.box(saddle, (0, -.323, .846), (1.7, .523, .012), .006)
    f.box(hide, (0, -.323, .853), (1.672, .497, .008), .004)
    f.box(walnut, (-.139, -.308, .874), (1.038, .336, .034), .016)
    for row in range(4):
        for col in range(14):
            if row == 0 and 4 < col < 10:
                continue
            space = row == 0 and col == 4
            mat = brass if space or col == 13 else oak if col else saddle
            f.box(mat, (-.607 + .072 * (col + (2.5 if space else 0)), -.416 + .072 * row, .9),
                  (.424 if space else .064, .063, .018), 0)
    oval(oak, (.593, -.316, .89), (.092, .139, .033), 12)
    oval(brass, (.593, -.254, .92), (.012, .032, .009), 8)
    f.cup(1.17, -.23, .84, .105)


def bow(x):
    return -.048 - .102 * (x / .65) ** 2


def monitor():
    f.lathe(brass, (0, 0, 0), [(0, .234), (.011, .25), (.026, .235), (.036, .165)], 32).scale.y = .72
    f.lathe(walnut, (0, 0, .036), [(0, .165), (.009, .15), (.014, .11)], 24).scale.y = .72
    f.loft(brass, [[(w * cos(t), y + .028 * sin(t), z) for t in f.angles(16)]
                   for w, y, z in [(.109, .045, .04), (.075, .091, .105), (.048, .11, .29),
                                   (.064, .089, .39), (.098, .036, .427)]])
    f.rod(walnut, (0, -.01, .419), (0, .083, .419), .093, n=24)
    f.rod(brass, (0, .083, .419), (0, .09, .419), .065, n=24)

    def rim(w, h, offset):
        line = [(x, h) for x in [w * i / 16 for i in range(-15, 16)]]
        line += [(w - .011, h - .002), (w - .003, h - .009), (w, h - .022),
                 (w, .022 - h), (w - .003, .009 - h), (w - .011, .002 - h)]
        return [(x, bow(x) + offset, .419 + z) for x, z in reversed(line + [(-x, -z) for x, z in line])]

    f.loft(walnut, [rim(.638, .329, .057), rim(.65, .341, .045), rim(.65, .341, .013),
                    rim(.644, .335, .007)], caps=False)
    f.loft(brass, [rim(.644, .335, .007), rim(.641, .332, .003), rim(.63, .317, -.001)], caps=False)
    back = rim(.638, .329, .057)
    f.mesh(walnut, back, [((5 - i) % 74, (4 - i) % 74, i + 1, i) for i in range(3, 39)])
    verts = [(x, bow(x), z) for x in [.632 * i / 16 for i in range(-16, 17)] for z in (.101, .742)]
    obj = f.mesh(screen, verts, [(i, i + 2, i + 3, i + 1) for i in range(0, 64, 2)])
    uv = obj.data.uv_layers.new()
    for loop in obj.data.loops:
        uv.data[loop.index].uv = (loop.vertex_index // 2 / 32, 1 - loop.vertex_index % 2)
    for x in (-.036, 0, .036):
        f.box(light, (x, bow(x) + .002, .089), (.011, .006, .011), 0, roll=pi / 4)


def chair():
    for t in f.angles(5):
        x, y = .334 * sin(t), .317 * cos(t) - .03
        axis = f.Vector((cos(t), -sin(t), 0))
        hub = f.Vector((x, y, .036))
        f.rod(f.rubber, hub - axis * .024, hub + axis * .024, .036, n=12)
        f.rod(brass, hub - axis * .026, hub + axis * .026, .016, n=10)
        f.rod(walnut, hub, (x, y, .099), .017, n=8)
        f.pipe(brass, [(x * u, (y + .03) * u - .03, .165 - .075 * u ** 2)
                       for u in (0, .38, .72, 1)], .022)
    f.lathe(walnut, (0, -.03, 0), [(.095, .045), (.14, .065), (.196, .059), (.29, .046)], 16)
    f.lathe(brass, (0, -.03, 0), [(.27, .05), (.297, .05), (.3, .035), (.36, .035), (.396, .147)], 16)
    f.box(oak, (0, -.034, .409), (.582, .558, .062), .03)
    f.box(saddle, (0, -.034, .443), (.572, .55, .062), .03, segments=3)
    for side in f.sides:
        f.pipe(oak, [(side * x, y, z) for x, y, z in
                     [(.198, .135, .403), (.277, .129, .408), (.311, .12, .449),
                      (.318, .095, .535), (.318, .055, .625), (.318, .031, .66)]], .026)
        f.box(walnut, (.318 * side, .074, .66), (.077, .216, .046), .022)
        f.box(hide, (.318 * side, .074, .684), (.076, .205, .035), .017)
        f.rod(brass, (.332 * side, .095, .536), (.347 * side, .095, .536), .017, n=10)

    profile = [(.393, .144, .17), (.457, .217, .235), (.556, .243, .229),
               (.69, .218, .209), (.84, .25, .237), (1.012, .283, .268),
               (1.116, .266, .286), (1.166, .211, .294), (1.175, .133, .298)]
    f.loft(oak, [[(w * cos(t), y + .026 * sin(t) - .083 * cos(t) ** 2, z)
                  for t in f.angles(32)] for z, w, y in profile])
    for side in f.sides:
        f.pipe(brass, [(side * w * .91, y - .055, z) for z, w, y in profile], .006, n=6)
    f.pipe(walnut, [(0, y + .018, z) for z, w, y in profile], .018)
    for z, w, y in profile[2:6]:
        for side in f.sides:
            f.pipe(brass, [(0, y + .036, z), (.086 * side, y + .018, z + .036),
                           (.157 * side, y - .009, z + .086)], .006, n=6)
    rows = []
    for j in range(21):
        z = .474 + .033 * j
        k = next(i for i, p in enumerate(profile) if p[0] > z)
        a, b = profile[k - 1], profile[k]
        t = (z - a[0]) / (b[0] - a[0])
        w, y = (a[i] + t * (b[i] - a[i]) for i in (1, 2))
        row = []
        for i in range(13):
            u = (i - 6) / 6
            puff = (sin(i * pi / 4) * sin(j * pi / 4)) ** 2
            depth = .062 + .019 * puff if i % 4 and j % 4 else .052
            row.append((u * w * .92, y - .069 * u ** 2 - depth, z))
            if i in (4, 8) and j in (4, 8, 12, 16):
                oval(brass, row[-1], (.011, .012, .011), 6)
        rows.append(row)
    f.loft(hide, rows, closed=False, caps=False)
    border = rows[0][:-1] + [r[-1] for r in rows[:-1]] + rows[-1][:0:-1] + [r[0] for r in rows[:0:-1]]
    f.loft(hide, [[(x, y + .05, z) for x, y, z in border], border], caps=False)


def export(name, build):
    f.parts.clear()
    build()
    displays = [o for o in f.parts if f.is_separate_mat(o)]
    body = f.join_objects([o for o in f.parts if o not in displays], name)
    objects = [body]
    if displays:
        objects.append(f.join_objects(displays, "MonitorScreen"))
    bpy.context.view_layer.update()
    low, high = f.bounds(objects)
    assert abs(low.z) < 1e-6
    triangles = sum(len(o.data.loop_triangles) for o in objects)
    assert 1500 <= triangles <= 5000, (name, triangles)
    for obj in objects:
        obj.select_set(True)
    path = f.root / (name + ".glb")
    bpy.ops.export_scene.gltf(filepath=str(path), use_selection=True, export_format="GLB",
                              export_yup=True, export_apply=True, export_normals=True,
                              export_materials="EXPORT")
    assert path.stat().st_size < 350000
    print(name, low, high, triangles, path.stat().st_size)
    bpy.ops.object.delete()


export("desk", desk)
export("monitor", monitor)
export("ergo-chair", chair)
