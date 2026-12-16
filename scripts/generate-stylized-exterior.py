import math
import os
import bpy
import bmesh
from mathutils import Matrix, Vector

OUTPUT_DIR = "/var/home/kitkat/Projects/Misc/t3-office/packages/web/public/models/exterior"
PREVIEW_DIR = "/var/home/kitkat/.t3/userdata/providers/antigravity/ac0a3dfd6dddb20962cecff6ee5fe65e19d3923be20e52c5ab52ff877f7e4c32/antigravity-acp/brain/802f68d1-99a3-467e-a3fe-eb67eab01363/scratch"


def srgb_to_linear(c):
    if c <= 0.04045:
        return c / 12.92
    return ((c + 0.055) / 1.055) ** 2.4


def hex_rgba(hex_str, alpha=1.0):
    h = hex_str.lstrip("#")
    return (
        srgb_to_linear(int(h[0:2], 16) / 255.0),
        srgb_to_linear(int(h[2:4], 16) / 255.0),
        srgb_to_linear(int(h[4:6], 16) / 255.0),
        alpha,
    )


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def make_material(name, base_hex, roughness=0.62, metallic=0.0, coat_weight=0.0):
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = hex_rgba(base_hex)
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["Metallic"].default_value = metallic
    if "Coat Weight" in bsdf.inputs:
        bsdf.inputs["Coat Weight"].default_value = coat_weight
    return mat


def make_ink_outline_material(name="InkOutlineMat", hex_color="#141A26"):
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    mat.use_backface_culling = True
    nt = mat.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    col = hex_rgba(hex_color)
    bsdf.inputs["Base Color"].default_value = col
    bsdf.inputs["Roughness"].default_value = 1.0
    bsdf.inputs["Metallic"].default_value = 0.0
    bsdf.inputs["Emission Color"].default_value = col
    bsdf.inputs["Emission Strength"].default_value = 0.85
    if "Specular IOR Level" in bsdf.inputs:
        bsdf.inputs["Specular IOR Level"].default_value = 0.0
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])
    return mat


def bm_add_beveled_box(bm, center, size, bevel_width=0.08, segments=2, mat_index=0, rot=None):
    sx, sy, sz = size
    m = Matrix.Translation(Vector(center))
    if rot is not None:
        m = m @ rot.to_4x4()
    m = m @ Matrix.Diagonal((sx, sy, sz, 1.0))
    ret = bmesh.ops.create_cube(bm, size=1.0, matrix=m)
    vert_set = set(ret["verts"])
    edges = [e for e in bm.edges if e.verts[0] in vert_set and e.verts[1] in vert_set]
    for f in bm.faces:
        if all(v in vert_set for v in f.verts):
            f.material_index = mat_index
    if bevel_width > 0.001 and segments > 0:
        bw = min(bevel_width, min(sx, sy, sz) * 0.38)
        b_ret = bmesh.ops.bevel(
            bm,
            geom=edges,
            offset=bw,
            offset_type="OFFSET",
            segments=segments,
            profile=0.55,
            affect="EDGES",
            clamp_overlap=True,
        )
        for f in b_ret.get("faces", []):
            f.material_index = mat_index


def finalize_mesh(name, bm, materials, smooth=False, outline_mat=None, outline_thickness=0.0):
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    for m in materials:
        mesh.materials.append(m)
    mesh.polygons.foreach_set("use_smooth", [smooth] * len(mesh.polygons))
    mesh.update()

    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)

    if outline_mat is not None and outline_thickness > 0.0:
        obm = bmesh.new()
        obm.from_mesh(mesh)
        bmesh.ops.remove_doubles(obm, verts=obm.verts, dist=0.008)
        obm.normal_update()
        for v in obm.verts:
            if v.normal.length > 1e-6:
                v.co += v.normal.normalized() * outline_thickness
        bmesh.ops.reverse_faces(obm, faces=obm.faces)
        for f in obm.faces:
            f.material_index = 0
        omesh = bpy.data.meshes.new(f"{name}_Outline")
        obm.to_mesh(omesh)
        obm.free()
        omesh.materials.append(outline_mat)
        omesh.polygons.foreach_set("use_smooth", [True] * len(omesh.polygons))
        omesh.update()
        oobj = bpy.data.objects.new(f"{name}_Outline", omesh)
        bpy.context.collection.objects.link(oobj)
        return obj, oobj
    return obj, None


