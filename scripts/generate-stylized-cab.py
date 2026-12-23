import importlib.util
import math
import os
import sys

import bmesh
import bpy
from mathutils import Matrix, Vector

SCRIPTS_DIR = os.path.dirname(os.path.abspath(__file__))
MODELS_DIR = os.path.join(SCRIPTS_DIR, "..", "packages", "web", "public", "models")

spec = importlib.util.spec_from_file_location("stylized_robots", os.path.join(SCRIPTS_DIR, "generate-stylized-robots.py"))
kit = importlib.util.module_from_spec(spec)
spec.loader.exec_module(kit)

WHEEL_RADIUS = 0.36
SEAT_X = 0.42
SEAT_ROWS_Y = (-0.22, 0.86)


def build_cab():
    """Open-top four-seat robot cab. Forward is -Y; seats mirror CAB_SEATS in departureRide.ts."""
    paint, trim, slate, cushion, metal, glow = range(6)
    materials = [
        kit.make_material("CarPaintMat", "#FFC53D", roughness=0.42, coat_weight=0.25),
        kit.make_material("CabCreamMat", "#F7F1E3", roughness=0.5),
        kit.make_material("CabSlateMat", "#2F3A4B", roughness=0.55),
        kit.make_material("CabCushionMat", "#E8743B", roughness=0.72),
        kit.make_material("CabMetalMat", "#C9D2DE", roughness=0.34, metallic=0.25),
        kit.make_material("CabAntennaGlowMat", "#34EED4", roughness=0.3, emission_hex="#34EED4", emission_strength=1.1),
    ]
    ink = kit.make_ink_outline_material()

    bm = bmesh.new()

    def box(center, size, mat, bevel=0.05, segments=2, rot=None):
        kit.bm_add_beveled_box(bm, center, size, bevel_width=bevel, segments=segments, mat_index=mat, rot=rot)

    box((0.0, 0.0, 0.37), (1.44, 3.46, 0.22), slate, 0.04, 1)
    box((0.0, -1.28, 0.72), (1.40, 1.14, 0.52), paint, 0.12)
    box((0.0, -1.27, 0.975), (0.52, 0.98, 0.05), trim, 0.02, 1)
    box((0.0, 1.62, 0.70), (1.40, 0.50, 0.50), paint, 0.11)
    box((0.0, 1.66, 0.955), (0.52, 0.34, 0.05), trim, 0.02, 1)
    box((0.0, 0.42, 0.48), (1.50, 2.20, 0.08), slate, 0.02, 1)

    for sx in (-1.0, 1.0):
        box((sx * 0.90, 0.0, 0.64), (0.18, 1.46, 0.50), paint, 0.07)
        box((sx * 0.90, 0.02, 0.905), (0.21, 1.34, 0.06), trim, 0.025, 1)
        box((sx * 1.005, 0.06, 0.70), (0.03, 0.20, 0.05), metal, 0.012, 1)
        box((sx * 0.80, 0.0, 0.36), (0.34, 1.52, 0.10), slate, 0.03, 1)
        for sy in (-1.22, 1.22):
            box((sx * 0.86, sy, 0.86), (0.36, 1.04, 0.16), paint, 0.07)
            box((sx * 0.86, sy - 0.49, 0.72), (0.34, 0.12, 0.26), paint, 0.05, 1)
            box((sx * 0.86, sy + 0.49, 0.72), (0.34, 0.12, 0.26), paint, 0.05, 1)

    recline = Matrix.Rotation(math.radians(-8.0), 3, "X")
    for row_y, seat_width in zip(SEAT_ROWS_Y, (0.70, 0.50)):
        for sx in (-1.0, 1.0):
            box((sx * SEAT_X, row_y, 0.58), (seat_width, 0.56, 0.18), cushion, 0.05, 1)
            box((sx * SEAT_X, row_y + 0.33, 0.86), (seat_width, 0.16, 0.62), cushion, 0.05, 1, rot=recline)
            box((sx * SEAT_X, row_y + 0.40, 0.88), (seat_width - 0.10, 0.08, 0.50), trim, 0.03, 1, rot=recline)

    box((0.0, -0.76, 0.96), (1.62, 0.20, 0.20), slate, 0.06)
    kit.bm_add_cylinder(bm, (SEAT_X, -0.585, 0.98), radius=0.17, depth=0.05, segments=14, axis="Y", mat_index=trim, bevel=0.012)
    kit.bm_add_cylinder(bm, (SEAT_X, -0.555, 0.98), radius=0.075, depth=0.04, segments=12, axis="Y", mat_index=slate, bevel=0.01)

    lean = Matrix.Rotation(math.radians(-16.0), 3, "X")
    for sx in (-1.0, 1.0):
        box((sx * 0.76, -0.76, 1.26), (0.09, 0.09, 0.56), slate, 0.025, 1, rot=lean)
    box((0.0, -0.685, 1.53), (1.61, 0.10, 0.09), slate, 0.03, 1, rot=lean)

    box((0.0, -1.89, 0.46), (1.72, 0.18, 0.20), metal, 0.06)
    box((0.0, 1.90, 0.46), (1.72, 0.18, 0.20), metal, 0.06)
    box((0.0, -1.845, 0.72), (0.56, 0.06, 0.20), slate, 0.03, 1)
    for gx in (-0.15, 0.0, 0.15):
        box((gx, -1.875, 0.72), (0.05, 0.04, 0.15), metal, 0.012, 1)
    for sx in (-1.0, 1.0):
        kit.bm_add_cylinder(bm, (sx * 0.49, -1.845, 0.74), radius=0.17, depth=0.10, segments=16, axis="Y", mat_index=slate, bevel=0.02)

    kit.bm_add_cylinder(bm, (-0.60, 1.62, 1.28), radius=0.018, depth=0.74, segments=8, axis="Z", mat_index=slate)
    kit.bm_add_sphere(bm, (-0.60, 1.62, 1.70), 0.085, u_segs=10, v_segs=6, mat_index=glow)

    kit.finalize_mesh("CabBody", bm, materials, smooth=False, outline_mat=ink, outline_thickness=0.026)

    lamps = bmesh.new()
    for sx in (-1.0, 1.0):
        kit.bm_add_cylinder(lamps, (sx * 0.49, -1.905, 0.74), radius=0.125, depth=0.05, segments=16, axis="Y", mat_index=0, bevel=0.012)
        kit.bm_add_beveled_box(lamps, (sx * 0.55, 1.885, 0.76), (0.24, 0.06, 0.15), bevel_width=0.02, segments=1, mat_index=1)
    kit.finalize_mesh(
        "CabLamps",
        lamps,
        [
            kit.make_material("HeadlightMat", "#FFF1C9", roughness=0.25, emission_hex="#FFE5A3", emission_strength=1.6),
            kit.make_material("TaillightMat", "#E8453C", roughness=0.3, emission_hex="#E62E2E", emission_strength=1.2),
        ],
    )

    glass = bmesh.new()
    kit.bm_add_beveled_box(glass, (0.0, -0.765, 1.25), (1.44, 0.02, 0.48), bevel_width=0.0, segments=0, rot=lean)
    glass_mat = kit.make_material("CabinGlassMat", "#BFE6FF", roughness=0.12)
    glass_mat.node_tree.nodes["Principled BSDF"].inputs["Alpha"].default_value = 0.28
    glass_mat.surface_render_method = "BLENDED"
    kit.finalize_mesh("CabGlass", glass, [glass_mat])

    tire_mat = kit.make_material("TireRubberMat", "#222834", roughness=0.85)
    rim_mat = kit.make_material("CabRimMat", "#F7F1E3", roughness=0.45)
    hub_mat = kit.make_material("CabHubMat", "#E8743B", roughness=0.5)
    for side_name, side in (("L", 1.0), ("R", -1.0)):
        wbm = bmesh.new()
        kit.bm_add_cylinder(wbm, (0.0, 0.0, 0.0), radius=WHEEL_RADIUS, depth=0.27, segments=18, axis="X", mat_index=0, bevel=0.045)
        kit.bm_add_cylinder(wbm, (side * 0.115, 0.0, 0.0), radius=0.215, depth=0.07, segments=18, axis="X", mat_index=1)
        kit.bm_add_cylinder(wbm, (side * 0.145, 0.0, 0.0), radius=0.075, depth=0.05, segments=12, axis="X", mat_index=2)
        for k in range(5):
            a = k / 5.0 * math.tau
            kit.bm_add_beveled_box(
                wbm,
                (side * 0.148, math.sin(a) * 0.145, math.cos(a) * 0.145),
                (0.02, 0.055, 0.055),
                bevel_width=0.0,
                segments=0,
                mat_index=0,
                rot=Matrix.Rotation(-a, 3, "X"),
            )
        front = kit.make_empty(f"Wheel_F{side_name}", (side * 0.84, -1.22, WHEEL_RADIUS))
        rear = kit.make_empty(f"Wheel_R{side_name}", (side * 0.84, 1.22, WHEEL_RADIUS))
        for part in kit.finalize_mesh(
            f"CabWheel{side_name}", wbm, [tire_mat, rim_mat, hub_mat], parent=front, outline_mat=ink, outline_thickness=0.022
        ):
            twin = bpy.data.objects.new(f"{part.name}_Rear", part.data)
            bpy.context.collection.objects.link(twin)
            twin.parent = rear
            twin.matrix_parent_inverse = Matrix.Identity(4)


