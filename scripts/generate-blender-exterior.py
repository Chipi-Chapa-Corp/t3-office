import math
import os
import bpy
import bmesh
from mathutils import Euler, Matrix, Vector

REPO_ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT_DIR = os.path.join(REPO_ROOT, "packages", "web", "public", "models", "exterior")
TEX_DIR = os.path.join(REPO_ROOT, "packages", "web", "public", "textures")
PREVIEW_PATH = "/tmp/t3-foliage-v3-preview.png"


def srgb_channel_to_linear(c: float) -> float:
    if c <= 0.04045:
        return c / 12.92
    return ((c + 0.055) / 1.055) ** 2.4


def hex_rgba(rgb: int, alpha: float = 1.0) -> tuple[float, float, float, float]:
    r = srgb_channel_to_linear(((rgb >> 16) & 0xFF) / 255.0)
    g = srgb_channel_to_linear(((rgb >> 8) & 0xFF) / 255.0)
    b = srgb_channel_to_linear((rgb & 0xFF) / 255.0)
    return (r, g, b, alpha)


def reset_scene() -> None:
    for obj in list(bpy.data.objects):
        bpy.data.objects.remove(obj, do_unlink=True)
    for block_collection in (
        bpy.data.meshes,
        bpy.data.metaballs,
        bpy.data.curves,
        bpy.data.materials,
        bpy.data.images,
        bpy.data.lights,
        bpy.data.cameras,
        bpy.data.worlds,
    ):
        for block in list(block_collection):
            block_collection.remove(block)


def make_material(
    name: str,
    color_hex: int,
    roughness: float = 0.5,
    metallic: float = 0.0,
    specular: float = 0.35,
    emission_hex: int | None = None,
    emission_strength: float = 0.0,
    alpha: float = 1.0,
) -> bpy.types.Material:
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes["Principled BSDF"]
    bsdf.inputs["Base Color"].default_value = hex_rgba(color_hex, 1.0)
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["Metallic"].default_value = metallic
    if "Specular IOR Level" in bsdf.inputs:
        bsdf.inputs["Specular IOR Level"].default_value = specular
    if emission_hex is not None and emission_strength > 0.0:
        bsdf.inputs["Emission Color"].default_value = hex_rgba(emission_hex, 1.0)
        bsdf.inputs["Emission Strength"].default_value = emission_strength
    if alpha < 1.0:
        bsdf.inputs["Alpha"].default_value = alpha
        mat.blend_method = "BLEND"
        if hasattr(mat, "surface_render_method"):
            mat.surface_render_method = "BLENDED"
    return mat


def create_mesh_object(
    name: str,
    bm: bmesh.types.BMesh,
    mat: bpy.types.Material | list[bpy.types.Material],
    smooth_all: bool | None = None,
    subsurf_levels: int = 0,
    bevel_width: float = 0.0,
    bevel_segments: int = 2,
) -> bpy.types.Object:
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    if smooth_all is not None:
        for f in bm.faces:
            f.smooth = smooth_all
    mesh = bpy.data.meshes.new(name + "Mesh")
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    if isinstance(mat, list):
        for m in mat:
            obj.data.materials.append(m)
    else:
        obj.data.materials.append(mat)
    if bevel_width > 0.0:
        bev = obj.modifiers.new(name="Bevel", type="BEVEL")
        bev.width = bevel_width
        bev.segments = bevel_segments
        bev.limit_method = "ANGLE"
        bev.angle_limit = math.radians(32.0)
    if subsurf_levels > 0:
        sub = obj.modifiers.new(name="Subsurf", type="SUBSURF")
        sub.levels = subsurf_levels
        sub.render_levels = subsurf_levels
    return obj


def catmull_rom(p0: Vector, p1: Vector, p2: Vector, p3: Vector, t: float) -> Vector:
    t2 = t * t
    t3 = t2 * t
    return 0.5 * (
        (2.0 * p1)
        + (-p0 + p2) * t
        + (2.0 * p0 - 5.0 * p1 + 4.0 * p2 - p3) * t2
        + (-p0 + 3.0 * p1 - 3.0 * p2 + p3) * t3
    )


def sample_spline(points: list[Vector], steps_per_seg: int) -> list[Vector]:
    n = len(points)
    if n < 2:
        return list(points)
    ext = [points[0] + (points[0] - points[1])] + points + [points[-1] + (points[-1] - points[-2])]
    sampled: list[Vector] = []
    for i in range(n - 1):
        for s in range(steps_per_seg):
            if i > 0 and s == 0:
                continue
            t = s / float(steps_per_seg)
            sampled.append(catmull_rom(ext[i], ext[i + 1], ext[i + 2], ext[i + 3], t))
    sampled.append(points[-1].copy())
    return sampled


def organic_field(p: Vector, seed: float) -> float:
    a = math.sin(p.x * 2.7 + seed * 1.3) * math.cos(p.y * 2.5 - seed * 0.9) * math.sin(p.z * 2.9 + seed * 0.7)
    b = math.sin((p.x + p.y) * 4.3 + seed * 2.1) * math.cos((p.z - p.x) * 4.1 + seed * 1.7)
    c = math.cos(p.y * 6.2 + p.z * 5.7 - seed * 3.4)
    return a * 0.55 + b * 0.30 + c * 0.15


def smoothstep(edge0: float, edge1: float, x: float) -> float:
    t = max(0.0, min(1.0, (x - edge0) / (edge1 - edge0)))
    return t * t * (3.0 - 2.0 * t)


def add_swept_tube(
    bm: bmesh.types.BMesh,
    path: list[Vector],
    radii: list[float],
    sides: int = 10,
    cap_start: bool = True,
    cap_end: bool = True,
    flute_count: int = 0,
    flute_amp: float = 0.0,
    flute_twist: float = 0.0,
    flat_ground_start: bool = False,
    scale_x: float = 1.0,
    scale_y: float = 1.0,
    mat_index: int = 0,
    smooth: bool = True,
) -> None:
    count = len(path)
    rings: list[list[bmesh.types.BMVert]] = []
    prev_normal = Vector((1.0, 0.0, 0.0))
    for idx, pt in enumerate(path):
        if idx == 0:
            tangent = (path[1] - path[0]).normalized()
        elif idx == count - 1:
            tangent = (path[-1] - path[-2]).normalized()
        else:
            tangent = (path[idx + 1] - path[idx - 1]).normalized()

        if idx == 0:
            ref = Vector((0.0, 1.0, 0.0)) if abs(tangent.x) > 0.9 else Vector((1.0, 0.0, 0.0))
            normal = (ref - tangent * ref.dot(tangent)).normalized()
        else:
            proj = prev_normal - tangent * prev_normal.dot(tangent)
            if proj.length < 1e-5:
                ref = Vector((0.0, 1.0, 0.0)) if abs(tangent.x) > 0.9 else Vector((1.0, 0.0, 0.0))
                normal = (ref - tangent * ref.dot(tangent)).normalized()
            else:
                normal = proj.normalized()
        prev_normal = normal
        binormal = tangent.cross(normal).normalized()

        u = idx / float(max(1, count - 1))
        r_pos = u * (len(radii) - 1)
        r_i = min(len(radii) - 2, int(r_pos))
        r_f = r_pos - r_i
        base_r = radii[r_i] * (1.0 - r_f) + radii[r_i + 1] * r_f

        ring: list[bmesh.types.BMVert] = []
        for s in range(sides):
            theta = (s / float(sides)) * math.tau
            mod = 1.0
            if flute_count > 0 and flute_amp != 0.0:
                flare_fade = max(0.20, 1.0 - 0.72 * u)
                mod += flute_amp * flare_fade * math.cos(flute_count * theta + u * flute_twist)
            rr = base_r * mod
            offset = normal * (math.cos(theta) * rr * scale_x) + binormal * (math.sin(theta) * rr * scale_y)
            pos = pt + offset
            if flat_ground_start and idx == 0:
                pos.z = 0.0
            ring.append(bm.verts.new(pos))
        rings.append(ring)

    for i in range(count - 1):
        r0 = rings[i]
        r1 = rings[i + 1]
        for s in range(sides):
            sn = (s + 1) % sides
            f = bm.faces.new((r0[s], r0[sn], r1[sn], r1[s]))
            f.material_index = mat_index
            f.smooth = smooth

    if cap_start:
        c0 = sum((v.co for v in rings[0]), Vector((0.0, 0.0, 0.0))) / float(sides)
        if flat_ground_start:
            c0.z = 0.0
        vc0 = bm.verts.new(c0)
        for s in range(sides):
            sn = (s + 1) % sides
            f = bm.faces.new((rings[0][sn], rings[0][s], vc0))
            f.material_index = mat_index
            f.smooth = smooth

    if cap_end:
        c1 = sum((v.co for v in rings[-1]), Vector((0.0, 0.0, 0.0))) / float(sides)
        vc1 = bm.verts.new(c1)
        for s in range(sides):
            sn = (s + 1) % sides
            f = bm.faces.new((rings[-1][s], rings[-1][sn], vc1))
            f.material_index = mat_index
            f.smooth = smooth


def add_revolved_profile(
    bm: bmesh.types.BMesh,
    center_xy: tuple[float, float],
    rz_points: list[tuple[float, float]],
    sides: int = 24,
    flutes: int = 0,
    flute_amp: float = 0.0,
    flute_z_range: tuple[float, float] = (0.0, 0.0),
    mat_index: int = 0,
    smooth: bool = True,
) -> None:
    cx, cy = center_xy
    rings: list[list[bmesh.types.BMVert] | bmesh.types.BMVert] = []
    fz0, fz1 = flute_z_range
    for r, z in rz_points:
        if r <= 1e-5:
            rings.append(bm.verts.new(Vector((cx, cy, z))))
            continue
        ring: list[bmesh.types.BMVert] = []
        flute_w = 0.0
        if flutes > 0 and fz1 > fz0 and fz0 < z < fz1:
            t = (z - fz0) / (fz1 - fz0)
            flute_w = math.sin(t * math.pi)
        for s in range(sides):
            theta = (s / float(sides)) * math.tau
            rr = r * (1.0 + flute_amp * flute_w * math.cos(flutes * theta))
            ring.append(bm.verts.new(Vector((cx + math.cos(theta) * rr, cy + math.sin(theta) * rr, z))))
        rings.append(ring)

    for i in range(len(rings) - 1):
        a = rings[i]
        b = rings[i + 1]
        if isinstance(a, bmesh.types.BMVert) and isinstance(b, list):
            for s in range(sides):
                sn = (s + 1) % sides
                f = bm.faces.new((a, b[s], b[sn]))
                f.material_index = mat_index
                f.smooth = smooth
        elif isinstance(a, list) and isinstance(b, bmesh.types.BMVert):
            for s in range(sides):
                sn = (s + 1) % sides
                f = bm.faces.new((a[s], b, a[sn]))
                f.material_index = mat_index
                f.smooth = smooth
        elif isinstance(a, list) and isinstance(b, list):
            for s in range(sides):
                sn = (s + 1) % sides
                f = bm.faces.new((a[s], b[s], b[sn], a[sn]))
                f.material_index = mat_index
                f.smooth = smooth


def add_beveled_box(
    bm: bmesh.types.BMesh,
    center: Vector,
    size: tuple[float, float, float],
    bevel: float = 0.012,
    rot_euler: tuple[float, float, float] = (0.0, 0.0, 0.0),
    mat_index: int = 0,
    smooth: bool = False,
) -> None:
    temp = bmesh.new()
    bmesh.ops.create_cube(temp, size=1.0)
    sx, sy, sz = size
    for v in temp.verts:
        v.co.x *= sx
        v.co.y *= sy
        v.co.z *= sz
    if bevel > 0.0:
        bmesh.ops.bevel(
            temp,
            geom=list(temp.edges),
            offset=min(bevel, sx * 0.25, sy * 0.25, sz * 0.25),
            segments=1,
            affect="EDGES",
            clamp_overlap=True,
        )
    rot_m = Euler(rot_euler, "XYZ").to_matrix().to_4x4()
    vert_map: dict[int, bmesh.types.BMVert] = {}
    for idx, v in enumerate(temp.verts):
        world = center + (rot_m @ v.co)
        vert_map[idx] = bm.verts.new(world)
    for f in temp.faces:
        nf = bm.faces.new([vert_map[v.index] for v in f.verts])
        nf.material_index = mat_index
        nf.smooth = smooth
    temp.free()


