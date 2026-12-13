from math import cos, sin, pi, tau
from pathlib import Path
import bpy
from mathutils import Vector, Matrix

root = Path(__file__).resolve().parents[1] / "packages/web/public/models"
(root / "furniture").mkdir(parents=True, exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
parts = []
sides = (-1, 1)


def material(name, color, rough=.5, metal=0, glow=0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    p = m.node_tree.nodes["Principled BSDF"].inputs
    rgba = tuple((v / 255) ** 2.2 for v in bytes.fromhex(color)) + (1,)
    p["Base Color"].default_value = rgba
    p["Roughness"].default_value = rough
    p["Metallic"].default_value = metal
    if glow:
        p["Emission Color"].default_value = rgba
        p["Emission Strength"].default_value = glow
    return m


wood = material("Oiled walnut", "955737", .36)
edge = material("End grain", "613426")
oak = material("White oak", "D19A60")
black = material("Powder coat", "232532", .49, .35)
rubber = material("Graphite", "141721", .73)
ash = material("Basalt", "495262")
gold = material("Satin brass", "E8AC54", .31, .75)
silver = material("Brushed aluminium", "B7C2C9", .32, .78)
chrome = material("Chrome", "DDE6ED", .16, .91)
white = material("Porcelain", "FFF3D9", .24)
stone = material("Travertine", "DFCEB7", .72)
glass = material("Smoked crystal", "425A5E", .11, .38)
coffee = material("Arabica", "341D19", .25)
fabric = material("Indigo boucle", "536387", .91)
slate = material("Woven slate", "354361", .91)
cognac = material("Saddle leather", "AB532F", .42)
terra = material("Red clay", "CC6546", .8)
honey = material("Saffron", "E8A337", .84)
cream = material("Natural linen", "FFDA9D", .8, glow=.32)
bulb = material("Opal", "FFE1AB", glow=3)
mint = material("Jade", "409884")
red = material("Vermilion", "ED423D", .27)
blue = material("Cobalt", "3467AC")
rose = material("Peony", "EA8392")
colors = [terra, mint, honey, blue, stone, slate, rose, oak]


def mesh(mat, verts, faces, smooth=True, bevel=0, sub=0, segments=2):
    data = bpy.data.meshes.new(mat.name)
    data.from_pydata(verts, [], faces)
    data.materials.append(mat)
    obj = bpy.data.objects.new(mat.name, data)
    scene.collection.objects.link(obj)
    parts.append(obj)
    if smooth:
        data.polygons.foreach_set("use_smooth", [True] * len(faces))
    if bevel:
        b = obj.modifiers.new("Radius", "BEVEL")
        b.width = bevel
        b.segments = segments
        if not sub:
            obj.modifiers.new("Normals", "WEIGHTED_NORMAL").weight = 80
    if sub:
        obj.modifiers.new("Upholstery", "SUBSURF").levels = sub
    return obj


def loft(mat, rings, closed=True, caps=True, **kwargs):
    n = len(rings[0])
    faces = []
    for j in range(len(rings)-1):
        for i in range(n if closed else n-1):
            a, b = j*n+i, j*n+(i+1) % n
            faces.append((a, b, b+n, a+n))
    if caps:
        faces.extend([tuple(reversed(range(n))), tuple(range((len(rings)-1)*n, len(rings)*n))])
    return mesh(mat, [v for ring in rings for v in ring], faces, **kwargs)


def box(mat, pos, size, r=.012, tilt=0, roll=0, yaw=0, sub=0, segments=2):
    x, y, z = (v/2 for v in size)
    o = loft(mat, [[(-x, -y, h), (x, -y, h), (x, y, h), (-x, y, h)] for h in (-z, z)],
             bevel=min(r, x*.96, y*.96, z*.96), sub=sub, segments=segments)
    o.location = pos
    o.rotation_euler = (tilt, roll, yaw)
    return o


def angles(n):
    return [tau*i/n for i in range(n)]


def lathe(mat, pos, profile, n=20, **kwargs):
    o = loft(mat, [[(r*cos(t), r*sin(t), z) for t in angles(n)] for z, r in profile], **kwargs)
    o.location = pos
    return o


def rod(mat, a, b, r, end=None, n=12, rim=0):
    d = Vector(b)-Vector(a)
    o = lathe(mat, a, [(0, r), (d.length, r if end is None else end)], n, bevel=rim)
    o.rotation_euler = d.to_track_quat('Z', 'Y').to_euler()
    return o


def ball(mat, pos, size, n=16):
    o = lathe(mat, pos, [(sin(t), cos(t)) for t in [pi*(i/10-.5) for i in range(1, 10)]], n)
    o.scale = size
    return o


def pipe(mat, points, r, n=8):
    pts = list(map(Vector, points))
    rings = []
    normal = (pts[1]-pts[0]).orthogonal().normalized()
    for i, p in enumerate(pts):
        tangent = (pts[min(i+1, len(pts)-1)]-pts[max(i-1, 0)]).normalized()
        axis = tangent.cross(normal).normalized()
        normal = axis.cross(tangent)
        rings.append([p+r*(normal*cos(t)+axis*sin(t)) for t in angles(n)])
    return loft(mat, rings)


def cup(x, y, z, s):
    lathe(white, (x, y, z), [(0, s*.65), (.24*s, .91*s), (1.6*s, s), (1.62*s, .86*s), (.25*s, .74*s)])
    rod(coffee, (x, y, z+s*1.35), (x, y, z+s*1.39), s*.855)
    pipe(white, [(x+s*(.82+.73*sin(i*pi/10)), y, z+s*(.85+.5*cos(i*pi/10))) for i in range(11)], s*.12)


def desk():
    box(wood, (0, 0, .802), (3.8, 1.3, .076), .032, segments=4)
    box(edge, (0, 0, .758), (3.71, 1.21, .025))
    box(black, (0, .38, .68), (2.99, .18, .13))
    for side in sides:
        x = side*1.48
        box(black, (x, 0, .726), (.15, 1.08, .06))
        for sign in sides:
            for a, b, mat in [(0, .08, gold), (.08, .75, black)]:
                loft(mat, [[(x+dx, sign*(.536-.47*z)+dy, z) for dx, dy in
                           [(-.054, -.046), (.054, -.046), (.054, .046), (-.054, .046)]] for z in (a, b)], bevel=.008)
        box(black, (x, 0, .38), (.055, .71, .062))
    box(rubber, (0, -.268, .848), (1.67, .63, .016))
    box(ash, (-.13, -.29, .879), (.89, .315, .046), .022, .055)
    for j in range(5):
        widths = [1]*15 if j else [1, 1, 1, 7, 1, 1, 1, 1, 1]
        x = -.553
        for i, w in enumerate(widths):
            key = terra if (j, i) == (4, 0) else (ash if j == 0 or i in (0, 14) else stone)
            box(key, (x+.028*w, -.404+j*.058, .908+j*.004), (.056*w-.006, .051, .031), .005, .06, segments=1)
            x += .056*w
    ball(ash, (.56, -.3, .87), (.087, .132, .065)).rotation_euler.z = -.16
    rod(rubber, (.551, -.343, .925), (.572, -.343, .925), .017)
    cup(1.17, -.23, .84, .105)
    rod(black, (-1.47, .24, .84), (-1.47, .24, .88), .185, n=32, rim=.01)
    joints = [(-1.47, .24, .89), (-1.69, .29, 1.37), (-1.21, .11, 1.66)]
    for a, b in zip(joints, joints[1:]):
        for dx in (-.032, .032):
            rod(gold, Vector(a)+Vector((dx, 0, 0)), Vector(b)+Vector((dx, 0, 0)), .014)
    for x, y, z in joints:
        rod(black, (x, y-.043, z), (x, y+.043, z), .055, rim=.006)
        rod(gold, (x, y-.049, z), (x, y-.04, z), .027)
    a = (-1.13, .047, 1.47)
    rod(gold, a, joints[-1], .17, .064, 32, .009)
    ball(bulb, a, (.082, .082, .07))


def monitor():
    box(silver, (0, 0, .014), (.5, .36, .028), .013, segments=4)
    loft(silver, [[(-w, y, z), (w, y, z), (w, y+.043, z), (-w, y+.043, z)] for w, y, z in
                  [(.181, .133, .012), (.162, .133, .06), (.105, .077, .395), (.105, .021, .445)]], bevel=.012, segments=4)
    box(silver, (0, .004, .419), (1.3, .077, .682), .036, segments=5)
    box(silver, (0, .042, .419), (1.17, .067, .582), .033, sub=2)
    box(black, (0, -.037, .419), (1.296, .014, .678), .006)
    display = material("MonitorScreenMat", "173C56", .29, glow=.22)
    o = mesh(display, [(-.632, -.048, .101), (.632, -.048, .101),
             (.632, -.048, .742), (-.632, -.048, .742)], [(0, 1, 2, 3)])
    uv = o.data.uv_layers.new()
    for loop, coord in zip(uv.data, [(0, 1), (1, 1), (1, 0), (0, 0)]):
        loop.uv = coord
    ball(mint, (.586, -.044, .09), (.004, .002, .004))


def caster(x, y, r):
    rod(black, (x, y, r), (x, y, 2.7*r), .38*r)
    for s in sides:
        rod(rubber, (x+.08*r*s, y, r), (x+.68*r*s, y, r), r, n=16, rim=r*.13)
        rod(ash, (x+.68*r*s, y, r), (x+.71*r*s, y, r), r*.44)


def ergo_chair():
    for t in angles(5):
        x, y = .318*sin(t), .318*cos(t)
        caster(x, y, .036)
        pipe(ash, [(u*x, u*y, .159-.071*u*u) for u in (0, .35, .7, 1)], .024)
    rod(black, (0, 0, .092), (0, 0, .284), .058, .047)
    rod(chrome, (0, 0, .276), (0, 0, .41), .033)
    box(black, (0, 0, .385), (.37, .4, .078), .039, sub=1)
    box(ash, (0, -.023, .429845), (.576, .545, .096), .046, sub=2)

    def back(u, v):
        return (u*(.267-.033*sin(pi*v)), .204+.105*v-.064*u*u-.06*sin(tau*v), .49+.66*v-.036*u*u)
    loft(slate, [[back(i/8, j/18) for i in range(-8, 9)] for j in range(19)], False, False, sub=1)
    for i in range(-12, 13):
        pipe(black, [back(i/13, j/14) for j in range(15)], .0026, 5)
    for s in sides:
        pipe(black, [back(s, j/18) for j in range(19)], .022)
        pipe(black, [(s*.18, .04, .39), (s*.302, .04, .416), (s*.322, .04, .62), (s*.322, .027, .692)], .026)
        box(rubber, (s*.32, .002, .695), (.086, .311, .05), .024, sub=2)
    for v in (0, .31, 1):
        pipe(black, [back(i/10, v) for i in range(-10, 11)], .03 if v == .31 else .022)
    pipe(ash, [(0, .11, .375), (0, .255, .409), (0, .295, .5), (0, .2, .701)], .034)


def sofa():
    for s in sides:
        for t in sides:
            rod(wood, (1.512*s, .556*t, 0), (1.426*s, .487*t, .217), .043, .071)
        box(fabric, (s*1.52, 0, .415), (.26, 1.35, .512), .107, sub=2)
    box(edge, (0, 0, .167), (3.069, 1.2, .085), .036)
    box(slate, (0, 0, .266), (3.19, 1.318, .193), .077, sub=1)
    box(slate, (0, .538, .536), (2.99, .258, .615), .096, sub=1)
    for x in (-.918, 0, .918):
        box(fabric, (x, -.123, .418), (.921, 1.073, .203), .095, sub=2)
        box(fabric, (x, .341, .647), (.92, .304, .468), .143, -.205, sub=2)
        for t in sides:
            ball(slate, (x+t*.197, .186, .665), (.021, .012, .021), 10)
    for s in sides:
        box(honey if s < 0 else terra, (1.151*s, -.067, .665),
            (.442, .209, .391), .101, -.29, s*.37, s*.48, sub=2)


def armchair():
    rod(chrome, (0, 0, .065), (0, 0, .318), .076, .054)
    for t in angles(5):
        x, y = .59*sin(t), .55*cos(t)
        rod(silver, (0, 0, .145), (x, y, .039), .064, .026)
        rod(rubber, (x, y, 0), (x, y, .04), .049)
    box(wood, (0, 0, .31), (1.288, 1.205, .156), .077, -.09, sub=2)
    box(cognac, (0, -.076, .431), (1.137, 1.114, .226), .11, -.09, sub=2)
    for s in sides:
        pipe(silver, [(.414*s, .25, .258), (.446*s, .51, .363), (.45*s, .596, .789)], .033)
        loft(wood, [[(s*x, y, z-.084*y) for x, z in
                    [(.396, .25), (.561, .257), (.657, .349), (.684, .531), (.61, .559), (.582, .382), (.522, .325), (.396, .323)]][::s]
                    for y in (-.49, -.46, .325, .35)], bevel=.021, sub=1)
        box(cognac, (s*.607, -.071, .575), (.236, .91, .162), .076, -.086, sub=2)
        for y in (-.24, .146):
            ball(edge, (s*.213, y, .542-.09*y), (.031, .031, .011))
    for z, y, h in [(.597, .495, .345), (.866, .592, .228)]:
        box(wood, (0, y, z), (1.244, .113, h), .055, -.29, sub=1)
        box(cognac, (0, y-.123, z+.019), (1.197, .218, h), .101, -.29, sub=2)
        for s in sides:
            ball(edge, (s*.249, y-.231, z+.023), (.031, .014, .031))


def beanbag():
    suede = material("Sage suede", "749886", .93)
    profile = [(0, .38), (0, .48), (.087, .599), (.25, .68), (.424, .647), (.54, .556),
               (.575, .45), (.526, .351), (.429, .241), (.379, .129), (.367, .035)]

    def fold(i, t):
        z, r = profile[i]
        wave = sin(pi*i/10)
        r += wave*(.013*cos(9*t+i*.55)+.011*sin(14*t-i*.81)+.022*cos(5*t))
        return (r*cos(t), r*sin(t), z+wave*(.189*sin(t)+.029*cos(4*t+i*.65)))
    rings = [[Vector(fold(i, t)) for t in angles(72)] for i in range(len(profile))]
    for _ in range(2):
        rings = [[a*(1-w)+b*w for a, b in zip(first, second)]
                 for first, second in zip(rings, rings[1:]) for w in (.25, .75)]
    loft(suede, rings)
    for j in range(0, 72, 9):
        pipe(stone, [ring[j] for ring in rings[1:-2]], .004, 6)
    pipe(suede, rings[22]+[rings[22][0]], .009)


def coffee_table():
    for t in angles(3):
        x, y = sin(t+.31), cos(t+.31)
        rod(wood, (.844*x, .564*y, 0), (.523*x, .349*y, .384), .044, .071)
    for mat, z, r, h in [(wood, .405, 1, .075), (glass, .444, .927, .013)]:
        loft(mat, [[(r*cos(t)*(.956+.079*sin(3*t)), r*.639*sin(t)*(.956+.079*sin(3*t)), z+dz)
                   for t in angles(56)] for dz in (-h/2, h/2)], bevel=h*.39, segments=3)
    for i, mat in enumerate((blue, terra, stone)):
        a = i*.176-.11
        for offset, cover, w in [(0, mat, .478), (.007, white, .466), (.041, mat, .478)]:
            box(cover, (-.313, -.092, .454+i*.048+offset), (w, .342, .007 if cover != white else .034),
                .002, yaw=a).location.z += .0135 if cover == white else 0
    lathe(mint, (.348, .092, .45), [(0, .073), (.023, .096), (.055, .165),
          (.118, .214), (.151, .22), (.15, .202), (.103, .178), (.052, .085)], 32, sub=1)


greens = [material("Forest", "185242", .62), material(
    "Laurel", "267B50", .62), material("Sprout", "65A946", .62)]


def leaf(start, end, t, width, length, idx):
    base = Vector(end)
    out = Vector((cos(t), sin(t), 0))
    across = Vector((-sin(t), cos(t), 0))
    pipe(greens[0], [start, base-out*length*.17-Vector((0, 0, length*.21)), base], width*.061, 6)

    def blade(u, v):
        w = width*(.035+sin(pi*u)**.65)*(1+.115*sin(5*pi*u+idx))
        h = length*(.25*sin(pi*u)-.28*u)+width*(.32*v*v-.22*abs(v)+.15*v*sin(u*6))
        return base+out*(length*u-.18*length*abs(v)*sin(pi*u)**.5)+across*w*v+Vector((0, 0, h))
    loft(greens[idx % 3], [[blade(i/12, v) for v in (1, .62, .08, 0, -.08, -.62, -1)]
         for i in range(13)], False, False)
    pipe(greens[2], [blade(i/12, 0) for i in range(11)], width*.023, 5)


def plant():
    for s in sides:
        for t in sides:
            rod(wood, (s*.19, t*.19, 0), (s*.174, t*.174, .438), .024)
        rod(wood, (-.19, s*.19, .211), (.19, -s*.19, .211), .029)
    lathe(terra, (0, 0, .232), [(0, .188), (.03, .207), (.341, .257),
          (.382, .258), (.397, .247), (.397, .224), (.328, .221)], 36)
    for t in angles(36):
        rod(terra, (.202*cos(t), .202*sin(t), .261), (.252*cos(t), .252*sin(t), .606), .012, n=6)
    rod(coffee, (0, 0, .565), (0, 0, .599), .223, n=32)
    for i in range(16):
        t = i*2.4
        radius = .237-.009*i
        leaf((.034*cos(t), .034*sin(t), .586), (radius*cos(t), radius*sin(t), .869+.049*i),
             t, .148-.002*i, .331-.004*i, i)


def bookshelf():
    box(edge, (0, .307, 1.132), (1.785, .054, 2.095))
    for s in sides:
        box(wood, (s*.902, 0, 1.09), (.076, .676, 2.18), .018)
        for y in (-.325, .281):
            rod(gold, (s*.831, y, 0), (s*.831, y, 2.18), .019)
    for i in range(6):
        z = .109+i*.407
        box(wood, (0, 0, z), (1.821, .661, .071), .014)
        if i == 5:
            break
        for j in range([12, 8, 7, 12, 8][i]):
            h = .217+.109*((j*7+i*3) % 11)/10
            x = -.767+j*.127
            lean = -.235 if j == [11, 7, 6, 11, 7][i] else 0
            x -= lean*h/2
            y = -.061+.019*sin(j+i)
            box(colors[(j*3+i*5) % 8], (x, y, z+.035+h/2), (.113, .39, h), .009, roll=lean, segments=1)
            for k in (.24, .35) if j % 3 == 0 else (.24,):
                box(gold if j % 2 else stone, (x+lean*h*k, y-.196, z+.035+h*(.5+k)),
                    (.079, .005, .012), .002, roll=lean, segments=1)
    lathe(mint, (.521, -.105, .958), [(0, .095), (.04, .143), (.162, .16),
          (.208, .127), (.254, .052), (.325, .06), (.325, .043), (.268, .04)], 24, sub=1)
    for i in (1, 4):
        for j in range(3):
            box(colors[i+j], (.549, -.054, .185+i*.407+j*.079), (.404, .379, .078), .008, yaw=.09*j)
    lathe(stone, (.53, -.193, 1.365), [(0, .088), (.155, .137), (.16, .109), (.133, .098)])
    for i, t in enumerate(angles(9)):
        leaf((.53, -.193, 1.49), (.53+.09*cos(t), -.193+.064*sin(t), 1.566+.06*cos(i*4)), t, .048, .134, i)
    pipe(greens[0], [(.542, -.21, 1.52), (.559, -.379, 1.511),
         (.583, -.39, 1.293), (.622, -.39, 1.173)], .008)
    for i in range(6):
        leaf((.59, -.39, 1.49-i*.052), (.59, -.39, 1.48-i*.052), pi*(i % 2), .043, .099, i)


def espresso_bar():
    box(edge, (0, 0, .066), (1.89, .908, .132))
    box(edge, (0, 0, .478), (2.025, 1, .787), .033)
    for i in range(41):
        box(wood, ((i-20)*.048, -.503, .481), (.037, .045, .737), .008, segments=1)
    for s in sides:
        box(gold, (.072*s, -.536, .612), (.019, .032, .222))
    box(stone, (0, 0, .884), (2.1, 1.08, .085), .027, segments=3)
    box(black, (-.153, .014, .962), (1.011, .651, .077), .031)
    box(chrome, (-.153, .247, 1.166), (1.012, .202, .42), .052)
    box(chrome, (-.153, .039, 1.303), (1.055, .622, .197), .054, segments=4)
    box(black, (-.153, -.273, 1.304), (.916, .028, .115))
    for x in (-.402, .096):
        rod(chrome, (x, -.133, 1.138), (x, -.133, 1.222), .09, rim=.01)
        rod(black, (x, -.14, 1.159), (x+.11, -.424, 1.137), .026, .036)
        for k in range(4):
            rod(cream, (x-.081+.054*k, -.295, 1.306), (x-.081+.054*k, -.275, 1.306), .016)
        cup(x, -.139, 1, .055)
        cup(x, .042, 1.401, .06)
        cup(x, .042, 1.472, .06)
    rod(gold, (-.153, -.31, 1.304), (-.153, -.266, 1.304), .078, n=24)
    rod(white, (-.153, -.315, 1.304), (-.153, -.31, 1.304), .065, n=24)
    rod(black, (-.153, -.32, 1.304), (-.187, -.32, 1.341), .005)
    pipe(chrome, [(.311, -.239, 1.24), (.321, -.294, 1.18), (.426, -.367, 1.069)], .014)
    lathe(black, (.704, .126, .925), [(0, .202), (.055, .202),
          (.082, .109), (.297, .133), (.348, .148), (.369, .115)])
    lathe(glass, (.704, .126, 1.294), [(0, .078), (.134, .172), (.237, .172)])
    rod(black, (.704, .126, 1.523), (.704, .126, 1.551), .178)
    box(chrome, (.704, -.012, 1.199), (.126, .164, .111))
    lathe(glass, (-.848, -.021, .926), [(0, .116), (.029, .14),
          (.179, .119), (.225, .071), (.313, .086), (.313, .072), (.243, .056)])
    pipe(chrome, [(-.928, -.021, 1.174), (-1.023, -.021, 1.16),
         (-1.04, -.021, 1.069), (-.954, -.021, 1.021)], .014)


def arcade():
    indigo = material("Midnight", "292357", .39)
    cyan = material("Phosphor", "2DEAE9", glow=1.6)
    pink = material("Laser", "FF2979", glow=1.4)
    profile = [(-.429, 0), (.574, 0), (.574, 1.926), (.429, 2.05), (-.393, 2.05),
               (-.482, 1.82), (-.243, 1.742), (-.379, 1.237), (-.59, 1.152), (-.59, 1.012), (-.429, .906)]
    for s in sides:
        loft(indigo, [[(x, y, z) for y, z in profile]
             for x in sorted([.499*s, .575*s])], bevel=.031, segments=4)
        pipe(pink, [(.573*s, y, z) for y, z in profile[4:]], .014)
        pipe(cyan, [(.58*s, -.38, .081), (.58*s, .321, .757),
             (.58*s, .321, 1.604), (.58*s, -.216, 1.951)], .019)
    box(indigo, (0, .044, .535), (1.048, .931, 1.07), .044)
    box(indigo, (0, .255, 1.519), (1.029, .589, .944), .055)
    box(black, (0, -.116, 1.493), (1.018, .33, .655), .086, -.27)
    box(material("CRT", "202050", .18, glow=.52), (0, -.295, 1.515), (.875, .139, .528), .069, -.27, sub=2)
    for i in range(7):
        box(pink if i < 4 else cyan, (0, -.379+.27*(i-3)*.039, 1.53+(i-3)*.039),
            (.315*cos((i-3)*.381), .012, .029), .004, -.27)
    box(indigo, (0, -.19, 1.914), (1.055, .546, .262), .029, -.27)
    box(cyan, (0, -.454, 1.97), (.948, .04, .143), .012, -.27)
    for i in range(7):
        box(indigo, ((i-3)*.104, -.481, 1.966), (.057, .02, .116), .006, -.27, .49)
    box(black, (0, -.327, 1.108), (1.099, .542, .157), .036, .138)
    rod(silver, (-.303, -.451, 1.155), (-.303, -.451, 1.313), .021)
    ball(red, (-.303, -.451, 1.32), (.061,)*3)
    for j in range(2):
        for i in range(3):
            x, y = .062+i*.144+j*.03, -.492+j*.132
            rod([red, honey, cyan][i], (x, y, 1.142), (x, y, 1.193+j*.018), .052, rim=.008)
    box(black, (0, -.426, .647), (.403, .057, .379))
    for x in (-.092, .092):
        box(red, (x, -.463, .704), (.086, .042, .126))
        box(rubber, (x, -.487, .707), (.018, .012, .082))
        box(ash, (x, -.464, .563), (.092, .036, .055))


def floor_lamp():
    lathe(stone, (-.194, 0, 0), [(0, .18), (.018, .196), (.213, .196), (.234, .182)], 36, bevel=.007)
    rod(gold, (-.194, 0, .229), (-.194, 0, .263), .097)
    pipe(gold, [(-.194, 0, .232), (-.194, 0, 1.787)] +
         [(.039-.233*cos(a*pi/28), 0, 1.917+.233*sin(a*pi/28)) for a in range(29)]+[(.272, 0, 1.812)], .021, 12)
    rod(gold, (.272, 0, 1.721), (.272, 0, 1.881), .057)
    ball(bulb, (.272, 0, 1.488), (.143, .143, .174))
    loft(cream, [[((r+.013*(i % 2))*cos(t)+.272, (r+.013*(i % 2))*sin(t), z)
                 for i, t in enumerate(angles(96))] for z, r in
                 [(1.397, .354), (1.447, .354), (1.63, .304), (1.742, .234), (1.792, .152), (1.811, .051)]], caps=False, smooth=False)
    for z, r in [(1.397, .362), (1.795, .137)]:
        pipe(gold, [(.272+r*cos(t), r*sin(t), z) for t in angles(48)+[0]], .009)
    bpy.context.view_layer.update()
    for part in parts:
        part.matrix_world = Matrix.Rotation(pi/4, 4, 'Z') @ part.matrix_world


def whiteboard():
    for s in sides:
        x = .908*s
        box(ash, (x, 0, .147), (.079, .68, .069))
        for y in (-.264, .264):
            caster(x, y, .049)
            rod(oak, (x, y, .158), (x, 0, .849), .032)
        box(oak, (x, 0, 1.098), (.081, .081, 1.806))
        rod(silver, (x, -.09, .697), (x, .08, .697), .041)
    box(silver, (0, 0, 1.357), (2, .106, 1.326), .041)
    box(white, (0, -.049, 1.357), (1.927, .04, 1.254), .018)
    box(ash, (0, -.14, .706), (1.96, .205, .048))
    for i, mat in enumerate((blue, red, black)):
        x = -.711+i*.263
        rod(white, (x, -.179, .75), (x+.211, -.179, .75), .019)
        rod(mat, (x, -.179, .75), (x+.051, -.179, .75), .021)
    box(rubber, (.614, -.172, .76), (.267, .122, .061))
    for i, mat in enumerate((mint, rose, honey, blue, terra)):
        box(mat, (.245+.216*(i % 3), -.076, 1.738-.244*(i//3)), (.178, .012, .18), .004, roll=.117*cos(i*4))
        h = (.22, .341, .27, .469, .553)[i]
        box([mint, blue][i % 2], (-.738+i*.156, -.072, 1.007+h/2), (.103, .006, h), .002)
    box(ash, (-.446, -.073, .984), (.889, .008, .013))
    pipe(ash, [(-.81, -.081, 1.438), (-.54, -.081, 1.601), (-.398, -.081, 1.55), (-.089, -.081, 1.773)], .009)


catalog = [
    (desk, 3.8, 1.3, None), (monitor, 1.3, .36, .76), (ergo_chair, .72, None, 1.18),
    (sofa, 3.3, 1.35, .86), (armchair, 1.45, 1.35, .94), (beanbag, 1.32, 1.32, .78),
    (coffee_table, 1.95, 1.3, .48), (bookshelf, 1.88, .68, 2.18), (plant, 1.05, 1.05, 1.65),
    (espresso_bar, 2.1, 1.08, 1.45), (arcade, 1.15, 1.2, 2.05), (floor_lamp, .78, .78, 2.15),
    (whiteboard, 2, .68, 2.02)
]


def bounds(objects):
    points = [obj.matrix_world @ v.co for obj in objects for v in obj.data.vertices]
    return [Vector(f(axis) for axis in zip(*points)) for f in (min, max)]


def export(builder, w, d, h):
    parts.clear()
    builder()
    bpy.context.view_layer.update()
    name = "ergo-chair" if builder == ergo_chair else builder.__name__
    bpy.context.view_layer.objects.active = parts[0]
    for o in parts:
        if o.data.materials[0].name == "MonitorScreenMat":
            screen = o
        else:
            o.select_set(True)
    bpy.ops.object.convert(target='MESH')
    bpy.ops.object.join()
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    obj = bpy.context.object
    obj.name = name
    objects = [obj]
    if builder == monitor:
        screen.name = "MonitorScreen"
        objects.append(screen)
    low, high = bounds(objects)
    center = (low+high)*.5
    center.z = low.z
    scale = Matrix.Diagonal(
        Vector([target/span if target else 1 for target, span in zip((w, d, h), high-low)]+[1]))
    for o in objects:
        o.data.transform(scale @ Matrix.Translation(-center))
        o.data.update()
        o.select_set(True)
    folder = root if builder in (desk, monitor, ergo_chair) else root / "furniture"
    path = folder / (name+".glb")
    bpy.ops.export_scene.gltf(filepath=str(path), use_selection=True, export_yup=True, export_format="GLB")
    size = path.stat().st_size
    print(path, size, flush=True)
    assert 20000 <= size <= 350000, path
    bpy.ops.object.delete()
    return path


def preview(files):
    scene.render.engine = "BLENDER_EEVEE_NEXT"
    scene.eevee.taa_render_samples = 48
    scene.render.resolution_x = 1280
    scene.render.resolution_y = 720
    scene.render.resolution_percentage = 100
    scene.world = bpy.data.worlds.new("Softbox")
    scene.world.color = (.51, .56, .67)
    direction = Vector((.34, -1, .43)).normalized()
    rotation = (-direction).to_track_quat('-Z', 'Y')
    right, up = [rotation @ Vector(v) for v in [(1, 0, 0), (0, 1, 0)]]
    bpy.ops.object.camera_add(location=direction*35)
    camera = bpy.context.object
    camera.rotation_euler = rotation.to_euler()
    camera.data.type = 'ORTHO'
    camera.data.ortho_scale = 13
    scene.camera = camera
    for row, indices in enumerate([[0, 1, 2, 3], [4, 5, 6, 7, 8], [9, 10, 11, 12]]):
        for col, index in enumerate(indices):
            bpy.ops.import_scene.gltf(filepath=str(files[index]))
            objects = list(bpy.context.selected_objects)
            low, high = bounds(objects)
            assert max(abs(low.z), abs(low.x+high.x), abs(low.y+high.y)) < 1e-5, files[index]
            for expected, actual in zip(catalog[index][1:], high-low):
                if expected is not None:
                    assert abs(expected-actual) < 1e-5, files[index]
            points = [o.matrix_world @ v.co for o in objects for v in o.data.vertices]
            x, y = [[v.dot(axis) for v in points] for axis in (right, up)]
            cell = 12.75/len(indices)
            factor = min((cell-.27)/(max(x)-min(x)), 2.04/(max(y)-min(y)))
            dx = cell*(col-(len(indices)-1)/2)-factor*(min(x)+max(x))/2
            dy = (1-row)*2.399-factor*(min(y)+max(y))/2
            for o in objects:
                o.scale *= factor
                o.location = right*dx+Vector((up.x, up.y, 0))*dy/(up.x**2+up.y**2)
    bpy.ops.mesh.primitive_plane_add(size=100)
    bpy.context.object.data.materials.append(material("Backdrop", "E2DFD7"))
    for point, power, size in [((-6, -6, 10), 2100, 7), ((7, 3, 8), 1550, 6), ((0, 8, 7), 1100, 5)]:
        bpy.ops.object.light_add(type='AREA', location=point)
        light = bpy.context.object
        light.rotation_euler = (-Vector(point)).to_track_quat('-Z', 'Y').to_euler()
        light.data.energy = power
        light.data.shape = 'DISK'
        light.data.size = size
    scene.render.filepath = "/tmp/t3-furniture-preview.png"
    bpy.ops.render.render(write_still=True)


preview([export(*entry) for entry in catalog])
