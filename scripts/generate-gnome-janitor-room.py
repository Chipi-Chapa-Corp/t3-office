import json
import sys
from contextlib import contextmanager
from functools import cache
from math import cos, exp, pi, sin, tau
from pathlib import Path

import bmesh
import bpy
import numpy as np
from mathutils import Vector


OUT = Path(__file__).resolve().parents[1] / "packages/web/public/models/janitor"
OUT.mkdir(parents=True, exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True)


@cache
def maps(kind):
    n = 144 if kind == "oak" else 96 if kind == "cloth" else 64
    y,x = np.mgrid[:n,:n]*tau/n
    rng = np.random.default_rng(42)

    def noise(a,b):
        waves = np.fft.fft2(rng.normal(size=x.shape))
        f = np.fft.fftfreq(n)*n
        h = np.fft.ifft2(waves*np.exp(-(f/a)**2-(f[:,None]/b)**2)).real
        return h/h.std()

    fleck = noise(48,48)
    if kind == "oak":
        warp = y+.09*noise(2,4)+.022*noise(5,15)
        knot = np.sqrt((2*np.sin((x-2)/2))**2+12*np.sin((warp-3)/2)**2)
        grain = 34*warp+8*np.sin(4*warp)+2*noise(3,10)
        grain += 9*np.sin(warp-3)*np.exp(-knot**2)*6
        pores = np.maximum(0,noise(15,80)-.9)
        h = .32*noise(2,14)+.18*np.sin(grain)-.55*pores
        h += np.exp(-3*knot**2)*(.6*np.sin(48*knot)-1.4)
        value = .79+.29*h+.035*fleck
        rough = .53-.14*h
    elif kind == "cloth":
        a,b = 16*x,16*y
        weave = np.cos(a/2)*np.cos(b/2)
        h = .32*((1+weave)*np.cos(a)+(1-weave)*np.cos(b))+.13*fleck
        value = .85+.22*h+.045*noise(4,4)
        rough = .91-.12*h
    else:
        patina = noise(5,5)
        h = .13*fleck+.13*noise(3,45)+.11*patina
        value = .86+.32*h-.13*np.maximum(0,patina-.6)
        rough = (.34 if kind=="alloy" else .18 if kind=="glaze" else .61)+.09*patina+.04*fleck

    def packed(label, channels, color=False):
        img = bpy.data.images.new(kind+" "+label,n,n,alpha=False)
        if not color:
            img.colorspace_settings.name = "Non-Color"
        pixels = np.stack([*channels,np.ones_like(x)],axis=-1).clip(0,1)
        steps = 32 if label=="albedo" else 16
        img.pixels.foreach_set((np.round(pixels*steps)/steps).astype("f").ravel())
        img.pack()
        return img

    dx,dy = [(np.roll(h,1,i)-np.roll(h,-1,i))*(.15 if kind=="glaze" else .32) for i in [1,0]]
    normal = np.stack([dx,dy,np.ones_like(x)])
    normal = .5+.5*normal/np.linalg.norm(normal,axis=0)
    return (packed("albedo",[value]*3,True), packed("roughness",[rough]*3),
            packed("normal",normal))


def material(name, color, roughness=.65, metal=0, glow=0, kind=None):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    shader = mat.node_tree.nodes.get("Principled BSDF").inputs
    rgba = [(v / 255) ** 2.2 for v in bytes.fromhex(color)] + [1]
    shader["Base Color"].default_value = rgba
    shader["Roughness"].default_value = roughness
    shader["Metallic"].default_value = metal
    if name != "Slate":
        kind = kind or ("alloy" if metal else "cloth" if roughness>.85 else
                        "glaze" if roughness<.3 else "oak")
        mat["surface"] = kind
        nodes = mat.node_tree.nodes
        link = mat.node_tree.links.new
        def texture(img):
            node = nodes.new("ShaderNodeTexImage")
            node.image = img
            return node.outputs[0]
        color_map, rough, normal = map(texture,maps(kind))
        tint = nodes.new("ShaderNodeMix")
        tint.data_type = "RGBA"
        tint.blend_type = "MULTIPLY"
        tint.inputs[0].default_value = 1
        tint.inputs[6].default_value = rgba
        link(color_map,tint.inputs[7])
        link(tint.outputs[2],shader["Base Color"])
        split = nodes.new("ShaderNodeSeparateColor")
        link(rough,split.inputs[0])
        link(split.outputs[1],shader["Roughness"])
        relief = nodes.new("ShaderNodeNormalMap")
        link(normal,relief.inputs["Color"])
        link(relief.outputs[0],shader["Normal"])
    if glow:
        shader["Emission Color"].default_value = rgba
        shader["Emission Strength"].default_value = glow
    return mat