def make_foliage_card_material(
    name: str,
    texture_filename: str,
    roughness: float = 0.88,
    alpha_cutoff: float = 0.45,
) -> bpy.types.Material:
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    mat.blend_method = "CLIP"
    mat.alpha_threshold = alpha_cutoff
    mat.use_backface_culling = False
    nt = mat.node_tree
    bsdf = nt.nodes["Principled BSDF"]
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["Metallic"].default_value = 0.0
    if "Specular IOR Level" in bsdf.inputs:
        bsdf.inputs["Specular IOR Level"].default_value = 0.12

    tex_node = nt.nodes.new("ShaderNodeTexImage")
    tex_path = os.path.join(TEX_DIR, texture_filename)
    img = bpy.data.images.load(tex_path, check_existing=True)
    img.colorspace_settings.name = "sRGB"
    tex_node.image = img

    clip_node = nt.nodes.new("ShaderNodeMath")
    clip_node.operation = "GREATER_THAN"
    clip_node.inputs[1].default_value = alpha_cutoff

    nt.links.new(tex_node.outputs["Color"], bsdf.inputs["Base Color"])
    nt.links.new(tex_node.outputs["Alpha"], clip_node.inputs[0])
    nt.links.new(clip_node.outputs["Value"], bsdf.inputs["Alpha"])
    return mat


def add_curved_foliage_card(
    bm: bmesh.types.BMesh,
    uv_layer: bmesh.types.BMLayerItem,
    center: Vector,
    right_dir: Vector,
    up_dir: Vector,
    normal_dir: Vector,
    width: float,
    height: float,
    cup: float,
    arch: float,
    droop: float = 0.0,
    v_anchor: float = 0.5,
    flip_u: bool = False,
    mat_index: int = 0,
) -> None:
    grid: list[list[bmesh.types.BMVert]] = []
    for iy in range(3):
        v = iy * 0.5
        ly = (v - v_anchor) * height
        cv = 1.0 - (2.0 * v - 1.0) ** 2
        row: list[bmesh.types.BMVert] = []
        for ix in range(3):
            u = ix * 0.5
            lx = (u - 0.5) * width
            cu = 1.0 - (2.0 * u - 1.0) ** 2
            lz = cup * cu + arch * cv - droop * (v * v) * height
            world = center + right_dir * lx + up_dir * ly + normal_dir * lz
            row.append(bm.verts.new(world))
        grid.append(row)

    for iy in range(2):
        v0 = iy * 0.5
        v1 = (iy + 1) * 0.5
        for ix in range(2):
            u0 = ix * 0.5
            u1 = (ix + 1) * 0.5
            f = bm.faces.new(
                (
                    grid[iy][ix],
                    grid[iy][ix + 1],
                    grid[iy + 1][ix + 1],
                    grid[iy + 1][ix],
                )
            )
            f.material_index = mat_index
            f.smooth = True
            uvs = (
                (1.0 - u0 if flip_u else u0, v0),
                (1.0 - u1 if flip_u else u1, v0),
                (1.0 - u1 if flip_u else u1, v1),
                (1.0 - u0 if flip_u else u0, v1),
            )
            for loop, uv_coord in zip(f.loops, uvs):
                loop[uv_layer].uv = uv_coord


def apply_canopy_proxy_normals(
    foliage_obj: bpy.types.Object,
    proxy_spheres: list[tuple[Vector, Vector]],
    mix_factor: float = 0.88,
) -> None:
    bm_proxy = bmesh.new()
    for center, radii in proxy_spheres:
        temp = bmesh.new()
        bmesh.ops.create_uvsphere(temp, u_segments=16, v_segments=12, radius=1.0)
        vmap: dict[int, bmesh.types.BMVert] = {}
        for idx, v in enumerate(temp.verts):
            p = Vector((v.co.x * radii.x, v.co.y * radii.y, v.co.z * radii.z)) + center
            vmap[idx] = bm_proxy.verts.new(p)
        for f in temp.faces:
            nf = bm_proxy.faces.new([vmap[v.index] for v in f.verts])
            nf.smooth = True
        temp.free()

    bmesh.ops.recalc_face_normals(bm_proxy, faces=bm_proxy.faces)
    proxy_mesh = bpy.data.meshes.new(foliage_obj.name + "ProxyMesh")
    bm_proxy.to_mesh(proxy_mesh)
    bm_proxy.free()
    proxy_obj = bpy.data.objects.new(foliage_obj.name + "Proxy", proxy_mesh)
    bpy.context.collection.objects.link(proxy_obj)
    bpy.context.view_layer.update()

    mod = foliage_obj.modifiers.new(name="CanopyNormals", type="DATA_TRANSFER")
    mod.object = proxy_obj
    mod.use_loop_data = True
    mod.data_types_loops = {"CUSTOM_NORMAL"}
    mod.loop_mapping = "POLYINTERP_NEAREST"
    mod.mix_factor = mix_factor

    bpy.ops.object.select_all(action="DESELECT")
    foliage_obj.select_set(True)
    bpy.context.view_layer.objects.active = foliage_obj
    bpy.ops.object.modifier_apply(modifier=mod.name)

    bpy.data.objects.remove(proxy_obj, do_unlink=True)
    bpy.data.meshes.remove(proxy_mesh)


def card_basis_from_direction(
    out_dir: Vector,
    roll_rad: float,
    pitch_rad: float = 0.0,
) -> tuple[Vector, Vector, Vector]:
    normal = out_dir.normalized()
    world_up = Vector((0.0, 0.0, 1.0))
    if abs(normal.dot(world_up)) > 0.94:
        world_up = Vector((0.0, 1.0, 0.0))
    right = world_up.cross(normal).normalized()
    up = normal.cross(right).normalized()

    cr, sr = math.cos(roll_rad), math.sin(roll_rad)
    r_rot = right * cr + up * sr
    u_rot = -right * sr + up * cr

    if pitch_rad != 0.0:
        cp, sp = math.cos(pitch_rad), math.sin(pitch_rad)
        n_pitch = normal * cp + u_rot * sp
        u_pitch = -normal * sp + u_rot * cp
        return r_rot.normalized(), u_pitch.normalized(), n_pitch.normalized()
    return r_rot.normalized(), u_rot.normalized(), normal


def compute_scene_bounds() -> tuple[Vector, Vector]:
    bpy.context.view_layer.update()
    deps = bpy.context.evaluated_depsgraph_get()
    min_v = Vector((1e9, 1e9, 1e9))
    max_v = Vector((-1e9, -1e9, -1e9))
    for obj in bpy.context.scene.objects:
        if obj.type != "MESH":
            continue
        eval_obj = obj.evaluated_get(deps)
        mesh = eval_obj.to_mesh()
        mat_w = eval_obj.matrix_world
        for vert in mesh.vertices:
            w = mat_w @ vert.co
            min_v.x = min(min_v.x, w.x)
            min_v.y = min(min_v.y, w.y)
            min_v.z = min(min_v.z, w.z)
            max_v.x = max(max_v.x, w.x)
            max_v.y = max(max_v.y, w.y)
            max_v.z = max(max_v.z, w.z)
        eval_obj.to_mesh_clear()
    return min_v, max_v


def ground_and_center_scene(center_xy: bool = True) -> tuple[Vector, Vector]:
    min_v, max_v = compute_scene_bounds()
    dx = -0.5 * (min_v.x + max_v.x) if center_xy else 0.0
    dy = -0.5 * (min_v.y + max_v.y) if center_xy else 0.0
    dz = -min_v.z
    shift = Vector((dx, dy, dz))
    for obj in bpy.context.scene.objects:
        if obj.parent is None:
            obj.location += shift
    return compute_scene_bounds()


def export_current_glb(
    filename: str,
    center_xy: bool = True,
    export_texcoords: bool = False,
) -> tuple[str, int, Vector]:
    os.makedirs(OUT_DIR, exist_ok=True)
    min_v, max_v = ground_and_center_scene(center_xy=center_xy)
    dims = max_v - min_v
    filepath = os.path.join(OUT_DIR, filename)
    bpy.ops.export_scene.gltf(
        filepath=filepath,
        export_format="GLB",
        export_yup=True,
        export_apply=True,
        export_texcoords=export_texcoords,
        export_normals=True,
        export_materials="EXPORT",
        export_image_format="AUTO",
    )
    size_bytes = os.path.getsize(filepath)
    print(
        f"EXPORTED {filename}: {size_bytes} bytes ({size_bytes / 1024.0:.1f} KB) | "
        f"dims=({dims.x:.3f}, {dims.y:.3f}, {dims.z:.3f}) | "
        f"min_z={min_v.z:.4f}"
    )
    return filepath, size_bytes, dims