def build_stylized_oak():
    """Chunky blocky-beveled oak tree matching the exact reference photo (stacked lime/emerald blocks + red apples + grooved brown trunk)."""
    trunk_mat = make_material("StylizedTrunkMat", "#8E5233", roughness=0.72)
    bark_dark_mat = make_material("StylizedBarkDarkMat", "#6A3921", roughness=0.78)
    leaf_bright_mat = make_material("StylizedLeafBrightMat", "#64E24B", roughness=0.58)
    leaf_mid_mat = make_material("StylizedLeafMidMat", "#4BC942", roughness=0.60)
    leaf_deep_mat = make_material("StylizedLeafDeepMat", "#38AE39", roughness=0.62)
    apple_mat = make_material("StylizedAppleMat", "#E53935", roughness=0.32, coat_weight=0.35)
    stem_mat = make_material("StylizedStemMat", "#3D2415", roughness=0.75)
    ink_mat = make_ink_outline_material()

    # Trunk with flared blocky roots & recessed bark stripes
    tbm = bmesh.new()
    # Root base flare
    bm_add_beveled_box(tbm, (0.0, 0.0, 0.24), (1.28, 1.24, 0.48), bevel_width=0.07, segments=2, mat_index=0)
    # Main stout trunk column
    bm_add_beveled_box(tbm, (0.0, 0.0, 1.50), (0.96, 0.94, 2.48), bevel_width=0.06, segments=2, mat_index=0)
    # Vertical bark accent ribs on front/back/sides (signature comic groove look from the photo!)
    for sx in (-0.22, 0.22):
        bm_add_beveled_box(tbm, (sx, -0.47, 1.46), (0.14, 0.06, 2.15), bevel_width=0.018, segments=1, mat_index=1)
        bm_add_beveled_box(tbm, (sx, 0.47, 1.46), (0.14, 0.06, 2.15), bevel_width=0.018, segments=1, mat_index=1)
    for sy in (-0.20, 0.20):
        bm_add_beveled_box(tbm, (-0.48, sy, 1.46), (0.06, 0.14, 2.15), bevel_width=0.018, segments=1, mat_index=1)
        bm_add_beveled_box(tbm, (0.48, sy, 1.46), (0.06, 0.14, 2.15), bevel_width=0.018, segments=1, mat_index=1)
    # Two chunky angled side boughs angling UPWARD into the canopy
    bm_add_beveled_box(tbm, (-0.72, 0.06, 2.38), (0.86, 0.40, 0.34), bevel_width=0.05, segments=1, mat_index=0,
                       rot=Matrix.Rotation(math.radians(28.0), 3, "Y"))
    bm_add_beveled_box(tbm, (0.74, -0.05, 2.42), (0.86, 0.40, 0.34), bevel_width=0.05, segments=1, mat_index=0,
                       rot=Matrix.Rotation(math.radians(-26.0), 3, "Y"))
    finalize_mesh(
        "StylizedOakTrunk",
        tbm,
        [trunk_mat, bark_dark_mat],
        smooth=False,
        outline_mat=ink_mat,
        outline_thickness=0.042,
    )

    # Stacked blocky-beveled canopy blocks (signature multi-tier stepped voxel-bevel silhouette!)
    cbm = bmesh.new()
    # Lower main wide shelf
    bm_add_beveled_box(cbm, (0.0, 0.0, 3.05), (3.65, 3.25, 1.18), bevel_width=0.14, segments=2, mat_index=1)
    # Right side chunky block lobe
    bm_add_beveled_box(cbm, (1.55, 0.20, 3.12), (1.35, 2.15, 1.00), bevel_width=0.13, segments=2, mat_index=2)
    # Left lower side lobe
    bm_add_beveled_box(cbm, (-1.45, -0.18, 3.14), (1.28, 2.00, 0.94), bevel_width=0.13, segments=2, mat_index=1)
    # Mid-upper bright lime canopy block (stepped back slightly so lower ledge shows apples cleanly!)
    bm_add_beveled_box(cbm, (-0.18, 0.22, 4.08), (2.85, 2.35, 1.12), bevel_width=0.14, segments=2, mat_index=0)
    # Top sunlit crown block
    bm_add_beveled_box(cbm, (0.34, 0.12, 4.92), (1.72, 1.55, 0.78), bevel_width=0.12, segments=2, mat_index=0)
    finalize_mesh(
        "StylizedOakCanopy",
        cbm,
        [leaf_bright_mat, leaf_mid_mat, leaf_deep_mat],
        smooth=False,
        outline_mat=ink_mat,
        outline_thickness=0.048,
    )

    # Cute chunky red apples perched on visible canopy ledges (exact detail from the reference photo!)
    abm = bmesh.new()
    apple_spots = [
        (0.95, -1.22, 3.74),
        (-1.12, -1.08, 3.74),
        (0.62, -0.78, 4.74),
    ]
    for ax, ay, az in apple_spots:
        bm_add_beveled_box(abm, (ax, ay, az), (0.28, 0.28, 0.30), bevel_width=0.06, segments=2, mat_index=0)
        bm_add_beveled_box(abm, (ax, ay, az + 0.19), (0.06, 0.06, 0.12), bevel_width=0.015, segments=1, mat_index=1)
    finalize_mesh(
        "StylizedOakApples",
        abm,
        [apple_mat, stem_mat],
        smooth=False,
        outline_mat=ink_mat,
        outline_thickness=0.024,
    )