oak = material("Oak", "a96240")
honey = material("Heartwood", "d59255")
bark = material("Bark", "64392f")
gold = material("Brass", "edb458", .32, .67)
bronze = material("Bronze", "935027", .36, .58)
green = material("Moss", "406346", .92)
sage = material("Fern", "8ba554", .9)
linen = material("Linen", "ffeacc", .94)
flax = material("Flax", "d3ac7d", .95)
trim = material("Saffron", "efa548", .89)
leather = material("Leather", "91382c",kind="hide")
vine = material("Stained oak","496037")
bud = material("Olivewood","a3a457")
parts = []


def mesh(mat, vertices, faces, smooth=True, bevel=0):
    data = bpy.data.meshes.new(mat.name)
    data.from_pydata(vertices, [], faces)
    bm = bmesh.new()
    bm.from_mesh(data)
    bmesh.ops.recalc_face_normals(bm, faces=list(bm.faces))
    if bevel:
        bm.normal_update()
        edges = [edge for edge in bm.edges if edge.calc_face_angle() > .5]
        bmesh.ops.bevel(bm, geom=edges+list(bm.verts), offset=bevel, segments=2, profile=.5,
                        affect="EDGES", clamp_overlap=True)
    for face in bm.faces:
        face.smooth = smooth
    bm.to_mesh(data)
    bm.free()
    obj = bpy.data.objects.new(mat.name, data)
    bpy.context.collection.objects.link(obj)
    data.materials.append(mat)
    uv = data.uv_layers.new()
    extent = np.ptp(np.array([v.co[:] for v in data.vertices]),axis=0)
    length = {"oak":.395,"cloth":.092,"hide":.083,"glaze":.22,"alloy":.14}[mat["surface"]]
    for face in data.polygons:
        axis = max(range(3),key=lambda i:abs(face.normal[i]))
        a,b = sorted((i for i in range(3) if i!=axis),key=lambda i:-extent[i])
        for index in face.loop_indices:
            p = data.vertices[data.loops[index].vertex_index].co
            uv.data[index].uv = (p[a]/length+.317*len(parts),p[b]/length+.217*len(parts))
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


def tube(mat, points, radii, n=6, curved=False, twist=0):
    path = list(map(Vector, points))
    if curved:
        path = [path[0]]+[a.lerp(b,t) for a,b in zip(path,path[1:]) for t in [.25,.75]]+[path[-1]]
    rings = []
    for i, p in enumerate(path):
        axis = (path[min(i+1,len(path)-1)] - path[max(i-1,0)]).normalized()
        if not i:
            u = axis.orthogonal()
        v = axis.cross(u).normalized()
        u = v.cross(axis)
        r = radii[i] if isinstance(radii, list) else radii
        ring = []
        for j in range(n):
            angle = tau*j/n+i*twist
            width = r*(1+.19*cos(j*pi)) if twist else r
            ring.append(p+width*(u*cos(angle)+v*sin(angle)))
        rings.append(ring)
    return loft(mat, rings)


def leaf(mat, p, tip, width):
    start, end = Vector(p), Vector(tip)
    d = end-start
    side = d.cross(Vector((1,0,0)) if abs(d.x)<.01 else Vector((0,0,1))).normalized()
    mid = start+.53*d
    ridge = side.cross(d).normalized()*.32*width
    mesh(mat, [start, mid+side*width, end, mid-side*width, mid+ridge, mid-ridge],
         [(i,(i+1)%4,j) for i in range(4) for j in [4,5]])