def build_tree_oak() -> tuple[str, int, Vector]:
    reset_scene()
    bark_mat = make_material("OakBarkMat", 0x563E2D, roughness=0.90, specular=0.14)
    foliage_mat = make_foliage_card_material("OakFoliageCardMat", "foliage_oak.png", roughness=0.88, alpha_cutoff=0.45)

    bm_wood = bmesh.new()
    trunk_pts = sample_spline(
        [
            Vector((0.00, 0.00, 0.00)),
            Vector((0.06, -0.04, 0.65)),
            Vector((-0.05, 0.05, 1.38)),
            Vector((0.03, -0.02, 2.02)),
            Vector((0.10, -0.05, 2.66)),
        ],
        steps_per_seg=4,
    )
    add_swept_tube(
        bm_wood,
        trunk_pts,
        [0.44, 0.28, 0.23, 0.20, 0.11],
        sides=10,
        flute_count=5,
        flute_amp=0.22,
        flute_twist=1.4,
        flat_ground_start=True,
    )

    for k in range(5):
        a = (k / 5.0) * math.tau + 0.35
        ca, sa = math.cos(a), math.sin(a)
        root_pts = [
            Vector((ca * 0.64, sa * 0.64, 0.0)),
            Vector((ca * 0.39, sa * 0.39, 0.22)),
            Vector((ca * 0.16, sa * 0.16, 0.70)),
        ]
        add_swept_tube(bm_wood, root_pts, [0.14, 0.12, 0.09], sides=7, flat_ground_start=True)

    boughs = [
        (
            [Vector((0.03, -0.02, 1.72)), Vector((0.56, -0.36, 2.28)), Vector((1.16, -0.74, 2.86)), Vector((1.56, -0.98, 3.22))],
            [0.165, 0.12, 0.082, 0.042],
        ),
        (
            [Vector((-0.03, -0.02, 1.82)), Vector((-0.58, -0.38, 2.40)), Vector((-1.16, -0.74, 2.98)), Vector((-1.52, -0.92, 3.34))],
            [0.16, 0.115, 0.078, 0.040],
        ),
        (
            [Vector((-0.02, 0.04, 1.78)), Vector((-0.48, 0.56, 2.44)), Vector((-1.02, 1.04, 3.04)), Vector((-1.36, 1.36, 3.44))],
            [0.155, 0.11, 0.075, 0.040],
        ),
        (
            [Vector((0.04, 0.04, 1.88)), Vector((0.52, 0.54, 2.54)), Vector((1.06, 0.98, 3.16)), Vector((1.38, 1.28, 3.56))],
            [0.16, 0.115, 0.078, 0.040],
        ),
        (
            [Vector((0.08, -0.04, 2.24)), Vector((0.18, -0.08, 3.10)), Vector((0.06, 0.04, 4.02))],
            [0.125, 0.085, 0.042],
        ),
        (
            [Vector((0.02, -0.06, 2.02)), Vector((0.08, -0.68, 2.74)), Vector((0.14, -1.26, 3.36))],
            [0.115, 0.080, 0.038],
        ),
        (
            [Vector((0.68, -0.45, 2.40)), Vector((0.98, 0.10, 3.00)), Vector((1.28, 0.36, 3.52))],
            [0.085, 0.058, 0.032],
        ),
        (
            [Vector((-0.66, -0.44, 2.50)), Vector((-0.98, 0.16, 3.14)), Vector((-1.26, 0.44, 3.62))],
            [0.082, 0.056, 0.032],
        ),
        (
            [Vector((-0.52, 0.62, 2.54)), Vector((-0.14, 0.98, 3.28)), Vector((0.12, 1.24, 3.82))],
            [0.080, 0.054, 0.030],
        ),
        (
            [Vector((0.58, 0.58, 2.66)), Vector((0.46, 0.34, 3.44)), Vector((0.36, 0.24, 4.18))],
            [0.076, 0.050, 0.028],
        ),
        (
            [Vector((-0.54, -0.34, 2.54)), Vector((-0.44, -0.14, 3.38)), Vector((-0.38, 0.06, 4.12))],
            [0.076, 0.050, 0.028],
        ),
    ]
    for pts, rads in boughs:
        add_swept_tube(bm_wood, sample_spline(pts, steps_per_seg=3), rads, sides=7)

    for v in bm_wood.verts:
        if v.co.z > 0.05:
            g = organic_field(v.co * 1.4, 3.1) * 0.022
            v.co.x += g
            v.co.y -= g * 0.75

    create_mesh_object("OakTrunk", bm_wood, bark_mat, smooth_all=True)

    sub_crowns = [
        (Vector((0.02, 0.02, 4.24)), Vector((1.18, 1.12, 0.88)), 26, 1.14),
        (Vector((0.00, 0.00, 3.48)), Vector((0.88, 0.84, 0.66)), 14, 1.06),
        (Vector((1.16, -0.70, 3.36)), Vector((0.92, 0.86, 0.72)), 15, 1.04),
        (Vector((-1.14, -0.68, 3.44)), Vector((0.92, 0.86, 0.72)), 15, 1.04),
        (Vector((-1.04, 0.98, 3.54)), Vector((0.92, 0.88, 0.72)), 15, 1.04),
        (Vector((1.06, 0.94, 3.60)), Vector((0.90, 0.86, 0.72)), 14, 1.04),
        (Vector((0.08, -0.98, 3.44)), Vector((0.84, 0.80, 0.66)), 12, 1.00),
        (Vector((1.12, 0.22, 3.76)), Vector((0.80, 0.76, 0.66)), 10, 0.96),
        (Vector((-1.10, 0.24, 3.80)), Vector((0.80, 0.76, 0.66)), 10, 0.96),
    ]

    bm_cards = bmesh.new()
    uv_layer = bm_cards.loops.layers.uv.new("UVMap")
    golden_angle = math.pi * (3.0 - math.sqrt(5.0))
    card_idx = 0

    for sc_idx, (sc_center, sc_rad, n_cards, base_scale) in enumerate(sub_crowns):
        for k in range(n_cards):
            t = (k + 0.5) / float(n_cards)
            z_unit = 0.90 - 1.50 * t
            r_ring = math.sqrt(max(0.02, 1.0 - z_unit * z_unit))
            theta = k * golden_angle + sc_idx * 1.37
            local_dir = Vector((math.cos(theta) * r_ring, math.sin(theta) * r_ring, z_unit))

            radial_depth = 0.62 + 0.34 * ((k % 3) / 2.0)
            pos = sc_center + Vector(
                (
                    local_dir.x * sc_rad.x * radial_depth,
                    local_dir.y * sc_rad.y * radial_depth,
                    local_dir.z * sc_rad.z * radial_depth,
                )
            )
            out_dir = Vector((pos.x * 0.85, pos.y * 0.85, (pos.z - 3.35) * 1.15 + 0.28))
            if out_dir.length < 1e-4:
                out_dir = Vector((0.0, 0.0, 1.0))

            roll = math.sin(card_idx * 2.13 + sc_idx) * 1.15
            pitch = -0.18 + 0.36 * math.cos(card_idx * 1.71 + sc_idx * 0.7)
            right_d, up_d, norm_d = card_basis_from_direction(out_dir, roll, pitch)

            scale_var = 0.86 + 0.28 * (0.5 + 0.5 * math.sin(card_idx * 3.17))
            w = base_scale * scale_var
            h = base_scale * scale_var * (0.94 + 0.12 * math.cos(card_idx * 2.41))
            cup = 0.10 * w
            arch = 0.08 * h

            add_curved_foliage_card(
                bm_cards,
                uv_layer,
                pos,
                right_d,
                up_d,
                norm_d,
                w,
                h,
                cup,
                arch,
                droop=0.03,
                v_anchor=0.5,
                flip_u=(card_idx % 2 == 1),
                mat_index=0,
            )
            card_idx += 1

    foliage_obj = create_mesh_object("OakLeafCanopy", bm_cards, foliage_mat, smooth_all=True)

    proxy_spheres = [
        (sc_center, Vector((sc_rad.x * 1.28, sc_rad.y * 1.28, sc_rad.z * 1.28)))
        for sc_center, sc_rad, _, _ in sub_crowns
    ]
    apply_canopy_proxy_normals(foliage_obj, proxy_spheres, mix_factor=0.88)

    min_v, max_v = compute_scene_bounds()
    scale_f = 5.40 / (max_v.z - min_v.z)
    for obj in bpy.context.scene.objects:
        obj.location *= scale_f
        obj.scale *= scale_f

    return export_current_glb("tree_oak.glb", center_xy=True, export_texcoords=True)


def build_tree_pine() -> tuple[str, int, Vector]:
    reset_scene()
    cedar_bark = make_material("CedarBarkMat", 0x5B3F2F, roughness=0.90, specular=0.14)
    foliage_mat = make_foliage_card_material("PineFoliageCardMat", "foliage_pine.png", roughness=0.88, alpha_cutoff=0.45)

    def trunk_lean(z: float) -> tuple[float, float]:
        t = z / 6.0
        return (0.05 * math.sin(t * math.pi * 1.1), -0.035 * math.sin(t * math.pi * 0.85))

    bm_trunk = bmesh.new()
    ctrl = []
    for k in range(8):
        zz = (k / 7.0) * 5.55
        lx, ly = trunk_lean(zz)
        ctrl.append(Vector((lx, ly, zz)))
    add_swept_tube(
        bm_trunk,
        sample_spline(ctrl, steps_per_seg=2),
        [0.33, 0.21, 0.165, 0.135, 0.105, 0.080, 0.050, 0.020],
        sides=10,
        flute_count=5,
        flute_amp=0.18,
        flute_twist=1.2,
        flat_ground_start=True,
    )

    for w_z, n_limbs, limb_len in ((1.35, 6, 0.88), (2.05, 6, 0.74), (2.75, 5, 0.60), (3.45, 5, 0.46)):
        cx, cy = trunk_lean(w_z)
        for k in range(n_limbs):
            ang = (k / float(n_limbs)) * math.tau + w_z * 0.85
            ca, sa = math.cos(ang), math.sin(ang)
            pts = [
                Vector((cx, cy, w_z)),
                Vector((cx + ca * limb_len * 0.55, cy + sa * limb_len * 0.55, w_z - 0.10)),
                Vector((cx + ca * limb_len, cy + sa * limb_len, w_z - 0.16)),
            ]
            add_swept_tube(bm_trunk, pts, [0.055, 0.036, 0.018], sides=6)

    create_mesh_object("CedarTrunk", bm_trunk, cedar_bark, smooth_all=True)

    bm_cards = bmesh.new()
    uv_layer = bm_cards.loops.layers.uv.new("UVMap")

    whorls = [
        (1.32, 9, 1.84, 1.14, 0.25, 0.15),
        (1.92, 9, 1.68, 1.06, 0.23, 0.58),
        (2.50, 8, 1.50, 0.98, 0.21, 1.05),
        (3.06, 8, 1.32, 0.90, 0.19, 1.62),
        (3.58, 7, 1.14, 0.84, 0.17, 2.20),
        (4.06, 7, 0.98, 0.76, 0.15, 2.82),
        (4.50, 7, 0.82, 0.66, 0.13, 3.45),
        (4.92, 6, 0.66, 0.56, 0.11, 4.10),
        (5.28, 6, 0.50, 0.44, 0.08, 4.72),
        (5.58, 5, 0.34, 0.32, 0.05, 5.30),
    ]

    card_idx = 0
    for w_idx, (z_h, n_boughs, b_len, b_w, droop, phase) in enumerate(whorls):
        cx, cy = trunk_lean(z_h)
        for k in range(n_boughs):
            ang = phase + (k / float(n_boughs)) * math.tau + 0.11 * math.sin(w_idx * 3.1 + k * 2.3)
            ca, sa = math.cos(ang), math.sin(ang)
            len_var = 0.88 + 0.22 * (0.5 + 0.5 * math.sin(w_idx * 4.7 + k * 1.9))
            z_jit = 0.05 * math.cos(w_idx * 2.9 + k * 3.1)
            origin = Vector((cx + ca * 0.02, cy + sa * 0.02, z_h + z_jit))

            z_pitch = -0.22 - 0.08 * (1.0 - w_idx / 10.0) if w_idx < 8 else (0.12 if w_idx == 8 else 0.42)
            out_vec = Vector((ca, sa, z_pitch)).normalized()
            side_vec = Vector((-sa, ca, 0.0))
            norm_vec = side_vec.cross(out_vec).normalized()
            if norm_vec.z < 0.0:
                norm_vec = -norm_vec

            roll = 0.26 * math.sin(card_idx * 2.1)
            cr, sr = math.cos(roll), math.sin(roll)
            r_dir = (side_vec * cr + norm_vec * sr).normalized()
            n_dir = (-side_vec * sr + norm_vec * cr).normalized()

            add_curved_foliage_card(
                bm_cards,
                uv_layer,
                origin,
                r_dir,
                out_vec,
                n_dir,
                b_w * len_var,
                b_len * len_var,
                cup=0.14 * b_w,
                arch=0.16 * b_len,
                droop=droop,
                v_anchor=0.0,
                flip_u=(card_idx % 2 == 1),
                mat_index=0,
            )
            card_idx += 1

            if w_idx < 7:
                ang2 = ang + (math.pi / float(n_boughs)) * 0.82
                ca2, sa2 = math.cos(ang2), math.sin(ang2)
                orig2 = Vector((cx + ca2 * 0.02, cy + sa2 * 0.02, z_h + 0.20 + z_jit * 0.5))
                out2 = Vector((ca2, sa2, 0.10 - 0.03 * w_idx)).normalized()
                side2 = Vector((-sa2, ca2, 0.0))
                norm2 = side2.cross(out2).normalized()
                if norm2.z < 0.0:
                    norm2 = -norm2
                roll2 = 0.42 if (k % 2 == 0) else -0.42
                cr2, sr2 = math.cos(roll2), math.sin(roll2)
                r2 = (side2 * cr2 + norm2 * sr2).normalized()
                n2 = (-side2 * sr2 + norm2 * cr2).normalized()

                add_curved_foliage_card(
                    bm_cards,
                    uv_layer,
                    orig2,
                    r2,
                    out2,
                    n2,
                    b_w * 0.82 * len_var,
                    b_len * 0.80 * len_var,
                    cup=0.12 * b_w,
                    arch=0.14 * b_len,
                    droop=droop * 0.72,
                    v_anchor=0.0,
                    flip_u=(card_idx % 2 == 0),
                    mat_index=0,
                )
                card_idx += 1

    tx, ty = trunk_lean(5.52)
    for k in range(4):
        ang = (k / 4.0) * math.tau + 0.4
        ca, sa = math.cos(ang), math.sin(ang)
        up_vec = Vector((ca * 0.14, sa * 0.14, 0.99)).normalized()
        side_vec = Vector((-sa, ca, 0.0))
        norm_vec = side_vec.cross(up_vec).normalized()
        add_curved_foliage_card(
            bm_cards,
            uv_layer,
            Vector((tx, ty, 5.42)),
            side_vec,
            up_vec,
            norm_vec,
            0.28,
            0.60,
            cup=0.04,
            arch=0.03,
            droop=0.02,
            v_anchor=0.0,
            flip_u=(k % 2 == 1),
            mat_index=0,
        )

    foliage_obj = create_mesh_object("PineNeedleCanopy", bm_cards, foliage_mat, smooth_all=True)

    pine_proxies = [
        (Vector((0.03, -0.02, 1.90)), Vector((1.95, 1.95, 1.25))),
        (Vector((0.04, -0.03, 3.05)), Vector((1.50, 1.50, 1.25))),
        (Vector((0.04, -0.03, 4.20)), Vector((1.02, 1.02, 1.15))),
        (Vector((0.02, -0.02, 5.25)), Vector((0.56, 0.56, 0.85))),
    ]
    apply_canopy_proxy_normals(foliage_obj, pine_proxies, mix_factor=0.86)

    min_v, max_v = compute_scene_bounds()
    scale_f = 6.00 / (max_v.z - min_v.z)
    for obj in bpy.context.scene.objects:
        obj.location *= scale_f
        obj.scale *= scale_f

    return export_current_glb("tree_pine.glb", center_xy=True, export_texcoords=True)


