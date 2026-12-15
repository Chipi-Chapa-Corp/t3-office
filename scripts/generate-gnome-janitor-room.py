from math import cos, exp, pi, sin, tau
from pathlib import Path

import bmesh
import bpy
from mathutils import Vector


OUT = Path(__file__).resolve().parents[1] / "packages/web/public/models/janitor"
OUT.mkdir(parents=True, exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True)


def material(name, color, roughness=.65, metal=0, glow=0):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    shader = mat.node_tree.nodes.get("Principled BSDF").inputs
    rgba = [(v / 255) ** 2.2 for v in bytes.fromhex(color)] + [1]
    shader["Base Color"].default_value = rgba
    shader["Roughness"].default_value = roughness
    shader["Metallic"].default_value = metal
    if glow:
        shader["Emission Color"].default_value = rgba
        shader["Emission Strength"].default_value = glow
    return mat


oak = material("Oak", "94502c")
honey = material("Heartwood", "c17b40")
bark = material("Bark", "573026")
gold = material("Brass", "edb458", .32, .67)
bronze = material("Bronze", "935027", .36, .58)
green = material("Moss", "406346", .92)
sage = material("Fern", "8ba554", .9)
linen = material("Linen", "ffeacc", .94)
flax = material("Flax", "d3ac7d", .95)
trim = material("Saffron", "efa548", .89)
leather = material("Leather", "80372a")
parts = []


def mesh(mat, vertices, faces, smooth=True, bevel=0):
    data = bpy.data.meshes.new(mat.name)
    data.from_pydata(vertices, [], faces)
    bm = bmesh.new()
    bm.from_mesh(data)
    bmesh.ops.recalc_face_normals(bm, faces=list(bm.faces))
    if bevel:
        bmesh.ops.bevel(bm, geom=list(bm.edges), offset=bevel, segments=2,
                        affect="EDGES", clamp_overlap=True)
    for face in bm.faces:
        face.smooth = smooth
    bm.to_mesh(data)
    bm.free()
    obj = bpy.data.objects.new(mat.name, data)
    bpy.context.collection.objects.link(obj)
    data.materials.append(mat)
    if bevel:
        obj.modifiers.new("Polish", "WEIGHTED_NORMAL")
    parts.append(obj)
    return obj


def loft(mat, rings, **options):
    n = len(rings[0])
    faces = [(j+i, j+(i+1)%n, j+n+(i+1)%n, j+n+i)
             for j in range(0, n*(len(rings)-1), n) for i in range(n)]
    faces.extend([tuple(range(n)), tuple(range(n*(len(rings)-1), n*len(rings)))])
    return mesh(mat, sum(rings, []), faces, **options)


def box(mat, center, size, bevel=.009, angle=0):
    x, y, z = center
    a, b, c = (d/2 for d in size)
    return loft(mat, [[(x+u*cos(angle)-v*sin(angle), y+u*sin(angle)+v*cos(angle), z+h)
                       for u,v in [(-a,-b),(a,-b),(a,b),(-a,b)]] for h in [-c,c]],
                bevel=bevel, smooth=bool(bevel))


def turn(mat, x, y, profile, n=10):
    return loft(mat, [[(x+r*cos(tau*i/n), y+r*sin(tau*i/n), z)
                       for i in range(n)] for z,r in profile])


def tube(mat, points, radii, n=6):
    path = list(map(Vector, points))
    rings = []
    for i, p in enumerate(path):
        axis = (path[min(i+1,len(path)-1)] - path[max(i-1,0)]).normalized()
        if not i:
            u = axis.orthogonal()
        v = axis.cross(u).normalized()
        u = v.cross(axis)
        r = radii[i] if isinstance(radii, list) else radii
        rings.append([p+r*(u*cos(tau*j/n)+v*sin(tau*j/n)) for j in range(n)])
    return loft(mat, rings)


def leaf(mat, p, tip, width):
    start, end = Vector(p), Vector(tip)
    d = end-start
    side = d.cross(Vector((1,0,0)) if abs(d.x)<.01 else Vector((0,0,1))).normalized()
    mid = start+.53*d
    ridge = side.cross(d).normalized()*.32*width
    mesh(mat, [start, mid+side*width, end, mid-side*width, mid+ridge, mid-ridge],
         [(i,(i+1)%4,j) for i in range(4) for j in [4,5]], False)