def export_cab():
    kit.clear_scene()
    build_cab()
    bpy.ops.object.select_all(action="SELECT")
    out_path = os.path.join(MODELS_DIR, "exterior", "robot_cab.glb")
    bpy.ops.export_scene.gltf(
        filepath=out_path,
        export_format="GLB",
        use_selection=True,
        export_yup=True,
        export_apply=True,
        export_normals=True,
        export_texcoords=False,
        export_materials="EXPORT",
    )
    return out_path


def render_reimported(glb_path, preview_dir):
    kit.clear_scene()
    bpy.ops.import_scene.gltf(filepath=glb_path)
    for obj in bpy.data.objects:
        if "_Outline" in obj.name:
            for mat in obj.data.materials:
                mat.use_backface_culling = True
    ground = bmesh.new()
    kit.bm_add_beveled_box(ground, (0.0, 0.0, -0.05), (30.0, 30.0, 0.1), bevel_width=0.0, segments=0)
    kit.finalize_mesh("PreviewGround", ground, [kit.make_material("PreviewGroundMat", "#8FA3B8", roughness=0.9)])
    world = bpy.data.worlds.new("PreviewSky")
    bpy.context.scene.world = world
    world.use_nodes = True
    world.node_tree.nodes["Background"].inputs["Color"].default_value = kit.hex_rgba("#DDEBFF")
    world.node_tree.nodes["Background"].inputs["Strength"].default_value = 0.7
    sun = bpy.data.objects.new("PreviewSun", bpy.data.lights.new("PreviewSun", type="SUN"))
    sun.data.energy = 2.6
    sun.rotation_euler = (math.radians(42.0), math.radians(14.0), math.radians(-30.0))
    bpy.context.collection.objects.link(sun)
    camera = bpy.data.objects.new("PreviewCam", bpy.data.cameras.new("PreviewCam"))
    camera.data.lens = 50.0
    bpy.context.collection.objects.link(camera)
    scene = bpy.context.scene
    scene.camera = camera
    scene.render.resolution_x = 960
    scene.render.resolution_y = 640
    scene.view_settings.view_transform = "Standard"
    for name, position, target in (
        ("front", (3.6, -5.4, 3.0), (0.0, -0.1, 0.65)),
        ("rear", (-3.8, 5.2, 2.6), (0.0, 0.1, 0.65)),
        ("top", (1.6, -1.8, 6.4), (0.0, 0.1, 0.5)),
        ("wheel", (2.7, -2.6, 0.9), (0.8, -1.1, 0.55)),
    ):
        camera.location = Vector(position)
        camera.rotation_euler = (Vector(target) - Vector(position)).to_track_quat("-Z", "Y").to_euler()
        scene.render.filepath = os.path.join(preview_dir, f"cab_{name}.png")
        bpy.ops.render.render(write_still=True)


if __name__ == "__main__":
    exported = export_cab()
    print(f"EXPORTED {exported} ({os.path.getsize(exported)} bytes)")
    if "--" in sys.argv:
        render_reimported(exported, sys.argv[sys.argv.index("--") + 1])
