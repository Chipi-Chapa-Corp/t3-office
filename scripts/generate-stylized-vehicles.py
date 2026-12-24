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


def make_body_materials(prefix):
    return [
        kit.make_material("CarPaintMat", "#FFC53D", roughness=0.42, coat_weight=0.25),
        kit.make_material(f"{prefix}CreamMat", "#F7F1E3", roughness=0.5),
        kit.make_material(f"{prefix}SlateMat", "#2F3A4B", roughness=0.55),
        kit.make_material(f"{prefix}CushionMat", "#E8743B", roughness=0.72),
        kit.make_material(f"{prefix}MetalMat", "#C9D2DE", roughness=0.34, metallic=0.25),
        kit.make_material(f"{prefix}AntennaGlowMat", "#34EED4", roughness=0.3, emission_hex="#34EED4", emission_strength=1.1),
    ]


def finalize_lamps(prefix, bm):
    kit.finalize_mesh(
        f"{prefix}Lamps",
        bm,
        [
            kit.make_material("HeadlightMat", "#FFF1C9", roughness=0.25, emission_hex="#FFE5A3", emission_strength=1.6),
            kit.make_material("TaillightMat", "#E8453C", roughness=0.3, emission_hex="#E62E2E", emission_strength=1.2),
        ],
    )


def finalize_glass(prefix, bm):
    glass_mat = kit.make_material("CabinGlassMat", "#BFE6FF", roughness=0.12)
    glass_mat.node_tree.nodes["Principled BSDF"].inputs["Alpha"].default_value = 0.28
    glass_mat.surface_render_method = "BLENDED"
    kit.finalize_mesh(f"{prefix}Glass", bm, [glass_mat])


def add_wheels(prefix, ink, radius, track_x, axle_y):
    scale = radius / WHEEL_RADIUS
    tire_mat = kit.make_material("TireRubberMat", "#222834", roughness=0.85)
    rim_mat = kit.make_material(f"{prefix}RimMat", "#F7F1E3", roughness=0.45)
    hub_mat = kit.make_material(f"{prefix}HubMat", "#E8743B", roughness=0.5)
    for side_name, side in (("L", 1.0), ("R", -1.0)):
        wbm = bmesh.new()
        kit.bm_add_cylinder(wbm, (0.0, 0.0, 0.0), radius=radius, depth=0.27, segments=18, axis="X", mat_index=0, bevel=0.045)
        kit.bm_add_cylinder(wbm, (side * 0.115, 0.0, 0.0), radius=0.215 * scale, depth=0.07, segments=18, axis="X", mat_index=1)
        kit.bm_add_cylinder(wbm, (side * 0.145, 0.0, 0.0), radius=0.075 * scale, depth=0.05, segments=12, axis="X", mat_index=2)
        for k in range(5):
            a = k / 5.0 * math.tau
            kit.bm_add_beveled_box(
                wbm,
                (side * 0.148, math.sin(a) * 0.145 * scale, math.cos(a) * 0.145 * scale),
                (0.02, 0.055 * scale, 0.055 * scale),
                bevel_width=0.0,
                segments=0,
                mat_index=0,
                rot=Matrix.Rotation(-a, 3, "X"),
            )
        front = kit.make_empty(f"Wheel_F{side_name}", (side * track_x, -axle_y, radius))
        rear = kit.make_empty(f"Wheel_R{side_name}", (side * track_x, axle_y, radius))
        for part in kit.finalize_mesh(
            f"{prefix}Wheel{side_name}", wbm, [tire_mat, rim_mat, hub_mat], parent=front, outline_mat=ink, outline_thickness=0.022
        ):
            twin = bpy.data.objects.new(f"{part.name}_Rear", part.data)
            bpy.context.collection.objects.link(twin)
            twin.parent = rear
            twin.matrix_parent_inverse = Matrix.Identity(4)


def build_cab():
    """Open-top four-seat robot cab. Forward is -Y; seats mirror CAB in vehicleRide.ts."""
    paint, trim, slate, cushion, metal, glow = range(6)
    materials = make_body_materials("Cab")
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
    finalize_lamps("Cab", lamps)

    glass = bmesh.new()
    kit.bm_add_beveled_box(glass, (0.0, -0.765, 1.25), (1.44, 0.02, 0.48), bevel_width=0.0, segments=0, rot=lean)
    finalize_glass("Cab", glass)

    add_wheels("Cab", ink, WHEEL_RADIUS, 0.84, 1.22)