def export(name):
    bpy.context.view_layer.update()
    deps = bpy.context.evaluated_depsgraph_get()
    for obj in parts:
        if obj.modifiers:
            obj.data = bpy.data.meshes.new_from_object(obj.evaluated_get(deps))
            obj.modifiers.clear()
        obj.select_set(True)
    bpy.context.view_layer.objects.active = parts[0]
    bpy.ops.object.join()
    root = parts[0]
    root.name = root.data.name = name
    triangles = sum(len(p.vertices)-2 for p in root.data.polygons)
    assert 1000 <= triangles <= 5000, (name, triangles)
    assert abs(min(v.co.z for v in root.data.vertices)) < 1e-6
    path = OUT / (name+".glb")
    bpy.ops.export_scene.gltf(filepath=str(path), export_yup=True, export_apply=True,
                              export_normals=True, export_materials="EXPORT")
    assert path.stat().st_size < 350000
    bpy.ops.object.delete()
    parts.clear()


def bed():
    box(bark, (0,0,.255), (2,1.16,.145), .03)
    for s in [-1,1]:
        box(oak, (0,s*.575,.255), (2,.09,.19), .02)
        box(honey, (0,s*.62,.305), (2,.016,.026), .006)
        x = s*1.005
        h = .88 if s<0 else .57
        for y in [-.58,.58]:
            turn(oak,x,y,[(0,.063),(.04,.07),(.105,.048),(.17,.067),
                          (h-.11,.058),(h-.075,.07),(h-.04,.046)], 12)
            turn(gold,x,y,[(h-.056,.057),(h-.028,.057)],12)
            turn(honey,x,y,[(h-.029,.04),(h,.066),(h+.046,.054),(h+.078,.009)],12)
        def crest(t):
            return h+.022+.073*cos(pi*t/.58)+.017*cos(tau*t/.58)
        ys = [.58*i/8 for i in range(-8,9)]
        loft(oak, [[(x+dx,y,z) for dx,z in [(-.041,.16),(.041,.16),
                                             (.041,crest(y)),(-.041,crest(y))]] for y in ys],
             smooth=False)
        tube(honey, [(x,y,crest(y)) for y in ys], .047)
        for face in [-1,1]:
            a = x+face*.042
            for side in [-1,1]:
                tube(green, [(a,side*y,h+z) for y,z in
                     [(0,-.045),(.12,-.082),(.23,-.14),(.35,-.163),(.432,-.14),
                      (.44,-.095),(.4,-.085),(.38,-.113)]],
                     [.014,.017,.018,.016,.014,.012,.009,.003])
                leaf(sage,(a,.17*side,h-.11),(a,.29*side,h-.058),.03)
            leaf(gold,(a,0,h-.108),(a,0,h+.047),.048)
    box(linen, (0,0,.396), (1.93,1.145,.168), .065)
    pillow = box(linen,(-.67,0,.544),(.528,.837,.158),.075)
    pillow.modifiers.clear()
    pillow.modifiers.new("Down", "SUBSURF").levels = 1
    bpy.context.view_layer.update()
    deps = bpy.context.evaluated_depsgraph_get()
    pillow.data = bpy.data.meshes.new_from_object(pillow.evaluated_get(deps))
    pillow.modifiers.clear()
    for v in pillow.data.vertices:
        x,y,z = v.co
        v.co.z -= .039*exp(-((x+.67)**2+y*y)*42)+.1*(x+.67)
    rings = []
    for i in range(25):
        x = -.39+i*1.36/24
        row = []
        for j in range(21):
            y = (j-10)*.0552
            puff = sin(pi*i/4)**2*sin(pi*j/4)**2
            row.append((x,y,.509+.026*puff-.019*(y/.552)**8))
        rings.append(row+[(x,y,z) for y,z in [(.6,.448),(.608,.296),(.567,.31),
                                                (.545,.465),(-.545,.465),(-.567,.31),
                                                (-.608,.296),(-.6,.448)]])
    quilt = loft(green,rings).data
    quilt.materials.append(material("Juniper", "507454", .92))
    for face in quilt.polygons:
        row, column = divmod(face.index, len(rings[0]))
        if row < 24 and column < 20:
            face.material_index = (row//4 + column//4) % 2
    for s in [-1,1]:
        tube(trim, [(-.39,s*.603,.326),(.97,s*.603,.326)],.012)
    box(sage,(-.319,0,.525),(.205,1.186,.071),.034)
    for x in [-.386,-.252]:
        box(trim,(x,0,.558),(.015,1.125,.009),0)
    for i in range(-4,5):
        box(trim,(-.319,i*.118,.561),(.042,.042,.005),0,pi/4)
    export("bed")


def nightstand():
    for x in [-.203,.203]:
        for y in [-.172,.172]:
            turn(oak,x,y,[(0,.04),(.028,.046),(.076,.03),(.13,.045),(.245,.032),(.32,.048)])
    box(honey,(0,0,.117),(.49,.414,.048),.015)
    box(bark,(0,0,.397),(.49,.41,.224),.025)
    box(oak,(0,-.196,.397),(.463,.06,.192),.023)
    box(honey,(0,-.224,.397),(.401,.023,.14),.011)
    tube(bronze,[(0,-.232,.397),(0,-.247,.397),(0,-.26,.397)],[.046,.043,.018],12)
    tube(gold,[(0,-.25,.397),(0,-.277,.397),(0,-.294,.397)],[.018,.034,.02],12)
    for s in [-1,1]:
        leaf(gold,(.098*s,-.236,.397),(.158*s,-.236,.397),.022)
    box(oak,(0,0,.505),(.527,.448,.05),.015)
    box(honey,(0,0,.533),(.55,.48,.054),.019)
    for z in [.567,.617]:
        box(leather,(.126,-.061,z),(.177,.237,.014),.006,-.19)
    box(flax,(.126,-.061,.592),(.163,.221,.038),.005,-.19)
    box(leather,(.046,-.046,.592),(.02,.234,.059),.009,-.19)
    box(gold,(.126,-.061,.625),(.061,.061,.004),0,.595)
    x,y = -.12,.039
    turn(bronze,x,y,[(.56,.106),(.58,.114),(.6,.089),(.628,.081)],16)
    turn(gold,x,y,[(.605,.094),(.619,.1),(.633,.092)],16)
    turn(material("Firelight","ffad42",.18,glow=2),x,y,
         [(.624,.068),(.668,.088),(.728,.085),(.787,.067)],16)
    for i in range(6):
        a = i*tau/6
        tube(bronze,[(x+r*cos(a),y+r*sin(a),z) for r,z in
                     [(.08,.623),(.097,.69),(.076,.793)]],.008)
    turn(bronze,x,y,[(.778,.075),(.794,.113),(.813,.104),(.843,.058),(.87,.037)],16)
    turn(gold,x,y,[(.791,.114),(.802,.114)],16)
    turn(gold,x,y,[(.865,.033),(.881,.034),(.894,.015)])
    tube(gold,[(x+.052*cos(i*pi/12),y,.837+.117*sin(i*pi/12)) for i in range(13)],.008)
    export("nightstand")


def shelf():
    for x in [-.168,.168]:
        for y in [-.508,.508]:
            turn(oak,x,y,[(0,.042),(.065,.042),(.117,.032),(1.51,.036),(1.57,.042)],8)
    for z in [.14,.58,1.02,1.56]:
        box(honey,(0,0,z-.032),(.42,1.1,.064),.016)
        box(bark,(.17,0,z+.04),(.041,.978,.085),0)
    for y in [-.51,.51]:
        turn(honey,0,y,[(1.56,.036),(1.605,.055),(1.65,.014)])
    teal = material("SeaGlass","28847a",.17)
    amber = material("Amber","cc6127",.19)
    for i,mat in enumerate([teal,amber,teal,green]):
        y = -.371+.173*i
        h = 1.24+.043*(i%3)
        turn(mat,0,y,[(1.02,.054),(1.039,.072),(h-.077,.071),(h-.046,.058),
                      (h-.029,.031),(h,.031),(h+.007,.041),(h+.027,.041)])
        turn(flax,0,y,[(h+.027,.026),(h+.061,.03)],8)
        turn(linen,0,y,[(1.074,.073),(1.137,.073)])
        leaf(green,(-.074,y,1.08),(-.074,y,1.132),.021)
    turn(leather,0,.315,[(1.02,.086),(1.174,.125),(1.181,.14),(1.215,.14)],12)
    turn(bark,0,.315,[(1.214,.121),(1.219,.12)])
    for i in range(13):
        t = i*2.4
        r = .167-.008*i
        leaf(green if i%2 else sage,(0,.315,1.208),(r*cos(t),.315+r*sin(t),1.31+.013*i),.046)
    for y,z,mat in [(-.347,.68,linen),(-.137,.68,flax),(-.242,.856,linen)]:
        tube(mat,[(x,y,z) for x in [-.168,-.15,.122,.136]],[.082,.1,.1,.082],12)
        tube(green,[(-.037,y,z),(.012,y,z)],.102,12)
        tube(flax if mat==linen else linen,
             [(-.169,y+.0036*i*cos(i*.61),z+.0036*i*sin(i*.61)) for i in range(20)],.008,4)
    for i in range(7):
        box(flax,(-.054,.051+i*.055,.611),(.151,.049,.062),0)
    box(honey,(-.054,.216,.665),(.169,.405,.056),.022)
    tube(oak,[(-.054,y,z) for y,z in [(.081,.68),(.114,.758),(.303,.758),(.35,.68)]],.026,8)
    turn(gold,0,-.065,[(.14,.136),(.159,.153),(.328,.137),(.36,.116)],14)
    turn(bronze,0,-.065,[(.353,.117),(.375,.122)],14)
    turn(bark,0,-.065,[(.374,.1),(.376,.1)])
    tube(gold,[(0,y,z) for y,z in [(.042,.183),(.144,.252),(.305,.397),(.34,.427)]],
         [.061,.037,.023,.061],10)
    tube(bronze,[(0,y,z) for y,z in [(-.18,.215),(-.338,.208),(-.395,.325),
                                      (-.345,.452),(-.14,.475),(.032,.362)]],.022,8)
    export("supply_shelf")


def mop():
    turn(material("Ash","e2ab65"),0,0,[(.08,.021),(.158,.021),(.195,.016),
         (.922,.015),(1.03,.019),(1.33,.019)],12)
    turn(leather,0,0,[(1.03,.02),(1.042,.022),(1.314,.022),(1.326,.02)],12)
    tube(bark,[(.022*cos(i*pi/4),.022*sin(i*pi/4),1.042+i*.0042) for i in range(65)],.0019,4)
    turn(gold,0,0,[(1.021,.021),(1.042,.023)],12)
    turn(gold,0,0,[(1.311,.023),(1.332,.024),(1.346,.017),(1.35,.007)],12)
    turn(gold,0,0,[(.055,.066),(.08,.061),(.095,.046),(.115,.029),(.154,.026)],16)
    turn(bronze,0,0,[(.118,.031),(.137,.031)],12)
    turn(flax,0,0,[(.004,.095),(.028,.113),(.065,.056)],16)
    for i in range(20):
        a = tau*i/40
        r = .168+.018*sin(8*a)+.012*cos(14*a)
        strand = tube(flax if i%4==0 else linen,
                      [(d*cos(a+t),d*.77*sin(a+t),z) for d,t,z in
                       [(.044,.27,.072),(.071,.23,.062),(.101,.12,.034),
                        (r-.03,0,.017),(r,-.025,.018+.008*sin(4*a)),(r+.011,0,.014)]],
                      [.009,.014,.017,.016,.013,.006])
        for v in strand.data.vertices:
            v.co.z = max(0,v.co.z)
        opposite = strand.copy()
        opposite.rotation_euler.z = pi
        bpy.context.collection.objects.link(opposite)
        parts.append(opposite)
    export("mop_held")


bed()
nightstand()
shelf()
mop()