def build_bush() -> tuple[str, int, Vector]:
    reset_scene()
    wood_mat = make_material("BushWoodMat", 0x4E3B2C, roughness=0.92, specular=0.14)
    foliage_mat = make_foliage_card_material("BushFoliageCardMat", "foliage_bush.png", roughness=0.88, alpha_cutoff=0.45)

    bm_wood = bmesh.new()
    for k in range(6):
        a = (k / 6.0) * math.tau + 0.25
        ca, sa = math.cos(a), math.sin(a)
        pts = [
            Vector((ca * 0.04, sa * 0.04, 0.0)),
            Vector((ca * 0.18, sa * 0.18, 0.20)),
            Vector((ca * 0.36, sa * 0.36, 0.42)),
        ]
        add_swept_tube(bm_wood, pts, [0.042, 0.030, 0.018], sides=6, flat_ground_start=True)
    create_mesh_object("BushStems", bm_wood, wood_mat, smooth_all=True)

    bm_cards = bmesh.new()
    uv_layer = bm_cards.loops.layers.uv.new("UVMap")
    golden_angle = math.pi * (3.0 - math.sqrt(5.0))

    tiers = [
        (16, 0.62, 0.60, 0.28, 0.08, 0.62, 0.62, 0.18),
        (16, 0.46, 0.44, 0.50, 0.09, 0.60, 0.60, 0.48),
        (10, 0.26, 0.25, 0.68, 0.07, 0.54, 0.54, 0.82),
        (4, 0.16, 0.16, 0.38, 0.10, 0.54, 0.54, 0.35),
    ]

    card_idx = 0
    for t_idx, (count, rx, ry, z_mid, z_var, base_w, base_h, up_bias) in enumerate(tiers):
        for k in range(count):
            ang = k * golden_angle + t_idx * 1.15
            ca, sa = math.cos(ang), math.sin(ang)
            r_jit = 0.86 + 0.26 * (0.5 + 0.5 * math.sin(card_idx * 2.7))
            pos = Vector(
                (
                    ca * rx * r_jit,
                    sa * ry * r_jit,
                    z_mid + z_var * math.sin(card_idx * 3.1),
                )
            )
            out_dir = Vector((ca * 0.85, sa * 0.85, up_bias + 0.25 * math.cos(card_idx * 1.9))).normalized()
            roll = math.sin(card_idx * 2.31) * 0.95
            pitch = -0.18 + 0.36 * math.cos(card_idx * 1.87)
            r_dir, u_dir, n_dir = card_basis_from_direction(out_dir, roll, pitch)

            sc = 0.86 + 0.28 * (0.5 + 0.5 * math.sin(card_idx * 3.5))
            w = base_w * sc
            h = base_h * sc
            add_curved_foliage_card(
                bm_cards,
                uv_layer,
                pos,
                r_dir,
                u_dir,
                n_dir,
                w,
                h,
                cup=0.15 * w,
                arch=0.11 * h,
                droop=0.04,
                v_anchor=0.5,
                flip_u=(card_idx % 2 == 1),
                mat_index=0,
            )
            card_idx += 1

    foliage_obj = create_mesh_object("BushLeafCanopy", bm_cards, foliage_mat, smooth_all=True)

    bush_proxies = [
        (Vector((0.0, 0.0, 0.42)), Vector((0.88, 0.86, 0.56))),
    ]
    apply_canopy_proxy_normals(foliage_obj, bush_proxies, mix_factor=0.88)

    min_v, max_v = compute_scene_bounds()
    dims = max_v - min_v
    scale_f = 1.06 / dims.z
    for obj in bpy.context.scene.objects:
        obj.location *= scale_f
        obj.scale *= scale_f

    return export_current_glb("bush.glb", center_xy=True, export_texcoords=True)


def car_roof_height(y: float) -> float:
    if y < -1.28:
        t = smoothstep(-1.375, -1.28, y)
        return 0.34 + 0.15 * (t ** 0.75)
    if y < -0.68:
        t = smoothstep(-1.28, -0.68, y)
        return 0.49 + 0.215 * t
    if y < -0.04:
        t = smoothstep(-0.68, -0.04, y)
        return 0.705 + 0.415 * math.sin(t * math.pi * 0.5)
    if y < 0.56:
        t = smoothstep(-0.04, 0.56, y)
        return 1.120 - 0.045 * (t * t)
    if y < 1.24:
        t = smoothstep(0.56, 1.24, y)
        return 1.075 - 0.285 * (t ** 1.18)
    t = smoothstep(1.24, 1.375, y)
    return 0.790 - 0.26 * (t ** 1.35)


def car_beltline_height(y: float) -> float:
    if y < -0.70:
        f = smoothstep(-1.375, -0.70, y)
        return 0.45 + 0.245 * (f ** 0.82)
    return 0.695 + 0.105 * smoothstep(-0.70, 1.32, y)


def car_plan_half_width(y: float) -> float:
    if y < -1.02:
        t = smoothstep(-1.375, -1.02, y)
        return 0.36 + 0.245 * (t ** 0.58)
    if y > 1.04:
        t = smoothstep(1.375, 1.04, y)
        return 0.42 + 0.185 * (t ** 0.62)
    waist = 0.012 * math.cos(((y + 0.05) / 0.85) * math.pi)
    return 0.605 - waist


def car_rocker_height(y: float) -> float:
    if y < -1.10:
        return 0.165 + 0.055 * (1.0 - smoothstep(-1.375, -1.10, y))
    if y > 1.08:
        return 0.165 + 0.085 * smoothstep(1.08, 1.375, y)
    return 0.165


def wheel_arch_cut_z(y: float) -> tuple[float, float]:
    r_arch = 0.298
    z_axle = 0.252
    best_z = 0.0
    flare = 0.0
    for y_ax in (-0.83, 0.83):
        dy = abs(y - y_ax)
        if dy < r_arch:
            arch_z = z_axle + math.sqrt(max(0.0, r_arch * r_arch - dy * dy))
            best_z = max(best_z, arch_z)
        if dy < r_arch + 0.13:
            w = 1.0 - smoothstep(r_arch - 0.05, r_arch + 0.13, dy)
            flare = max(flare, w)
    return best_z, flare


def build_car_wheel(
    name: str,
    axle_pos: Vector,
    is_right: bool,
    tire_mat: bpy.types.Material,
    rim_mat: bpy.types.Material,
    trim_mat: bpy.types.Material,
) -> bpy.types.Object:
    bm = bmesh.new()
    sign = 1.0 if is_right else -1.0
    r_outer = 0.252
    r_rim = 0.162
    half_w = 0.094
    radial_segs = 18

    profile = [
        (-half_w * 0.72, r_rim, 0),
        (-half_w, r_rim + 0.052, 0),
        (-half_w * 0.76, r_outer, 0),
        (0.0, r_outer + 0.004, 0),
        (half_w * 0.76, r_outer, 0),
        (half_w, r_rim + 0.052, 0),
        (half_w * 0.78, r_rim, 1),
        (half_w * 0.62, r_rim - 0.022, 2),
        (-half_w * 0.45, r_rim - 0.024, 2),
        (-half_w * 0.72, r_rim, 0),
    ]

    rings: list[list[bmesh.types.BMVert]] = []
    for px, pr, _ in profile[:-1]:
        ring: list[bmesh.types.BMVert] = []
        for s in range(radial_segs):
            ang = (s / float(radial_segs)) * math.tau
            x = sign * px
            y = math.cos(ang) * pr
            z = math.sin(ang) * pr
            ring.append(bm.verts.new(Vector((x, y, z))))
        rings.append(ring)

    n_prof = len(rings)
    for i in range(n_prof):
        inext = (i + 1) % n_prof
        m_slot = profile[i][2]
        for s in range(radial_segs):
            sn = (s + 1) % radial_segs
            v00 = rings[i][s]
            v01 = rings[i][sn]
            v11 = rings[inext][sn]
            v10 = rings[inext][s]
            f = bm.faces.new((v00, v01, v11, v10) if is_right else (v01, v00, v10, v11))
            f.material_index = m_slot
            f.smooth = True

    add_swept_tube(
        bm,
        [Vector((sign * (-half_w * 0.30), 0.0, 0.0)), Vector((sign * (half_w * 0.74), 0.0, 0.0))],
        [0.050, 0.044],
        sides=12,
        mat_index=1,
    )

    for sp in range(5):
        a = (sp / 5.0) * math.tau + 0.18
        dir_v = Vector((0.0, math.cos(a), math.sin(a)))
        p0 = Vector((sign * (half_w * 0.68), 0.0, 0.0)) + dir_v * 0.036
        p1 = Vector((sign * (half_w * 0.75), 0.0, 0.0)) + dir_v * (r_rim - 0.008)
        add_swept_tube(bm, [p0, p1], [0.022, 0.015], sides=6, scale_x=0.55, scale_y=1.15, mat_index=1)

    obj = create_mesh_object(name, bm, [tire_mat, rim_mat, trim_mat], smooth_all=True)
    obj.location = axle_pos
    return obj


