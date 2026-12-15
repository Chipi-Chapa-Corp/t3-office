from math import cos, sin, tau, sqrt
from pathlib import Path
from random import Random
import json
import struct

import bpy
from mathutils import Vector


bpy.ops.wm.read_factory_settings(use_empty=True)
rng = Random(87)
output = Path(__file__).resolve().parents[1] / "packages/web/public/models/vakhter_booth.glb"
parts = {}


def finish(name, color, roughness=.67, metal=0, glow=0, alpha=1):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    shader = mat.node_tree.nodes["Principled BSDF"].inputs
    rgba = [pow(c / 255, 2.2) for c in bytes.fromhex(color)] + [1]
    shader["Base Color"].default_value = rgba
    shader["Roughness"].default_value = roughness
    shader["Metallic"].default_value = metal
    if glow:
        shader["Emission Color"].default_value = rgba
        shader["Emission Strength"].default_value = glow
    if alpha < 1:
        mat.surface_render_method = "BLENDED"
        shader["Alpha"].default_value = alpha
    parts[mat] = ([], [], [])
    return mat


dark = finish("Heartwood", "49252a")
wood = finish("Chestnut", "894329")
cedar = finish("Cedar", "ab5931")
oak = finish("HoneyOak", "d78948", .45)
gold = finish("AntiqueBrass", "edb65b", .3, .67)
lead = finish("PatinatedLead", "264244", .45, .42)
glass = finish("SeaGlass", "8bd7ca", .18, alpha=.34)
tiles = [finish("Pine", "205150"), finish("Spruce", "29655c"), finish("Juniper", "397966")]
moss = finish("CushionMoss", "719539")
lime = finish("MossTips", "a6bd47")
cap = finish("Chanterelle", "eb692f")
paper = finish("Vellum", "ffdc97")
hide = finish("Oxblood", "852831", .44)
light = finish("LanternGlow", "ffba53", .28, glow=2.2)
amber = finish("HoneyGlow", "ff942c", .25, glow=.95)
mint = finish("FireflyGlow", "70efbf", .25, glow=.8)


def loft(mat, rings, smooth=False, closed=True):
    vertices, faces, shading = parts[mat]
    base = len(vertices)
    n = len(rings[0])
    for ring in rings:
        vertices.extend((x, -z, y) for x, z, y in ring)
    for row in range(len(rings) - 1):
        start = base + row * n
        for i in range(n):
            a, b = start + i, start + (i + 1) % n
            faces.append((a, b, b + n, a + n))
            shading.append(smooth)
    if closed:
        faces.extend([tuple(range(base, base+n)), tuple(range(len(vertices)-n, len(vertices)))])
        shading.extend([False, False])


def board(mat, x, z, y, w, d, h, bevel=0):
    rings = []
    for level, inset in [(-h/2, bevel), (-h/2+bevel, 0), (h/2-bevel, 0), (h/2, bevel)] if bevel else [(-h/2, 0), (h/2, 0)]:
        a, b = w/2-inset, d/2-inset
        rings.append([(x-a, z-b, y+level), (x+a, z-b, y+level),
                      (x+a, z+b, y+level), (x-a, z+b, y+level)])
    loft(mat, rings)


def turned(mat, x, z, profile, n=8, ratio=1, smooth=True):
    angles = [tau*i/n for i in range(n)]
    loft(mat, [[(x+r*cos(a), z+r*ratio*sin(a), y) for a in angles]
               for y, r in profile], smooth)


def rod(mat, start, end, r, n=6):
    axis = Vector(end) - Vector(start)
    u = axis.orthogonal().normalized() * r
    v = axis.normalized().cross(u)
    offsets = [u*cos(tau*i/n) + v*sin(tau*i/n) for i in range(n)]
    loft(mat, [[Vector(p)+offset for offset in offsets] for p in (start, end)], True)


def beam(mat, points, depth, height):
    loft(mat, [[(x, z+s*depth/2, y+t*height/2) for s,t in corners] for x,z,y in points])


corners = [(-1,-1), (1,-1), (1,1), (-1,1)]
board(dark, 0, 0, .02, 2.38, 1.74, .04, .012)
board(wood, 0, -.76, .8, 2.22, .08, 1.52)
for i in range(13):
    x = (i-6)*.15
    board((cedar, wood, cedar, oak, cedar)[i%5], x, .72, .51, .146, .14, .92)
    board((wood, cedar)[i%2], x, -.754, .82, .146, .09, 1.53)
for z in (-.735, .735):
    board(dark, 0, z, .115, 2.235, .167, .15, .02)
    board(oak, 0, z, .206, 2.23, .174, .042, .008)
    board(wood, 0, z, .894, 2.2, .18, .155, .018)
    board(gold, 0, z, .835, 2.19, .186, .016)

