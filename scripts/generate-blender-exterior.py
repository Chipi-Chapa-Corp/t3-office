import math
import os
import bpy
import bmesh
from mathutils import Matrix, Vector


REPO_ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT_DIR = os.path.join(REPO_ROOT, "packages", "web", "public", "models", "exterior")
PREVIEW_PATH = "/tmp/t3-exterior-preview.png"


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
    subsurf_levels: int = 0,
    bevel_width: float = 0.0,
    bevel_segments: int = 2,
) -> bpy.types.Object:
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    for f in bm.faces:
        f.smooth = True
    mesh = bpy.data.meshes.new(name + "Mesh")
    bm.to_mesh(mesh)
    bm.free()
    mesh.shade_smooth()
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


def add_swept_tube(
    bm: bmesh.types.BMesh,
    path: list[Vector],
    radii: list[float],
    sides: int = 12,
    cap_start: bool = True,
    cap_end: bool = True,
    flute_count: int = 0,
    flute_amp: float = 0.0,
    flute_twist: float = 0.0,
    flat_ground_start: bool = False,
    scale_x: float = 1.0,
    scale_y: float = 1.0,
    mat_index: int = 0,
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
                flare_fade = max(0.25, 1.0 - 0.65 * u)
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
            f.smooth = True

    if cap_start:
        c0 = sum((v.co for v in rings[0]), Vector((0.0, 0.0, 0.0))) / float(sides)
        if flat_ground_start:
            c0.z = 0.0
        vc0 = bm.verts.new(c0)
        for s in range(sides):
            sn = (s + 1) % sides
            f = bm.faces.new((rings[0][sn], rings[0][s], vc0))
            f.material_index = mat_index
            f.smooth = True

    if cap_end:
        c1 = sum((v.co for v in rings[-1]), Vector((0.0, 0.0, 0.0))) / float(sides)
        vc1 = bm.verts.new(c1)
        for s in range(sides):
            sn = (s + 1) % sides
            f = bm.faces.new((rings[-1][s], rings[-1][sn], vc1))
            f.material_index = mat_index
            f.smooth = True


def organic_field(p: Vector, seed: float) -> float:
    a = math.sin(p.x * 2.7 + seed * 1.3) * math.cos(p.y * 2.5 - seed * 0.9) * math.sin(p.z * 2.9 + seed * 0.7)
    b = math.sin((p.x + p.y) * 4.3 + seed * 2.1) * math.cos((p.z - p.x) * 4.1 + seed * 1.7)
    c = math.cos(p.y * 6.2 + p.z * 5.7 - seed * 3.4)
    return a * 0.55 + b * 0.30 + c * 0.15


def build_metaball_cloud(
    name: str,
    center: tuple[float, float, float],
    puffs: list[tuple[float, float, float, float]],
    scale_xyz: tuple[float, float, float],
    mat: bpy.types.Material,
    resolution: float = 0.16,
    disp_amp: float = 0.085,
    seed: float = 1.0,
    flatten_bottom_z: float | None = None,
    subsurf_levels: int = 0,
) -> bpy.types.Object:
    mb = bpy.data.metaballs.new(name + "MB")
    mb.resolution = resolution
    mb.render_resolution = resolution
    mb_obj = bpy.data.objects.new(name + "MBObj", mb)
    bpy.context.collection.objects.link(mb_obj)

    for px, py, pz, pr in puffs:
        el = mb.elements.new(type="BALL")
        el.co = (px, py, pz)
        el.radius = pr
        el.stiffness = 2.05

    bpy.context.view_layer.update()
    deps = bpy.context.evaluated_depsgraph_get()
    eval_obj = mb_obj.evaluated_get(deps)
    raw_mesh = bpy.data.meshes.new_from_object(eval_obj)

    bpy.data.objects.remove(mb_obj, do_unlink=True)
    bpy.data.metaballs.remove(mb)

    bm = bmesh.new()
    bm.from_mesh(raw_mesh)
    bpy.data.meshes.remove(raw_mesh)

    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=0.008)
    bm.normal_update()

    cx, cy, cz = center
    sx, sy, sz = scale_xyz
    for v in bm.verts:
        local = Vector((v.co.x * sx, v.co.y * sy, v.co.z * sz))
        if local.z < 0.0:
            local.z *= 0.76
        n_val = organic_field(local * 1.15, seed)
        nrm = v.normal.normalized() if v.normal.length > 1e-6 else local.normalized()
        pushed = local + Vector((nrm.x * sx, nrm.y * sy, nrm.z * sz)).normalized() * (n_val * disp_amp)
        world = Vector((cx + pushed.x, cy + pushed.y, cz + pushed.z))
        if flatten_bottom_z is not None and world.z < flatten_bottom_z + 0.14:
            t = max(0.0, (world.z - flatten_bottom_z) / 0.14)
            world.z = flatten_bottom_z + 0.14 * (t * t)
        v.co = world

    for _ in range(2):
        bmesh.ops.smooth_vert(bm, verts=bm.verts, factor=0.45, use_axis_x=True, use_axis_y=True, use_axis_z=True)
    return create_mesh_object(name, bm, mat, subsurf_levels=subsurf_levels)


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