def preview(name, root):
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.samples = 12
    scene.cycles.use_denoising = True
    scene.render.resolution_x = 760 if name != "mop_held" else 370
    scene.render.resolution_y = 760
    scene.world = bpy.data.worlds.new("Sky")
    scene.world.color = (.23,.31,.48)
    scene.view_settings.look = "AgX - Medium High Contrast"
    center = Vector((0,0,root.dimensions.z*.48))
    direction, scale = {
        "bed": ((2,-4,2.7),2.85),
        "nightstand": ((1,-3,1.3),1.18),
        "supply_shelf": ((-4,-1.3,1.3),1.99),
        "mop_held": ((1,-3,1.1),1.55)
    }[name]
    bpy.ops.object.camera_add(location=center+Vector(direction))
    camera = scene.camera = bpy.context.object
    camera.rotation_euler = (-Vector(direction)).to_track_quat("-Z","Y").to_euler()
    camera.data.type = "ORTHO"
    camera.data.ortho_scale = scale
    bpy.ops.mesh.primitive_plane_add(size=200)
    bpy.context.object.data.materials.append(material("Slate","303b42"))
    for pos, power, color in [((-2,-3,4),440,(1,.81,.62)),((2,2,3),560,(1,.82,.53)),
                              ((-3,2,2),150,(.58,.78,1))]:
        bpy.ops.object.light_add(type="AREA",location=pos)
        light = bpy.context.object
        light.rotation_euler = (center-light.location).to_track_quat("-Z","Y").to_euler()
        light.data.size = 2
        light.data.energy = power
        light.data.color = color
    detail, view, crop = {
        "bed": ((-.885,-.32,.725),(3,-2,1.4),.895),
        "nightstand": ((0,0,.135),(1,-3,.66),.65),
        "supply_shelf": ((0,0,.317),(-4,-1,.49),1.31),
        "mop_held": ((0,0,.082),(1,-3,1.6),.5)
    }[name]
    for suffix in ["","-joints"]:
        if suffix:
            camera.location = Vector(detail)+Vector(view)
            camera.rotation_euler = (-Vector(view)).to_track_quat("-Z","Y").to_euler()
            camera.data.ortho_scale = crop
            scene.render.resolution_x = 900
            scene.render.resolution_y = 600
        scene.render.filepath = f"/tmp/gnome-janitor-preview/{name}{suffix}.png"
        bpy.ops.render.render(write_still=True)
    bpy.ops.object.select_all(action="SELECT")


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
    triangles = len(root.data.loop_triangles)
    if name == "bed":
        assert abs(root.dimensions.x-2.15)<1e-5 and abs(root.dimensions.y-1.3)<1e-5
    if name == "mop_held":
        assert abs(root.dimensions.z-1.35) < 1e-6
    assert abs(min(v.co.z for v in root.data.vertices)) < 1e-6
    path = OUT / (name+".glb")
    bpy.ops.export_scene.gltf(filepath=str(path), export_yup=True, export_apply=True,
                              export_normals=True, export_materials="EXPORT")
    print(name, triangles, path.stat().st_size, root.dimensions, flush=True)
    assert path.stat().st_size <= 650000
    glb = path.read_bytes()
    document = json.loads(glb[20:20+int.from_bytes(glb[12:16],"little")])
    assert document["nodes"] == [{"name":name,"mesh":0}]
    assert len(document["meshes"]) == 1
    assert all("bufferView" in image for image in document["images"])
    for mat in document["materials"]:
        assert "normalTexture" in mat
        assert {"baseColorFactor","baseColorTexture","metallicRoughnessTexture"} <= mat["pbrMetallicRoughness"].keys()
    if "--preview" in sys.argv:
        preview(name, root)
    bpy.ops.object.delete()
    parts.clear()


def post(x,y,r,profile):
    corners = [(-1,-.72),(-.72,-1),(.72,-1),(1,-.72),(1,.72),(.72,1),(-.72,1),(-1,.72)]
    return loft(oak,[[(x+u*r*w,y+v*r*w,z) for u,v in corners] for z,w in profile],
                smooth=False)


def bounds(objects):
    points = np.array([v.co[:] for obj in objects for v in obj.data.vertices])
    return points.min(axis=0),points.max(axis=0)


def fitted_shelf(posts,top,thickness,depth,along_y=False):
    axis = int(along_y)
    low,high = zip(*(bounds([p]) for p in posts))
    inner = min(abs(p[axis]) for p in (*low,*high))
    cross = min(abs(p[1-axis]) for p in (*low,*high))
    span = 2*inner-.004
    underside = top-thickness
    def board(mat,u,v,z,w,d,h,bevel):
        return box(mat,(v,u,z) if along_y else (u,v,z),(d,w,h) if along_y else (w,d,h),bevel)
    plank = board(honey,0,0,top-thickness/2,span,depth,thickness,.008)
    left,right = bounds([plank])
    assert -inner < left[axis] < right[axis] < inner
    print("plank",top,"post margin",inner-right[axis],flush=True)
    for sign in (-1,1):
        board(bark,sign*inner,0,underside-.018,.076,2*cross,.036,.005)
        board(oak,sign*(inner-.009),0,underside-.047,.049,2*cross-.043,.022,.005)
    return underside


@contextmanager
def prop(label,base,ceiling,others,required=.035):
    start = len(parts)
    yield
    lo,hi = bounds(parts[start:])
    gap = ceiling-hi[2]
    print(label,"clearance",round(gap,5),flush=True)
    assert abs(lo[2]-base)<1e-5 and gap>=required, (label,lo,hi)
    assert lo[1]>-.477 and hi[1]<.477 and max(abs(lo[0]),abs(hi[0]))<.21
    for other,a,b in others:
        assert np.any(hi<=a+1e-6) or np.any(lo>=b-1e-6), (label,other)
    others.append((label,lo,hi))


