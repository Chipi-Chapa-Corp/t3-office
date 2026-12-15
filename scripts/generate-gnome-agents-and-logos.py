import re
import runpy
from math import cos, sin, tau
from pathlib import Path
from tempfile import TemporaryDirectory
from types import SimpleNamespace

import bmesh
import bpy
from mathutils import Vector

scripts = Path(__file__).resolve().parent
web = scripts.parent / "packages/web"
model = SimpleNamespace(**runpy.run_path(str(scripts / "generate-blender-characters.py")))
logos = (web / "src/components/ProviderLogos.tsx").read_text()
paths = dict(re.findall(r'^  (\w+): "([Mm][^"]+)",', logos, re.MULTILINE))

styles = {
    "codex": ("#286061", "#F4F6F8", "#ECD7AD", .52, .03, .90, 1),
    "claude": ("#A8412A", "#D97757", "#FFE6BB", .54, .03, .90, 1),
    "gemini": ("#474782", "#6FA8FF", "#D7D4E5", .47, .04, .88, 1),
    "generic": ("#467139", "#51DCAD", "#E0AA74", .395, .048, .91, 1.248),
}


class Part:
    def __init__(self):
        self.mesh = bmesh.new()
        self.materials = []

    def index(self, material):
        if material not in self.materials:
            self.materials.append(material)
        return self.materials.index(material)

    def oval(self, material, center, size, segments=10, rings=5):
        model.bm_add_ellipsoid(self.mesh, center, size, segments, rings, self.index(material))

    def pipe(self, material, points, radii, segments=8):
        model.bm_add_tube(self.mesh, points, radii, segments, mat_index=self.index(material))

    def lathe(self, material, profile, segments=20):
        angles = [tau * i / segments for i in range(segments)]
        rings = [[(r * cos(a), r * sin(a), z) for a in angles] for r, z in profile]
        model.bm_add_loft(self.mesh, rings, mat_index=self.index(material))

    def finish(self, name, parent=None):
        return model.finalize_mesh(name, self.mesh, self.materials, parent=parent)