BUS_WHEEL_RADIUS = 0.46
BUS_SEAT_COLUMNS_X = (0.70, 0.0, -0.70)
BUS_SEAT_ROWS_Y = (-2.01, -1.03, -0.05, 0.93, 1.91, 2.89)


def build_bus():
    """Open-top sightseeing bus for eighteen robots. Forward is -Y; seats mirror BUS in vehicleRide.ts."""
    paint, trim, slate, cushion, metal, glow = range(6)
    materials = make_body_materials("Bus")
    ink = kit.make_ink_outline_material()

    bm = bmesh.new()

    def box(center, size, mat, bevel=0.05, segments=2, rot=None):
        kit.bm_add_beveled_box(bm, center, size, bevel_width=bevel, segments=segments, mat_index=mat, rot=rot)

    box((0.0, 0.0, 0.44), (2.00, 7.00, 0.26), slate, 0.05, 1)
    box((0.0, 0.42, 0.74), (2.10, 5.90, 0.12), slate, 0.03, 1)
    box((0.0, -3.06, 0.82), (2.20, 1.10, 0.66), paint, 0.16, 3)
    box((0.0, -3.02, 1.155), (1.30, 0.82, 0.05), trim, 0.02, 1)
    box((0.0, 3.46, 0.88), (2.24, 0.34, 0.86), paint, 0.12)
    box((0.0, 3.46, 1.325), (2.26, 0.38, 0.07), trim, 0.03, 1)
    box((0.0, 3.645, 0.98), (1.30, 0.04, 0.34), slate, 0.015, 1)
    for k in range(4):
        box((0.0, 3.67, 0.87 + k * 0.075), (1.16, 0.03, 0.03), metal, 0.008, 1)

    for sx in (-1.0, 1.0):
        box((sx * 1.10, 0.40, 0.98), (0.16, 6.00, 0.38), paint, 0.06)
        box((sx * 1.10, 0.40, 1.185), (0.20, 6.04, 0.07), trim, 0.03, 1)
        box((sx * 1.10, 0.0, 0.66), (0.14, 3.20, 0.36), paint, 0.05)
        box((sx * 1.188, 0.40, 0.90), (0.02, 5.60, 0.07), trim, 0.006, 1)
        box((sx * 1.05, 0.0, 0.42), (0.24, 3.10, 0.10), slate, 0.03, 1)
        for sy in (-2.2, 2.2):
            box((sx * 1.05, sy, 1.02), (0.36, 1.26, 0.16), paint, 0.07)
            box((sx * 1.05, sy - 0.60, 0.80), (0.32, 0.12, 0.42), paint, 0.05, 1)
            box((sx * 1.05, sy + 0.60, 0.80), (0.32, 0.12, 0.42), paint, 0.05, 1)
        box((sx * 1.05, 3.16, 0.72), (0.28, 0.62, 0.44), paint, 0.06)
        for k in range(5):
            box((sx * 1.194, -1.16 + k * 0.58, 0.64), (0.02, 0.30, 0.15), cushion if k % 2 == 0 else trim, 0.006, 1)

    recline = Matrix.Rotation(math.radians(-8.0), 3, "X")
    for row_y in BUS_SEAT_ROWS_Y:
        for seat_x in BUS_SEAT_COLUMNS_X:
            box((seat_x, row_y, 0.93), (0.56, 0.50, 0.18), cushion, 0.05, 1)
            box((seat_x, row_y + 0.30, 1.19), (0.56, 0.14, 0.54), cushion, 0.05, 1, rot=recline)
            box((seat_x, row_y + 0.365, 1.21), (0.46, 0.07, 0.42), trim, 0.025, 1, rot=recline)

    box((0.0, -2.60, 1.24), (2.12, 0.22, 0.22), slate, 0.06)
    kit.bm_add_cylinder(bm, (0.70, -2.42, 1.27), radius=0.20, depth=0.05, segments=16, axis="Y", mat_index=trim, bevel=0.012)
    kit.bm_add_cylinder(bm, (0.70, -2.39, 1.27), radius=0.085, depth=0.04, segments=12, axis="Y", mat_index=slate, bevel=0.01)

    lean = Matrix.Rotation(math.radians(-12.0), 3, "X")
    for sx in (-1.0, 1.0):
        box((sx * 1.03, -2.62, 1.62), (0.10, 0.10, 0.76), slate, 0.03, 1, rot=lean)
        box((sx * 1.18, -2.78, 1.46), (0.10, 0.14, 0.26), paint, 0.04)
    box((0.0, -2.62, 1.66), (0.06, 0.06, 0.66), slate, 0.015, 1, rot=lean)
    box((0.0, -2.54, 2.02), (2.18, 0.14, 0.26), paint, 0.05, rot=lean)
    box((0.0, -2.62, 2.035), (1.50, 0.05, 0.16), slate, 0.012, 1, rot=lean)
    for k in range(3):
        box(((k - 1) * 0.36, -2.65, 2.04), (0.20, 0.03, 0.09), glow, 0.01, 1, rot=lean)

    box((0.0, -3.62, 0.52), (2.24, 0.16, 0.24), metal, 0.06)
    box((0.0, 3.68, 0.52), (2.24, 0.14, 0.24), metal, 0.05)
    box((0.0, -3.60, 0.86), (0.86, 0.08, 0.28), slate, 0.03, 1)
    for k in range(5):
        box(((k - 2) * 0.16, -3.64, 0.86), (0.05, 0.05, 0.21), metal, 0.012, 1)
    for sx in (-1.0, 1.0):
        kit.bm_add_cylinder(bm, (sx * 0.76, -3.59, 0.88), radius=0.20, depth=0.12, segments=18, axis="Y", mat_index=slate, bevel=0.02)

    for sx in (-1.0, 1.0):
        kit.bm_add_cylinder(bm, (sx * 0.92, 3.46, 1.72), radius=0.02, depth=0.78, segments=8, axis="Z", mat_index=slate)
        kit.bm_add_sphere(bm, (sx * 0.92, 3.46, 2.16), 0.095, u_segs=10, v_segs=6, mat_index=glow)

    kit.finalize_mesh("BusBody", bm, materials, smooth=False, outline_mat=ink, outline_thickness=0.028)

    lamps = bmesh.new()
    for sx in (-1.0, 1.0):
        kit.bm_add_cylinder(lamps, (sx * 0.76, -3.665, 0.88), radius=0.15, depth=0.05, segments=18, axis="Y", mat_index=0, bevel=0.012)
        kit.bm_add_beveled_box(lamps, (sx * 0.90, 3.65, 0.98), (0.22, 0.06, 0.30), bevel_width=0.02, segments=1, mat_index=1)
    finalize_lamps("Bus", lamps)

    glass = bmesh.new()
    kit.bm_add_beveled_box(glass, (0.0, -2.63, 1.60), (1.98, 0.02, 0.60), bevel_width=0.0, segments=0, rot=lean)
    finalize_glass("Bus", glass)

    add_wheels("Bus", ink, BUS_WHEEL_RADIUS, 1.03, 2.2)