def build_stylized_pine():
    """Chunky blocky-beveled stepped pine tree in the same cohesive toon art style."""
    trunk_mat = make_material("StylizedPineTrunkMat", "#7D482D", roughness=0.75)
    tier_deep_mat = make_material("StylizedPineDeepMat", "#289C62", roughness=0.62)
    tier_mid_mat = make_material("StylizedPineMidMat", "#36B76C", roughness=0.58)
    tier_top_mat = make_material("StylizedPineTopMat", "#52D674", roughness=0.55)
    ink_mat = make_ink_outline_material()

    tbm = bmesh.new()
    bm_add_beveled_box(tbm, (0.0, 0.0, 0.20), (0.98, 0.98, 0.40), bevel_width=0.06, segments=2, mat_index=0)
    bm_add_beveled_box(tbm, (0.0, 0.0, 1.15), (0.72, 0.72, 1.95), bevel_width=0.05, segments=2, mat_index=0)
    finalize_mesh("StylizedPineTrunk", tbm, [trunk_mat], smooth=False, outline_mat=ink_mat, outline_thickness=0.040)

    cbm = bmesh.new()
    tiers = [
        (2.10, 3.30, 1.10, 0.0, 0),
        (3.15, 2.60, 1.05, 14.0, 1),
        (4.15, 1.92, 0.98, -10.0, 1),
        (5.05, 1.26, 0.88, 18.0, 2),
        (5.76, 0.68, 0.62, 0.0, 2),
    ]
    for tz, w, h, rot_deg, mi in tiers:
        rot = Matrix.Rotation(math.radians(rot_deg), 3, "Z") if rot_deg else None
        bm_add_beveled_box(cbm, (0.0, 0.0, tz), (w, w, h), bevel_width=0.11, segments=2, mat_index=mi, rot=rot)
    finalize_mesh(
        "StylizedPineCanopy",
        cbm,
        [tier_deep_mat, tier_mid_mat, tier_top_mat],
        smooth=False,
        outline_mat=ink_mat,
        outline_thickness=0.046,
    )


def build_stylized_bush():
    """Chunky stylized beveled cluster bush with cute red berries."""
    leaf_bright = make_material("StylizedBushBrightMat", "#63E04B", roughness=0.58)
    leaf_mid = make_material("StylizedBushMidMat", "#47C440", roughness=0.62)
    berry_mat = make_material("StylizedBerryMat", "#F04A4A", roughness=0.30, coat_weight=0.30)
    ink_mat = make_ink_outline_material()

    bbm = bmesh.new()
    bm_add_beveled_box(bbm, (0.0, 0.0, 0.44), (1.28, 1.16, 0.88), bevel_width=0.13, segments=2, mat_index=1)
    bm_add_beveled_box(bbm, (-0.52, 0.16, 0.34), (0.82, 0.78, 0.68), bevel_width=0.10, segments=2, mat_index=0)
    bm_add_beveled_box(bbm, (0.50, -0.18, 0.38), (0.86, 0.80, 0.74), bevel_width=0.10, segments=2, mat_index=0)
    bm_add_beveled_box(bbm, (0.05, 0.06, 0.90), (0.78, 0.74, 0.44), bevel_width=0.09, segments=2, mat_index=0)
    finalize_mesh(
        "StylizedBushFoliage",
        bbm,
        [leaf_bright, leaf_mid],
        smooth=False,
        outline_mat=ink_mat,
        outline_thickness=0.032,
    )

    rbm = bmesh.new()
    for bx, by, bz in ((-0.46, -0.25, 0.68), (0.48, -0.56, 0.56), (0.14, 0.38, 1.12)):
        bm_add_beveled_box(rbm, (bx, by, bz), (0.14, 0.14, 0.14), bevel_width=0.035, segments=1, mat_index=0)
    finalize_mesh("StylizedBushBerries", rbm, [berry_mat], smooth=False, outline_mat=ink_mat, outline_thickness=0.015)