def build_car() -> tuple[str, int, Vector]:
    reset_scene()
    paint_mat = make_material("CarPaintMat", 0x3A6282, roughness=0.25, metallic=0.34, specular=0.55)
    glass_mat = make_material("CabinGlassMat", 0x111A26, roughness=0.08, metallic=0.42, specular=0.65)
    trim_mat = make_material("MatteTrimMat", 0x1D1F24, roughness=0.66, metallic=0.10, specular=0.25)
    tire_mat = make_material("TireRubberMat", 0x18191D, roughness=0.86, metallic=0.02, specular=0.16)
    rim_mat = make_material("AlloyRimMat", 0xD2D7DE, roughness=0.24, metallic=0.82, specular=0.60)
    head_mat = make_material(
        "HeadlightMat",
        0xFFF6DF,
        roughness=0.16,
        emission_hex=0xFFE5A3,
        emission_strength=2.8,
    )
    tail_mat = make_material(
        "TaillightMat",
        0xD92B2B,
        roughness=0.20,
        emission_hex=0xE62E2E,
        emission_strength=2.8,
    )

    y_stations = [
        -1.365, -1.335, -1.26, -1.16, -1.02, -0.90, -0.83, -0.74, -0.66,
        -0.54, -0.34, -0.18, -0.04, 0.24, 0.56, 0.72,
        0.83, 0.94, 1.06, 1.18, 1.28, 1.345, 1.365,
    ]

    bm_body = bmesh.new()
    station_loops: list[list[bmesh.types.BMVert]] = []

    for y in y_stations:
        w_half = car_plan_half_width(y)
        z_roof = car_roof_height(y)
        z_belt = min(z_roof - 0.024, car_beltline_height(y))
        z_rocker = car_rocker_height(y)
        arch_z, flare_w = wheel_arch_cut_z(y)
        z_sill = max(z_rocker, arch_z)

        h_cab = max(0.024, z_roof - z_belt)
        cabin_t = smoothstep(-0.68, -0.28, y) * (1.0 - smoothstep(0.84, 1.20, y))
        side_win_recess = 0.012 * smoothstep(-0.60, -0.48, y) * (1.0 - smoothstep(0.88, 1.00, y))
        top_glass_w = (
            smoothstep(-0.68, -0.60, y) * (1.0 - smoothstep(-0.24, -0.18, y))
            + smoothstep(-0.10, -0.04, y) * (1.0 - smoothstep(0.54, 0.60, y))
            + smoothstep(0.68, 0.74, y) * (1.0 - smoothstep(1.12, 1.18, y))
        )
        top_recess = 0.006 * min(1.0, top_glass_w)

        w_roof = w_half * (0.80 - 0.11 * cabin_t)
        w_shoulder = w_half + 0.018 * flare_w
        w_arch_lip = w_half * 0.96 + 0.022 * flare_w
        w_inner_well = min(0.35, w_half * 0.62)

        z_lower_flank = z_sill + 0.36 * (z_belt - z_sill)
        z_mid_flank = z_sill + 0.72 * (z_belt - z_sill)

        w_win_low = w_half * (0.94 - 0.06 * cabin_t) - side_win_recess
        w_win_high = w_roof * 1.04 - side_win_recess * 0.85

        right_pts = [
            (0.0, 0.155),
            (w_inner_well, 0.165),
            (w_inner_well, z_sill),
            (w_arch_lip * 0.90, z_sill),
            (w_arch_lip, z_sill + 0.022),
            (w_shoulder * 0.99, max(z_sill + 0.04, z_lower_flank)),
            (w_shoulder * 1.01, max(z_sill + 0.065, z_mid_flank)),
            (w_shoulder * 0.975, z_belt),
            (w_half * (0.95 - 0.04 * cabin_t), z_belt + 0.05 * h_cab),
            (w_win_low, z_belt + 0.46 * h_cab),
            (w_win_high, z_belt + 0.88 * h_cab),
            (w_roof * 0.92, z_roof - 0.012 * (1.0 + cabin_t)),
            (w_roof * 0.68, z_roof - 0.005 - top_recess),
            (0.0, z_roof - top_recess),
        ]

        if y <= -1.355 or y >= 1.355:
            shrink = 0.76 if y < 0 else 0.82
            mid_z = 0.5 * (z_rocker + z_roof)
            right_pts = [(x * shrink, mid_z + (z - mid_z) * 0.72) for (x, z) in right_pts]

        full_ring_coords: list[tuple[float, float, float]] = []
        for x, z in right_pts:
            full_ring_coords.append((x, y, z))
        for x, z in reversed(right_pts[1:-1]):
            full_ring_coords.append((-x, y, z))

        loop = [bm_body.verts.new(Vector(c)) for c in full_ring_coords]
        station_loops.append(loop)

    n_right = len(right_pts)
    ring_len = len(station_loops[0])
    for i in range(len(station_loops) - 1):
        l0 = station_loops[i]
        l1 = station_loops[i + 1]
        y_mid = 0.5 * (y_stations[i] + y_stations[i + 1])
        for j in range(ring_len):
            jn = (j + 1) % ring_len
            f = bm_body.faces.new((l0[j], l0[jn], l1[jn], l1[j]))
            f.smooth = True

            strip = j if j < (n_right - 1) else (ring_len - 1 - j)
            is_under_or_well = strip <= 3
            is_front_lip = y_mid < -1.24 and strip <= 5
            is_rear_diffuser = y_mid > 1.24 and strip <= 5
            is_side_window = strip in (8, 9) and (-0.56 < y_mid < 0.96)
            is_windshield = strip in (11, 12) and (-0.66 < y_mid < -0.18)
            is_pano_roof = strip in (11, 12) and (-0.08 < y_mid < 0.58)
            is_rear_glass = strip in (11, 12) and (0.68 < y_mid < 1.16)

            if is_under_or_well or is_front_lip or is_rear_diffuser:
                f.material_index = 2
            elif is_side_window or is_windshield or is_pano_roof or is_rear_glass:
                f.material_index = 1
            else:
                f.material_index = 0

    for end_idx, flip in ((0, True), (-1, False)):
        end_loop = station_loops[end_idx]
        c_end = sum((v.co for v in end_loop), Vector((0.0, 0.0, 0.0))) / float(ring_len)
        c_end.y += -0.010 if end_idx == 0 else 0.010
        v_end = bm_body.verts.new(c_end)
        for j in range(ring_len):
            jn = (j + 1) % ring_len
            verts = (end_loop[jn], end_loop[j], v_end) if flip else (end_loop[j], end_loop[jn], v_end)
            f = bm_body.faces.new(verts)
            f.material_index = 2 if (j <= 4 or j >= ring_len - 4) else 0
            f.smooth = True

    create_mesh_object("CarBody", bm_body, [paint_mat, glass_mat, trim_mat], smooth_all=True)

    bm_details = bmesh.new()
    for sx in (-1.0, 1.0):
        add_swept_tube(
            bm_details,
            [Vector((sx * 0.535, -0.50, 0.72)), Vector((sx * 0.595, -0.51, 0.742))],
            [0.016, 0.013],
            sides=6,
            mat_index=2,
        )
        add_swept_tube(
            bm_details,
            [Vector((sx * 0.578, -0.542, 0.748)), Vector((sx * 0.625, -0.510, 0.750))],
            [0.028, 0.024],
            sides=8,
            scale_x=0.80,
            scale_y=1.15,
            mat_index=0,
        )
        hl_pts = sample_spline(
            [
                Vector((sx * 0.24, -1.348, 0.464)),
                Vector((sx * 0.39, -1.318, 0.482)),
                Vector((sx * 0.50, -1.235, 0.510)),
            ],
            steps_per_seg=3,
        )
        add_swept_tube(bm_details, hl_pts, [0.022, 0.030, 0.020], sides=8, scale_x=1.20, scale_y=0.65, mat_index=3)

    tail_bar = sample_spline(
        [
            Vector((-0.51, 1.245, 0.675)),
            Vector((-0.42, 1.338, 0.672)),
            Vector((0.0, 1.358, 0.675)),
            Vector((0.42, 1.338, 0.672)),
            Vector((0.51, 1.245, 0.675)),
        ],
        steps_per_seg=3,
    )
    add_swept_tube(bm_details, tail_bar, [0.018, 0.026, 0.024, 0.026, 0.018], sides=8, scale_x=1.10, scale_y=0.65, mat_index=4)

    create_mesh_object(
        "CarDetails",
        bm_details,
        [paint_mat, glass_mat, trim_mat, head_mat, tail_mat],
        smooth_all=True,
    )

    w_fl = build_car_wheel("Wheel_FL", Vector((-0.530, -0.83, 0.252)), False, tire_mat, rim_mat, trim_mat)
    w_fr = build_car_wheel("Wheel_FR", Vector((0.530, -0.83, 0.252)), True, tire_mat, rim_mat, trim_mat)
    w_rl = bpy.data.objects.new("Wheel_RL", w_fl.data)
    w_rl.location = Vector((-0.530, 0.83, 0.252))
    bpy.context.collection.objects.link(w_rl)
    w_rr = bpy.data.objects.new("Wheel_RR", w_fr.data)
    w_rr.location = Vector((0.530, 0.83, 0.252))
    bpy.context.collection.objects.link(w_rr)

    min_v, max_v = ground_and_center_scene(center_xy=True)
    dims = max_v - min_v
    sx = 1.28 / dims.x
    sy = 2.75 / dims.y
    sz = 1.12 / dims.z
    for obj in bpy.context.scene.objects:
        obj.location.x *= sx
        obj.location.y *= sy
        obj.location.z *= sz
        obj.scale.x *= sx
        obj.scale.y *= sy
        obj.scale.z *= sz

    return export_current_glb("car.glb", center_xy=True)


def build_bench() -> tuple[str, int, Vector]:
    reset_scene()
    teak_warm = make_material("BenchTeakWarmMat", 0x9E6C44, roughness=0.64, specular=0.22)
    teak_honey = make_material("BenchTeakHoneyMat", 0xAD7B50, roughness=0.62, specular=0.22)
    steel_mat = make_material("BlackenedSteelMat", 0x22252A, roughness=0.46, metallic=0.72, specular=0.45)

    bm_slats = bmesh.new()
    slat_specs = [
        ((-0.270, 0.414), -18.0, 0.068, 0.026, 0),
        ((-0.184, 0.432), -4.0, 0.068, 0.026, 1),
        ((-0.094, 0.428), 4.0, 0.068, 0.026, 0),
        ((-0.004, 0.418), 7.0, 0.068, 0.026, 1),
        ((0.084, 0.416), 2.0, 0.068, 0.026, 0),
        ((0.168, 0.514), 76.0, 0.070, 0.025, 1),
        ((0.208, 0.606), 72.0, 0.070, 0.025, 0),
        ((0.252, 0.698), 68.0, 0.070, 0.025, 1),
        ((0.300, 0.790), 65.0, 0.076, 0.026, 0),
    ]
    for (cy, cz), tilt_deg, width, thick, m_idx in slat_specs:
        add_beveled_box(
            bm_slats,
            Vector((0.0, cy, cz)),
            (1.84, width, thick),
            bevel=0.006,
            rot_euler=(math.radians(tilt_deg), 0.0, 0.0),
            mat_index=m_idx,
            smooth=False,
        )
    create_mesh_object("BenchTeakSlats", bm_slats, [teak_warm, teak_honey])

    bm_frame = bmesh.new()
    for sx in (-1.0, 1.0):
        fx = sx * 0.74
        for fy in (-0.255, 0.255):
            add_beveled_box(bm_frame, Vector((fx, fy, 0.012)), (0.075, 0.11, 0.024), bevel=0.004, mat_index=0)

        front_leg = sample_spline(
            [
                Vector((fx, -0.255, 0.02)),
                Vector((fx, -0.245, 0.22)),
                Vector((fx, -0.275, 0.398)),
            ],
            steps_per_seg=4,
        )
        add_swept_tube(bm_frame, front_leg, [0.022, 0.020, 0.019], sides=8, scale_x=0.68, scale_y=1.35)

        rear_leg = sample_spline(
            [
                Vector((fx, 0.255, 0.02)),
                Vector((fx, 0.200, 0.21)),
                Vector((fx, 0.145, 0.405)),
                Vector((fx, 0.200, 0.585)),
                Vector((fx, 0.310, 0.810)),
            ],
            steps_per_seg=4,
        )
        add_swept_tube(bm_frame, rear_leg, [0.024, 0.022, 0.022, 0.020, 0.018], sides=8, scale_x=0.68, scale_y=1.35)

        seat_rail = sample_spline(
            [
                Vector((fx, -0.285, 0.395)),
                Vector((fx, -0.140, 0.406)),
                Vector((fx, 0.020, 0.396)),
                Vector((fx, 0.148, 0.404)),
            ],
            steps_per_seg=4,
        )
        add_swept_tube(bm_frame, seat_rail, [0.018, 0.019, 0.019, 0.020], sides=8, scale_x=0.72, scale_y=1.28)

        arm_loop = sample_spline(
            [
                Vector((fx, 0.225, 0.625)),
                Vector((sx * 0.805, 0.04, 0.618)),
                Vector((sx * 0.820, -0.20, 0.605)),
                Vector((sx * 0.800, -0.295, 0.520)),
                Vector((fx, -0.268, 0.400)),
            ],
            steps_per_seg=4,
        )
        add_swept_tube(bm_frame, arm_loop, [0.018, 0.022, 0.022, 0.019, 0.018], sides=8, scale_x=1.25, scale_y=0.68)

        brace = [Vector((fx, -0.245, 0.175)), Vector((fx, 0.205, 0.175))]
        add_swept_tube(bm_frame, brace, [0.013, 0.013], sides=8)

    add_swept_tube(bm_frame, [Vector((-0.74, -0.02, 0.175)), Vector((0.74, -0.02, 0.175))], [0.014, 0.014], sides=8)
    center_rib = sample_spline(
        [
            Vector((0.0, -0.265, 0.395)),
            Vector((0.0, -0.05, 0.402)),
            Vector((0.0, 0.145, 0.404)),
            Vector((0.0, 0.220, 0.60)),
            Vector((0.0, 0.302, 0.78)),
        ],
        steps_per_seg=3,
    )
    add_swept_tube(bm_frame, center_rib, [0.014, 0.015, 0.016, 0.015, 0.013], sides=6)
    add_swept_tube(bm_frame, [Vector((0.0, -0.02, 0.175)), Vector((0.0, 0.04, 0.400))], [0.013, 0.013], sides=6)

    create_mesh_object("BenchSteelFrame", bm_frame, steel_mat, smooth_all=True)

    min_v, max_v = ground_and_center_scene(center_xy=True)
    dims = max_v - min_v
    sx = 1.85 / dims.x
    sy = 0.68 / dims.y
    sz = 0.84 / dims.z
    for obj in bpy.context.scene.objects:
        obj.location.x *= sx
        obj.location.y *= sy
        obj.location.z *= sz
        obj.scale.x *= sx
        obj.scale.y *= sy
        obj.scale.z *= sz

    return export_current_glb("bench.glb")