def inlay(brand, pivot, color):
    with TemporaryDirectory() as directory:
        svg = Path(directory) / "inlay.svg"
        svg.write_text(
            '<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24">'
            f'<path d="{paths[brand]}"/></svg>'
        )
        bpy.ops.import_curve.svg(filepath=str(svg))
    curve, = bpy.data.collections[svg.name].objects
    curve.data.resolution_u = 4
    curve.data.fill_mode = "BOTH"
    bpy.context.view_layer.update()
    center = sum((Vector(v) for v in curve.bound_box), Vector()) / 8
    scale = .568 / max(curve.dimensions)
    curve.data.extrude = .009 / scale
    bpy.context.view_layer.update()
    mesh = bpy.data.meshes.new_from_object(curve.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    bpy.data.objects.remove(curve, do_unlink=True)
    mesh.materials.clear()
    for vertex in mesh.vertices:
        vertex.co = (vertex.co - center) * scale
    if brand in ("gemini", "generic"):
        jewel = model.make_vertex_color_material("Enamel", emission_strength=0)
        shader = jewel.node_tree.nodes.get("Principled BSDF")
        shader.inputs["Emission Color"].default_value = model.hex_to_rgba(color)
        shader.inputs["Emission Strength"].default_value = .18
        mesh.materials.append(jewel)
        start = model.hex_to_rgba(color)
        end = model.hex_to_rgba("#8B5CF6" if brand == "gemini" else "#FFC060")
        attr = mesh.color_attributes.new(name="Color", type="FLOAT_COLOR", domain="POINT")
        for vertex in mesh.vertices:
            t = .5 + (vertex.co.x - vertex.co.y) / .568
            attr.data[vertex.index].color = model.lerp_rgba(start, end, t)
    else:
        mesh.materials.append(model.make_material("Pearlescent enamel", color, .3, .08, color, .32))
    mark = bpy.data.objects.new(brand.title() + "Inlay", mesh)
    bpy.context.collection.objects.link(mark)
    mark.parent = pivot
    mark.location.z = 1.447 - pivot.location.z


def build(brand):
    wool, enamel, hair, reach, depth, shoulder, axis = styles[brand]
    material = model.make_material
    cap = material("Felt", wool, .94)
    beard = material("Flax", hair, .87)
    skin = material("Maple", "#EFA570", .62)
    nose = material("Rosewood", "#EA835C", .54)
    eye = material("Jet", "#271A21", .18)
    oak = material("Oak", "#844328", .55)
    leather = material("Hide", "#492B26", .68)
    brass = material("Honey brass", "#F9B753", .32, .56, "#FFAD41", .16)
    slate = material("Slate", "#192835", .72)

    body = Part()
    body.lathe(cap, [(.18, .365), (.275, .415), (.29, .55), (.25, .79), (.18, .88)])
    body.lathe(leather, [(.286, .523), (.30, .54), (.286, .607), (.27, .61)])
    body.oval(brass, (0, -.289, .56), (.065, .018, .046))
    body.oval(oak, (0, -.302, .56), (.042, .014, .026))
    head = model.make_empty("HeadPivot", (0, 0, 1))
    face = Part()
    face.oval(skin, (0, -.018, -.003), (.298, .257, .242), 18, 10)
    face.oval(beard, (0, -.094, -.156), (.298, .223, .215), 14, 7)
    face.pipe(beard, [(0, -.245, -.14), (0, -.28, -.268), (.028, -.25, -.38), (.055, -.21, -.416)],
              [.126, .099, .056, .008], 10)
    for side in (-1, 1):
        x = side * .14
        body.pipe(leather, [(x, -.054, .49), (x, -.241, .465), (x, -.29, .31)], [.12, .114, .091])
        body.oval(oak, (x, -.33, .239), (.117, .158, .098))
        body.oval(leather, (x, -.335, .19), (.119, .163, .045))
        body.oval(brass, (x, -.287, .32), (.099, .094, .023))

        face.pipe(skin, [(side * .243, -.015, -.015), (side * .317, -.03, 0), (side * .37, 0, .068)],
                  [.075, .059, .007])
        face.oval(nose, (side * .185, -.217, -.046), (.062, .026, .04))
        face.oval(eye, (side * .11, -.258, .011), (.032, .024, .044))
        face.oval(beard, (side * .104, -.28, .026), (.009, .006, .01), 6, 4)
        face.pipe(beard, [(side * .06, -.263, .075), (side * .115, -.254, .088), (side * .17, -.22, .074)],
                  [.012, .024, .009])
        face.pipe(beard, [(0, -.297, -.092), (side * .092, -.335, -.116),
                          (side * .172, -.306, -.149), (side * .238, -.245, -.12)],
                  [.037, .063, .047, .006], 10)
        face.pipe(beard, [(x, -.19, -.126), (x, -.238, -.222), (x * .83, -.213, -.335)],
                  [.105, .083, .009])

        name = "Left" if side < 0 else "Right"
        pivot = model.make_empty(name + "ArmPivot", (side * reach, -depth, shoulder))
        arm = Part()
        dx = side * (.355 - reach)
        arm.pipe(cap, [(dx - side * .139, .016, -.048), (dx, 0, -.066),
                       (dx, -.049, -.161), (dx - side * .03, -.117, -.233)],
                 [.091, .114, .10, .079], 10)
        arm.oval(brass, (dx - side * .031, -.119, -.235), (.089, .087, .054))
        arm.oval(skin, (dx - side * .052, -.149, -.292), (.087, .097, .082))
        arm.oval(nose, (dx - side * .119, -.191, -.272), (.042, .045, .05), 8, 4)
        arm.finish(name + "Sleeve", pivot)
    face.oval(nose, (0, -.328, -.043), (.107, .092, .081), 14, 7)
    face.lathe(cap, [(.31, .092), (.336, .132), (.302, .202), (.236, .269), (.139, .331), (.066, .38)])
    face.pipe(cap, [(.04, .04, .231), (.218, .075, .222), (.334, .084, .183),
                    (.402, .062, .108), (.42, .026, .035)], [.13, .107, .079, .044, .014], 12)
    face.oval(brass, (.42, .026, .035), (.042, .042, .048))
    for i in range(24):
        a = tau * (i + .5) / 24
        face.pipe(beard, [(.324 * sin(a), -.324 * cos(a), .155),
                          (.314 * sin(a + .055), -.314 * cos(a + .055), .18)], .005, 5)
    face.lathe(oak, [(.306, .092), (.331, .103), (.333, .137), (.324, .148)])
    face.lathe(brass, [(.333, .106), (.336, .113), (.333, .12)])
    face.oval(brass, (0, -.335, .13), (.045, .021, .04))
    face.oval(cap, (0, -.35, .13), (.029, .012, .026))
    face.finish("WhiskersAndCap", head)
    body.finish("ApronAndClogs")

    pivot = model.make_empty("EmblemPivot", (0, 0, axis))
    crown = Part()
    crown.lathe(oak, [(.131, 1.346), (.326, 1.374), (.358, 1.398), (.346, 1.425)], 36)
    crown.lathe(brass, [(.352, 1.396), (.361, 1.413), (.349, 1.437), (.33, 1.442), (.321, 1.432)], 36)
    crown.lathe(slate, [(.326, 1.431), (.323, 1.439)], 36)
    crown.finish("Crown", pivot).location.z = -axis
    inlay(brand, pivot, enamel)


for brand in styles:
    model.clear_scene()
    build(brand)
    bpy.ops.export_scene.gltf(
        filepath=str(web / f"public/models/agent-{brand}.glb"),
        export_format="GLB",
        export_yup=True,
        export_tangents=False,
        export_texcoords=False,
    )
