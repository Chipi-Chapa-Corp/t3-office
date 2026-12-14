import os
import sys
import bpy

MODELS_DIR = os.path.join(
    os.path.dirname(os.path.dirname(os.path.abspath(__file__))),
    "packages",
    "web",
    "public",
    "models",
)

TARGETS = {
    "player.glb": 0.20,
    "agent-claude.glb": 0.45,
    "agent-codex.glb": 0.28,
    "agent-gemini.glb": 0.42,
    "agent-generic.glb": 0.36,
    "desk.glb": 0.24,
    "monitor.glb": 0.25,
    "ergo-chair.glb": 0.12,
    "exterior/tree_oak.glb": 0.13,
    "exterior/tree_pine.glb": 0.12,
    "exterior/bush.glb": 0.14,
    "exterior/car.glb": 0.22,
    "exterior/bench.glb": 0.16,
    "exterior/lamp_post.glb": 0.24,
    "furniture/sofa.glb": 0.45,
    "furniture/armchair.glb": 0.48,
    "furniture/beanbag.glb": 0.65,
    "furniture/coffee_table.glb": 0.65,
    "furniture/bookshelf.glb": 0.52,
    "furniture/plant.glb": 0.55,
    "furniture/espresso_bar.glb": 0.52,
    "furniture/arcade.glb": 0.62,
    "furniture/floor_lamp.glb": 0.72,
    "furniture/whiteboard.glb": 0.68,
    "furniture/lounge_bench.glb": 0.62,
    "furniture/meeting_table.glb": 0.56,
    "furniture/slot_machine.glb": 0.52,
    "furniture/neon_sign.glb": 0.78,
    "furniture/table_lamp.glb": 0.68,
    "furniture/jukebox.glb": 0.58,
    "furniture/ping_pong.glb": 0.58,
    "furniture/aquarium.glb": 0.50,
    "furniture/fireplace.glb": 0.62,
    "furniture/chess_table.glb": 0.58,
    "furniture/vending_machine.glb": 0.54,
    "furniture/synth_station.glb": 0.56,
}

PROTECTED_MAT_SUBSTRINGS = (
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

PROTECTED_NODE_NAMES = (
    "PingPongBall",
    "Fish_0",
    "Fish_1",
    "Fish_2",
    "Flame_0",
    "Flame_1",
    "Flame_2",
    "ChessPiece",
    "SynthKeys",
)


def is_protected_mesh(obj: bpy.types.Object) -> bool:
    if obj.name in PROTECTED_NODE_NAMES:
        return True
    for slot in obj.material_slots:
        if slot.material and any(k in slot.material.name.lower() for k in PROTECTED_MAT_SUBSTRINGS):
            return True
    return False


def clear_scene() -> None:
    bpy.ops.wm.read_factory_settings(use_empty=True)


def optimize_glb(rel_path: str, ratio: float) -> tuple[int, int, int, int]:
    full_path = os.path.join(MODELS_DIR, rel_path)
    before_bytes = os.path.getsize(full_path)

    clear_scene()
    bpy.ops.import_scene.gltf(filepath=full_path)

    before_tris = 0
    after_tris = 0
    meshes = [o for o in bpy.context.scene.objects if o.type == "MESH"]

    for obj in meshes:
        mesh = obj.data
        mesh.calc_loop_triangles()
        t_count = len(mesh.loop_triangles)
        before_tris += t_count

        if t_count > 64 and not is_protected_mesh(obj):
            if obj.data.users > 1:
                obj.data = obj.data.copy()
            bpy.context.view_layer.objects.active = obj
            mod = obj.modifiers.new(name="OptDecimate", type="DECIMATE")
            mod.decimate_type = "COLLAPSE"
            mod.ratio = max(ratio, 48.0 / max(1, t_count))
            mod.delimit = {"MATERIAL"}
            mod.use_collapse_triangulate = True
            bpy.ops.object.modifier_apply(modifier=mod.name)

        obj.data.calc_loop_triangles()
        after_tris += len(obj.data.loop_triangles)

    bpy.ops.export_scene.gltf(
        filepath=full_path,
        export_format="GLB",
        export_yup=True,
        export_apply=True,
        export_texcoords=True,
        export_normals=True,
        export_attributes=True,
        export_materials="EXPORT",
    )
    after_bytes = os.path.getsize(full_path)
    return before_tris, after_tris, before_bytes, after_bytes


def main() -> None:
    args = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
    selected = TARGETS
    if args:
        selected = {
            rel: ratio
            for rel, ratio in TARGETS.items()
            if any(rel == a or rel.startswith(a) for a in args)
        }
    tot_bt = tot_at = tot_bb = tot_ab = 0
    for rel, ratio in selected.items():
        bt, at, bb, ab = optimize_glb(rel, ratio)
        tot_bt += bt
        tot_at += at
        tot_bb += bb
        tot_ab += ab
        print(f"{rel:30s} tris: {bt:6d} -> {at:5d}  size: {bb//1024:4d}KB -> {ab//1024:3d}KB")
    print(
        f"TOTAL                          tris: {tot_bt:6d} -> {tot_at:5d} ({tot_bt/max(1,tot_at):.1f}x)  "
        f"size: {tot_bb//1024:4d}KB -> {tot_ab//1024:4d}KB ({tot_bb/max(1,tot_ab):.1f}x)"
    )


if __name__ == "__main__":
    main()