def build_lamp_post() -> tuple[str, int, Vector]:
    reset_scene()
    plinth_mat = make_material("LampStonePlinthMat", 0x5A5B5F, roughness=0.86, specular=0.18)
    bronze_mat = make_material("DarkBronzeMat", 0x2A2623, roughness=0.38, metallic=0.78, specular=0.45)
    brass_mat = make_material("BrushedBrassMat", 0x8F764E, roughness=0.34, metallic=0.82, specular=0.55)
    glass_mat = make_material("LanternGlassMat", 0xEFE7D6, roughness=0.22, metallic=0.04, specular=0.45, alpha=0.46)
    bulb_mat = make_material(
        "LanternBulbMat",
        0xFFE4AE,
        roughness=0.16,
        emission_hex=0xFFD382,
        emission_strength=5.4,
    )

    bm_plinth = bmesh.new()
    plinth_prof = [
        (0.0, 0.0),
        (0.24, 0.0),
        (0.24, 0.09),
        (0.21, 0.12),
        (0.20, 0.24),
        (0.16, 0.28),
        (0.0, 0.28),
    ]
    add_revolved_profile(bm_plinth, (0.0, 0.0), plinth_prof, sides=8, smooth=False)
    create_mesh_object("LampStonePlinth", bm_plinth, plinth_mat, smooth_all=False)

    bm_pole = bmesh.new()
    pole_profile = [
        (0.0, 0.27),
        (0.132, 0.27),
        (0.128, 0.32),
        (0.105, 0.36),
        (0.088, 0.88),
        (0.098, 0.91),
        (0.098, 0.94),
        (0.074, 0.97),
        (0.056, 2.58),
        (0.072, 2.61),
        (0.072, 2.65),
        (0.050, 2.69),
        (0.0, 2.70),
    ]
    add_revolved_profile(
        bm_pole,
        (0.0, 0.0),
        pole_profile,
        sides=16,
        flutes=8,
        flute_amp=0.045,
        flute_z_range=(0.36, 0.88),
        mat_index=0,
    )

    collar_prof = [
        (0.0, 0.905),
        (0.102, 0.905),
        (0.102, 0.945),
        (0.0, 0.945),
    ]
    add_revolved_profile(bm_pole, (0.0, 0.0), collar_prof, sides=16, mat_index=1)

    arm_pts = sample_spline(
        [
            Vector((0.0, 0.0, 2.68)),
            Vector((0.0, -0.02, 3.06)),
            Vector((0.0, -0.16, 3.34)),
            Vector((0.0, -0.36, 3.40)),
            Vector((0.0, -0.52, 3.30)),
            Vector((0.0, -0.56, 3.16)),
        ],
        steps_per_seg=4,
    )
    add_swept_tube(bm_pole, arm_pts, [0.042, 0.036, 0.032, 0.028, 0.026, 0.024], sides=12, mat_index=0)

    gusset_pts = [
        Vector((0.0, -0.04, 2.52)),
        Vector((0.0, -0.18, 2.98)),
        Vector((0.0, -0.34, 3.36)),
    ]
    add_swept_tube(bm_pole, sample_spline(gusset_pts, steps_per_seg=3), [0.015, 0.013, 0.014], sides=8, mat_index=0)

    lantern_xy = (0.0, -0.56)
    hood_profile = [
        (0.0, 3.21),
        (0.032, 3.19),
        (0.056, 3.14),
        (0.145, 3.095),
        (0.245, 3.045),
        (0.245, 3.025),
        (0.185, 3.025),
        (0.165, 3.045),
        (0.0, 3.055),
    ]
    add_revolved_profile(bm_pole, lantern_xy, hood_profile, sides=20, mat_index=0)

    cap_ring = [
        (0.0, 3.145),
        (0.062, 3.145),
        (0.062, 3.170),
        (0.0, 3.170),
    ]
    add_revolved_profile(bm_pole, lantern_xy, cap_ring, sides=16, mat_index=1)

    bottom_ring = [
        (0.0, 2.66),
        (0.036, 2.68),
        (0.125, 2.715),
        (0.125, 2.735),
        (0.105, 2.735),
        (0.0, 2.725),
    ]
    add_revolved_profile(bm_pole, lantern_xy, bottom_ring, sides=18, mat_index=0)

    for k in range(3):
        ang = math.radians(30.0 + k * 120.0)
        ca, sa = math.cos(ang), math.sin(ang)
        rib_pts = [
            Vector((lantern_xy[0] + ca * 0.148, lantern_xy[1] + sa * 0.148, 3.030)),
            Vector((lantern_xy[0] + ca * 0.122, lantern_xy[1] + sa * 0.122, 2.728)),
        ]
        add_swept_tube(bm_pole, rib_pts, [0.009, 0.009], sides=6, mat_index=0)

    create_mesh_object("LampPostBronze", bm_pole, [bronze_mat, brass_mat], smooth_all=True)

    bm_glass = bmesh.new()
    glass_profile = [
        (0.0, 2.732),
        (0.106, 2.732),
        (0.118, 2.885),
        (0.126, 3.035),
        (0.0, 3.035),
    ]
    add_revolved_profile(bm_glass, lantern_xy, glass_profile, sides=18)
    create_mesh_object("LampLanternGlass", bm_glass, glass_mat, smooth_all=True)

    bm_bulb = bmesh.new()
    bulb_profile = [
        (0.0, 2.80),
        (0.042, 2.82),
        (0.058, 2.88),
        (0.052, 2.96),
        (0.030, 3.03),
        (0.0, 3.04),
    ]
    add_revolved_profile(bm_bulb, lantern_xy, bulb_profile, sides=14)
    create_mesh_object("LampEmissiveBulb", bm_bulb, bulb_mat, smooth_all=True)

    min_v, max_v = compute_scene_bounds()
    dz = -min_v.z
    for obj in bpy.context.scene.objects:
        obj.location.z += dz
    min_v, max_v = compute_scene_bounds()
    scale_f = 3.40 / (max_v.z - min_v.z)
    for obj in bpy.context.scene.objects:
        obj.location *= scale_f
        obj.scale *= scale_f

    return export_current_glb("lamp_post.glb", center_xy=False)


def build_fountain() -> tuple[str, int, Vector]:
    reset_scene()
    stone_mat = make_material("LimestoneMat", 0xA49E92, roughness=0.84, specular=0.18)
    stone_dark = make_material("LimestoneDarkMat", 0x7D776D, roughness=0.80, specular=0.20)
    water_mat = make_material(
        "WaterMat",
        0x265C6B,
        roughness=0.09,
        metallic=0.22,
        specular=0.65,
        emission_hex=0x0E3A47,
        emission_strength=0.18,
    )
    cascade_mat = make_material("WaterCascadeMat", 0xD6EEF4, roughness=0.14, specular=0.55, alpha=0.52)
    bronze_mat = make_material("FountainBronzeMat", 0x3C342B, roughness=0.38, metallic=0.80, specular=0.50)

    bm_stone = bmesh.new()
    basin_profile = [
        (0.0, 0.0),
        (2.30, 0.0),
        (2.30, 0.08),
        (2.22, 0.11),
        (2.18, 0.42),
        (2.26, 0.45),
        (2.28, 0.51),
        (2.24, 0.54),
        (1.96, 0.54),
        (1.93, 0.51),
        (1.93, 0.16),
        (0.0, 0.16),
    ]
    add_revolved_profile(bm_stone, (0.0, 0.0), basin_profile, sides=32, mat_index=0)

    for k in range(16):
        ang = (k / 16.0) * math.tau
        px = math.cos(ang) * 2.20
        py = math.sin(ang) * 2.20
        add_beveled_box(
            bm_stone,
            Vector((px, py, 0.27)),
            (0.06, 0.14, 0.30),
            bevel=0.008,
            rot_euler=(0.0, 0.0, ang),
            mat_index=1,
        )

    pedestal_profile = [
        (0.0, 0.15),
        (0.56, 0.15),
        (0.56, 0.26),
        (0.46, 0.32),
        (0.36, 0.40),
        (0.28, 0.72),
        (0.34, 0.77),
        (0.30, 0.82),
        (0.54, 0.88),
        (0.84, 0.97),
        (0.88, 1.03),
        (0.84, 1.06),
        (0.76, 1.06),
        (0.72, 0.99),
        (0.42, 0.93),
        (0.18, 0.93),
        (0.16, 1.24),
        (0.22, 1.29),
        (0.18, 1.34),
        (0.11, 1.38),
        (0.0, 1.38),
    ]
    add_revolved_profile(
        bm_stone,
        (0.0, 0.0),
        pedestal_profile,
        sides=24,
        flutes=12,
        flute_amp=0.04,
        flute_z_range=(0.40, 0.72),
        mat_index=0,
    )
    create_mesh_object("FountainLimestone", bm_stone, [stone_mat, stone_dark], smooth_all=True)

    bm_water = bmesh.new()
    main_pool = [
        (0.0, 0.38),
        (0.65, 0.388),
        (1.05, 0.376),
        (1.45, 0.384),
        (1.94, 0.378),
        (1.94, 0.355),
        (0.0, 0.355),
    ]
    add_revolved_profile(bm_water, (0.0, 0.0), main_pool, sides=32, mat_index=0)

    upper_pool = [
        (0.0, 1.01),
        (0.74, 1.01),
        (0.74, 0.98),
        (0.0, 0.98),
    ]
    add_revolved_profile(bm_water, (0.0, 0.0), upper_pool, sides=24, mat_index=0)
    create_mesh_object("FountainWater", bm_water, water_mat, smooth_all=True)

    bm_bronze = bmesh.new()
    spout_profile = [
        (0.0, 1.36),
        (0.11, 1.36),
        (0.09, 1.41),
        (0.055, 1.46),
        (0.068, 1.50),
        (0.045, 1.56),
        (0.022, 1.60),
        (0.0, 1.60),
    ]
    add_revolved_profile(bm_bronze, (0.0, 0.0), spout_profile, sides=16, mat_index=0)
    for k in range(4):
        ang = (k / 4.0) * math.tau + 0.4
        ca, sa = math.cos(ang), math.sin(ang)
        nozzle_pts = [
            Vector((ca * 0.06, sa * 0.06, 1.44)),
            Vector((ca * 0.14, sa * 0.14, 1.43)),
        ]
        add_swept_tube(bm_bronze, nozzle_pts, [0.016, 0.011], sides=8, mat_index=0)
    create_mesh_object("FountainBronzeSpout", bm_bronze, bronze_mat, smooth_all=True)

    bm_cascade = bmesh.new()
    for k in range(4):
        ang = (k / 4.0) * math.tau + 0.4
        ca, sa = math.cos(ang), math.sin(ang)
        arc_top = sample_spline(
            [
                Vector((ca * 0.14, sa * 0.14, 1.43)),
                Vector((ca * 0.34, sa * 0.34, 1.38)),
                Vector((ca * 0.52, sa * 0.52, 1.22)),
                Vector((ca * 0.60, sa * 0.60, 1.00)),
            ],
            steps_per_seg=3,
        )
        add_swept_tube(bm_cascade, arc_top, [0.011, 0.015, 0.019, 0.026], sides=6, mat_index=0)

    for k in range(6):
        ang = (k / 6.0) * math.tau + 0.15
        ca, sa = math.cos(ang), math.sin(ang)
        arc_low = sample_spline(
            [
                Vector((ca * 0.86, sa * 0.86, 1.03)),
                Vector((ca * 1.08, sa * 1.08, 0.90)),
                Vector((ca * 1.24, sa * 1.24, 0.66)),
                Vector((ca * 1.32, sa * 1.32, 0.38)),
            ],
            steps_per_seg=3,
        )
        add_swept_tube(bm_cascade, arc_low, [0.016, 0.022, 0.028, 0.036], sides=6, mat_index=0)
    create_mesh_object("FountainWaterArcs", bm_cascade, cascade_mat, smooth_all=True)

    return export_current_glb("fountain.glb", center_xy=True)


