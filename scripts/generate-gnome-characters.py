from math import cos, pi, sin, tau
from pathlib import Path

import bpy
from mathutils import Vector


MODELS = Path(__file__).resolve().parents[1] / "packages/web/public/models"


def material(name, color, roughness=0.72, metallic=0):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    shader = mat.node_tree.nodes["Principled BSDF"]
    rgb = [int(color[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    shader.inputs["Base Color"].default_value = (*[((v + 0.055) / 1.055) ** 2.4 for v in rgb], 1)
    shader.inputs["Roughness"].default_value = roughness
    shader.inputs["Metallic"].default_value = metallic
    return mat


class Part:
    def __init__(self, name, origin, parent=None, *, mesh=False):
        self.origin = Vector(origin)
        self.obj = bpy.data.objects.new(name, bpy.data.meshes.new(name) if mesh else None)
        bpy.context.collection.objects.link(self.obj)
        if parent:
            self.obj.parent = parent.obj
        self.obj.location = (self.origin - parent.origin if parent else self.origin) / 1000
        self.vertices = []
        self.faces = []
        self.colors = []

    def loft(self, mat, profile, n=12):
        first = len(self.vertices)
        for row, (x, y, z, width, depth, *tilt) in enumerate(profile):
            angle = tilt[0] if tilt else 0
            start = len(self.vertices)
            for i in range(n):
                a = tau * i / n
                u = width * cos(a)
                point = Vector((x + u * cos(angle), y + depth * sin(a), z - u * sin(angle)))
                self.vertices.append((point - self.origin) / 1000)
                if row:
                    j, k = start + i, start + (i + 1) % n
                    self.faces.append((j - n, k - n, k, j))
        self.faces.extend((tuple(reversed(range(first, first + n))), tuple(range(start, start + n))))
        self.colors.extend([mat] * ((len(profile) - 1) * n + 2))

    def oval(self, mat, center, radii, tilt=0, n=10, rings=6):
        x, y, z = center
        w, d, h = radii
        profile = []
        for i in range(1, rings):
            a = pi * i / rings
            v = -h * cos(a)
            profile.append((x + v * sin(tilt), y, z + v * cos(tilt), w * sin(a), d * sin(a), tilt))
        self.loft(mat, profile, n)

    def finish(self, name=None):
        mesh = bpy.data.meshes.new(name) if name else self.obj.data
        mesh.from_pydata(self.vertices, [], self.faces)
        indices = dict.fromkeys(self.colors)
        for i, mat in enumerate(indices):
            mesh.materials.append(mat)
            indices[mat] = i
        for poly, mat in zip(mesh.polygons, self.colors, strict=True):
            poly.material_index = indices[mat]
            poly.use_smooth = True
        mesh.update()
        if name:
            obj = bpy.data.objects.new(name, mesh)
            bpy.context.collection.objects.link(obj)
            obj.parent = self.obj


def build(keeper):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    wool = material("HoodieMat", "467869" if keeper else "B34D34")
    felt = material("Felt", "284842" if keeper else "802F26")
    skin = material("SkinMat", "DB9261" if keeper else "F3B585", 0.58)
    blush = material("Rose", "C77151" if keeper else "EC8969", 0.6)
    hair = material("HairMat", "DBD1B5" if keeper else "A94F27")
    shade = material("Undercoat", "938775" if keeper else "71361F")
    leather = material("Walnut", "533125", 0.52)
    oak = material("Saddle", "97542E", 0.55)
    brass = material("Brass", "F7BB59", 0.45, 0.85)
    linen = material("Oat", "F6DAA4")
    pants = material("Twill", "34413D")
    dark = material("Espresso", "271820", 0.46)
    mouth = material("MouthMat", "642633", 0.62)
    body = Part("BodyPivot", (0, 0, 0))
    body.loft(wool, [(0, 0, z, w, d) for z, w, d in (
        (383, 187, 147), (393, 213, 171), (423, 214, 173), (540, 193, 159),
        (613, 215, 184), (720, 205, 162), (789, 178, 126), (819, 106, 96))], 20)
    body.loft(leather, [(0, 0, z, w, d) for z, w, d in (
        (484, 204, 169), (489, 211, 176), (547, 206, 173), (553, 199, 168))], 20)
    body.oval(brass, (0, -175, 518), (62, 16, 43), n=12)
    body.oval(leather, (0, -189, 518), (39, 7, 24))
    body.oval(brass, (19, -197, 518), (23, 5, 6), n=8, rings=4)
    body.oval(oak, (171, -103, 484), (68, 51, 74), 0.18)
    body.oval(leather, (173, -113, 512), (70, 50, 39))
    body.oval(brass, (173, -162, 507), (13, 6, 13), n=8, rings=4)
    if keeper:
        body.loft(oak, [(0, -125, 349, 156, 61), (0, -128, 370, 168, 67),
                        (0, -130, 467, 151, 59), (0, -132, 500, 140, 51)], 16)
        body.loft(oak, [(0, -135, 543, 127, 46), (0, -147, 628, 118, 49),
                        (0, -135, 709, 109, 46)], 16)
        body.oval(leather, (0, -184, 421), (92, 23, 49))
        body.oval(brass, (-94, -170, 676), (35, 10, 39))
        body.oval(felt, (-94, -179, 676), (15, 5, 25), 0.55, 8, 4)
    body.oval(linen, (0, 0, 808), (203, 174, 76), n=16)
    head = Part("HeadPivot", (0, 0, 818), body)
    head.oval(shade, (0, 34, 1002), (266, 228, 230), n=18, rings=9)
    head.oval(skin, (0, -37, 1024), (256, 219, 224), n=24, rings=12)
    head.loft(hair, [(0, -160, 703, 17, 16), (0, -149, 732, 78, 64),
                     (0, -99, 825, 190, 160), (0, -64, 915, 243, 203),
                     (0, -39, 991, 239, 177)], 18)
    head.oval(hair, (0, -204, 828), (101, 76, 126), n=12, rings=8)
    for s, side in ((-1, "Left"), (1, "Right")):
        head.oval(skin, (s*248, -15, 999), (62, 50, 97), s*0.68)
        head.oval(blush, (s*264, -53, 1008), (34, 16, 60), s*0.68, 8)
        head.oval(hair, (s*212, -97, 988), (47, 53, 107), s*0.19)
        head.oval(hair, (s*137, -152, 868), (77, 79, 125), s*0.42)
        head.oval(blush, (s*148, -197, 982), (60, 22, 33), s*0.3)
        head.oval(dark, (s*98, -239, 1040), (26, 19, 39), n=12, rings=8)
        head.oval(linen, (s*98-6, -256, 1053), (8, 5, 10), n=8, rings=4)
        head.oval(shade, (s*103, -222, 1103), (55, 20, 17), s*0.18)
        head.oval(hair, (s*74, -257, 921), (90, 54, 46), s*0.35, 12)
        if keeper:
            body.oval(oak, (s*118, -125, 725), (29, 28, 99), s*0.24)
        arm = Part(side+"ArmPivot", (s*207, 0, 736), body)
        arm.loft(wool, [(s*x, 0, z, r, r) for x, z, r in (
            (259, 540, 62), (258, 571, 76), (244, 640, 84),
            (218, 718, 89), (205, 766, 69), (198, 792, 32))])
        arm.finish(side+"Sleeve")
        elbow = Part(side+"ElbowPivot", (s*259, 0, 558), arm)
        elbow.loft(wool, [(s*265, -31, 419, 58, 60), (s*266, -18, 477, 75, 75),
                          (s*259, 0, 552, 68, 70), (s*258, 0, 589, 40, 43)])
        elbow.loft(linen, [(s*265, -33, 402, 57, 57), (s*265, -32, 411, 70, 70),
                           (s*265, -24, 450, 74, 74), (s*265, -22, 458, 65, 65)])
        glove = oak if keeper else skin
        elbow.oval(glove, (s*266, -44, 368), (64, 72, 81), n=12, rings=8)
        elbow.oval(glove, (s*236, -96, 379), (36, 38, 51), -s*0.3)
        Part(side+"HandAttach", (s*253, -101, 355), elbow)
        elbow.finish(side+"Forearm")
        x = s*101
        leg = Part(side+"LegPivot", (x, 0, 442), body)
        leg.oval(pants, (x, 0, 348), (98, 105, 163), n=12, rings=8)
        leg.finish(side+"Breeches")
        knee = Part(side+"KneePivot", (x, -5, 242), leg)
        knee.loft(leather, [(x, -4, 66, 83, 90), (x, 0, 137, 76, 82),
                            (x, 0, 210, 88, 94), (x, 0, 246, 78, 84)])
        knee.loft(oak, [(x, 0, 187, 85, 91), (x, 0, 195, 96, 102),
                        (x, 0, 237, 96, 103), (x, 0, 245, 85, 94)])
        knee.loft(dark, [(x, -53, 0, 87, 136), (x, -53, 9, 97, 147),
                         (x, -53, 33, 97, 147), (x, -53, 41, 90, 138)], 16)
        knee.loft(leather, [(x, -53, 32, 94, 143), (x, -54, 70, 96, 143),
                            (x, -51, 101, 89, 134), (x, -24, 133, 71, 103),
                            (x, 0, 148, 48, 62)], 16)
        knee.oval(brass, (x+s*53, -83, 218), (17, 12, 17), n=8, rings=4)
        knee.finish(side+"Boot")
    head.oval(blush, (0, -266, 986), (82, 74, 65), n=16, rings=9)
    head.oval(shade, (0, -276, 876), (38, 9, 9), n=10, rings=4)
    voice = Part("Mouth", (0, -284, 874), head, mesh=True)
    voice.oval(mouth, (0, -284, 874), (34, 12, 24))
    voice.finish()
    head.loft(felt if keeper else wool, [
        (0, 2, 1143, 258, 240), (0, 5, 1196, 275, 253),
        (0, 17, 1259, 262, 244), (12, 35, 1328, 219, 197, 0.13),
        (43, 61, 1383, 170, 154, 0.32), (97, 85, 1423, 119, 108, 0.65),
        (165, 94, 1446, 84, 79, 1.15), (234, 93, 1442, 58, 56, 1.82),
        (278, 85, 1411, 39, 39, 2.38), (299, 74, 1358, 16, 17, 2.95),
        (299, 72, 1341, 5, 5, 3.08)], 20)
    head.loft(wool if keeper else felt, [(0, 0, z, w, d) for z, w, d in (
        (1138, 262, 248), (1146, 289, 269), (1166, 299, 276),
        (1210, 294, 273), (1223, 282, 265), (1226, 268, 248))], 24)
    if keeper:
        head.loft(leather, [(0, -183, 1132, 197, 145), (0, -179, 1140, 234, 171),
                            (0, -171, 1157, 235, 174), (0, -145, 1173, 213, 133)], 24)
    head.oval(brass, (-192, -205, 1188), (34, 29, 33))
    head.oval(linen, (-209, -193, 1236), (19, 20, 61), -0.5)
    head.oval(wool, (-177, -222, 1222), (16, 16, 40), 0.38, 8)
    head.finish("Gnome")
    body.finish("Workwear")
    bpy.ops.export_scene.gltf(
        filepath=str(MODELS / ("janitor.glb" if keeper else "player.glb")),
        export_format="GLB", export_yup=True, export_apply=True,
        export_normals=True, export_materials="EXPORT",
    )


for is_keeper in (False, True):
    build(is_keeper)