def export_exterior(builder_fn, filename):
    clear_scene()
    builder_fn()
    bpy.ops.object.select_all(action="SELECT")
    os.makedirs(OUTPUT_DIR, exist_ok=True)
    out_path = os.path.join(OUTPUT_DIR, filename)
    bpy.ops.export_scene.gltf(
        filepath=out_path,
        export_format="GLB",
        use_selection=True,
        export_yup=True,
        export_apply=True,
        export_normals=True,
        export_materials="EXPORT",
    )
    return out_path


def render_diorama_preview(output_path):
    """Render a sunny stylized diorama with our new oak tree, pine, bush, and robot agents!"""
    clear_scene()
    os.makedirs(os.path.dirname(output_path), exist_ok=True)

    # Import exported GLBs cleanly into a diorama!
    def place_glb(rel_path, loc, rot_z_deg=0.0, scale=1.0):
        full = os.path.join("/var/home/kitkat/Projects/Misc/t3-office/packages/web/public/models", rel_path)
        before = set(bpy.data.objects)
        bpy.ops.import_scene.gltf(filepath=full)
        added = [o for o in bpy.data.objects if o not in before]
        roots = [o for o in added if o.parent is None]
        holder = bpy.data.objects.new(f"Hold_{os.path.basename(rel_path)}", None)
        bpy.context.collection.objects.link(holder)
        holder.location = Vector(loc)
        holder.rotation_euler = (0.0, 0.0, math.radians(rot_z_deg))
        holder.scale = (scale, scale, scale)
        for r in roots:
            r.parent = holder
            r.matrix_parent_inverse = Matrix.Identity(4)
        return holder, added

    place_glb("exterior/tree_oak.glb", (0.2, 2.2, 0.0), rot_z_deg=-12.0, scale=1.0)
    place_glb("exterior/tree_pine.glb", (-4.0, 4.4, 0.0), rot_z_deg=15.0, scale=0.95)
    place_glb("exterior/tree_pine.glb", (4.3, 4.1, 0.0), rot_z_deg=-22.0, scale=0.92)
    place_glb("exterior/bush.glb", (-2.2, 1.3, 0.0), rot_z_deg=20.0, scale=0.95)
    place_glb("exterior/bush.glb", (2.6, 1.5, 0.0), rot_z_deg=-30.0, scale=0.85)

    # Place all 4 robot agents right in front of the tree!
    r0, objs0 = place_glb("agent-codex.glb", (-1.35, -0.35, 0.0), rot_z_deg=-18.0, scale=1.12)
    r1, objs1 = place_glb("agent-claude.glb", (-0.35, -0.75, 0.0), rot_z_deg=10.0, scale=1.12)
    r2, objs2 = place_glb("agent-gemini.glb", (0.75, -0.65, 0.0), rot_z_deg=-14.0, scale=1.12)
    r3, objs3 = place_glb("agent-generic.glb", (1.72, -0.20, 0.0), rot_z_deg=24.0, scale=1.12)

    # Pose Codex with hard hat & raised hammer, hide hard hat/hammer on idle bots
    for objs, is_working in ((objs0, True), (objs1, False), (objs2, False), (objs3, False)):
        for o in objs:
            if not is_working and (o.name.startswith("HardHatPivot") or o.name.startswith("HammerPivot")):
                for ch in o.children_recursive:
                    ch.hide_render = True
            if is_working and o.name.startswith("RightArmPivot"):
                o.rotation_euler = (math.radians(-110.0), 0.0, math.radians(-14.0))

    # Vibrant sunlit meadow grass + stylized turquoise pond patch + chunky gray rocks (just like the photo!)
    grass_mat = make_material("DioramaGrass", "#64DA43", roughness=0.82)
    pond_mat = make_material("DioramaPond", "#3CE6EA", roughness=0.18, coat_weight=0.4)
    rock_mat = make_material("DioramaRock", "#7D8A99", roughness=0.68)
    ink_mat = make_ink_outline_material()

    gbm = bmesh.new()
    bm_add_beveled_box(gbm, (0.0, 2.0, -0.05), (30.0, 26.0, 0.10), bevel_width=0.0, segments=0, mat_index=0)
    finalize_mesh("DioramaGround", gbm, [grass_mat])

    pbm = bmesh.new()
    bm_add_beveled_box(pbm, (2.7, -1.2, 0.01), (1.9, 1.35, 0.04), bevel_width=0.14, segments=2, mat_index=0)
    finalize_mesh("DioramaPond", pbm, [pond_mat])

    rbm = bmesh.new()
    for rx, ry, rz, sx, sy, sz in (
        (1.85, -1.55, 0.16, 0.45, 0.36, 0.32),
        (2.45, -1.88, 0.14, 0.52, 0.34, 0.28),
        (3.45, -1.42, 0.18, 0.48, 0.42, 0.36),
    ):
        bm_add_beveled_box(rbm, (rx, ry, rz), (sx, sy, sz), bevel_width=0.06, segments=1, mat_index=0)
    finalize_mesh("DioramaRocks", rbm, [rock_mat], outline_mat=ink_mat, outline_thickness=0.025)

    # Sunny sky backdrop decoupled from GI
    world = bpy.data.worlds.new("DioramaSky")
    bpy.context.scene.world = world
    world.use_nodes = True
    nt = world.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputWorld")
    mix = nt.nodes.new("ShaderNodeMixShader")
    lp = nt.nodes.new("ShaderNodeLightPath")
    bg_cam = nt.nodes.new("ShaderNodeBackground")
    bg_cam.inputs["Color"].default_value = hex_rgba("#58B6FF")
    bg_cam.inputs["Strength"].default_value = 1.0
    bg_gi = nt.nodes.new("ShaderNodeBackground")
    bg_gi.inputs["Color"].default_value = hex_rgba("#F5F9FF")
    bg_gi.inputs["Strength"].default_value = 0.72
    nt.links.new(lp.outputs["Is Camera Ray"], mix.inputs["Fac"])
    nt.links.new(bg_gi.outputs["Background"], mix.inputs[1])
    nt.links.new(bg_cam.outputs["Background"], mix.inputs[2])
    nt.links.new(mix.outputs["Shader"], out.inputs["Surface"])

    sun_data = bpy.data.lights.new("SunKey", type="SUN")
    sun_data.energy = 2.9
    sun_data.color = hex_rgba("#FFFBF2")[:3]
    sun_data.angle = math.radians(1.5)
    sun_obj = bpy.data.objects.new("SunKey", sun_data)
    bpy.context.collection.objects.link(sun_obj)
    sun_obj.rotation_euler = (math.radians(46.0), math.radians(18.0), math.radians(-145.0))

    cam_data = bpy.data.cameras.new("DioramaCam")
    cam_data.lens = 35.0
    cam_obj = bpy.data.objects.new("DioramaCam", cam_data)
    bpy.context.collection.objects.link(cam_obj)
    cam_pos = Vector((0.4, -9.2, 3.65))
    cam_target = Vector((0.1, 1.2, 2.10))
    cam_obj.location = cam_pos
    cam_obj.rotation_euler = (cam_target - cam_pos).to_track_quat("-Z", "Y").to_euler()

    scene = bpy.context.scene
    scene.camera = cam_obj
    scene.render.engine = "BLENDER_EEVEE_NEXT"
    scene.render.resolution_x = 1280
    scene.render.resolution_y = 720
    scene.eevee.taa_render_samples = 48
    scene.view_settings.view_transform = "Standard"
    scene.render.filepath = output_path
    bpy.ops.render.render(write_still=True)


def main():
    for fn, name in (
        (build_stylized_oak, "tree_oak.glb"),
        (build_stylized_pine, "tree_pine.glb"),
        (build_stylized_bush, "bush.glb"),
    ):
        out = export_exterior(fn, name)
        print(f"EXPORTED {out} ({os.path.getsize(out)} bytes)")
    preview = os.path.join(PREVIEW_DIR, "stylized_diorama.png")
    render_diorama_preview(preview)
    print(f"RENDERED {preview}")


if __name__ == "__main__":
    main()