def build_pergola() -> tuple[str, int, Vector]:
    reset_scene()
    stone_mat = make_material("PavilionStoneMat", 0x8F8A80, roughness=0.86, specular=0.18)
    deck_mat = make_material("CedarDeckMat", 0x946D4B, roughness=0.76, specular=0.20)
    cedar_mat = make_material("CedarTimberMat", 0x765035, roughness=0.72, specular=0.20)
    steel_mat = make_material("SteelBracketMat", 0x24272C, roughness=0.45, metallic=0.74, specular=0.45)
    shade_mat = make_material("LanternShadeMat", 0xF3EAD8, roughness=0.26, specular=0.40, alpha=0.52)
    bulb_mat = make_material(
        "PergolaBulbMat",
        0xFFE4AA,
        roughness=0.18,
        emission_hex=0xFFBD59,
        emission_strength=3.4,
    )

    bm_arch = bmesh.new()
    add_beveled_box(bm_arch, Vector((0.0, 0.0, 0.03)), (4.26, 3.06, 0.06), bevel=0.0, mat_index=0)
    add_beveled_box(bm_arch, Vector((0.0, 0.0, 0.105)), (4.40, 3.20, 0.11), bevel=0.015, mat_index=0)

    n_boards = 10
    board_d = 2.86 / float(n_boards)
    for i in range(n_boards):
        by = -1.43 + (i + 0.5) * board_d
        add_beveled_box(
            bm_arch,
            Vector((0.0, by, 0.182)),
            (4.12, board_d - 0.018, 0.044),
            bevel=0.0,
            mat_index=1,
        )

    post_coords = [(-1.82, -1.22), (1.82, -1.22), (-1.82, 1.22), (1.82, 1.22)]
    for px, py in post_coords:
        add_beveled_box(bm_arch, Vector((px, py, 0.235)), (0.195, 0.195, 0.07), bevel=0.0, mat_index=3)
        add_beveled_box(bm_arch, Vector((px, py, 1.52)), (0.155, 0.155, 2.58), bevel=0.010, mat_index=2)
        add_beveled_box(bm_arch, Vector((px, py, 2.74)), (0.185, 0.185, 0.08), bevel=0.0, mat_index=3)

        sx = -1.0 if px > 0 else 1.0
        sy = -1.0 if py > 0 else 1.0
        add_beveled_box(
            bm_arch,
            Vector((px + sx * 0.28, py, 2.52)),
            (0.66, 0.095, 0.095),
            bevel=0.0,
            rot_euler=(0.0, sx * math.radians(-42.0), 0.0),
            mat_index=2,
        )
        add_beveled_box(
            bm_arch,
            Vector((px, py + sy * 0.26, 2.52)),
            (0.095, 0.62, 0.095),
            bevel=0.0,
            rot_euler=(sy * math.radians(42.0), 0.0, 0.0),
            mat_index=2,
        )

    for py in (-1.22, 1.22):
        add_beveled_box(bm_arch, Vector((0.0, py, 2.82)), (4.34, 0.15, 0.17), bevel=0.010, mat_index=2)
    for px in (-1.82, 1.82):
        add_beveled_box(bm_arch, Vector((px, 0.0, 2.82)), (0.15, 3.12, 0.16), bevel=0.010, mat_index=2)

    for i in range(-6, 7):
        lx = i * 0.335
        add_beveled_box(bm_arch, Vector((lx, 0.0, 2.95)), (0.068, 3.16, 0.11), bevel=0.0, mat_index=2)

    for py in (-0.72, 0.72):
        add_beveled_box(bm_arch, Vector((0.0, py, 2.87)), (3.80, 0.04, 0.04), bevel=0.0, mat_index=3)

    lantern_positions = [
        (-1.12, -0.72),
        (0.00, -0.72),
        (1.12, -0.72),
        (-1.12, 0.72),
        (0.00, 0.72),
        (1.12, 0.72),
    ]
    for lx, ly in lantern_positions:
        add_swept_tube(
            bm_arch,
            [Vector((lx, ly, 2.87)), Vector((lx, ly, 2.56))],
            [0.009, 0.009],
            sides=6,
            mat_index=3,
        )
        add_revolved_profile(
            bm_arch,
            (lx, ly),
            [(0.0, 2.57), (0.075, 2.55), (0.090, 2.52), (0.0, 2.52)],
            sides=12,
            mat_index=3,
        )
        add_revolved_profile(
            bm_arch,
            (lx, ly),
            [(0.0, 2.33), (0.062, 2.34), (0.062, 2.355), (0.0, 2.355)],
            sides=12,
            mat_index=3,
        )

    create_mesh_object("PergolaStructure", bm_arch, [stone_mat, deck_mat, cedar_mat, steel_mat])

    bm_shades = bmesh.new()
    bm_bulbs = bmesh.new()
    for lx, ly in lantern_positions:
        add_revolved_profile(
            bm_shades,
            (lx, ly),
            [(0.0, 2.355), (0.064, 2.355), (0.074, 2.44), (0.072, 2.525), (0.0, 2.525)],
            sides=12,
        )
        add_revolved_profile(
            bm_bulbs,
            (lx, ly),
            [(0.0, 2.39), (0.032, 2.41), (0.036, 2.45), (0.026, 2.495), (0.0, 2.505)],
            sides=10,
        )
    create_mesh_object("PergolaLanternShades", bm_shades, shade_mat, smooth_all=True)
    create_mesh_object("PergolaLanternBulbs", bm_bulbs, bulb_mat, smooth_all=True)

    return export_current_glb("pergola.glb", center_xy=True)


def add_grass_blade(
    bm: bmesh.types.BMesh,
    base: Vector,
    azimuth: float,
    height: float,
    reach: float,
    width: float,
    mat_index: int,
) -> None:
    ca, sa = math.cos(azimuth), math.sin(azimuth)
    fwd = Vector((ca, sa, 0.0))
    side = Vector((-sa, ca, 0.0))
    up = Vector((0.0, 0.0, 1.0))

    segs = [
        (0.00, 0.00, 1.00),
        (0.28, 0.42, 0.85),
        (0.62, 0.78, 0.56),
        (0.92, 0.96, 0.25),
        (1.00, 0.84, 0.00),
    ]
    rows: list[list[bmesh.types.BMVert]] = []
    for r_f, z_f, w_f in segs:
        p = base + fwd * (reach * r_f) + up * (height * z_f)
        if w_f <= 1e-4:
            rows.append([bm.verts.new(p)])
        else:
            hw = width * 0.5 * w_f
            rows.append([bm.verts.new(p - side * hw), bm.verts.new(p + side * hw)])

    for i in range(len(rows) - 1):
        a = rows[i]
        b = rows[i + 1]
        if len(b) == 1:
            f = bm.faces.new((a[0], a[1], b[0]))
            f.material_index = mat_index
            f.smooth = False
        else:
            f = bm.faces.new((a[0], a[1], b[1], b[0]))
            f.material_index = mat_index
            f.smooth = False


def add_fern_frond(
    bm: bmesh.types.BMesh,
    base: Vector,
    azimuth: float,
    length: float,
    arch_h: float,
    width: float,
    mat_index: int,
) -> None:
    ca, sa = math.cos(azimuth), math.sin(azimuth)
    fwd = Vector((ca, sa, 0.0))
    side = Vector((-sa, ca, 0.0))
    up = Vector((0.0, 0.0, 1.0))

    n_steps = 5
    rows: list[list[bmesh.types.BMVert]] = []
    for i in range(n_steps + 1):
        t = i / float(n_steps)
        z = arch_h * math.sin(t * math.pi * 0.78)
        r = length * t
        spine = base + fwd * r + up * z
        if i == n_steps:
            rows.append([bm.verts.new(spine)])
            continue
        w_env = math.sin(max(0.12, t) * math.pi * 0.92) * width * 0.5
        cup_z = w_env * 0.28
        v_l = bm.verts.new(spine - side * w_env + up * cup_z)
        v_c = bm.verts.new(spine)
        v_r = bm.verts.new(spine + side * w_env + up * cup_z)
        rows.append([v_l, v_c, v_r])

    for i in range(n_steps):
        a = rows[i]
        b = rows[i + 1]
        if len(b) == 1:
            f1 = bm.faces.new((a[0], a[1], b[0]))
            f2 = bm.faces.new((a[1], a[2], b[0]))
            f1.material_index = mat_index
            f2.material_index = mat_index
            f1.smooth = False
            f2.smooth = False
        else:
            f1 = bm.faces.new((a[0], a[1], b[1], b[0]))
            f2 = bm.faces.new((a[1], a[2], b[2], b[1]))
            f1.material_index = mat_index
            f2.material_index = mat_index
            f1.smooth = False
            f2.smooth = False


def add_flower_spike(
    bm: bmesh.types.BMesh,
    base: Vector,
    tilt_xy: tuple[float, float],
    height: float,
    stem_mat_idx: int,
    bloom_mat_idx: int,
) -> None:
    tx, ty = tilt_xy
    mid = base + Vector((tx * 0.45, ty * 0.45, height * 0.55))
    top = base + Vector((tx, ty, height))
    add_swept_tube(bm, [base, mid, top], [0.008, 0.006, 0.005], sides=5, mat_index=stem_mat_idx, smooth=False)

    dir_v = (top - mid).normalized()
    for k in range(3):
        u = 0.72 + k * 0.14
        pos = base + Vector((tx * u, ty * u, height * u))
        rad = 0.032 * (1.0 - 0.24 * k)
        temp = bmesh.new()
        bmesh.ops.create_icosphere(temp, subdivisions=1, radius=rad)
        vmap: dict[int, bmesh.types.BMVert] = {}
        for idx, v in enumerate(temp.verts):
            p = v.co.copy()
            p.z *= 1.45
            vmap[idx] = bm.verts.new(pos + p + dir_v * 0.01)
        for f in temp.faces:
            nf = bm.faces.new([vmap[v.index] for v in f.verts])
            nf.material_index = bloom_mat_idx
            nf.smooth = False
        temp.free()