def bed():
    box(bark,(0,0,.2775),(1.87,1.016,.115),.019)
    for s in [-1,1]:
        box(oak,(0,s*.55,.245),(1.87,.084,.18),.018)
        tube(honey,[(i*.093,s*.592,.212+.025*cos(i*.32)) for i in range(-10,11)],.011)
        x = s*1.005
        h = .88 if s<0 else .57
        for y in [-.58,.58]:
            post(x,y,.07,[(0,.87),(.025,1),(.054,.96),(.102,.78),(.145,1),
                            (h-.058,1),(h-.025,.85),(h-.014,.96),(h,.91)])
            turn(gold,x,y,[(h,.054),(h+.009,.064),(h+.022,.062),(h+.028,.05)],16)
            turn(bark,x,y,[(h+.028,.048),(h+.043,.06),(h+.061,.067),(h+.068,.066)],16)
            turn(honey,x,y,[(h+.068,.061),(h+.086,.06),(h+.111,.047),
                              (h+.134,.016),(h+.142,.004)],16)
        def crest(t):
            return h-.023+.085*cos(pi*t/.51)+.018*cos(tau*t/.51)
        ys = [.51*i/8 for i in range(-8,9)]
        loft(oak,[[(x+dx,y,z) for dx,z in [(-.041,.16),(.041,.16),
                                           (.041,crest(y)),(-.041,crest(y))]] for y in ys])
        loft(honey,[[(x+dx,y,crest(y)+dz) for dx,dz in [(-.04,0),(.04,0),(.055,.014),
                    (.052,.034),(.033,.048),(-.033,.048),(-.052,.034),(-.055,.014)]] for y in ys])
        for face in [-1,1]:
            a = x+face*.042
            tube(bark,[(a,y,crest(y)-.028) for y in ys],.007)
            for side in [-1,1]:
                tube(vine,[(a,side*y,h+z) for y,z in
                     [(0,-.074),(.12,-.104),(.23,-.163),(.35,-.197),(.432,-.186),
                      (.448,-.151),(.408,-.14),(.389,-.161)]],
                     [.011,.014,.015,.013,.011,.009,.006,.003])
                for u,v,w,q in [(.09,-.098,.177,-.049),(.17,-.135,.266,-.088),
                                (.225,-.16,.33,-.132),(.24,-.17,.315,-.237)]:
                    start = Vector((a,u*side,h+v))
                    end = Vector((a,w*side,h+q))
                    mid = start.lerp(end,.48)+Vector((face*.004,0,.006))
                    tube(bud,[start,mid,mid.lerp(end,.6),end],[.005,.019,.012,.001],5)
            leaf(gold,(a,0,h-.154),(a,0,h+.029),.043)
    mattress = []
    for i in range(-10,11):
        x = i*.093
        inset = .04 if abs(i)==10 else 0
        row = [(x,.05*j,.48-inset-.014*(1-(j/10)**2)*exp(-((x+.57)/.31)**2))
               for j in range(-10,11)]
        mattress.append(row+[(x,y,z) for y,z in [(.55-inset,.456-inset),(.565-inset,.403),
                         (.545-inset,.335),(-.545+inset,.335),(-.565+inset,.403),(-.55+inset,.456-inset)]])
    loft(linen,mattress)
    rings = []
    for i in range(13):
        a = (i-6)*pi/13
        row = []
        for j in range(36):
            t = j*tau/36
            def bulge(v):
                return v*abs(v)**-.52 if v else 0
            u,v = bulge(cos(t)),bulge(sin(t))
            crease = sin(13*t+2*a)*.012*cos(5*t)*cos(a)**3
            f = cos(a)**.46
            row.append((-.674+(.231*f+crease)*u-.018*v,
                        (.432*f+crease)*v,
                        .552+.072*sin(a)+max(0,sin(a))*(.068*f-.029*u+3*crease)))
        rings.append(row)
    loft(linen,rings)
    tube(flax,rings[6]+rings[6][:1],.004,5)
    juniper = material("Juniper","628054",.94)
    ochre = material("Marigold","c78338",.94)
    colors = [green,juniper,ochre,sage]
    pattern = ["1111111","2031302","0102010","1320131","0213120","3102013","2013102"]
    rows = []
    for i in range(36):
        u = i/35
        row = []
        for j in range(36):
            v = (j-17.5)/12.5
            edge = max(0,abs(v)-1)*2.5
            wave = sin(22*u+3*v)+.58*sin(39*u-1.8*v)
            puff = .024*abs(sin(pi*i/5)*sin(pi*j/5))**.7
            x = -.386+1.303*u+(.02*sin(v*4)+.011*cos(v*9))*(1-u)
            y = .538*min(1,abs(v))+.076*sin(edge*1.65)
            y += edge*(.011*wave+puff*.58)
            z = .514+.009*wave+.009*cos(7*v+u*5)+puff*(1-edge)
            z += .044*exp(-((i-2)/2.3)**2)-.018*min(1,v**6)
            z -= edge**1.5*(.242+.028*sin(11*u+v)+.013*wave)
            row.append((x,y if v>0 else -y,z))
        rows.append(row)
    faces = [(k,k+36,k+37,k+1) for k in range(35*36) if k%36!=35]
    blanket = mesh(green,sum(rows,[]),faces)
    quilt = blanket.data
    for mat in colors[1:]:
        quilt.materials.append(mat)
    for face in quilt.polygons:
        i,j = divmod(face.index,35)
        face.material_index = int(pattern[i//5][j//5])
    for i in [0,5,35]:
        tube(trim,rows[i],.011 if i!=5 else .006)
    for j in [0,-1]:
        tube(trim,[row[j] for row in rows],.01)
    for i in range(10,35,5):
        for j in range(1,35,2):
            tube(linen,[rows[i][j],rows[i][j+1]],.0026,4)
    export("bed")


def nightstand():
    posts = []
    for x in [-.213,.213]:
        for y in [-.185,.185]:
            posts.append(post(x,y,.035,[(0,.86),(.014,.95),(.029,.94),(.053,.77),
                       (.074,1),(.142,1),(.17,.8),(.213,.73),(.259,.95),(.28,1),(.49,1)]))
    fitted_shelf(posts,.144,.034,.34)
    for s in [-1,1]:
        box(oak,(s*.211,0,.383),(.042,.3,.214),.008)
        box(honey,(s*.237,0,.384),(.01,.254,.156),.005)
        for z in [.294,.47]:
            box(bark,(0,s*.181,z),(.356,.055,.036),.005)
            tube(gold,[(s*.213,-.22,z),(s*.213,-.224,z),(s*.213,-.225,z)],
                 [.008,.007,.004],10)
    box(oak,(0,.184,.382),(.356,.034,.14))
    box(bark,(0,-.171,.382),(.353,.061,.137),.008)
    box(honey,(0,-.21,.382),(.319,.017,.106),.006)
    for s in [-1,1]:
        x = .071*s
        tube(bronze,[(x,-.2185,.397),(x,-.223,.397),(x,-.231,.397),(x,-.242,.397)],
             [.023,.025,.014,.009],16)
        tube(gold,[(x,-.242,.397),(x,-.25,.397),(x,-.255,.397)],[.01,.012,.006],12)
        leaf(bronze,(s*.101,-.219,.37),(s*.139,-.219,.404),.011)
    tube(gold,[(.071*cos(i*pi/16),-.245-.018*sin(i*pi/16),.396-.047*sin(i*pi/16))
               for i in range(17)],[.005+.004*sin(i*pi/16)**6 for i in range(17)],9)
    box(oak,(0,0,.5),(.516,.45,.02),.007)
    box(honey,(0,0,.535),(.55,.48,.05),.015)
    for z in [.567,.617]:
        box(leather,(.126,-.061,z),(.177,.237,.014),.006,-.19)
    box(flax,(.126,-.061,.592),(.163,.221,.038),.005,-.19)
    box(leather,(.046,-.046,.592),(.02,.234,.059),.009,-.19)
    def page(u,v,z):
        return (.126+u*cos(.19)+v*sin(.19),-.061-u*sin(.19)+v*cos(.19),z)
    for v in [-.086,-.073,.073,.086]:
        tube(gold,[page(u,v,z) for u,z in [(-.068,.625),(-.084,.623),
             (-.093,.611),(-.093,.574),(-.085,.565)]],.0035)
    for sign in [-1,1]:
        tube(gold,[page(sign*u,sign*v,.624) for u,v in
             [(-.072,-.102),(.071,-.102),(.071,.102)]],.0018,4)
    leaf(gold,page(-.025,-.038,.625),page(.017,.041,.625),.022)
    for s in [-1,1]:
        loft(gold,[[page(u,s*v,z) for u,v in [(.085,.075),(.085,.115),(.045,.115)]]
                   for z in [.624,.627]])
    for i in range(15):
        v = -.094+.013*i
        tube(flax,[page(-.059,v,.625),page(-.059,v+.007,.625)],.0011,4)
    loft(bark,[[page(u,v,z) for v,z in [(-.015,.624),(.015,.624),(.015,.63),(-.015,.63)]]
               for u in [.036,.09]],bevel=.002)
    loft(bark,[[page(u,v,z) for u,v in [(.089,-.015),(.094,-.015),(.094,.015),(.089,.015)]]
               for z in [.563,.627]],bevel=.002)
    turn(gold,*page(.051,0,0)[:2],[(.63,.012),(.634,.014),(.638,.006)])
    x,y = -.12,.018
    turn(bronze,x,.187,[(.56,.048),(.571,.047),(.581,.029),(.602,.023)],16)
    turn(oak,x,.187,[(.602,.023),(.63,.02),(.821,.016),(.859,.018)],14)
    turn(gold,x,.187,[(.859,.02),(.873,.021),(.88,.015)],16)
    tube(bronze,[(x,v,z) for v,z in [(.187,.88),(.187,.902),(.176,.93),(.153,.947),
         (.125,.952),(.077,.952),(.04,.946),(.002,.929),(.002,.91),(.018,.905),(.04,.913)]],
         [.015,.014,.012,.011,.01,.009,.008,.007,.006,.005,.003],10)
    turn(bronze,x,y,[(.61,.067),(.617,.082),(.629,.081),(.641,.065),(.652,.071)],24)
    turn(gold,x,y,[(.652,.071),(.657,.078),(.663,.073)],24)
    glass = material("Amber chimney","ffb74e",.18)
    glass.node_tree.nodes["Principled BSDF"].inputs["Alpha"].default_value = .29
    glass.surface_render_method = "BLENDED"
    turn(glass,x,y,[(.663,.057),(.69,.069),(.72,.07),(.77,.054)],24)
    turn(material("Firelight","ffad38",.18,glow=7),x,y,
         [(.663,.009),(.681,.022),(.701,.027),(.727,.014),(.749,.002)],14)
    for i in range(5):
        a = i*tau/5
        tube(bronze,[(x+r*cos(a),y+r*sin(a),z) for r,z in
                     [(.069,.662),(.079,.69),(.079,.72),(.062,.771)]],.004)
    turn(bronze,x,y,[(.77,.066),(.777,.094),(.788,.078),(.799,.065),
                     (.818,.057),(.833,.046),(.838,.027)],24)
    turn(gold,x,y,[(.776,.094),(.78,.096),(.783,.09)],24)
    turn(gold,x,y,[(.838,.023),(.846,.026),(.854,.02)],16)
    tube(gold,[(x+.031*cos(i*pi/12),y,.885+.031*sin(i*pi/12)) for i in range(25)],.004,8)
    export("nightstand")


def bottle(y,glass,liquid,profile,fill):
    rings = []
    for z,r in profile:
        rings.append([((r+.001*sin(3*t+z*28))*cos(t),y+r*sin(t),1.02+z)
                      for t in (tau*i/16 for i in range(16))])
    vessel = loft(glass,rings)
    data = vessel.data
    data.materials.append(liquid)
    for face in data.polygons:
        if face.center.z < 1.02+fill:
            face.material_index = 1
    z,r = profile[-1]
    h = 1.02+z
    turn(glass,0,y,[(h,r),(h+.004,r+.009),(h+.02,r+.008),(h+.023,r)],16)
    turn(flax,0,y,[(h+.023,r*.72),(h+.052,r*.89),(h+.056,r*.75)])
    turn(gold,0,y,[(h-.011,r+.002),(h-.005,r+.002)],16)
    radius = max(r for z,r in profile)
    z = 1.02+fill*.62
    tube(flax,[(-radius+.012,y,z),(-radius-.003,y,z),(-radius-.006,y,z)],
         [.025,.032,.029],12)
    leaf(vine,(-radius-.006,y-.011,z-.017),(-radius-.006,y+.01,z+.018),.011)


def shelf():
    posts = []
    for x in [-.174,.174]:
        for y in [-.514,.514]:
            posts.append(post(x,y,.035,[(0,.94),(.01,1),(.027,.84),(.051,1),
                (1.546,1),(1.57,.82),(1.583,.92)]))
            turn(honey,x,y,[(1.583,.03),(1.593,.037),(1.612,.034),
                              (1.631,.02),(1.64,.006)],12)
    levels = [.14,.58,1.02,1.56]
    bottoms = [fitted_shelf(posts,z,.044,.386,True) for z in levels]
    for z in levels:
        for y in [-.514,.514]:
            tube(gold,[(-.209,y,z-.025),(-.213,y,z-.025),(-.215,y,z-.025)],
                 [.01,.009,.005],8)
    tube(oak,[(.174,.479*i/10,1.582+.043*cos(i*pi/20)**2)
              for i in range(-10,11)],.024,8)
    top = []
    teal = material("SeaGlass","72b8ac",.14)
    amber = material("SunGlass","efb45d",.17)
    for glass in [teal,amber]:
        glass.node_tree.nodes["Principled BSDF"].inputs["Alpha"].default_value = .58
        glass.surface_render_method = "BLENDED"
    with prop("pine",levels[2],bottoms[3],top):
        bottle(-.378,teal,material("Pine soap","176960",.22),
               [(0,.048),(.01,.062),(.043,.079),(.105,.081),(.15,.062),(.18,.028),(.22,.022)],.105)
    with prop("honey",levels[2],bottoms[3],top):
        bottle(-.21,amber,material("Honey soap","be5420",.2),
               [(0,.049),(.012,.061),(.04,.06),(.215,.054),(.236,.052),(.25,.023),(.33,.018)],.215)
    with prop("bluebell",levels[2],bottoms[3],top):
        bottle(-.034,teal,material("Bluebell","305484",.16),
               [(0,.068),(.015,.083),(.067,.084),(.116,.08),(.137,.049),(.146,.044)],.067)
    with prop("rosehip",levels[2],bottoms[3],top):
        bottle(.113,amber,material("Rosehip","922e24",.21),
               [(0,.037),(.008,.045),(.073,.046),(.151,.031),(.184,.038),(.207,.021),(.24,.019)],.151)
    with prop("fern",levels[2],bottoms[3],top):
        turn(material("Burnished clay","bc5537",.27),0,.317,[(1.02,.079),(1.032,.094),
             (1.048,.09),(1.141,.119),(1.158,.115),(1.164,.131),(1.189,.131),
             (1.195,.12),(1.195,.108),(1.183,.107)],20)
        turn(bark,0,.317,[(1.183,.106),(1.186,.104)],16)
        for i in range(8):
            t = i*2.4
            reach = .147-.011*i
            def frond(u):
                angle = t+.37*sin(5*i)*u
                return Vector((reach*u*cos(angle),.317+reach*u*sin(angle),
                               1.186+(.278+.03*sin(i))*u-(.26-.029*i)*u*u))
            tube(vine,[frond(j/6) for j in range(7)],[.004,.003,.003,.002,.002,.001,.0005],4)
            for j in range(1,7):
                u = j/7
                for side in [-1,1]:
                    span = (.016+.025*sin(pi*u))*(1-.45*u)*side
                    leaf(bud if (i+j)%3 else vine,frond(u),
                         frond(u+.14)+Vector((-sin(t)*span,cos(t)*span,.009*sin(2*i+j))),
                         .008+.005*sin(pi*u))
    middle = []
    for i,mat in enumerate([green,flax]):
        z = .58+i*.052
        with prop("fold "+str(i),levels[1]+i*.052,bottoms[2],middle):
            box(mat,(-.004,-.242,z+.026),(.306,.41,.052),.025)
            tube(linen,[(-.157,-.418+j*.035,z+.026) for j in range(11)],.002,4)
    for i,y in enumerate([-.343,-.135]):
        z = .777
        with prop("roll "+str(i),.684,bottoms[2],middle):
            rings = []
            for x,r in [(-.161,.079),(-.153,.09),(-.129,.093),(-.062,.091),
                        (.008,.093),(.109,.092),(.14,.089),(.146,.078)]:
                row = []
                for j in range(20):
                    a = tau*j/20
                    radius = r+.002*sin(5*a+11*x+i)*cos(a)**2
                    row.append((x+.003*sin(3*a+i),y+radius*cos(a),z+radius*sin(a)))
                rings.append(row)
            roll = loft(linen,rings)
            roll.data.materials.append(green)
            for f in roll.data.polygons:
                if -.06<f.center.x<0:
                    f.material_index = 1
            tube(flax,[(-.164,y+.00245*j*cos(j*.48+i),z+.00245*j*sin(j*.48+i))
                       for j in range(32)],.005,5)
    with prop("brush",levels[1],bottoms[2],middle):
        for i in range(11):
            for j in range(4):
                if i in (0,10) and j in (0,3):
                    continue
                x,y = -.09+j*.032,.074+i*.03
                dx,dy = .005*cos(7*i+j),.004*sin(i+5*j)
                tube(flax if (i+j)%3 else trim,[(x+dx,y+dy,.58),(x+dx,y+dy,.589),
                     (x-dx*.4,y,.605+.009*sin(i+j)),(x,y,.646)],
                     [.012+.002*sin(i*3+j),.012,.011,.008],5)
        rings = []
        for i in range(13):
            t = (i-6)/6
            w = .077*(1+.11*cos(8*t)-.78*t**10)
            rings.append([(-.042+w*u,.224+.184*t,.646+v*(.049+.008*cos(6*t)))
                         for u,v in [(-.82,0),(.82,0),(1,.24),(.97,.72),(.72,1),
                                     (-.72,1),(-.97,.72),(-1,.24)]])
        loft(honey,rings)
        tube(oak,[(-.042,y,z) for y,z in [(.092,.69),(.112,.732),(.153,.755),(.212,.763),
             (.282,.751),(.322,.724),(.346,.69)]],[.023,.022,.018,.02,.018,.02,.024],10)
    with prop("watering can",levels[0],bottoms[1],[],.05):
        copper = material("Copper","d78049",.34,.72)
        turn(copper,0,-.065,[(.14,.122),(.146,.139),(.157,.141),(.164,.133),
             (.194,.143),(.244,.146),(.289,.137),(.308,.122),(.32,.095),
             (.331,.092),(.334,.099),(.344,.099),(.346,.088),(.337,.086)],24)
        turn(bark,0,-.065,[(.337,.085),(.338,.085)],20)
        for z,r in [(.153,.141),(.302,.128),(.341,.1)]:
            turn(gold,0,-.065,[(z-.004,r),(z,r+.003),(z+.004,r)],24)
        tube(copper,[(0,y,z) for y,z in [(.048,.205),(.124,.226),(.19,.274),(.268,.352),
             (.295,.37),(.322,.388)]],[.049,.039,.025,.017,.024,.052],14)
        tube(gold,[(0,.322,.388),(0,.33,.394)],.053,16)
        tube(bronze,[(0,y,z) for y,z in [(-.19,.219),(-.278,.206),(-.34,.228),
             (-.371,.282),(-.358,.355),(-.314,.405),(-.239,.437),(-.146,.446),
             (-.064,.425),(.015,.34)]],.016,8,curved=True)
        tube(gold,[(-.144,-.065,.233),(-.149,-.065,.233)],.036,16)
        leaf(bronze,(-.15,-.08,.212),(-.15,-.05,.254),.013)
    export("supply_shelf")


def mop():
    turn(material("Ash","dfae72"),0,0,[(.164,.021),(.177,.023),(.193,.018),
         (.222,.015),(.91,.015),(.978,.018),(1.021,.02)],16)
    turn(leather,0,0,[(1.042,.022),(1.057,.024),(1.092,.022),(1.26,.022),
                       (1.296,.024),(1.311,.022)],16)
    tube(bark,[(.022*cos(i*pi/8),.022*sin(i*pi/8),1.061+i*.0018) for i in range(129)],.0014,5)
    for i in range(22):
        z = 1.06+.011*i
        tube(flax,[(-.001,-.022,z),(.007,-.021,z+.005)],.0014,4)
    turn(gold,0,0,[(1.021,.021),(1.025,.024),(1.037,.024),(1.042,.022)],16)
    turn(gold,0,0,[(1.311,.023),(1.316,.026),(1.332,.024),(1.346,.017),(1.35,.007)],16)
    clamp = turn(bronze,0,0,[(.078,.061),(.081,.065),(.088,.065),(.091,.061),
                  (.099,.058),(.108,.043),(.111,.042),(.114,.043),(.119,.041),
                  (.122,.034),(.14,.027),(.151,.026),(.154,.029),(.16,.029),
                  (.163,.024),(.164,.021)],24)
    clamp.data.materials.append(gold)
    for face in clamp.data.polygons:
        z = face.center.z
        face.material_index = int(z<.091 or .11<z<.122 or z>.151)
    for i in range(10):
        a = i*tau/10
        tube(gold,[(r*cos(a),r*sin(a),.098) for r in [.057,.062,.064]],[.005,.005,.003])
    cotton = material("Oat cotton","ead2ac",.97)
    for layer,count in enumerate([10,16,22]):
        for i in range(count):
            a = tau*(i+.33*layer)/count
            reach = .133+.019*layer+.023*cos(13*a)+.014*sin(7*a)
            points,radii = [],[]
            for j in range(16):
                u = j/15
                start = .016+.017*layer
                d = start+(reach-start)*u
                t = a+.22*(1-u)+.094*sin(7*u+i*.52)*u+.055*sin(i+12*u)
                z = .012+.069*(1-u)**(4.5-1.42*layer)+.012*layer*sin(pi*u)
                z += .009*sin(10*u+3*a)*sin(pi*u)+.007*u**5*(1+sin(i*4))
                points.append((d*cos(t),d*.84*sin(t),z))
                radii.append(.007+.005*sin(pi*u)**.45+.004*u-.006*u**15)
            strand = tube([linen,cotton,linen,flax,cotton][i%5],points,radii,6,twist=.39)
            for vertex in strand.data.vertices:
                vertex.co.z = max(0,vertex.co.z)
    export("mop_held")


for name, build in [("nightstand",nightstand),("supply_shelf",shelf),("bed",bed),("mop_held",mop)]:
    if "--only" not in sys.argv or name in sys.argv:
        build()