def export_current_glb(filename: str, center_xy: bool = True) -> tuple[str, int, Vector]:
    os.makedirs(OUT_DIR, exist_ok=True)
    min_v, max_v = ground_and_center_scene(center_xy=center_xy)
    dims = max_v - min_v
    filepath = os.path.join(OUT_DIR, filename)
    bpy.ops.export_scene.gltf(
        filepath=filepath,
        export_format="GLB",
        export_yup=True,
        export_apply=True,
        export_texcoords=False,
        export_normals=True,
        export_materials="EXPORT",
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
    bark_mat = make_material("OakBarkMat", 0x5B3F2B, roughness=0.86)
    leaf_emerald = make_material("OakLeafEmeraldMat", 0x3A8A48, roughness=0.75)
    leaf_olive = make_material("OakLeafOliveMat", 0x6D9E3C, roughness=0.73)
    leaf_sage = make_material("OakLeafSageMat", 0x2E6B4A, roughness=0.79)

    bm_wood = bmesh.new()
    trunk_pts = sample_spline(
        [
            Vector((0.00, 0.00, 0.00)),
            Vector((0.05, -0.03, 0.55)),
            Vector((-0.06, 0.04, 1.20)),
            Vector((0.02, -0.02, 1.78)),
            Vector((0.18, -0.10, 2.35)),
        ],
        steps_per_seg=5,
    )
    add_swept_tube(
        bm_wood,
        trunk_pts,
        [0.48, 0.31, 0.25, 0.22, 0.11],
        sides=14,
        cap_start=True,
        cap_end=True,
        flute_count=6,
        flute_amp=0.23,
        flute_twist=2.0,
        flat_ground_start=True,
    )

    branch_specs = [
        (
            [
                Vector((0.03, -0.02, 1.62)),
                Vector((0.46, -0.34, 2.15)),
                Vector((0.92, -0.68, 2.68)),
                Vector((1.22, -0.88, 3.05)),
            ],
            [0.18, 0.13, 0.09, 0.055],
        ),
        (
            [
                Vector((-0.03, -0.02, 1.70)),
                Vector((-0.50, -0.32, 2.24)),
                Vector((-0.96, -0.62, 2.78)),
                Vector((-1.24, -0.78, 3.16)),
            ],
            [0.175, 0.125, 0.085, 0.052],
        ),
        (
            [
                Vector((-0.02, 0.03, 1.68)),
                Vector((-0.42, 0.44, 2.28)),
                Vector((-0.84, 0.86, 2.86)),
                Vector((-1.08, 1.08, 3.26)),
            ],
            [0.17, 0.12, 0.082, 0.05],
        ),
        (
            [
                Vector((0.04, 0.03, 1.76)),
                Vector((0.44, 0.42, 2.40)),
                Vector((0.82, 0.78, 3.02)),
                Vector((1.04, 0.98, 3.40)),
            ],
            [0.175, 0.125, 0.085, 0.052],
        ),
        (
            [
                Vector((0.22, -0.14, 2.12)),
                Vector((0.28, -0.16, 2.88)),
                Vector((0.18, -0.10, 3.68)),
            ],
            [0.11, 0.075, 0.045],
        ),
        (
            [
                Vector((-0.26, 0.24, 2.22)),
                Vector((-0.22, 0.18, 3.04)),
                Vector((-0.10, 0.08, 3.88)),
            ],
            [0.105, 0.072, 0.045],
        ),
    ]
    for pts, rads in branch_specs:
        add_swept_tube(
            bm_wood,
            sample_spline(pts, steps_per_seg=4),
            rads,
            sides=9,
            flute_count=4,
            flute_amp=0.08,
            flute_twist=1.4,
        )

    for v in bm_wood.verts:
        if v.co.z > 0.06:
            gnarl = organic_field(v.co * 1.4, 2.3) * 0.026
            v.co.x += gnarl
            v.co.y -= gnarl * 0.8

    create_mesh_object("OakTrunk", bm_wood, bark_mat, subsurf_levels=1)

    cloud_puffs_a = [
        (0.0, 0.0, 0.0, 0.74),
        (0.50, 0.18, -0.03, 0.60),
        (-0.48, 0.22, -0.04, 0.58),
        (0.14, -0.48, -0.02, 0.58),
        (-0.16, 0.46, 0.05, 0.56),
        (0.06, 0.04, 0.42, 0.58),
    ]
    cloud_puffs_b = [
        (0.0, 0.0, 0.0, 0.72),
        (0.46, -0.24, -0.02, 0.58),
        (-0.50, -0.16, -0.03, 0.57),
        (0.18, 0.46, 0.03, 0.57),
        (-0.14, -0.44, -0.04, 0.54),
        (-0.04, 0.06, 0.44, 0.56),
    ]

    clusters = [
        ("OakCanopy_1", (1.02, -0.78, 3.16), cloud_puffs_a, (1.36, 1.28, 0.96), leaf_emerald, 1.1),
        ("OakCanopy_2", (-1.04, -0.68, 3.24), cloud_puffs_b, (1.34, 1.24, 0.94), leaf_sage, 2.4),
        ("OakCanopy_3", (-0.92, 0.88, 3.34), cloud_puffs_a, (1.38, 1.30, 0.96), leaf_emerald, 3.7),
        ("OakCanopy_4", (0.88, 0.84, 3.44), cloud_puffs_b, (1.32, 1.28, 0.94), leaf_sage, 5.1),
        ("OakCanopy_5", (0.46, -0.32, 3.92), cloud_puffs_b, (1.42, 1.32, 1.02), leaf_olive, 6.3),
        ("OakCanopy_6", (-0.44, 0.32, 4.04), cloud_puffs_a, (1.38, 1.34, 1.00), leaf_emerald, 7.8),
        ("OakCanopy_7", (0.04, 0.02, 4.52), cloud_puffs_a, (1.28, 1.24, 0.98), leaf_olive, 9.2),
    ]
    for cname, center, puffs, scale_xyz, mat, seed in clusters:
        build_metaball_cloud(
            cname,
            center=center,
            puffs=puffs,
            scale_xyz=scale_xyz,
            mat=mat,
            resolution=0.16,
            disp_amp=0.072,
            seed=seed,
            subsurf_levels=0,
        )

    min_v, max_v = compute_scene_bounds()
    current_h = max_v.z - min_v.z
    scale_f = 5.40 / current_h
    for obj in bpy.context.scene.objects:
        obj.location *= scale_f
        obj.scale *= scale_f

    return export_current_glb("tree_oak.glb")


def build_pine_tier_mesh(
    name: str,
    z_skirt: float,
    z_top: float,
    r_outer: float,
    r_neck: float,
    n_lobes: int,
    phase: float,
    is_crown: bool,
    trunk_lean_fn,
    mat: bpy.types.Material,
) -> bpy.types.Object:
    bm = bmesh.new()
    sides = 28
    height = z_top - z_skirt

    if is_crown:
        profile = [
            (0.00, 1.00, 0.00),
            (0.12, 0.96, 0.08),
            (0.28, 0.82, 0.25),
            (0.49, 0.61, 0.56),
            (0.73, 0.36, 0.85),
            (0.94, 0.14, 0.98),
            (1.00, 0.05, 1.00),
            (0.94, -0.025, 0.94),
            (0.70, -0.02, 0.56),
            (0.32, 0.10, 0.14),
            (0.00, 0.18, 0.00),
        ]
    else:
        profile = [
            (r_neck / r_outer, 1.00, 0.00),
            (min(0.42, r_neck / r_outer + 0.13), 0.92, 0.14),
            (0.46, 0.74, 0.36),
            (0.69, 0.49, 0.68),
            (0.92, 0.20, 0.94),
            (1.00, 0.05, 1.00),
            (0.94, -0.025, 0.94),
            (0.72, -0.02, 0.58),
            (max(0.13, (r_neck * 0.85) / r_outer), 0.15, 0.05),
        ]

    rings: list[list[bmesh.types.BMVert] | bmesh.types.BMVert] = []
    for r_frac, h_frac, w_scallop in profile:
        base_z = z_skirt + h_frac * height
        cx, cy = trunk_lean_fn(base_z)
        if r_frac <= 1e-5:
            tip_shift = 0.04 if is_crown and h_frac > 0.9 else 0.0
            v_pole = bm.verts.new(Vector((cx + tip_shift, cy, base_z)))
            rings.append(v_pole)
            continue

        ring: list[bmesh.types.BMVert] = []
        for s in range(sides):
            theta = (s / float(sides)) * math.tau
            primary = math.cos(n_lobes * theta + phase)
            secondary = 0.26 * math.cos(2 * n_lobes * theta - phase * 1.4)
            asym = 0.11 * math.sin(3 * theta + phase * 0.8) + 0.07 * math.cos(5 * theta - phase)
            scallop = primary + secondary + asym

            rad_mod = 1.0 + w_scallop * (0.19 * primary + 0.06 * secondary + 0.08 * asym)
            rr = r_outer * r_frac * rad_mod

            z_droop = w_scallop * (-0.13 * primary - 0.035 * secondary + 0.04 * math.sin(2 * theta + phase)) * (0.65 + 0.35 * r_outer)
            twist = 0.08 * w_scallop * math.sin(n_lobes * theta + phase)
            ang = theta + twist * 0.12
            px = cx + math.cos(ang) * rr
            py = cy + math.sin(ang) * rr
            pz = base_z + z_droop
            ring.append(bm.verts.new(Vector((px, py, pz))))
        rings.append(ring)

    for i in range(len(rings) - 1):
        a = rings[i]
        b = rings[i + 1]
        if isinstance(a, bmesh.types.BMVert) and isinstance(b, list):
            for s in range(sides):
                sn = (s + 1) % sides
                f = bm.faces.new((a, b[sn], b[s]))
                f.smooth = True
        elif isinstance(a, list) and isinstance(b, bmesh.types.BMVert):
            for s in range(sides):
                sn = (s + 1) % sides
                f = bm.faces.new((a[s], a[sn], b))
                f.smooth = True
        elif isinstance(a, list) and isinstance(b, list):
            for s in range(sides):
                sn = (s + 1) % sides
                f = bm.faces.new((a[s], a[sn], b[sn], b[s]))
                f.smooth = True

    if isinstance(rings[0], list):
        top_ring = rings[0]
        c_top = sum((v.co for v in top_ring), Vector((0.0, 0.0, 0.0))) / float(sides)
        v_top = bm.verts.new(c_top)
        for s in range(sides):
            sn = (s + 1) % sides
            f = bm.faces.new((v_top, top_ring[sn], top_ring[s]))
            f.smooth = True

    if isinstance(rings[-1], list):
        bot_ring = rings[-1]
        c_bot = sum((v.co for v in bot_ring), Vector((0.0, 0.0, 0.0))) / float(sides)
        v_bot = bm.verts.new(c_bot)
        for s in range(sides):
            sn = (s + 1) % sides
            f = bm.faces.new((bot_ring[s], bot_ring[sn], v_bot))
            f.smooth = True

    return create_mesh_object(name, bm, mat, subsurf_levels=1)


def build_tree_pine() -> tuple[str, int, Vector]:
    reset_scene()
    cedar_bark = make_material("CedarBarkMat", 0x623C27, roughness=0.86)
    pine_tones = [
        make_material("PineDeepMat", 0x194B3D, roughness=0.78),
        make_material("PineForestMat", 0x1F5D47, roughness=0.76),
        make_material("PineTealMat", 0x266F54, roughness=0.75),
        make_material("PineSpruceMat", 0x2F8260, roughness=0.73),
        make_material("PineCrownMat", 0x3B966E, roughness=0.72),
    ]

    def trunk_lean(z: float) -> tuple[float, float]:
        t = z / 6.0
        return (0.06 * math.sin(t * math.pi * 1.15), -0.04 * math.sin(t * math.pi * 0.9))

    bm_trunk = bmesh.new()
    trunk_ctrl = []
    for k in range(8):
        zz = (k / 7.0) * 5.25
        lx, ly = trunk_lean(zz)
        trunk_ctrl.append(Vector((lx, ly, zz)))
    add_swept_tube(
        bm_trunk,
        sample_spline(trunk_ctrl, steps_per_seg=3),
        [0.36, 0.23, 0.18, 0.15, 0.12, 0.095, 0.07, 0.04],
        sides=14,
        flute_count=5,
        flute_amp=0.20,
        flute_twist=1.5,
        flat_ground_start=True,
    )
    create_mesh_object("CedarTrunk", bm_trunk, cedar_bark, subsurf_levels=1)

    tiers = [
        ("PineTier_1", 0.96, 2.48, 1.56, 0.20, 8, 0.20, False, pine_tones[0]),
        ("PineTier_2", 1.88, 3.44, 1.32, 0.16, 7, 0.95, False, pine_tones[1]),
        ("PineTier_3", 2.82, 4.36, 1.07, 0.13, 7, 1.85, False, pine_tones[2]),
        ("PineTier_4", 3.74, 5.20, 0.80, 0.09, 6, 2.65, False, pine_tones[3]),
        ("PineTier_5", 4.60, 6.02, 0.54, 0.00, 5, 3.45, True, pine_tones[4]),
    ]
    for tname, z0, z1, ro, rn, lobes, ph, crown, mat in tiers:
        build_pine_tier_mesh(tname, z0, z1, ro, rn, lobes, ph, crown, trunk_lean, mat)

    min_v, max_v = compute_scene_bounds()
    scale_f = 6.00 / (max_v.z - min_v.z)
    for obj in bpy.context.scene.objects:
        obj.location *= scale_f
        obj.scale *= scale_f

    return export_current_glb("tree_pine.glb")


def add_sculpted_tuft(
    bm: bmesh.types.BMesh,
    center: Vector,
    radius: float,
    petals: int,
    squash_z: float,
    seed: float,
    mat_index: int,
) -> None:
    temp = bmesh.new()
    bmesh.ops.create_icosphere(temp, subdivisions=2, radius=radius)
    normal_dir = Vector((center.x, center.y, max(0.25, center.z - 0.35))).normalized()
    up = Vector((0.0, 0.0, 1.0))
    rot_mat = up.rotation_difference(normal_dir).to_matrix().to_4x4()

    vert_map: dict[int, bmesh.types.BMVert] = {}
    for idx, v in enumerate(temp.verts):
        p = v.co.copy()
        ang = math.atan2(p.y, p.x)
        xy_r = math.hypot(p.x, p.y)
        petal_wave = 1.0 + 0.24 * math.cos(petals * ang + seed) * (xy_r / max(1e-4, radius))
        dome = 1.0 + 0.10 * organic_field(p * 12.0, seed)
        p.x *= petal_wave * dome
        p.y *= petal_wave * dome
        p.z *= squash_z * dome
        world_p = center + (rot_mat @ p)
        vert_map[idx] = bm.verts.new(world_p)

    for f in temp.faces:
        nf = bm.faces.new([vert_map[v.index] for v in f.verts])
        nf.material_index = mat_index
        nf.smooth = True
    temp.free()


def build_bush() -> tuple[str, int, Vector]:
    reset_scene()
    stem_mat = make_material("BushStemMat", 0x543B29, roughness=0.88)
    bush_deep = make_material("BushDeepGreenMat", 0x245939, roughness=0.80)
    bush_mid = make_material("BushMidGreenMat", 0x357B4A, roughness=0.76)
    bush_sun = make_material("BushSunGreenMat", 0x4E9653, roughness=0.74)
    blossom_coral = make_material("BlossomCoralMat", 0xF37B63, roughness=0.55)
    blossom_cream = make_material("BlossomCreamMat", 0xFFF2D4, roughness=0.52)
    blossom_lavender = make_material("BlossomLavenderMat", 0xB695E8, roughness=0.58)

    bm_stem = bmesh.new()
    for ang_deg in (0.0, 72.0, 144.0, 216.0, 288.0):
        a = math.radians(ang_deg)
        pts = [
            Vector((math.cos(a) * 0.06, math.sin(a) * 0.06, 0.0)),
            Vector((math.cos(a) * 0.18, math.sin(a) * 0.18, 0.16)),
            Vector((math.cos(a) * 0.30, math.sin(a) * 0.30, 0.34)),
        ]
        add_swept_tube(bm_stem, pts, [0.055, 0.04, 0.025], sides=8, flat_ground_start=True)
    create_mesh_object("BushStems", bm_stem, stem_mat)

    build_metaball_cloud(
        "BushBaseLobes",
        center=(0.0, 0.0, 0.31),
        puffs=[
            (0.0, 0.0, 0.04, 0.49),
            (0.37, -0.14, -0.05, 0.39),
            (-0.36, -0.15, -0.05, 0.38),
            (0.25, 0.32, -0.05, 0.38),
            (-0.27, 0.30, -0.05, 0.37),
            (0.02, -0.35, -0.06, 0.37),
        ],
        scale_xyz=(1.08, 1.04, 0.84),
        mat=bush_deep,
        resolution=0.11,
        disp_amp=0.045,
        seed=1.7,
        flatten_bottom_z=0.01,
        subsurf_levels=0,
    )

    build_metaball_cloud(
        "BushMidLobes",
        center=(0.02, -0.01, 0.58),
        puffs=[
            (0.0, 0.0, 0.10, 0.44),
            (0.30, -0.17, 0.01, 0.35),
            (-0.30, -0.10, 0.02, 0.34),
            (0.17, 0.27, 0.02, 0.34),
            (-0.19, 0.24, 0.01, 0.33),
        ],
        scale_xyz=(1.00, 0.97, 0.88),
        mat=bush_mid,
        resolution=0.11,
        disp_amp=0.042,
        seed=4.2,
        flatten_bottom_z=0.02,
        subsurf_levels=0,
    )

    build_metaball_cloud(
        "BushCrownLobes",
        center=(-0.01, -0.02, 0.78),
        puffs=[
            (0.0, 0.0, 0.10, 0.36),
            (0.20, -0.11, 0.02, 0.28),
            (-0.19, 0.11, 0.02, 0.28),
            (0.04, 0.16, 0.0, 0.26),
        ],
        scale_xyz=(0.96, 0.94, 0.84),
        mat=bush_sun,
        resolution=0.10,
        disp_amp=0.036,
        seed=8.1,
        subsurf_levels=0,
    )

    bm_accents = bmesh.new()
    leaf_tuft_spots = [
        (0.46, -0.20, 0.54, 0.11, 1),
        (-0.45, -0.22, 0.52, 0.11, 1),
        (0.08, -0.48, 0.48, 0.11, 1),
        (0.36, 0.33, 0.56, 0.11, 1),
        (-0.38, 0.32, 0.54, 0.11, 1),
        (0.29, -0.30, 0.77, 0.10, 2),
        (-0.27, -0.25, 0.78, 0.10, 2),
        (0.21, 0.25, 0.80, 0.10, 2),
        (-0.20, 0.25, 0.81, 0.10, 2),
    ]
    for idx, (lx, ly, lz, lr, m_idx) in enumerate(leaf_tuft_spots):
        add_sculpted_tuft(bm_accents, Vector((lx, ly, lz)), lr, 4, 0.72, 2.0 + idx * 1.3, m_idx)

    blossom_clusters = [
        ((0.35, -0.36, 0.73), 3),
        ((-0.33, -0.34, 0.71), 4),
        ((0.05, -0.49, 0.65), 5),
        ((0.45, 0.10, 0.74), 4),
        ((-0.43, 0.14, 0.73), 3),
        ((0.17, 0.40, 0.77), 5),
        ((-0.17, 0.38, 0.79), 3),
        ((0.17, -0.13, 1.00), 4),
        ((-0.13, 0.05, 1.03), 3),
        ((0.03, -0.23, 0.91), 5),
        ((-0.26, -0.10, 0.89), 4),
        ((0.27, 0.18, 0.88), 3),
    ]
    floret_offsets = [
        (0.0, 0.0, 0.018, 0.038),
        (0.044, -0.022, 0.002, 0.032),
        (-0.040, 0.028, 0.004, 0.031),
        (0.014, 0.042, -0.004, 0.029),
    ]
    for c_idx, ((bx, by, bz), mat_slot) in enumerate(blossom_clusters):
        rot = c_idx * 1.15
        ca, sa = math.cos(rot), math.sin(rot)
        for o_idx, (ox, oy, oz, br) in enumerate(floret_offsets):
            rx = ox * ca - oy * sa
            ry = ox * sa + oy * ca
            slot = mat_slot if o_idx < 3 else (3 + ((mat_slot - 2) % 3))
            add_sculpted_tuft(
                bm_accents,
                Vector((bx + rx, by + ry, bz + oz)),
                br,
                5,
                0.76,
                5.0 + c_idx * 1.7 + o_idx,
                slot,
            )

    create_mesh_object(
        "BushAccentsAndBlossoms",
        bm_accents,
        [bush_deep, bush_mid, bush_sun, blossom_coral, blossom_cream, blossom_lavender],
    )

    min_v, max_v = ground_and_center_scene(center_xy=True)
    dims = max_v - min_v
    sx = 1.50 / dims.x
    sy = 1.46 / dims.y
    sz = 1.15 / dims.z
    for obj in bpy.context.scene.objects:
        obj.location.x *= sx
        obj.location.y *= sy
        obj.location.z *= sz
        obj.scale.x *= sx
        obj.scale.y *= sy
        obj.scale.z *= sz

    return export_current_glb("bush.glb")


def smoothstep(edge0: float, edge1: float, x: float) -> float:
    t = max(0.0, min(1.0, (x - edge0) / (edge1 - edge0)))
    return t * t * (3.0 - 2.0 * t)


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
    t = max(0.0, min(1.0, (y + 1.375) / 2.75))
    base = 0.51 + 0.27 * (t ** 0.92)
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
    radial_segs = 22

    profile = [
        (-half_w * 0.72, r_rim, 0),
        (-half_w * 0.92, r_rim + 0.028, 0),
        (-half_w, r_rim + 0.060, 0),
        (-half_w * 0.96, r_outer - 0.022, 0),
        (-half_w * 0.72, r_outer, 0),
        (0.0, r_outer + 0.004, 0),
        (half_w * 0.72, r_outer, 0),
        (half_w * 0.96, r_outer - 0.022, 0),
        (half_w, r_rim + 0.060, 0),
        (half_w * 0.92, r_rim + 0.028, 0),
        (half_w * 0.78, r_rim, 1),
        (half_w * 0.84, r_rim - 0.012, 1),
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
        [Vector((sign * (-half_w * 0.35), 0.0, 0.0)), Vector((sign * (half_w * 0.76), 0.0, 0.0))],
        [0.052, 0.046],
        sides=15,
        mat_index=1,
    )

    for sp in range(5):
        a = (sp / 5.0) * math.tau + 0.18
        dir_v = Vector((0.0, math.cos(a), math.sin(a)))
        p0 = Vector((sign * (half_w * 0.70), 0.0, 0.0)) + dir_v * 0.036
        p1 = Vector((sign * (half_w * 0.78), 0.0, 0.0)) + dir_v * 0.098
        p2 = Vector((sign * (half_w * 0.76), 0.0, 0.0)) + dir_v * (r_rim - 0.008)
        add_swept_tube(bm, [p0, p1, p2], [0.024, 0.019, 0.016], sides=8, scale_x=0.55, scale_y=1.15, mat_index=1)

    obj = create_mesh_object(name, bm, [tire_mat, rim_mat, trim_mat])
    obj.location = axle_pos
    return obj


def build_car() -> tuple[str, int, Vector]:
    reset_scene()
    paint_mat = make_material("CarPaintMat", 0x2563EB, roughness=0.22, metallic=0.38)
    glass_mat = make_material("CabinGlassMat", 0x0D1624, roughness=0.09, metallic=0.45)
    trim_mat = make_material("MatteTrimMat", 0x1A1B20, roughness=0.58, metallic=0.12)
    tire_mat = make_material("TireRubberMat", 0x131418, roughness=0.80, metallic=0.04)
    rim_mat = make_material("AlloyRimMat", 0xDDE2E9, roughness=0.18, metallic=0.88)
    head_mat = make_material(
        "HeadlightMat",
        0xFFF9E6,
        roughness=0.15,
        emission_hex=0xFFE89E,
        emission_strength=3.6,
    )
    tail_mat = make_material(
        "TaillightMat",
        0xFF2626,
        roughness=0.18,
        emission_hex=0xFF1E1E,
        emission_strength=3.4,
    )

    y_stations = [
        -1.365, -1.345, -1.29, -1.21, -1.11, -1.00, -0.91, -0.83, -0.74, -0.68,
        -0.61, -0.52, -0.38, -0.24, -0.16, -0.06, 0.14, 0.36, 0.56, 0.66,
        0.75, 0.83, 0.93, 1.02, 1.12, 1.20, 1.28, 1.34, 1.365,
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
        side_win_recess = 0.014 * smoothstep(-0.60, -0.48, y) * (1.0 - smoothstep(0.88, 1.00, y))
        top_glass_w = (
            smoothstep(-0.68, -0.60, y) * (1.0 - smoothstep(-0.24, -0.18, y))
            + smoothstep(-0.10, -0.04, y) * (1.0 - smoothstep(0.54, 0.60, y))
            + smoothstep(0.68, 0.74, y) * (1.0 - smoothstep(1.12, 1.18, y))
        )
        top_recess = 0.007 * min(1.0, top_glass_w)

        w_roof = w_half * (0.80 - 0.11 * cabin_t)
        w_shoulder = w_half + 0.020 * flare_w
        w_arch_lip = w_half * 0.96 + 0.024 * flare_w
        w_inner_well = min(0.35, w_half * 0.62)

        z_lower_flank = z_sill + 0.36 * (z_belt - z_sill)
        z_mid_flank = z_sill + 0.72 * (z_belt - z_sill)

        w_win_low = w_half * (0.94 - 0.06 * cabin_t) - side_win_recess
        w_win_high = w_roof * 1.04 - side_win_recess * 0.85

        right_pts = [
            (0.0, 0.155),
            (w_inner_well * 0.65, 0.158),
            (w_inner_well, 0.165),
            (w_inner_well, z_sill),
            (w_arch_lip * 0.88, z_sill),
            (w_arch_lip, z_sill + 0.022),
            (w_shoulder * 0.99, max(z_sill + 0.04, z_lower_flank)),
            (w_shoulder * 1.01, max(z_sill + 0.065, z_mid_flank)),
            (w_shoulder * 0.975, z_belt),
            (w_half * (0.95 - 0.04 * cabin_t), z_belt + 0.05 * h_cab),
            (w_win_low, z_belt + 0.46 * h_cab),
            (w_win_high, z_belt + 0.88 * h_cab),
            (w_roof * 0.92, z_roof - 0.012 * (1.0 + cabin_t)),
            (w_roof * 0.70, z_roof - 0.005 - top_recess),
            (0.0, z_roof - top_recess),
        ]

        if y <= -1.355 or y >= 1.355:
            shrink = 0.76 if y < 0 else 0.82
            mid_z = 0.5 * (z_rocker + z_roof)
            right_pts = [
                (x * shrink, mid_z + (z - mid_z) * 0.72)
                for (x, z) in right_pts
            ]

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
            is_under_or_well = strip <= 4
            is_front_lip = y_mid < -1.25 and strip <= 6
            is_rear_diffuser = y_mid > 1.24 and strip <= 6
            is_side_window = strip in (9, 10) and (-0.56 < y_mid < 0.96)
            is_windshield = strip in (12, 13) and (-0.66 < y_mid < -0.20)
            is_pano_roof = strip in (12, 13) and (-0.10 < y_mid < 0.58)
            is_rear_glass = strip in (12, 13) and (0.68 < y_mid < 1.16)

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
            f.material_index = 2 if (j <= 5 or j >= ring_len - 5) else 0
            f.smooth = True

    create_mesh_object("CarBody", bm_body, [paint_mat, glass_mat, trim_mat], subsurf_levels=1)

    bm_mirrors = bmesh.new()
    for sx in (-1.0, 1.0):
        stalk_pts = [
            Vector((sx * 0.535, -0.50, 0.72)),
            Vector((sx * 0.590, -0.51, 0.742)),
        ]
        add_swept_tube(bm_mirrors, stalk_pts, [0.018, 0.015], sides=8, mat_index=2)

        cap_pts = [
            Vector((sx * 0.575, -0.548, 0.750)),
            Vector((sx * 0.615, -0.525, 0.754)),
            Vector((sx * 0.640, -0.495, 0.750)),
        ]
        add_swept_tube(
            bm_mirrors,
            cap_pts,
            [0.024, 0.042, 0.026],
            sides=12,
            scale_x=0.82,
            scale_y=1.18,
            mat_index=0,
        )

        glass_face_pts = [
            Vector((sx * 0.585, -0.486, 0.750)),
            Vector((sx * 0.632, -0.483, 0.750)),
        ]
        add_swept_tube(
            bm_mirrors,
            glass_face_pts,
            [0.018, 0.026],
            sides=10,
            scale_x=0.45,
            scale_y=1.05,
            mat_index=1,
        )

    create_mesh_object("CarMirrors", bm_mirrors, [paint_mat, glass_mat, trim_mat], subsurf_levels=1)

    bm_lights = bmesh.new()
    for sx in (-1.0, 1.0):
        hl_pts = sample_spline(
            [
                Vector((sx * 0.24, -1.348, 0.462)),
                Vector((sx * 0.39, -1.320, 0.482)),
                Vector((sx * 0.50, -1.235, 0.512)),
            ],
            steps_per_seg=4,
        )
        add_swept_tube(
            bm_lights,
            hl_pts,
            [0.028, 0.038, 0.024],
            sides=10,
            scale_x=1.25,
            scale_y=0.70,
            mat_index=0,
        )

    front_drl = sample_spline(
        [
            Vector((-0.24, -1.356, 0.460)),
            Vector((0.0, -1.366, 0.456)),
            Vector((0.24, -1.356, 0.460)),
        ],
        steps_per_seg=4,
    )
    add_swept_tube(bm_lights, front_drl, [0.013, 0.014, 0.013], sides=8, mat_index=0)

    tail_bar = sample_spline(
        [
            Vector((-0.51, 1.245, 0.675)),
            Vector((-0.42, 1.338, 0.672)),
            Vector((0.0, 1.360, 0.675)),
            Vector((0.42, 1.338, 0.672)),
            Vector((0.51, 1.245, 0.675)),
        ],
        steps_per_seg=4,
    )
    add_swept_tube(
        bm_lights,
        tail_bar,
        [0.022, 0.032, 0.028, 0.032, 0.022],
        sides=10,
        scale_x=1.15,
        scale_y=0.68,
        mat_index=1,
    )

    bumper_f = sample_spline(
        [
            Vector((-0.46, -1.275, 0.232)),
            Vector((-0.26, -1.352, 0.226)),
            Vector((0.0, -1.366, 0.224)),
            Vector((0.26, -1.352, 0.226)),
            Vector((0.46, -1.275, 0.232)),
        ],
        steps_per_seg=4,
    )
    add_swept_tube(bm_lights, bumper_f, [0.030, 0.036, 0.038, 0.036, 0.030], sides=8, mat_index=2)

    bumper_r = sample_spline(
        [
            Vector((-0.48, 1.285, 0.262)),
            Vector((-0.26, 1.354, 0.260)),
            Vector((0.0, 1.366, 0.260)),
            Vector((0.26, 1.354, 0.260)),
            Vector((0.48, 1.285, 0.262)),
        ],
        steps_per_seg=4,
    )
    add_swept_tube(bm_lights, bumper_r, [0.034, 0.042, 0.044, 0.042, 0.034], sides=8, mat_index=2)

    create_mesh_object("CarLightsAndBumpers", bm_lights, [head_mat, tail_mat, trim_mat], subsurf_levels=0)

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


def add_rounded_slat(
    bm: bmesh.types.BMesh,
    half_len: float,
    width: float,
    thickness: float,
    center_yz: tuple[float, float],
    tilt_deg: float,
    crown_z: float,
    mat_index: int,
) -> None:
    profile_pts: list[tuple[float, float]] = []
    hw = 0.5 * width - 0.5 * thickness
    ht = 0.5 * thickness
    arc_steps = 5
    for k in range(arc_steps + 1):
        a = -0.5 * math.pi + (k / float(arc_steps)) * math.pi
        profile_pts.append((hw + math.cos(a) * ht, math.sin(a) * ht))
    for k in range(arc_steps + 1):
        a = 0.5 * math.pi + (k / float(arc_steps)) * math.pi
        profile_pts.append((-hw + math.cos(a) * ht, math.sin(a) * ht))

    tilt = math.radians(tilt_deg)
    ct, st = math.cos(tilt), math.sin(tilt)
    cy, cz = center_yz

    x_fracs = [-1.0, -0.965, -0.65, -0.32, 0.0, 0.32, 0.65, 0.965, 1.0]
    end_scales = [0.68, 0.96, 1.0, 1.0, 1.0, 1.0, 1.0, 0.96, 0.68]

    rings: list[list[bmesh.types.BMVert]] = []
    for xf, es in zip(x_fracs, end_scales):
        x = xf * half_len
        arch = crown_z * (1.0 - xf * xf)
        ring: list[bmesh.types.BMVert] = []
        for u, v in profile_pts:
            su = u * es
            sv = v * es
            ry = cy + su * ct - sv * st
            rz = cz + su * st + sv * ct + arch
            ring.append(bm.verts.new(Vector((x, ry, rz))))
        rings.append(ring)

    plen = len(profile_pts)
    for i in range(len(rings) - 1):
        r0 = rings[i]
        r1 = rings[i + 1]
        for j in range(plen):
            jn = (j + 1) % plen
            f = bm.faces.new((r0[j], r0[jn], r1[jn], r1[j]))
            f.material_index = mat_index
            f.smooth = True

    for end_i, flip in ((0, True), (-1, False)):
        er = rings[end_i]
        ce = sum((v.co for v in er), Vector((0.0, 0.0, 0.0))) / float(plen)
        ce.x += -0.008 if end_i == 0 else 0.008
        ve = bm.verts.new(ce)
        for j in range(plen):
            jn = (j + 1) % plen
            f = bm.faces.new((er[jn], er[j], ve) if flip else (er[j], er[jn], ve))
            f.material_index = mat_index
            f.smooth = True


def build_bench() -> tuple[str, int, Vector]:
    reset_scene()
    oak_warm = make_material("BenchOakWarmMat", 0xBC7D45, roughness=0.50)
    oak_honey = make_material("BenchOakHoneyMat", 0xCB8E55, roughness=0.48)
    iron_mat = make_material("CastIronMat", 0x1E2026, roughness=0.40, metallic=0.65)

    bm_slats = bmesh.new()
    slat_specs = [
        ((-0.295, 0.408), -25.0, 0.068, 0.024, 0.004, 0),
        ((-0.205, 0.432), -6.0, 0.068, 0.024, 0.004, 1),
        ((-0.110, 0.430), 4.0, 0.068, 0.024, 0.004, 0),
        ((-0.015, 0.420), 8.0, 0.068, 0.024, 0.004, 1),
        ((0.080, 0.418), 3.0, 0.068, 0.024, 0.004, 0),
        ((0.165, 0.508), 75.0, 0.068, 0.024, 0.005, 1),
        ((0.206, 0.598), 70.0, 0.068, 0.024, 0.006, 0),
        ((0.252, 0.688), 66.0, 0.068, 0.024, 0.008, 1),
        ((0.302, 0.785), 63.0, 0.078, 0.025, 0.016, 0),
    ]
    for yz, tilt, w, th, crown, m_idx in slat_specs:
        add_rounded_slat(bm_slats, 0.905, w, th, yz, tilt, crown, m_idx)

    create_mesh_object("BenchOakSlats", bm_slats, [oak_warm, oak_honey])

    bm_iron = bmesh.new()
    for sx in (-1.0, 1.0):
        fx = sx * 0.79

        for fy in (-0.265, 0.275):
            foot_pts = [
                Vector((fx, fy, 0.0)),
                Vector((fx, fy, 0.018)),
                Vector((fx, fy, 0.042)),
            ]
            add_swept_tube(
                bm_iron,
                foot_pts,
                [0.056, 0.048, 0.028],
                sides=12,
                flat_ground_start=True,
                scale_x=0.85,
                scale_y=1.18,
            )

        front_leg = sample_spline(
            [
                Vector((fx, -0.265, 0.02)),
                Vector((fx, -0.235, 0.18)),
                Vector((fx, -0.275, 0.34)),
                Vector((fx, -0.305, 0.395)),
            ],
            steps_per_seg=5,
        )
        add_swept_tube(bm_iron, front_leg, [0.026, 0.022, 0.021, 0.020], sides=10)

        rear_spine = sample_spline(
            [
                Vector((fx, 0.275, 0.02)),
                Vector((fx, 0.215, 0.19)),
                Vector((fx, 0.135, 0.395)),
                Vector((fx, 0.182, 0.53)),
                Vector((fx, 0.255, 0.69)),
                Vector((fx, 0.332, 0.835)),
            ],
            steps_per_seg=5,
        )
        add_swept_tube(bm_iron, rear_spine, [0.027, 0.023, 0.024, 0.022, 0.020, 0.024], sides=10)

        seat_cradle = sample_spline(
            [
                Vector((fx, -0.308, 0.392)),
                Vector((fx, -0.19, 0.410)),
                Vector((fx, -0.02, 0.398)),
                Vector((fx, 0.135, 0.398)),
            ],
            steps_per_seg=5,
        )
        add_swept_tube(bm_iron, seat_cradle, [0.020, 0.021, 0.021, 0.022], sides=10)

        armrest = sample_spline(
            [
                Vector((fx, 0.230, 0.625)),
                Vector((sx * 0.875, 0.05, 0.612)),
                Vector((sx * 0.905, -0.18, 0.598)),
                Vector((sx * 0.885, -0.315, 0.562)),
                Vector((sx * 0.835, -0.338, 0.478)),
                Vector((fx, -0.295, 0.415)),
                Vector((fx, -0.258, 0.455)),
            ],
            steps_per_seg=5,
        )
        add_swept_tube(
            bm_iron,
            armrest,
            [0.021, 0.024, 0.025, 0.022, 0.019, 0.017, 0.020],
            sides=10,
            scale_x=1.25,
            scale_y=0.78,
        )

        ring_pts: list[Vector] = []
        for k in range(17):
            a = (k / 16.0) * math.tau
            ring_pts.append(Vector((fx, -0.045 + math.cos(a) * 0.105, 0.245 + math.sin(a) * 0.105)))
        add_swept_tube(bm_iron, ring_pts, [0.013, 0.013], sides=8, cap_start=False, cap_end=False)

        diag_a = [Vector((fx, -0.235, 0.17)), Vector((fx, -0.145, 0.23))]
        diag_b = [Vector((fx, 0.205, 0.18)), Vector((fx, 0.055, 0.23))]
        add_swept_tube(bm_iron, diag_a, [0.014, 0.013], sides=8)
        add_swept_tube(bm_iron, diag_b, [0.014, 0.013], sides=8)

    center_rib = sample_spline(
        [
            Vector((0.0, -0.29, 0.392)),
            Vector((0.0, -0.06, 0.402)),
            Vector((0.0, 0.125, 0.398)),
            Vector((0.0, 0.205, 0.56)),
            Vector((0.0, 0.298, 0.765)),
        ],
        steps_per_seg=4,
    )
    add_swept_tube(bm_iron, center_rib, [0.016, 0.018, 0.019, 0.017, 0.015], sides=8)

    tie_bar = [
        Vector((-0.79, -0.045, 0.245)),
        Vector((0.0, -0.045, 0.245)),
        Vector((0.79, -0.045, 0.245)),
    ]
    add_swept_tube(bm_iron, tie_bar, [0.015, 0.016, 0.015], sides=8)

    center_stay = [
        Vector((0.0, -0.045, 0.245)),
        Vector((0.0, 0.04, 0.398)),
    ]
    add_swept_tube(bm_iron, center_stay, [0.014, 0.015], sides=8)

    create_mesh_object("BenchCastIronFrame", bm_iron, iron_mat, subsurf_levels=0)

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


def add_revolved_profile(
    bm: bmesh.types.BMesh,
    center_xy: tuple[float, float],
    rz_points: list[tuple[float, float]],
    sides: int = 24,
    flutes: int = 0,
    flute_amp: float = 0.0,
    flute_z_range: tuple[float, float] = (0.0, 0.0),
    mat_index: int = 0,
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
                f.smooth = True
        elif isinstance(a, list) and isinstance(b, bmesh.types.BMVert):
            for s in range(sides):
                sn = (s + 1) % sides
                f = bm.faces.new((a[s], b, a[sn]))
                f.material_index = mat_index
                f.smooth = True
        elif isinstance(a, list) and isinstance(b, list):
            for s in range(sides):
                sn = (s + 1) % sides
                f = bm.faces.new((a[s], b[s], b[sn], a[sn]))
                f.material_index = mat_index
                f.smooth = True


def build_lamp_post() -> tuple[str, int, Vector]:
    reset_scene()
    bronze_mat = make_material("DarkBronzeMat", 0x3C2F26, roughness=0.28, metallic=0.80)
    glass_mat = make_material("LanternGlassMat", 0xDCEAF6, roughness=0.10, metallic=0.12, alpha=0.34)
    bulb_mat = make_material(
        "LanternBulbMat",
        0xFFE2A8,
        roughness=0.14,
        emission_hex=0xFFE2A8,
        emission_strength=6.2,
    )

    bm_pole = bmesh.new()
    pole_profile = [
        (0.0, 0.0),
        (0.195, 0.0),
        (0.195, 0.035),
        (0.172, 0.055),
        (0.180, 0.082),
        (0.150, 0.115),
        (0.136, 0.155),
        (0.108, 0.56),
        (0.126, 0.595),
        (0.128, 0.625),
        (0.098, 0.655),
        (0.108, 0.685),
        (0.076, 0.72),
        (0.066, 1.38),
        (0.088, 1.405),
        (0.088, 1.430),
        (0.064, 1.455),
        (0.050, 2.54),
        (0.076, 2.575),
        (0.084, 2.605),
        (0.066, 2.635),
        (0.078, 2.665),
        (0.048, 2.70),
        (0.0, 2.71),
    ]
    add_revolved_profile(
        bm_pole,
        (0.0, 0.0),
        pole_profile,
        sides=24,
        flutes=8,
        flute_amp=0.055,
        flute_z_range=(0.15, 0.56),
    )

    arm_pts = sample_spline(
        [
            Vector((0.0, 0.0, 2.68)),
            Vector((0.0, -0.03, 3.04)),
            Vector((0.0, -0.17, 3.33)),
            Vector((0.0, -0.34, 3.395)),
            Vector((0.0, -0.50, 3.30)),
            Vector((0.0, -0.55, 3.14)),
        ],
        steps_per_seg=6,
    )
    add_swept_tube(bm_pole, arm_pts, [0.045, 0.040, 0.035, 0.032, 0.029, 0.027], sides=14)

    scroll_brace = sample_spline(
        [
            Vector((0.0, -0.04, 2.48)),
            Vector((0.0, -0.15, 2.74)),
            Vector((0.0, -0.12, 2.94)),
            Vector((0.0, -0.22, 3.16)),
            Vector((0.0, -0.30, 3.34)),
        ],
        steps_per_seg=5,
    )
    add_swept_tube(bm_pole, scroll_brace, [0.016, 0.015, 0.014, 0.014, 0.015], sides=10)

    lantern_xy = (0.0, -0.55)
    hood_profile = [
        (0.0, 3.22),
        (0.026, 3.195),
        (0.018, 3.165),
        (0.048, 3.145),
        (0.095, 3.115),
        (0.185, 3.070),
        (0.225, 3.045),
        (0.225, 3.028),
        (0.172, 3.028),
        (0.158, 3.038),
        (0.0, 3.045),
    ]
    add_revolved_profile(bm_pole, lantern_xy, hood_profile, sides=24)

    bottom_cup = [
        (0.0, 2.58),
        (0.020, 2.615),
        (0.014, 2.640),
        (0.048, 2.665),
        (0.116, 2.705),
        (0.122, 2.725),
        (0.105, 2.728),
        (0.0, 2.720),
    ]
    add_revolved_profile(bm_pole, lantern_xy, bottom_cup, sides=20)

    for k in range(4):
        ang = math.radians(45.0 + k * 90.0)
        ca, sa = math.cos(ang), math.sin(ang)
        rib_pts = sample_spline(
            [
                Vector((lantern_xy[0] + ca * 0.175, lantern_xy[1] + sa * 0.175, 3.032)),
                Vector((lantern_xy[0] + ca * 0.156, lantern_xy[1] + sa * 0.156, 2.88)),
                Vector((lantern_xy[0] + ca * 0.118, lantern_xy[1] + sa * 0.118, 2.722)),
            ],
            steps_per_seg=4,
        )
        add_swept_tube(bm_pole, rib_pts, [0.011, 0.010, 0.011], sides=8)

    create_mesh_object("LampPostBronze", bm_pole, bronze_mat)

    bm_glass = bmesh.new()
    glass_profile = [
        (0.0, 2.728),
        (0.110, 2.728),
        (0.138, 2.86),
        (0.162, 3.030),
        (0.0, 3.030),
    ]
    add_revolved_profile(bm_glass, lantern_xy, glass_profile, sides=16)
    create_mesh_object("LampLanternGlass", bm_glass, glass_mat)

    bm_bulb = bmesh.new()
    bulb_profile = [
        (0.0, 2.805),
        (0.036, 2.820),
        (0.064, 2.868),
        (0.066, 2.918),
        (0.048, 2.978),
        (0.034, 3.030),
        (0.0, 3.035),
    ]
    add_revolved_profile(bm_bulb, lantern_xy, bulb_profile, sides=18)
    create_mesh_object("LampEmissiveBulb", bm_bulb, bulb_mat)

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


def import_glb_grouped(name: str, filepath: str, location: tuple[float, float, float], rot_z_deg: float) -> bpy.types.Object:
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


def render_preview_sheet(glb_paths: dict[str, str]) -> None:
    reset_scene()
    scene = bpy.context.scene
    scene.render.engine = "BLENDER_EEVEE_NEXT"
    scene.render.resolution_x = 960
    scene.render.resolution_y = 540
    scene.render.resolution_percentage = 100
    scene.render.filepath = PREVIEW_PATH
    scene.eevee.taa_render_samples = 64

    world = bpy.data.worlds.new("PreviewWorld")
    scene.world = world
    world.use_nodes = True
    bg = world.node_tree.nodes["Background"]
    bg.inputs["Color"].default_value = hex_rgba(0x1E293B, 1.0)
    bg.inputs["Strength"].default_value = 1.15

    ground_mat = make_material("StudioFloorMat", 0x283548, roughness=0.78, metallic=0.05)
    podium_mat = make_material("DioramaLawnMat", 0x2B4C3B, roughness=0.86)
    curb_mat = make_material("DioramaRoadMat", 0x333947, roughness=0.72)

    bm_stage = bmesh.new()
    bmesh.ops.create_grid(bm_stage, x_segments=1, y_segments=1, size=40.0)
    for v in bm_stage.verts:
        v.co.z = -0.02
    create_mesh_object("StudioFloor", bm_stage, ground_mat)

    bm_lawn = bmesh.new()
    add_revolved_profile(
        bm_lawn,
        (0.0, 0.6),
        [(0.0, -0.02), (7.6, -0.02), (7.5, 0.0), (0.0, 0.0)],
        sides=48,
    )
    stage_lawn = create_mesh_object("DioramaPad", bm_lawn, podium_mat)
    stage_lawn.scale = (1.18, 0.76, 1.0)

    bm_road = bmesh.new()
    add_rounded_slat(bm_road, 5.8, 2.35, 0.03, (-2.55, -0.005), 0.0, 0.0, 0)
    create_mesh_object("ForegroundWalkway", bm_road, curb_mat)

    import_glb_grouped("Oak", glb_paths["tree_oak.glb"], (-4.15, 1.75, 0.0), 18.0)
    import_glb_grouped("Pine", glb_paths["tree_pine.glb"], (0.35, 2.05, 0.0), -12.0)
    import_glb_grouped("Lamp", glb_paths["lamp_post.glb"], (4.20, 0.95, 0.0), -30.0)

    import_glb_grouped("Bush", glb_paths["bush.glb"], (-3.35, -2.55, 0.0), 16.0)
    import_glb_grouped("Car", glb_paths["car.glb"], (-0.25, -2.60, 0.0), -36.0)
    import_glb_grouped("Bench", glb_paths["bench.glb"], (3.05, -2.55, 0.0), 22.0)

    sun_data = bpy.data.lights.new(name="KeySun", type="SUN")
    sun_data.energy = 4.2
    sun_data.color = hex_rgba(0xFFF4DC)[:3]
    sun_data.angle = math.radians(4.5)
    sun_obj = bpy.data.objects.new("KeySun", sun_data)
    bpy.context.collection.objects.link(sun_obj)
    sun_obj.rotation_euler = (math.radians(52.0), math.radians(-18.0), math.radians(-36.0))

    fill_data = bpy.data.lights.new(name="SkyFill", type="AREA")
    fill_data.energy = 650.0
    fill_data.size = 10.0
    fill_data.color = hex_rgba(0xBBD8FF)[:3]
    fill_obj = bpy.data.objects.new("SkyFill", fill_data)
    bpy.context.collection.objects.link(fill_obj)
    fill_obj.location = Vector((6.5, -6.5, 5.5))
    fill_dir = Vector((0.0, -0.5, 1.6)) - fill_obj.location
    fill_obj.rotation_euler = fill_dir.to_track_quat("-Z", "Y").to_euler()

    rim_data = bpy.data.lights.new(name="WarmRim", type="AREA")
    rim_data.energy = 900.0
    rim_data.size = 9.0
    rim_data.color = hex_rgba(0xFFE4B5)[:3]
    rim_obj = bpy.data.objects.new("WarmRim", rim_data)
    bpy.context.collection.objects.link(rim_obj)
    rim_obj.location = Vector((-3.0, 7.5, 6.2))
    rim_dir = Vector((0.0, 0.0, 2.0)) - rim_obj.location
    rim_obj.rotation_euler = rim_dir.to_track_quat("-Z", "Y").to_euler()

    bulb_glow_data = bpy.data.lights.new(name="LanternPoint", type="POINT")
    bulb_glow_data.energy = 85.0
    bulb_glow_data.color = hex_rgba(0xFFE2A8)[:3]
    bulb_glow_data.shadow_soft_size = 0.25
    bulb_glow_obj = bpy.data.objects.new("LanternPoint", bulb_glow_data)
    bpy.context.collection.objects.link(bulb_glow_obj)
    bulb_glow_obj.location = Vector((4.20 + 0.55 * math.sin(math.radians(30.0)), 0.95 - 0.55 * math.cos(math.radians(30.0)), 2.90))

    cam_data = bpy.data.cameras.new("PreviewCam")
    cam_data.lens = 35.0
    cam_obj = bpy.data.objects.new("PreviewCam", cam_data)
    bpy.context.collection.objects.link(cam_obj)
    cam_obj.location = Vector((0.0, -13.10, 4.15))
    look_target = Vector((0.0, 0.0, 2.05))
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
    ]
    paths: dict[str, str] = {}
    for fname, fn in builders:
        path, _, _ = fn()
        paths[fname] = path
    render_preview_sheet(paths)


if __name__ == "__main__":
    main()