def build_planter() -> tuple[str, int, Vector]:
    reset_scene()
    stone_mat = make_material("PlanterStoneMat", 0x979185, roughness=0.86, specular=0.18)
    rim_mat = make_material("PlanterRimMat", 0xAAA499, roughness=0.82, specular=0.18)
    soil_mat = make_material("MulchSoilMat", 0x362920, roughness=0.96, specular=0.10)
    grass_mat = make_material("OrnGrassMat", 0x4D6945, roughness=0.89, specular=0.15)
    fern_deep = make_material("FernGreenMat", 0x2D4E34, roughness=0.91, specular=0.14)
    fern_tip = make_material("FernTipMat", 0x41663E, roughness=0.88, specular=0.15)
    lavender_mat = make_material("LavenderSpikeMat", 0x8A7DA8, roughness=0.84, specular=0.15)
    cream_mat = make_material("CreamSpikeMat", 0xEAE3D0, roughness=0.84, specular=0.15)

    bm_trough = bmesh.new()
    add_beveled_box(bm_trough, Vector((0.0, 0.0, 0.03)), (2.18, 0.83, 0.06), bevel=0.008, mat_index=0)
    add_beveled_box(bm_trough, Vector((0.0, 0.0, 0.185)), (2.30, 0.95, 0.25), bevel=0.016, mat_index=0)

    add_beveled_box(bm_trough, Vector((0.0, -0.43, 0.33)), (2.32, 0.11, 0.06), bevel=0.010, mat_index=1)
    add_beveled_box(bm_trough, Vector((0.0, 0.43, 0.33)), (2.32, 0.11, 0.06), bevel=0.010, mat_index=1)
    add_beveled_box(bm_trough, Vector((-1.105, 0.0, 0.33)), (0.11, 0.77, 0.06), bevel=0.010, mat_index=1)
    add_beveled_box(bm_trough, Vector((1.105, 0.0, 0.33)), (0.11, 0.77, 0.06), bevel=0.010, mat_index=1)

    bm_soil = bmesh.new()
    bmesh.ops.create_grid(bm_soil, x_segments=8, y_segments=4, size=1.0)
    for v in bm_soil.verts:
        nx = v.co.x
        ny = v.co.y
        v.co.x = nx * 1.05
        v.co.y = ny * 0.38
        mound = 0.055 * (1.0 - 0.65 * nx * nx) * (1.0 - 0.75 * ny * ny)
        ripple = 0.014 * math.sin(nx * 7.5 + ny * 5.2)
        v.co.z = 0.285 + mound + ripple
    for f in bm_soil.faces:
        f.material_index = 2
        f.smooth = True

    for v in bm_soil.verts:
        bm_trough.verts.new(v.co)
    bm_trough.verts.ensure_lookup_table()
    offset_v = len(bm_trough.verts) - len(bm_soil.verts)
    for f in bm_soil.faces:
        nf = bm_trough.faces.new([bm_trough.verts[offset_v + v.index] for v in f.verts])
        nf.material_index = 2
        nf.smooth = True
    bm_soil.free()

    create_mesh_object("PlanterTrough", bm_trough, [stone_mat, rim_mat, soil_mat])

    bm_plants = bmesh.new()
    grass_tufts = [
        (-0.68, -0.04, 0.31, 14),
        (0.02, 0.05, 0.32, 16),
        (0.70, -0.05, 0.31, 14),
    ]
    for t_idx, (gx, gy, gz, count) in enumerate(grass_tufts):
        for k in range(count):
            ang = (k / float(count)) * math.tau + t_idx * 0.9 + 0.15 * math.sin(k * 2.7)
            h = 0.36 + 0.22 * (0.5 + 0.5 * math.sin(k * 3.3 + t_idx))
            reach = 0.24 + 0.16 * (0.5 + 0.5 * math.cos(k * 2.1 + t_idx))
            r_off = 0.05 * (k % 3)
            base = Vector((gx + math.cos(ang) * r_off, gy + math.sin(ang) * r_off, gz))
            add_grass_blade(bm_plants, base, ang, h, reach, 0.036, 0)

    fern_centers = [
        (-0.92, 0.08, 0.30, 6, 1),
        (-0.34, -0.10, 0.31, 6, 2),
        (0.36, -0.08, 0.31, 6, 1),
        (0.92, 0.06, 0.30, 6, 2),
    ]
    for f_idx, (fx, fy, fz, n_fronds, m_slot) in enumerate(fern_centers):
        for k in range(n_fronds):
            ang = (k / float(n_fronds)) * math.tau + f_idx * 0.75
            flen = 0.32 + 0.08 * math.sin(k * 2.4 + f_idx)
            add_fern_frond(
                bm_plants,
                Vector((fx, fy, fz)),
                ang,
                flen,
                0.19 + 0.05 * (k % 2),
                0.125,
                m_slot,
            )

    spike_specs = [
        (-0.80, -0.14, (-0.06, -0.08), 0.44, 3),
        (-0.56, 0.14, (0.04, 0.07), 0.48, 4),
        (-0.38, 0.12, (-0.05, 0.06), 0.46, 3),
        (-0.18, -0.12, (0.05, -0.07), 0.50, 4),
        (0.06, -0.10, (-0.04, -0.06), 0.52, 3),
        (0.24, 0.14, (0.06, 0.07), 0.48, 4),
        (0.46, 0.12, (-0.05, 0.06), 0.46, 3),
        (0.64, -0.14, (0.06, -0.08), 0.44, 4),
        (0.84, -0.10, (0.08, -0.05), 0.42, 3),
    ]
    for sx, sy, tilt_xy, sh, bloom_m in spike_specs:
        add_flower_spike(bm_plants, Vector((sx, sy, 0.31)), tilt_xy, sh, 0, bloom_m)

    create_mesh_object(
        "PlanterBotanicals",
        bm_plants,
        [grass_mat, fern_deep, fern_tip, lavender_mat, cream_mat],
        smooth_all=False,
    )

    return export_current_glb("planter.glb", center_xy=True)


def import_glb_grouped(
    name: str,
    filepath: str,
    location: tuple[float, float, float],
    rot_z_deg: float,
) -> bpy.types.Object:
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=filepath)
    imported = [o for o in bpy.data.objects if o not in before]
    parent = bpy.data.objects.new(name + "_ShowcaseRoot", None)
    bpy.context.collection.objects.link(parent)
    for obj in imported:
        if obj.parent is None:
            obj.parent = parent
    parent.location = Vector(location)
    parent.rotation_euler = (0.0, 0.0, math.radians(rot_z_deg))
    return parent


def make_textured_grass_material() -> bpy.types.Material:
    mat = bpy.data.materials.new(name="StudioTexturedLawnMat")
    mat.use_nodes = True
    nt = mat.node_tree
    bsdf = nt.nodes["Principled BSDF"]
    bsdf.inputs["Roughness"].default_value = 0.92
    if "Specular IOR Level" in bsdf.inputs:
        bsdf.inputs["Specular IOR Level"].default_value = 0.14

    col_tex = nt.nodes.new("ShaderNodeTexImage")
    col_img = bpy.data.images.load(os.path.join(TEX_DIR, "park_grass_color.png"), check_existing=True)
    col_img.colorspace_settings.name = "sRGB"
    col_tex.image = col_img

    norm_tex = nt.nodes.new("ShaderNodeTexImage")
    norm_img = bpy.data.images.load(os.path.join(TEX_DIR, "park_grass_normal.png"), check_existing=True)
    norm_img.colorspace_settings.name = "Non-Color"
    norm_tex.image = norm_img

    norm_map = nt.nodes.new("ShaderNodeNormalMap")
    norm_map.inputs["Strength"].default_value = 0.65

    nt.links.new(col_tex.outputs["Color"], bsdf.inputs["Base Color"])
    nt.links.new(norm_tex.outputs["Color"], norm_map.inputs["Color"])
    nt.links.new(norm_map.outputs["Normal"], bsdf.inputs["Normal"])
    return mat


def render_preview_sheet(glb_paths: dict[str, str]) -> None:
    reset_scene()
    scene = bpy.context.scene
    scene.render.engine = "BLENDER_EEVEE_NEXT"
    scene.render.resolution_x = 1440
    scene.render.resolution_y = 810
    scene.render.resolution_percentage = 100
    scene.render.filepath = PREVIEW_PATH
    scene.eevee.taa_render_samples = 48

    world = bpy.data.worlds.new("StudioPreviewWorld")
    scene.world = world
    world.use_nodes = True
    bg = world.node_tree.nodes["Background"]
    bg.inputs["Color"].default_value = hex_rgba(0xCFE2F2, 1.0)
    bg.inputs["Strength"].default_value = 1.05

    ground_mat = make_textured_grass_material()
    bm_ground = bmesh.new()
    bmesh.ops.create_grid(bm_ground, x_segments=1, y_segments=1, size=24.0)
    uv_g = bm_ground.loops.layers.uv.new("UVMap")
    for v in bm_ground.verts:
        v.co.z = -0.01
    for f in bm_ground.faces:
        for loop in f.loops:
            loop[uv_g].uv = (loop.vert.co.x / 5.5, loop.vert.co.y / 5.5)
    create_mesh_object("StudioGrassLawn", bm_ground, ground_mat, smooth_all=False)

    import_glb_grouped("OakHero", glb_paths["tree_oak.glb"], (-2.65, 1.05, 0.0), 18.0)
    import_glb_grouped("PineHero", glb_paths["tree_pine.glb"], (2.55, 1.25, 0.0), -16.0)
    import_glb_grouped("BushHeroA", glb_paths["bush.glb"], (-0.25, -1.65, 0.0), 22.0)
    import_glb_grouped("BushHeroB", glb_paths["bush.glb"], (1.65, -2.05, 0.0), -64.0)

    sun_data = bpy.data.lights.new(name="WarmKeySun", type="SUN")
    sun_data.energy = 4.2
    sun_data.color = hex_rgba(0xFFF3D9)[:3]
    sun_data.angle = math.radians(2.8)
    sun_obj = bpy.data.objects.new("WarmKeySun", sun_data)
    bpy.context.collection.objects.link(sun_obj)
    sun_obj.rotation_euler = (math.radians(46.0), math.radians(-14.0), math.radians(-38.0))

    fill_data = bpy.data.lights.new(name="CoolSkyFill", type="AREA")
    fill_data.energy = 680.0
    fill_data.size = 12.0
    fill_data.color = hex_rgba(0xCFE3FA)[:3]
    fill_obj = bpy.data.objects.new("CoolSkyFill", fill_data)
    bpy.context.collection.objects.link(fill_obj)
    fill_obj.location = Vector((8.5, -8.5, 7.0))
    fill_obj.rotation_euler = (Vector((0.0, 0.0, 2.2)) - fill_obj.location).to_track_quat("-Z", "Y").to_euler()

    rim_data = bpy.data.lights.new(name="SoftBackRim", type="AREA")
    rim_data.energy = 720.0
    rim_data.size = 10.0
    rim_data.color = hex_rgba(0xFFEBD0)[:3]
    rim_obj = bpy.data.objects.new("SoftBackRim", rim_data)
    bpy.context.collection.objects.link(rim_obj)
    rim_obj.location = Vector((-4.5, 9.0, 6.5))
    rim_obj.rotation_euler = (Vector((0.0, 0.0, 2.4)) - rim_obj.location).to_track_quat("-Z", "Y").to_euler()

    cam_data = bpy.data.cameras.new("PreviewCam")
    cam_data.lens = 36.0
    cam_obj = bpy.data.objects.new("PreviewCam", cam_data)
    bpy.context.collection.objects.link(cam_obj)
    cam_obj.location = Vector((0.05, -12.6, 3.85))
    look_target = Vector((0.05, 0.6, 2.55))
    cam_obj.rotation_euler = (look_target - cam_obj.location).to_track_quat("-Z", "Y").to_euler()
    scene.camera = cam_obj

    bpy.ops.render.render(write_still=True)
    print(f"RENDERED PREVIEW: {PREVIEW_PATH} ({os.path.getsize(PREVIEW_PATH)} bytes)")


def main() -> None:
    builders = [
        ("tree_oak.glb", build_tree_oak),
        ("tree_pine.glb", build_tree_pine),
        ("bush.glb", build_bush),
        ("car.glb", build_car),
        ("bench.glb", build_bench),
        ("lamp_post.glb", build_lamp_post),
        ("fountain.glb", build_fountain),
        ("pergola.glb", build_pergola),
        ("planter.glb", build_planter),
    ]
    paths: dict[str, str] = {}
    for fname, fn in builders:
        path, _, _ = fn()
        paths[fname] = path
    render_preview_sheet(paths)


if __name__ == "__main__":
    main()