for s in (-1, 1):
    x = s*1.04
    for i in range(8):
        board((wood, cedar)[i%2], s*1.06, (i-3.5)*.16, .54, .12, .156, .9)
    for y,h in [(.12,.15), (.95,.1)]:
        board(dark, x, 0, y, .19, 1.47, h, .015)
    board(oak, x, 0, 1.012, .21, 1.46, .06, .012)
    for z in (-.71, .71):
        turned(wood, x, z, [(.05,.118),(.29,.118),(.36,.091),(.8,.086),(.92,.115),
                            (1.055,.104),(1.13,.079),(1.41,.076),(1.53,.125),(1.61,.12)], smooth=False)
        for y,r in [(.28,.124),(1.08,.105),(1.485,.115)]:
            turned(gold, x, z, [(y-.018,r),(y+.018,r)])
        turned(dark, x, z, [(.04,.142),(.17,.142),(.21,.12)], smooth=False)
    def window(z):
        return 1.52-.26*(z/.65)**4

    depths = [i*.16 for i in range(-4,5)]
    loft(glass, [[(x+t*.006,z,y) for t,y in [(-1,1.04),(1,1.04),(1,window(z)),(-1,window(z))]]
                 for z in depths])
    loft(cedar, [[(x+a*.068,z,window(z)+b*.04) for a,b in corners] for z in depths])
    for i in range(-4,5):
        for direction in (-1,1):
            z = i*.16
            end = max(-.64,min(.64,z+direction*.32))
            if end != z:
                rod(lead, (x,z,1.04), (x,end,min(window(end),1.49)), .014, 4)
    for z in (-.32,.32):
        board(wood,x,z,1.28,.07,.045,.5,.006)
    for z in (-.818,.818):
        rod(wood, (s*.97,z,.23), (s*.34,z,.805), .055, 7)
        rod(gold, (s*.9,z,.29), (s*.9,z*1.08,.29), .028, 8)

def leaf(x,z,y,dx,dy,width,mat):
    length = sqrt(dx*dx+dy*dy)
    rings = []
    for t,r in [(0,.04),(.43,1),(.72,.76),(1,.035)]:
        rings.append([(x+t*dx+a*width*r*dy/length,z+b*width*r*.48,y+t*dy-a*width*r*dx/length)
                      for a,b in [(-1,0),(0,1),(1,0),(0,-1)]])
    loft(mat,rings)


for s in (-1,1):
    leaf(s*.028,.799,.38,s*.268,.165,.054,oak)
    leaf(s*.042,.799,.491,s*.164,.218,.048,gold)
    leaf(s*.042,.798,.33,s*.155,.021,.029,gold)
    for z in (-.71,.71):
        leaf(s*1.04,z*1.105,1.15,0,.248,.032,oak)
leaf(0,.801,.349,0,.432,.072,gold)
leaf(0,.83,.474,0,.214,.044,tiles[1])

counter = 1.0475
board(oak, 0, .74, counter-.0325, 2.38, .44, .065, .014)
board(gold, 0, .96, 1.025, 2.39, .014, .014)
board(dark, 0, .73, .967, 2.32, .4, .04, .009)
board(oak, 0, -.629, 1.157, 1.92, .19, .054, .009)
for i,x in enumerate([-.81,-.65,-.48,.46,.64,.83]):
    h = [.18,.255,.145][i%3]
    r = .062 if i%3 else .07
    turned((amber,mint,amber,mint)[i%4], x,-.62,[(1.184,r),(1.184+h*.72,r),
            (1.184+h*.86,r*.56),(1.184+h,r*.56)],6)
    turned(wood,x,-.62,[(1.18+h,.04),(1.21+h,.044)],6)
    turned(gold,x,-.62,[(1.172+h,.042),(1.187+h,.042)],6)

for y,mat in [(1.055,hide),(1.081,paper),(1.107,hide)]:
    board(mat,.51,.739,y,.32,.26,.038 if mat == paper else .014,.004)
rod(hide,(.36,.605,1.081),(.36,.873,1.081),.036,8)
for z in (.64,.83):
    rod(gold,(.36,z,1.081),(.36,z+.016,1.081),.038,8)
board(gold,.641,.74,1.115,.037,.06,.008)
turned(gold,-.59,.66,[(counter,.1),(1.07,.1),(1.088,.057),(1.12,.032),(1.24,.028)],12)
turned(dark,-.59,.66,[(1.105,.04),(1.19,.04),(1.202,.034)])
def horn(mat, profile, closed=True):
    loft(mat, [[(-.59+r*cos(a*tau/12),.66+d*.96-r*.28*sin(a*tau/12),
                 1.24+d*.28+r*.96*sin(a*tau/12)) for a in range(12)] for d,r in profile],True,closed)

horn(gold,[(-.027,.023),(.04,.039),(.098,.057),(.146,.097),(.163,.123),(.18,.123),(.18,.107),
           (.151,.083),(.104,.045),(.073,.026),(.073,.001)],False)
horn(dark,[(.073,.026),(.079,.029)])
turned(gold,.86,.852,[(1.24,.019),(1.274,.082),(1.305,.098)], 8, smooth=False)
turned(light,.86,.852,[(1.305,.079),(1.45,.102),(1.48,.072)],8)
turned(gold,.86,.852,[(1.45,.113),(1.469,.113),(1.535,.04),(1.56,.027)],8,smooth=False)
for a in range(4):
    dx,dz = cos(a*tau/4), sin(a*tau/4)
    rod(lead,(.86+.08*dx,.852+.08*dz,1.3),(.86+.104*dx,.852+.104*dz,1.46),.009)