VEHICLES = {"cab": (build_cab, 1.0), "bus": (build_bus, 1.65)}


def export_vehicle(name, build):
    kit.clear_scene()
    build()
    bpy.ops.object.select_all(action="SELECT")
    out_path = os.path.join(MODELS_DIR, "exterior", f"robot_{name}.glb")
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


def render_reimported(name, scale, glb_path, preview_dir):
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
    for view, position, target in (
        ("front", (3.6, -5.4, 3.0), (0.0, -0.1, 0.65)),
        ("rear", (-3.8, 5.2, 2.6), (0.0, 0.1, 0.65)),
        ("top", (1.6, -1.8, 6.4), (0.0, 0.1, 0.5)),
        ("wheel", (2.7, -2.6, 0.9), (0.8, -1.1, 0.55)),
    ):
        camera.location = Vector(position) * scale
        camera.rotation_euler = (Vector(target) - Vector(position)).to_track_quat("-Z", "Y").to_euler()
        scene.render.filepath = os.path.join(preview_dir, f"{name}_{view}.png")
        bpy.ops.render.render(write_still=True)


if __name__ == "__main__":
    for name, (build, preview_scale) in VEHICLES.items():
        exported = export_vehicle(name, build)
        print(f"EXPORTED {exported} ({os.path.getsize(exported)} bytes)")
        if "--" in sys.argv:
            render_reimported(name, preview_scale, exported, sys.argv[sys.argv.index("--") + 1])