rod(gold,(.86,.852,1.53),(.86,.852,1.816),.013)


def roof(x):
    return 2.265-.69*abs(x/1.195)**1.52


def lip(x):
    return .967-.49*(1-(x/1.195)**2)**2


xs = [i*1.195/9 for i in range(-9,10)]
loft(dark, [[(x,z,roof(x)+h) for z,h in [(-.934,-.066),(lip(x)-.025,-.066),
                                         (lip(x)-.025,0),(-.934,0)]] for x in xs])
for front in (False,True):
    for mat,h,d,w in [(cedar,-.055,0,.118),(oak,-.016,.030,.029),(gold,-.088,.031,.011)]:
        beam(mat,[(x,lip(x)-.061+d if front else -.902-d,roof(x)+h) for x in xs],.059,w)
    for s in (-1,1):
        beam(wood, [(s*x,.706 if front else -.706,y) for x,y in
                    [(.46,2.035),(.64,1.95),(.81,1.8),(.95,1.57),(1.04,1.39)]],.12,.105)

for s in (-1,1):
    for row in range(5):
        outer = 1.19-row*.234
        inner = max(0,outer-.29)
        count = 8-row//2
        for i in range(count):
            lift = rng.uniform(.042,.062)
            rings = []
            for f,cut in [(0,.04),(.87,.026),(1,.19)]:
                x = s*(inner+(outer-inner)*f)
                y = roof(x)+lift*f
                span = (lip(x)+.965)/count
                rings.append([(x,-.965+span*(i+u),y+h) for u,h in
                              [(cut,-.035),(1-cut,-.035),(1-cut,0),(cut,0)]])
            loft(rng.choice(tiles), rings)
loft(wood, [[(x,z,y) for z,y in [(-.79,1.55),(-.71,1.55),(-.71,roof(x)-.03),(-.79,roof(x)-.03)]] for x in xs[1:-1]])
loft(wood, [[(x,z,y) for x,y in [(-.104,2.237),(-.08,2.327),(0,2.38),(.08,2.327),
                                 (.104,2.237),(0,2.257)]] for z in (-.967,.491)])
for z in (-.91,-.48,-.05,.41):
    loft(gold,[[(x,z+d,y) for x,y in [(-.109,2.256),(-.083,2.335),(0,2.38),
                                      (.083,2.335),(.109,2.256),(0,2.28)]] for d in (0,.038)])

for cx,cz in [(-.86,.46),(-.52,.32),(.72,-.41),(.94,-.55),(-.35,-.67),(.95,.56)]:
    for j in range(4):
        x,z = cx+rng.uniform(-.135,.135),cz+rng.uniform(-.124,.124)
        r = rng.uniform(.067,.148)
        loft(lime if j%4==0 else moss, [[(x+u,z+v,roof(x+u)+h*r+.033)
             for a in range(6) for u,v in [(scale*r*cos(a*tau/6),scale*r*.86*sin(a*tau/6))]]
             for scale,h in [(1,-.14),(.8,.41),(.29,.62)]],True)
for x,z,y,r in [(-1.045,.824,1.24,.092),(-1.071,.81,1.345,.065),(-.975,.818,1.19,.046),
                (.999,.821,.59,.09),(1.06,.827,.67,.062),(-.767,.78,1.882,.078)]:
    turned(paper,x,z,[(y-r*.4,r*.35),(y,r)],7,.87)
    turned(cap,x,z,[(y,r),(y+r*.5,r*.73),(y+r*.69,r*.23)],7,.87)

for mat,(vertices,faces,shading) in parts.items():
    mesh = bpy.data.meshes.new(mat.name)
    mesh.from_pydata(vertices,[],faces)
    mesh.materials.append(mat)
    mesh.polygons.foreach_set("use_smooth",shading)
    obj = bpy.data.objects.new(mat.name,mesh)
    bpy.context.collection.objects.link(obj)
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj

bpy.ops.object.mode_set(mode="EDIT")
bpy.ops.mesh.select_all(action="SELECT")
bpy.ops.mesh.normals_make_consistent(inside=False)
bpy.ops.object.mode_set(mode="OBJECT")
bpy.ops.export_scene.gltf(filepath=str(output), export_format="GLB", export_yup=True,
                          export_apply=True, export_normals=True, export_materials="EXPORT")
data = output.read_bytes()
doc = json.loads(data[20:20+struct.unpack_from("<I",data,12)[0]])
primitives = [p for mesh in doc["meshes"] for p in mesh["primitives"]]
triangles = sum(doc["accessors"][p["indices"]]["count"] for p in primitives)//3
positions = [doc["accessors"][p["attributes"]["POSITION"]] for p in primitives]
bounds = [[round(fn(p[key][i] for p in positions),6) for i in range(3)]
          for fn,key in [(min,"min"),(max,"max")]]
print(bounds, triangles, len(data))
assert bounds == [[-1.195,0,-.967],[1.195,2.38,.967]]
assert triangles <= 9000 and len(data) < 500000
