import math
import os
import bpy
import bmesh
from mathutils import Matrix, Vector


OUTPUT_DIR = "/var/home/kitkat/Projects/Misc/t3-office/packages/web/public/models"
PREVIEW_PATH = "/tmp/t3-characters-preview.png"


def srgb_channel_to_linear(c):
    if c <= 0.04045:
        return c / 12.92
    return ((c + 0.055) / 1.055) ** 2.4


def hex_to_rgba(hex_str, alpha=1.0):
    h = hex_str.lstrip("#")
    r = srgb_channel_to_linear(int(h[0:2], 16) / 255.0)
    g = srgb_channel_to_linear(int(h[2:4], 16) / 255.0)
    b = srgb_channel_to_linear(int(h[4:6], 16) / 255.0)
    return (r, g, b, alpha)


def lerp_rgba(c0, c1, t):
    tc = max(0.0, min(1.0, t))
    return (
        c0[0] + (c1[0] - c0[0]) * tc,
        c0[1] + (c1[1] - c0[1]) * tc,
        c0[2] + (c1[2] - c0[2]) * tc,
        c0[3] + (c1[3] - c0[3]) * tc,
    )


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def make_material(
    name,
    base_hex,
    roughness=0.5,
    metallic=0.0,
    emission_hex=None,
    emission_strength=0.0,
    coat_weight=0.0,
    coat_roughness=0.1,
    transmission=0.0,
    ior=1.45,
    alpha=1.0,
):
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = hex_to_rgba(base_hex, 1.0)
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["Metallic"].default_value = metallic
    bsdf.inputs["IOR"].default_value = ior
    bsdf.inputs["Alpha"].default_value = alpha
    if "Coat Weight" in bsdf.inputs:
        bsdf.inputs["Coat Weight"].default_value = coat_weight
        bsdf.inputs["Coat Roughness"].default_value = coat_roughness
    if "Transmission Weight" in bsdf.inputs:
        bsdf.inputs["Transmission Weight"].default_value = transmission
    if emission_hex is not None and emission_strength > 0.0:
        bsdf.inputs["Emission Color"].default_value = hex_to_rgba(emission_hex, 1.0)
        bsdf.inputs["Emission Strength"].default_value = emission_strength
    if alpha < 1.0:
        mat.blend_method = "BLEND"
    return mat


def make_vertex_color_material(
    name,
    roughness=0.10,
    metallic=0.22,
    coat_weight=1.0,
    coat_roughness=0.04,
    emission_strength=0.28,
    attr_name="Color",
):
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    nt = mat.node_tree
    bsdf = nt.nodes.get("Principled BSDF")
    vcol = nt.nodes.new(type="ShaderNodeVertexColor")
    vcol.layer_name = attr_name
    nt.links.new(vcol.outputs["Color"], bsdf.inputs["Base Color"])
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["Metallic"].default_value = metallic
    if "Coat Weight" in bsdf.inputs:
        bsdf.inputs["Coat Weight"].default_value = coat_weight
        bsdf.inputs["Coat Roughness"].default_value = coat_roughness
    if emission_strength > 0.0:
        nt.links.new(vcol.outputs["Color"], bsdf.inputs["Emission Color"])
        bsdf.inputs["Emission Strength"].default_value = emission_strength
    return mat


def make_empty(name, location=(0.0, 0.0, 0.0), parent=None):
    obj = bpy.data.objects.new(name, None)
    bpy.context.collection.objects.link(obj)
    obj.empty_display_type = "PLAIN_AXES"
    obj.empty_display_size = 0.08
    if parent is not None:
        obj.parent = parent
        obj.matrix_parent_inverse = Matrix.Identity(4)
    obj.location = Vector(location)
    obj.rotation_euler = (0.0, 0.0, 0.0)
    obj.scale = (1.0, 1.0, 1.0)
    return obj


def set_smooth_shading(mesh, smooth=True):
    mesh.polygons.foreach_set("use_smooth", [smooth] * len(mesh.polygons))
    mesh.update()


def finalize_mesh(
    name,
    bm,
    materials,
    parent=None,
    location=(0.0, 0.0, 0.0),
    smooth=True,
    subsurf=0,
    bevel_width=0.0,
    bevel_segments=2,
):
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()

    mat_list = materials if isinstance(materials, (list, tuple)) else [materials]
    for mat in mat_list:
        mesh.materials.append(mat)

    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    if parent is not None:
        obj.parent = parent
        obj.matrix_parent_inverse = Matrix.Identity(4)
    obj.location = Vector(location)
    obj.rotation_euler = (0.0, 0.0, 0.0)
    obj.scale = (1.0, 1.0, 1.0)

    if bevel_width > 0.0:
        mod_bev = obj.modifiers.new(name="Bevel", type="BEVEL")
        mod_bev.width = bevel_width
        mod_bev.segments = bevel_segments
        mod_bev.limit_method = "ANGLE"
        mod_bev.angle_limit = math.radians(32.0)

    if subsurf > 0:
        mod_sub = obj.modifiers.new(name="Subsurf", type="SUBSURF")
        mod_sub.levels = subsurf
        mod_sub.render_levels = subsurf

    if bevel_width > 0.0 or subsurf > 0:
        bpy.context.view_layer.update()
        depsgraph = bpy.context.evaluated_depsgraph_get()
        eval_obj = obj.evaluated_get(depsgraph)
        new_mesh = bpy.data.meshes.new_from_object(eval_obj)
        old_mesh = obj.data
        obj.modifiers.clear()
        obj.data = new_mesh
        bpy.data.meshes.remove(old_mesh)
        new_mesh.name = name

    set_smooth_shading(obj.data, smooth)
    return obj


def bm_add_loft(bm, rings, cap_start=True, cap_end=True, closed=False, mat_index=0):
    vert_rings = []
    for ring in rings:
        vert_rings.append([bm.verts.new(Vector(p)) for p in ring])
    n_rings = len(vert_rings)
    n_seg = len(vert_rings[0])
    ring_pairs = n_rings if closed else n_rings - 1
    for i in range(ring_pairs):
        r0 = vert_rings[i]
        r1 = vert_rings[(i + 1) % n_rings]
        for j in range(n_seg):
            jn = (j + 1) % n_seg
            try:
                f = bm.faces.new((r0[j], r0[jn], r1[jn], r1[j]))
                f.material_index = mat_index
            except ValueError:
                pass
    if not closed and cap_start:
        center = sum((v.co for v in vert_rings[0]), Vector()) / n_seg
        vc = bm.verts.new(center)
        r0 = vert_rings[0]
        for j in range(n_seg):
            jn = (j + 1) % n_seg
            try:
                f = bm.faces.new((vc, r0[jn], r0[j]))
                f.material_index = mat_index
            except ValueError:
                pass
    if not closed and cap_end:
        center = sum((v.co for v in vert_rings[-1]), Vector()) / n_seg
        vc = bm.verts.new(center)
        rl = vert_rings[-1]
        for j in range(n_seg):
            jn = (j + 1) % n_seg
            try:
                f = bm.faces.new((vc, rl[j], rl[jn]))
                f.material_index = mat_index
            except ValueError:
                pass


def compute_bishop_frames(points, closed=False):
    n = len(points)
    tangents = []
    for i in range(n):
        if closed:
            p_prev = points[(i - 1) % n]
            p_next = points[(i + 1) % n]
        elif i == 0:
            p_prev = points[0]
            p_next = points[1]
        elif i == n - 1:
            p_prev = points[-2]
            p_next = points[-1]
        else:
            p_prev = points[i - 1]
            p_next = points[i + 1]
        t = (p_next - p_prev).normalized()
        tangents.append(t)

    up = Vector((0.0, 0.0, 1.0))
    if abs(tangents[0].dot(up)) > 0.92:
        up = Vector((1.0, 0.0, 0.0))
    normal = tangents[0].cross(up).normalized()
    binormal = tangents[0].cross(normal).normalized()

    frames = [(normal, binormal)]
    for i in range(1, n):
        rot = tangents[i - 1].rotation_difference(tangents[i])
        normal = (rot @ normal).normalized()
        normal = (normal - tangents[i] * normal.dot(tangents[i])).normalized()
        binormal = tangents[i].cross(normal).normalized()
        frames.append((normal, binormal))

    if closed:
        rot_close = tangents[-1].rotation_difference(tangents[0])
        n_end = (rot_close @ frames[-1][0]).normalized()
        n_end = (n_end - tangents[0] * n_end.dot(tangents[0])).normalized()
        angle = math.atan2(n_end.dot(frames[0][1]), n_end.dot(frames[0][0]))
        adjusted = []
        for i, (nrm, brm) in enumerate(frames):
            twist = -angle * (i / n)
            c = math.cos(twist)
            s = math.sin(twist)
            n_new = nrm * c + brm * s
            b_new = -nrm * s + brm * c
            adjusted.append((n_new, b_new))
        return adjusted

    return frames


def bm_add_tube(
    bm,
    points,
    radii,
    segments=10,
    cap_start=True,
    cap_end=True,
    closed=False,
    mat_index=0,
    profile_scale=(1.0, 1.0),
    profile_points=None,
    fixed_up=None,
):
    pts = [Vector(p) for p in points]
    if fixed_up is not None:
        up_vec = Vector(fixed_up).normalized()
        n = len(pts)
        frames = []
        for i in range(n):
            p_prev = pts[(i - 1) % n] if closed else pts[max(0, i - 1)]
            p_next = pts[(i + 1) % n] if closed else pts[min(n - 1, i + 1)]
            t = (p_next - p_prev).normalized()
            nrm = up_vec - t * up_vec.dot(t)
            if nrm.length < 1e-4:
                nrm = Vector((0.0, 0.0, 1.0)).cross(t)
            nrm.normalize()
            brm = t.cross(nrm).normalized()
            frames.append((nrm, brm))
    else:
        frames = compute_bishop_frames(pts, closed=closed)
    rings = []
    for i, p in enumerate(pts):
        nrm, brm = frames[i]
        r = radii[i] if isinstance(radii, (list, tuple)) else radii
        ring = []
        if profile_points is not None:
            for u, v in profile_points:
                ring.append(p + nrm * (u * r * profile_scale[0]) + brm * (v * r * profile_scale[1]))
        else:
            for j in range(segments):
                a = 2.0 * math.pi * j / segments
                u = math.cos(a) * profile_scale[0]
                v = math.sin(a) * profile_scale[1]
                ring.append(p + nrm * (u * r) + brm * (v * r))
        rings.append(ring)
    bm_add_loft(bm, rings, cap_start=cap_start, cap_end=cap_end, closed=closed, mat_index=mat_index)


def bm_add_ellipsoid(
    bm,
    center,
    radii,
    u_segs=12,
    v_segs=8,
    mat_index=0,
    rot_matrix=None,
    deform_fn=None,
):
    cx, cy, cz = center
    rx, ry, rz = radii
    ret = bmesh.ops.create_uvsphere(bm, u_segments=u_segs, v_segments=v_segs, radius=1.0)
    verts = ret["verts"]
    vert_set = set(verts)
    for v in verts:
        p = Vector((v.co.x * rx, v.co.y * ry, v.co.z * rz))
        if deform_fn is not None:
            p = deform_fn(p)
        if rot_matrix is not None:
            p = rot_matrix @ p
        v.co = p + Vector((cx, cy, cz))
    for f in bm.faces:
        if all(v in vert_set for v in f.verts):
            f.material_index = mat_index


def bm_add_box(bm, center, size, mat_index=0, rot_matrix=None, bevel=0.0, bevel_segs=2):
    sx, sy, sz = size
    ret = bmesh.ops.create_cube(bm, size=1.0)
    verts = ret["verts"]
    vert_set = set(verts)
    for v in verts:
        v.co = Vector((v.co.x * sx, v.co.y * sy, v.co.z * sz))
    edges = [e for e in bm.edges if e.verts[0] in vert_set and e.verts[1] in vert_set]
    if bevel > 0.0:
        res = bmesh.ops.bevel(
            bm,
            geom=edges,
            offset=bevel,
            segments=bevel_segs,
            profile=0.5,
            affect="EDGES",
            clamp_overlap=True,
        )
        vert_set = {v for v in vert_set if v.is_valid}
        vert_set.update(v for v in res["verts"] if v.is_valid)
    cx, cy, cz = center
    for v in vert_set:
        p = v.co
        if rot_matrix is not None:
            p = rot_matrix @ p
        v.co = p + Vector((cx, cy, cz))
    for f in bm.faces:
        if f.is_valid and all(v in vert_set for v in f.verts):
            f.material_index = mat_index


def bm_add_cylinder(
    bm,
    center,
    radius_bottom,
    radius_top,
    depth,
    segments=12,
    mat_index=0,
    rot_matrix=None,
):
    ret = bmesh.ops.create_cone(
        bm,
        cap_ends=True,
        cap_tris=False,
        segments=segments,
        radius1=radius_bottom,
        radius2=radius_top,
        depth=depth,
    )
    verts = ret["verts"]
    vert_set = set(verts)
    cx, cy, cz = center
    for v in verts:
        p = v.co
        if rot_matrix is not None:
            p = rot_matrix @ p
        v.co = p + Vector((cx, cy, cz))
    for f in bm.faces:
        if all(v in vert_set for v in f.verts):
            f.material_index = mat_index


def squircle_point(angle, rx, ry, power=0.82):
    ca = math.cos(angle)
    sa = math.sin(angle)
    x = math.copysign(abs(ca) ** power, ca) * rx
    y = math.copysign(abs(sa) ** power, sa) * ry
    return x, y


def gemini_star_2d(angle, radius, exponent=0.55):
    ca = math.cos(angle)
    sa = math.sin(angle)
    p = 2.0 / exponent
    x = math.copysign(abs(ca) ** p, ca) * radius
    z = math.copysign(abs(sa) ** p, sa) * radius
    return x, z


def build_gemini_star_bmesh(radius, depth, n_ang=64, exponent=0.55, center=(0.0, 0.0, 0.0), rot_matrix=None):
    bm = bmesh.new()
    cx, cy, cz = center
    offset = Vector((cx, cy, cz))

    def transform(v):
        return (rot_matrix @ v if rot_matrix is not None else v) + offset

    angles = [2.0 * math.pi * j / n_ang for j in range(n_ang)]
    ring_us = [0.14, 0.34, 0.56, 0.75, 0.88, 0.96, 1.0]
    front_rings = []
    back_rings = []

    for u in ring_us[:-1]:
        y_val = depth * ((1.0 - (u ** 2.10)) ** 0.50)
        exp_local = exponent + (2.0 - exponent) * ((1.0 - u) ** 2.2)
        f_ring = []
        b_ring = []
        for a in angles:
            sx, sz = gemini_star_2d(a, radius * u, exp_local)
            f_ring.append(bm.verts.new(transform(Vector((sx, -y_val, sz)))))
            b_ring.append(bm.verts.new(transform(Vector((sx, y_val, sz)))))
        front_rings.append(f_ring)
        back_rings.append(b_ring)

    rim_ring = []
    for a in angles:
        sx, sz = gemini_star_2d(a, radius, exponent)
        rim_ring.append(bm.verts.new(transform(Vector((sx, 0.0, sz)))))

    v_front_center = bm.verts.new(transform(Vector((0.0, -depth, 0.0))))
    v_back_center = bm.verts.new(transform(Vector((0.0, depth, 0.0))))

    for j in range(n_ang):
        jn = (j + 1) % n_ang
        bm.faces.new((v_front_center, front_rings[0][jn], front_rings[0][j]))
        bm.faces.new((v_back_center, back_rings[0][j], back_rings[0][jn]))

    for r_idx in range(len(front_rings) - 1):
        f0 = front_rings[r_idx]
        f1 = front_rings[r_idx + 1]
        b0 = back_rings[r_idx]
        b1 = back_rings[r_idx + 1]
        for j in range(n_ang):
            jn = (j + 1) % n_ang
            bm.faces.new((f0[j], f0[jn], f1[jn], f1[j]))
            bm.faces.new((b0[jn], b0[j], b1[j], b1[jn]))

    f_last = front_rings[-1]
    b_last = back_rings[-1]
    for j in range(n_ang):
        jn = (j + 1) % n_ang
        bm.faces.new((f_last[j], f_last[jn], rim_ring[jn], rim_ring[j]))
        bm.faces.new((b_last[jn], b_last[j], rim_ring[j], rim_ring[jn]))

    return bm


def apply_gemini_vertex_gradient(mesh, radius, center=(0.0, 0.0, 0.0)):
    col_cobalt = hex_to_rgba("#1E5EFF")
    col_indigo = hex_to_rgba("#5246E5")
    col_violet = hex_to_rgba("#9B3DF5")
    col_cyan = hex_to_rgba("#38BDF8")

    attr = mesh.color_attributes.new(name="Color", type="FLOAT_COLOR", domain="POINT")
    cx, cy, cz = center
    for i, vert in enumerate(mesh.vertices):
        nx = (vert.co.x - cx) / max(radius, 1e-4)
        ny = (vert.co.y - cy) / max(radius, 1e-4)
        nz = (vert.co.z - cz) / max(radius, 1e-4)

        t = max(0.0, min(1.0, 0.46 + 0.42 * nx - 0.18 * nz))
        if t < 0.48:
            col = lerp_rgba(col_cobalt, col_indigo, t / 0.48)
        else:
            col = lerp_rgba(col_indigo, col_violet, (t - 0.48) / 0.52)

        cyan_spot = math.exp(-((nx + 0.08) ** 2 + (nz - 0.72) ** 2) / 0.28)
        cyan_rim = max(0.0, min(1.0, 0.30 - abs(ny) * 1.6)) * max(0.0, nz)
        cyan_mix = max(0.0, min(0.62, 0.48 * cyan_spot + 0.24 * cyan_rim))
        col = lerp_rgba(col, col_cyan, cyan_mix)
        attr.data[i].color = col


def offset_polygon_2d(points, inset):
    n = len(points)
    out = []
    for i in range(n):
        p_prev = points[(i - 1) % n]
        p_curr = points[i]
        p_next = points[(i + 1) % n]
        e0 = (p_curr[0] - p_prev[0], p_curr[1] - p_prev[1])
        e1 = (p_next[0] - p_curr[0], p_next[1] - p_curr[1])
        l0 = math.hypot(e0[0], e0[1]) or 1.0
        l1 = math.hypot(e1[0], e1[1]) or 1.0
        n0 = (-e0[1] / l0, e0[0] / l0)
        n1 = (-e1[1] / l1, e1[0] / l1)
        bx = n0[0] + n1[0]
        bz = n0[1] + n1[1]
        bl = math.hypot(bx, bz)
        if bl < 1e-4:
            nx, nz = n0
            scale = inset
        else:
            nx, nz = bx / bl, bz / bl
            denom = max(0.45, nx * n0[0] + nz * n0[1])
            scale = min(inset / denom, inset * 1.85)
        out.append((p_curr[0] + nx * scale, p_curr[1] + nz * scale))
    return out


def add_beveled_extrusion_xz(bm, poly_ccw, half_depth, bevel_xy, bevel_y, mat_face=0, mat_bevel=0):
    inner_poly = offset_polygon_2d(poly_ccw, bevel_xy)
    mid_poly = offset_polygon_2d(poly_ccw, bevel_xy * 0.42)
    n = len(poly_ccw)

    y_layers = [
        (inner_poly, -half_depth),
        (mid_poly, -(half_depth - bevel_y * 0.35)),
        (poly_ccw, -(half_depth - bevel_y)),
        (poly_ccw, half_depth - bevel_y),
        (mid_poly, half_depth - bevel_y * 0.35),
        (inner_poly, half_depth),
    ]
    rings = []
    for pts, y_val in y_layers:
        rings.append([bm.verts.new(Vector((x, y_val, z))) for x, z in pts])

    for li in range(len(rings) - 1):
        r0 = rings[li]
        r1 = rings[li + 1]
        m_idx = mat_bevel if li in (0, 1, 3, 4) else mat_face
        for j in range(n):
            jn = (j + 1) % n
            f = bm.faces.new((r0[j], r0[jn], r1[jn], r1[j]))
            f.material_index = m_idx

    vf_center = bm.verts.new(Vector((0.0, -half_depth, 0.0)))
    vb_center = bm.verts.new(Vector((0.0, half_depth, 0.0)))
    r_front = rings[0]
    r_back = rings[-1]
    for j in range(n):
        jn = (j + 1) % n
        ff = bm.faces.new((vf_center, r_front[jn], r_front[j]))
        ff.material_index = mat_face
        fb = bm.faces.new((vb_center, r_back[j], r_back[jn]))
        fb.material_index = mat_face


def build_player(root_offset=(0.0, 0.0, 0.0)):
    hoodie_mat = make_material("HoodieMat", "#4F6EF7", roughness=0.60)
    hood_inner_mat = make_material("HoodInnerMat", "#1F263D", roughness=0.78)
    cord_mat = make_material("CordMat", "#F3F1EC", roughness=0.58)
    aglet_mat = make_material("AgletMat", "#CBD5E1", roughness=0.22, metallic=0.92)
    skin_mat = make_material("SkinMat", "#F2C3A3", roughness=0.46)
    ear_inner_mat = make_material("EarInnerMat", "#DDA284", roughness=0.54)
    hair_mat = make_material("HairMat", "#281D17", roughness=0.48)
    eye_mat = make_material("EyeMat", "#121116", roughness=0.05, coat_weight=1.0, coat_roughness=0.03)
    glint_mat = make_material("GlintMat", "#FFFFFF", roughness=0.08, emission_hex="#FFFFFF", emission_strength=0.45)
    mouth_mat = make_material("MouthMat", "#AE5856", roughness=0.45)
    pants_mat = make_material("PantsMat", "#22252E", roughness=0.70)
    cuff_mat = make_material("CuffMat", "#1A1D24", roughness=0.75)
    sock_mat = make_material("SockMat", "#F2F4F8", roughness=0.68)
    shoe_upper_mat = make_material("ShoeUpperMat", "#2D3240", roughness=0.42)
    shoe_accent_mat = make_material("ShoeAccentMat", "#4E566B", roughness=0.48)
    sole_mat = make_material("SoleMat", "#F4F5F7", roughness=0.35)

    body_pivot = make_empty("BodyPivot", root_offset)

    torso_bm = bmesh.new()
    torso_levels = [
        (0.685, 0.168, 0.114, 0.002, 0.86),
        (0.745, 0.184, 0.124, -0.004, 0.84),
        (0.860, 0.194, 0.130, -0.005, 0.84),
        (0.990, 0.214, 0.136, -0.003, 0.84),
        (1.125, 0.232, 0.134, 0.002, 0.82),
        (1.195, 0.172, 0.112, 0.006, 0.88),
        (1.235, 0.088, 0.084, 0.004, 0.96),
    ]
    n_seg = 12
    torso_rings = []
    for z, rx, ry, y_off, pwr in torso_levels:
        ring = []
        for j in range(n_seg):
            a = 2.0 * math.pi * j / n_seg
            x, y = squircle_point(a, rx, ry, pwr)
            z_mod = z
            if z > 1.16 and y < 0.0:
                z_mod -= 0.036 * (-y / ry)
            ring.append(Vector((x, y + y_off, z_mod)))
        torso_rings.append(ring)
    bm_add_loft(torso_bm, torso_rings, cap_start=True, cap_end=True, mat_index=0)

    rib_rings = []
    for z, r_scale in ((0.665, 0.96), (0.692, 1.00), (0.728, 0.98)):
        ring = []
        for j in range(14):
            a = 2.0 * math.pi * j / 14
            rib = 1.0 + 0.012 * math.cos(a * 7)
            x, y = squircle_point(a, 0.174 * r_scale * rib, 0.120 * r_scale * rib, 0.86)
            ring.append(Vector((x, y + 0.001, z)))
        rib_rings.append(ring)
    bm_add_loft(torso_bm, rib_rings, cap_start=True, cap_end=True, mat_index=0)

    pocket_rings = []
    p_profile = [
        (0.752, 0.128, 0.022),
        (0.805, 0.134, 0.028),
        (0.865, 0.116, 0.024),
        (0.912, 0.088, 0.010),
    ]
    for z, half_w, depth in p_profile:
        ring = []
        for j in range(10):
            a = 2.0 * math.pi * j / 10
            px = math.cos(a) * half_w
            base_y = -0.128 + 0.026 * (px / 0.15) ** 2
            py = base_y - (depth if math.sin(a) < 0 else 0.0) * abs(math.sin(a)) ** 0.72
            if math.sin(a) >= 0:
                py = base_y + 0.012
            ring.append(Vector((px, py, z)))
        pocket_rings.append(ring)
    bm_add_loft(torso_bm, pocket_rings, cap_start=True, cap_end=True, mat_index=0)

    for sx in (-1.0, 1.0):
        slot_pts = [
            Vector((sx * 0.128, -0.116, 0.772)),
            Vector((sx * 0.114, -0.126, 0.835)),
            Vector((sx * 0.094, -0.132, 0.892)),
        ]
        bm_add_tube(torso_bm, slot_pts, [0.009, 0.010, 0.007], segments=5, mat_index=1)

    hood_arc_pts = []
    hood_radii = []
    for i in range(11):
        t = i / 10.0
        ang = math.radians(-102.0 + 204.0 * t)
        hx = math.sin(ang) * 0.146
        hy = math.cos(ang) * 0.095 + 0.068
        hz = 1.188 + 0.016 * math.cos(ang * 0.85) - 0.044 * max(0.0, math.cos(ang)) ** 2
        if abs(ang) < 0.7:
            hy += 0.028 * math.cos(ang * 2.0)
            hz -= 0.028 * math.cos(ang * 2.0)
        hood_arc_pts.append(Vector((hx, hy, hz)))
        hood_radii.append(0.032 + 0.014 * max(0.0, math.cos(ang)))
    bm_add_tube(
        torso_bm,
        hood_arc_pts,
        hood_radii,
        segments=8,
        cap_start=True,
        cap_end=True,
        mat_index=0,
        profile_scale=(1.0, 0.76),
    )

    hood_drape_rings = []
    for z, rx, ry, yc in (
        (1.06, 0.094, 0.024, 0.162),
        (1.12, 0.128, 0.034, 0.172),
        (1.17, 0.134, 0.036, 0.158),
        (1.22, 0.092, 0.022, 0.118),
    ):
        ring = []
        for j in range(10):
            a = 2.0 * math.pi * j / 10
            ring.append(Vector((math.cos(a) * rx, yc + math.sin(a) * ry, z)))
        hood_drape_rings.append(ring)
    bm_add_loft(torso_bm, hood_drape_rings, cap_start=True, cap_end=True, mat_index=0)

    bm_add_ellipsoid(torso_bm, (0.0, 0.026, 1.194), (0.082, 0.068, 0.024), u_segs=8, v_segs=6, mat_index=1)

    for idx, sx in enumerate((-1.0, 1.0)):
        ex = sx * 0.042
        bm_add_cylinder(
            torso_bm,
            (ex, -0.118, 1.178),
            0.009,
            0.009,
            0.008,
            segments=6,
            mat_index=3,
            rot_matrix=Matrix.Rotation(math.radians(82.0), 3, "X"),
        )
        sway = 0.005 if idx == 0 else -0.004
        cord_len = 0.175 if idx == 0 else 0.162
        cord_pts = [
            Vector((ex, -0.122, 1.178)),
            Vector((ex + sway * 0.5, -0.142, 1.120)),
            Vector((ex - sway * 0.2, -0.146, 1.060)),
            Vector((ex + sway * 0.6, -0.144, 1.178 - cord_len)),
        ]
        bm_add_tube(torso_bm, cord_pts, [0.006, 0.0058, 0.0058, 0.0058], segments=5, mat_index=2)
        tip = cord_pts[-1]
        bm_add_cylinder(
            torso_bm,
            (tip.x, tip.y, tip.z - 0.013),
            0.007,
            0.0065,
            0.026,
            segments=6,
            mat_index=3,
        )

    finalize_mesh(
        "Torso",
        torso_bm,
        [hoodie_mat, hood_inner_mat, cord_mat, aglet_mat],
        parent=body_pivot,
        subsurf=1,
    )

    head_pivot = make_empty("HeadPivot", (0.0, 0.0, 1.32), parent=body_pivot)

    head_bm = bmesh.new()
    bm_add_cylinder(head_bm, (0.0, 0.006, -0.055), 0.062, 0.055, 0.14, segments=10, mat_index=0)

    def sculpt_head(p):
        x, y, z = p.x, p.y, p.z
        if z < 0.0:
            t = min(1.0, abs(z) / 0.178)
            x *= 1.0 - 0.24 * (t ** 1.45)
            if y < 0.0:
                y *= 1.0 - 0.08 * (t ** 1.3)
                z -= 0.012 * (1.0 - min(1.0, abs(x) / 0.11)) * t
        else:
            t = min(1.0, z / 0.180)
            x *= 1.0 - 0.06 * (t ** 2)
        if y < -0.08 and -0.04 < z < 0.03:
            cheek = math.exp(-((abs(x) - 0.092) ** 2) / 0.0032 - ((z + 0.008) ** 2) / 0.0028)
            y -= 0.008 * cheek
            x += math.copysign(0.005 * cheek, x)
        if y < -0.10 and 0.00 < z < 0.065:
            socket = math.exp(-((abs(x) - 0.058) ** 2) / 0.0014 - ((z - 0.032) ** 2) / 0.0012)
            y += 0.009 * socket
        if y < -0.12 and -0.09 < z < -0.025:
            mouth_flat = math.exp(-(x ** 2) / 0.0025 - ((z + 0.055) ** 2) / 0.0015)
            y += 0.005 * mouth_flat
        return Vector((x, y, z))

    bm_add_ellipsoid(
        head_bm,
        (0.0, 0.004, 0.145),
        (0.154, 0.166, 0.178),
        u_segs=14,
        v_segs=10,
        mat_index=0,
        deform_fn=sculpt_head,
    )

    nose_pts = [
        Vector((0.0, -0.156, 0.160)),
        Vector((0.0, -0.171, 0.131)),
        Vector((0.0, -0.163, 0.121)),
    ]
    bm_add_tube(head_bm, nose_pts, [0.007, 0.010, 0.008], segments=6, mat_index=0, profile_scale=(0.82, 1.05))

    for sx in (-1.0, 1.0):
        ear_rot = Matrix.Rotation(math.radians(sx * -14.0), 3, "Z") @ Matrix.Rotation(
            math.radians(sx * 10.0), 3, "Y"
        )
        bm_add_ellipsoid(
            head_bm,
            (sx * 0.154, 0.008, 0.132),
            (0.020, 0.030, 0.042),
            u_segs=8,
            v_segs=6,
            mat_index=0,
            rot_matrix=ear_rot,
        )
        bm_add_ellipsoid(
            head_bm,
            (sx * 0.159, 0.001, 0.130),
            (0.009, 0.015, 0.022),
            u_segs=6,
            v_segs=4,
            mat_index=1,
            rot_matrix=ear_rot,
        )

    for sx in (-1.0, 1.0):
        eye_rot = Matrix.Rotation(math.radians(sx * 16.0), 3, "Z")
        bm_add_ellipsoid(
            head_bm,
            (sx * 0.052, -0.150, 0.158),
            (0.020, 0.013, 0.017),
            u_segs=8,
            v_segs=6,
            mat_index=2,
            rot_matrix=eye_rot,
        )
        bm_add_ellipsoid(
            head_bm,
            (sx * 0.052 + 0.006, -0.162, 0.164),
            (0.0048, 0.004, 0.0052),
            u_segs=6,
            v_segs=4,
            mat_index=3,
        )
        brow_pts = [
            Vector((sx * 0.026, -0.157, 0.192)),
            Vector((sx * 0.054, -0.156, 0.197)),
            Vector((sx * 0.084, -0.142, 0.188)),
        ]
        bm_add_tube(head_bm, brow_pts, [0.0060, 0.0072, 0.0048], segments=5, mat_index=4)

    def sculpt_hair_cap(p):
        x, y, z = p.x, p.y, p.z
        if z < 0.06 and y < -0.02:
            z = max(z, 0.06 + (-y) * 0.55)
        if z > 0.24:
            z += 0.036 * math.exp(-((x - 0.01) ** 2 + (y - 0.01) ** 2) / 0.026)
        if y > 0.04 and z < 0.12:
            y += 0.014 * math.exp(-((z - 0.07) ** 2) / 0.008)
        return Vector((x, y, z))

    hair_cap_rings = []
    for i in range(6):
        t = i / 5.0
        phi = math.radians(-16.0 + 106.0 * t)
        ring = []
        for j in range(12):
            theta = 2.0 * math.pi * j / 12
            x = math.cos(phi) * math.cos(theta) * 0.174
            y = math.cos(phi) * math.sin(theta) * 0.180 + 0.014
            z = math.sin(phi) * 0.186 + 0.172
            if y < -0.05:
                cut_lift = (-y - 0.05) * 0.72
                z = max(z, 0.205 + cut_lift)
            if y > 0.03 and i <= 1:
                z -= 0.062 * (1.0 - t * 3.0) * (y / 0.18)
            ring.append(sculpt_hair_cap(Vector((x, y, z))))
        hair_cap_rings.append(ring)
    bm_add_loft(head_bm, hair_cap_rings, cap_start=True, cap_end=True, mat_index=4)

    bang_specs = [
        (-0.115, 0.07, -0.145, 0.05, -0.132, 0.01, 0.032),
        (-0.070, 0.09, -0.092, 0.08, -0.078, 0.035, 0.036),
        (-0.020, 0.10, -0.024, 0.09, 0.008, 0.052, 0.040),
        (0.032, 0.10, 0.054, 0.09, 0.082, 0.046, 0.038),
        (0.082, 0.08, 0.114, 0.07, 0.130, 0.025, 0.034),
    ]
    for x0, z_top_off, x1, z_mid_off, x2, z_tip, rad in bang_specs:
        pts = [
            Vector((x0 * 0.65, -0.01, 0.326 + z_top_off * 0.18)),
            Vector((x0 * 0.95, -0.112, 0.282 + z_mid_off * 0.22)),
            Vector((x1, -0.166, 0.230 + z_tip * 0.28)),
            Vector((x2, -0.162, 0.194 + z_tip * 0.35)),
        ]
        bm_add_tube(
            head_bm,
            pts,
            [rad * 0.72, rad, rad * 0.76, rad * 0.24],
            segments=6,
            mat_index=4,
            profile_scale=(1.30, 0.56),
        )

    crown_sweeps = [
        (-0.082, 0.045, 0.325, -0.018, -0.055, 0.358, 0.044),
        (0.002, 0.038, 0.330, 0.072, -0.042, 0.362, 0.048),
        (0.075, 0.048, 0.315, 0.128, -0.006, 0.338, 0.038),
    ]
    for x0, y0, z0, x1, y1, z1, rad in crown_sweeps:
        pts = [
            Vector((x0, y0, z0 - 0.020)),
            Vector(((x0 + x1) * 0.45, (y0 + y1) * 0.5 - 0.008, (z0 + z1) * 0.5 + 0.022)),
            Vector((x1, y1, z1 - 0.010)),
        ]
        bm_add_tube(
            head_bm,
            pts,
            [rad, rad * 0.86, rad * 0.40],
            segments=6,
            mat_index=4,
            profile_scale=(1.32, 0.68),
        )

    for sx in (-1.0, 1.0):
        side_pts = [
            Vector((sx * 0.156, 0.020, 0.225)),
            Vector((sx * 0.166, -0.024, 0.162)),
            Vector((sx * 0.154, -0.055, 0.105)),
        ]
        bm_add_tube(
            head_bm,
            side_pts,
            [0.032, 0.026, 0.012],
            segments=6,
            mat_index=4,
            profile_scale=(0.62, 1.22),
        )

    finalize_mesh(
        "Head",
        head_bm,
        [skin_mat, ear_inner_mat, eye_mat, glint_mat, hair_mat],
        parent=head_pivot,
        subsurf=1,
    )

    mouth_bm = bmesh.new()
    mouth_pts = [
        Vector((-0.025, 0.002, 0.004)),
        Vector((-0.009, -0.002, -0.001)),
        Vector((0.009, -0.002, -0.001)),
        Vector((0.025, 0.002, 0.004)),
    ]
    bm_add_tube(mouth_bm, mouth_pts, [0.0032, 0.0042, 0.0042, 0.0032], segments=6, mat_index=0)
    finalize_mesh(
        "Mouth",
        mouth_bm,
        [mouth_mat],
        parent=head_pivot,
        location=(0.0, -0.154, 0.072),
        subsurf=1,
    )

    for side_name, sx in (("Left", -1.0), ("Right", 1.0)):
        arm_pivot = make_empty(f"{side_name}ArmPivot", (sx * 0.228, 0.0, 1.148), parent=body_pivot)
        arm_bm = bmesh.new()
        sleeve_pts = [
            Vector((sx * -0.058, 0.004, -0.010)),
            Vector((sx * -0.008, 0.002, -0.036)),
            Vector((sx * 0.022, -0.004, -0.165)),
            Vector((sx * 0.032, -0.022, -0.320)),
            Vector((sx * 0.034, -0.032, -0.418)),
        ]
        sleeve_radii = [0.060, 0.058, 0.051, 0.044, 0.037]
        bm_add_tube(arm_bm, sleeve_pts, sleeve_radii, segments=8, mat_index=0)

        cuff_pts = [
            Vector((sx * 0.034, -0.032, -0.410)),
            Vector((sx * 0.034, -0.034, -0.436)),
            Vector((sx * 0.034, -0.035, -0.456)),
        ]
        bm_add_tube(arm_bm, cuff_pts, [0.039, 0.037, 0.033], segments=8, mat_index=0)

        hx, hy, hz = sx * 0.034, -0.037, -0.490
        bm_add_ellipsoid(arm_bm, (hx, hy, hz), (0.031, 0.036, 0.042), u_segs=7, v_segs=5, mat_index=1)
        bm_add_ellipsoid(arm_bm, (hx, hy - 0.008, hz - 0.024), (0.025, 0.028, 0.026), u_segs=6, v_segs=5, mat_index=1)
        thumb_pts = [
            Vector((hx - sx * 0.014, hy - 0.018, hz + 0.008)),
            Vector((hx - sx * 0.028, hy - 0.032, hz - 0.012)),
            Vector((hx - sx * 0.025, hy - 0.036, hz - 0.028)),
        ]
        bm_add_tube(arm_bm, thumb_pts, [0.012, 0.011, 0.008], segments=5, mat_index=1)

        finalize_mesh(
            f"{side_name}Arm",
            arm_bm,
            [hoodie_mat, skin_mat],
            parent=arm_pivot,
            subsurf=1,
        )

    for side_name, sx in (("Left", -1.0), ("Right", 1.0)):
        leg_pivot = make_empty(f"{side_name}LegPivot", (sx * 0.095, 0.0, 0.72), parent=body_pivot)
        leg_bm = bmesh.new()

        trouser_pts = [
            Vector((0.0, 0.0, 0.02)),
            Vector((0.0, 0.0, -0.14)),
            Vector((0.0, -0.008, -0.34)),
            Vector((0.0, -0.002, -0.575)),
        ]
        bm_add_tube(leg_bm, trouser_pts, [0.078, 0.072, 0.060, 0.050], segments=8, mat_index=0)

        cuff_pts = [
            Vector((0.0, -0.002, -0.564)),
            Vector((0.0, -0.002, -0.592)),
            Vector((0.0, -0.002, -0.608)),
        ]
        bm_add_tube(leg_bm, cuff_pts, [0.053, 0.054, 0.049], segments=8, mat_index=1)
        bm_add_cylinder(leg_bm, (0.0, -0.002, -0.625), 0.040, 0.042, 0.044, segments=8, mat_index=2)

        sole_levels = [
            (-0.720, 0.066, 0.132, -0.042, 0.74),
            (-0.708, 0.070, 0.140, -0.044, 0.74),
            (-0.686, 0.071, 0.141, -0.044, 0.76),
            (-0.674, 0.067, 0.134, -0.042, 0.78),
        ]
        sole_rings = []
        for z, rx, ry, yc, pwr in sole_levels:
            ring = []
            for j in range(10):
                a = 2.0 * math.pi * j / 10
                x, y = squircle_point(a, rx, ry, pwr)
                if y > 0.02:
                    x *= 0.88
                ring.append(Vector((x, y + yc, z)))
            sole_rings.append(ring)
        bm_add_loft(leg_bm, sole_rings, cap_start=True, cap_end=True, mat_index=5)

        upper_levels = [
            (-0.678, 0.064, 0.124, -0.034, 0.78),
            (-0.652, 0.062, 0.114, -0.028, 0.80),
            (-0.626, 0.055, 0.086, -0.012, 0.84),
            (-0.610, 0.050, 0.064, 0.000, 0.88),
        ]
        upper_rings = []
        for z, rx, ry, yc, pwr in upper_levels:
            ring = []
            for j in range(10):
                a = 2.0 * math.pi * j / 10
                x, y = squircle_point(a, rx, ry, pwr)
                ring.append(Vector((x, y + yc, z)))
            upper_rings.append(ring)
        bm_add_loft(leg_bm, upper_rings, cap_start=True, cap_end=True, mat_index=3)

        bm_add_ellipsoid(
            leg_bm,
            (0.0, -0.132, -0.665),
            (0.054, 0.048, 0.028),
            u_segs=8,
            v_segs=6,
            mat_index=5,
        )

        bm_add_ellipsoid(
            leg_bm,
            (0.0, -0.046, -0.614),
            (0.038, 0.024, 0.030),
            u_segs=6,
            v_segs=5,
            mat_index=4,
            rot_matrix=Matrix.Rotation(math.radians(24.0), 3, "X"),
        )

        for lz, ly in ((-0.634, -0.082), (-0.646, -0.102), (-0.656, -0.120)):
            bm_add_box(leg_bm, (0.0, ly, lz), (0.050, 0.010, 0.007), mat_index=5)

        finalize_mesh(
            f"{side_name}Leg",
            leg_bm,
            [pants_mat, cuff_mat, sock_mat, shoe_upper_mat, shoe_accent_mat, sole_mat],
            parent=leg_pivot,
            subsurf=1,
        )

    return [body_pivot]


def build_agent_claude(root_offset=(0.0, 0.0, 0.0)):
    ox, oy, oz = root_offset
    coral_mat = make_material(
        "ClaudeCoralMat",
        "#D97757",
        roughness=0.34,
        metallic=0.05,
        coat_weight=0.28,
        coat_roughness=0.20,
    )
    coral_bevel_mat = make_material(
        "ClaudeCoralEdgeMat",
        "#C46142",
        roughness=0.36,
        metallic=0.10,
        coat_weight=0.22,
    )
    led_eye_mat = make_material(
        "ClaudeLedEyeMat",
        "#FFF8EC",
        roughness=0.08,
        emission_hex="#FFF1D6",
        emission_strength=2.8,
    )
    halo_mat = make_material(
        "ClaudeHaloMat",
        "#E29A7C",
        roughness=0.30,
        metallic=0.45,
        emission_hex="#D97757",
        emission_strength=0.35,
    )
    spark_mat = make_material(
        "ClaudeSparkMat",
        "#FFF3DE",
        roughness=0.12,
        emission_hex="#FFDFB0",
        emission_strength=2.0,
    )

    head_pivot = make_empty("HeadPivot", (ox, oy, oz + 1.00))
    hbm = bmesh.new()

    spoke_specs = [
        (6.0, 0.435, 0.024),
        (35.0, 0.368, 0.021),
        (64.0, 0.442, 0.025),
        (94.0, 0.392, 0.022),
        (124.0, 0.432, 0.024),
        (155.0, 0.362, 0.021),
        (184.0, 0.442, 0.025),
        (213.0, 0.378, 0.022),
        (243.0, 0.438, 0.025),
        (273.0, 0.388, 0.022),
        (303.0, 0.428, 0.024),
        (335.0, 0.370, 0.021),
    ]

    star_poly = []
    n_spokes = len(spoke_specs)
    for i in range(n_spokes):
        deg, length, wt = spoke_specs[i]
        a = math.radians(deg)
        dx, dz = math.cos(a), math.sin(a)
        px, pz = -dz, dx
        star_poly.append((dx * (length - 0.011) - px * wt, dz * (length - 0.011) - pz * wt))
        star_poly.append((dx * length - px * (wt * 0.56), dz * length - pz * (wt * 0.56)))
        star_poly.append((dx * length + px * (wt * 0.56), dz * length + pz * (wt * 0.56)))
        star_poly.append((dx * (length - 0.011) + px * wt, dz * (length - 0.011) + pz * wt))
        deg_next = spoke_specs[(i + 1) % n_spokes][0]
        diff = (deg_next - deg) % 360.0
        a_mid = math.radians(deg + diff * 0.5)
        r_val = 0.114
        star_poly.append((math.cos(a_mid) * r_val, math.sin(a_mid) * r_val))

    add_beveled_extrusion_xz(
        hbm,
        star_poly,
        half_depth=0.044,
        bevel_xy=0.0085,
        bevel_y=0.010,
        mat_face=0,
        mat_bevel=1,
    )

    for sx in (-1.0, 1.0):
        bm_add_ellipsoid(
            hbm,
            (sx * 0.032, -0.046, 0.006),
            (0.011, 0.006, 0.017),
            u_segs=10,
            v_segs=8,
            mat_index=1,
        )
        bm_add_ellipsoid(
            hbm,
            (sx * 0.032, -0.049, 0.006),
            (0.0085, 0.005, 0.0135),
            u_segs=10,
            v_segs=8,
            mat_index=2,
        )

    star_obj = finalize_mesh(
        "ClaudeStarburst",
        hbm,
        [coral_mat, coral_bevel_mat, led_eye_mat],
        parent=head_pivot,
        smooth=False,
    )
    for poly in star_obj.data.polygons:
        poly.use_smooth = poly.material_index != 0 or abs(poly.normal.y) < 0.92
    star_obj.data.update()

    emblem_pivot = make_empty("EmblemPivot", (ox, oy, oz + 1.00))
    ebm = bmesh.new()
    halo_pts = []
    n_halo = 48
    for j in range(n_halo):
        a = 2.0 * math.pi * j / n_halo
        halo_pts.append(Vector((math.cos(a) * 0.505, 0.082, math.sin(a) * 0.505)))
    bm_add_tube(
        ebm,
        halo_pts,
        0.0065,
        closed=True,
        mat_index=0,
        profile_points=[(-1.4, -0.45), (1.4, -0.45), (1.4, 0.45), (-1.4, 0.45)],
        fixed_up=(0.0, 1.0, 0.0),
    )
    finalize_mesh("ClaudeAuraHalo", ebm, [halo_mat], parent=emblem_pivot, smooth=True)

    arm_pivots = []
    nib_poly = [
        (0.0, -0.095),
        (0.030, -0.015),
        (0.016, 0.072),
        (0.0, 0.090),
        (-0.016, 0.072),
        (-0.030, -0.015),
    ]
    for side_name, sx in (("Left", -1.0), ("Right", 1.0)):
        ap = make_empty(f"{side_name}ArmPivot", (ox + sx * 0.52, oy - 0.03, oz + 0.92))
        arm_pivots.append(ap)
        abm = bmesh.new()
        add_beveled_extrusion_xz(
            abm,
            nib_poly,
            half_depth=0.014,
            bevel_xy=0.004,
            bevel_y=0.004,
            mat_face=0,
            mat_bevel=1,
        )
        bm_add_ellipsoid(abm, (0.0, 0.0, -0.106), (0.009, 0.009, 0.013), u_segs=8, v_segs=6, mat_index=2)
        fin_rot = Matrix.Rotation(math.radians(sx * -18.0), 3, "Y") @ Matrix.Rotation(math.radians(10.0), 3, "X")
        for v in abm.verts:
            v.co = fin_rot @ v.co
        nib_obj = finalize_mesh(
            f"Claude{side_name}Nib",
            abm,
            [coral_mat, coral_bevel_mat, spark_mat],
            parent=ap,
            smooth=False,
        )
        for poly in nib_obj.data.polygons:
            poly.use_smooth = poly.material_index != 0
        nib_obj.data.update()

    return [head_pivot, emblem_pivot, *arm_pivots]


def build_agent_codex(root_offset=(0.0, 0.0, 0.0)):
    ox, oy, oz = root_offset
    titanium_mat = make_material(
        "CodexTitaniumMat",
        "#F4F4F5",
        roughness=0.28,
        metallic=0.14,
        coat_weight=0.25,
        coat_roughness=0.16,
    )
    graphite_mat = make_material(
        "CodexGraphiteMat",
        "#252933",
        roughness=0.34,
        metallic=0.55,
    )
    emerald_core_mat = make_material(
        "CodexEmeraldCoreMat",
        "#0C8F6E",
        roughness=0.10,
        metallic=0.12,
        emission_hex="#10A37F",
        emission_strength=1.10,
        coat_weight=1.0,
        coat_roughness=0.04,
    )
    emerald_glow_mat = make_material(
        "CodexEmeraldGlowMat",
        "#10A37F",
        roughness=0.10,
        emission_hex="#10A37F",
        emission_strength=2.2,
    )

    head_pivot = make_empty("HeadPivot", (ox, oy, oz + 1.00))
    hbm = bmesh.new()

    ribbon_profile = [
        (-1.02, -0.58),
        (1.02, -0.58),
        (1.02, 0.58),
        (-1.02, 0.58),
    ]
    edge_bevel_outer = [
        (-0.82, 0.56),
        (0.82, 0.56),
        (0.74, 0.80),
        (-0.74, 0.80),
    ]
    edge_bevel_inner = [
        (-0.74, -0.80),
        (0.74, -0.80),
        (0.82, -0.56),
        (-0.82, -0.56),
    ]

    h = 0.130
    d = 1.44 * h
    r_arc = d / math.sqrt(3.0)
    ribbon_r = 0.033

    for k in range(6):
        ang = math.radians(60.0 * k + 30.0)
        ca, sa = math.cos(ang), math.sin(ang)

        def rot_xz(x_loc, z_loc):
            return Vector((x_loc * ca - z_loc * sa, 0.0, x_loc * sa + z_loc * ca))

        v0x, v0z = h, 0.0
        v1x, v1z = 0.5 * h, (math.sqrt(3.0) * 0.5) * h
        u0x, u0z = -0.5, math.sqrt(3.0) * 0.5
        psx, psz = v1x + d * u0x, v1z + d * u0z
        cx_arc, cz_arc = v1x - d, v1z + r_arc

        pts = []
        n_straight = 10
        for i in range(n_straight):
            t = i / n_straight
            pts.append(rot_xz(v0x + t * (psx - v0x), v0z + t * (psz - v0z)))

        n_arc = 22
        for i in range(n_arc + 1):
            a = math.radians(30.0 + 240.0 * i / n_arc)
            pts.append(rot_xz(cx_arc + r_arc * math.cos(a), cz_arc + r_arc * math.sin(a)))

        bm_add_tube(
            hbm,
            pts,
            ribbon_r,
            cap_start=True,
            cap_end=True,
            closed=False,
            mat_index=0,
            profile_points=ribbon_profile,
            fixed_up=(0.0, 1.0, 0.0),
        )
        bm_add_tube(
            hbm,
            pts,
            ribbon_r,
            cap_start=False,
            cap_end=False,
            closed=False,
            mat_index=1,
            profile_points=edge_bevel_outer,
            fixed_up=(0.0, 1.0, 0.0),
        )
        bm_add_tube(
            hbm,
            pts,
            ribbon_r,
            cap_start=False,
            cap_end=False,
            closed=False,
            mat_index=1,
            profile_points=edge_bevel_inner,
            fixed_up=(0.0, 1.0, 0.0),
        )

    codex_obj = finalize_mesh(
        "CodexBlossom",
        hbm,
        [titanium_mat, graphite_mat],
        parent=head_pivot,
        smooth=False,
    )
    for poly in codex_obj.data.polygons:
        poly.use_smooth = abs(poly.normal.y) < 0.85
    codex_obj.data.update()

    emblem_pivot = make_empty("EmblemPivot", (ox, oy, oz + 1.00))
    ebm = bmesh.new()

    bm_add_cylinder(
        ebm,
        (0.0, 0.0, 0.0),
        0.058,
        0.058,
        0.044,
        segments=6,
        mat_index=0,
        rot_matrix=Matrix.Rotation(math.radians(90.0), 3, "X"),
    )
    bm_add_ellipsoid(ebm, (0.0, 0.0, 0.0), (0.040, 0.036, 0.040), u_segs=12, v_segs=8, mat_index=1)

    hex_ring_pts = []
    for j in range(6):
        a = math.radians(60.0 * j)
        hex_ring_pts.append(Vector((math.cos(a) * 0.070, 0.0, math.sin(a) * 0.070)))
    bm_add_tube(ebm, hex_ring_pts, 0.007, segments=6, closed=True, mat_index=2, fixed_up=(0.0, 1.0, 0.0))

    finalize_mesh(
        "CodexEmeraldPulse",
        ebm,
        [emerald_core_mat, emerald_glow_mat, graphite_mat],
        parent=emblem_pivot,
        smooth=True,
    )

    arm_pivots = []
    for side_name, sx in (("Left", -1.0), ("Right", 1.0)):
        ap = make_empty(f"{side_name}ArmPivot", (ox + sx * 0.49, oy - 0.03, oz + 0.92))
        arm_pivots.append(ap)
        abm = bmesh.new()
        pod_rot = Matrix.Rotation(math.radians(sx * -14.0), 3, "Y") @ Matrix.Rotation(math.radians(8.0), 3, "X")
        bm_add_box(abm, (0.0, 0.0, -0.025), (0.058, 0.064, 0.148), mat_index=0, rot_matrix=pod_rot, bevel=0.018, bevel_segs=2)
        bm_add_box(abm, (sx * -0.022, -0.018, -0.025), (0.016, 0.032, 0.092), mat_index=1, rot_matrix=pod_rot, bevel=0.005, bevel_segs=1)
        bm_add_box(abm, (sx * -0.027, -0.024, -0.025), (0.009, 0.016, 0.068), mat_index=2, rot_matrix=pod_rot, bevel=0.003, bevel_segs=1)
        tip_pos = pod_rot @ Vector((0.0, -0.006, -0.122))
        bm_add_cylinder(
            abm,
            tip_pos,
            0.012,
            0.018,
            0.022,
            segments=6,
            mat_index=2,
            rot_matrix=pod_rot,
        )
        finalize_mesh(
            f"Codex{side_name}Pod",
            abm,
            [titanium_mat, graphite_mat, emerald_glow_mat],
            parent=ap,
            smooth=True,
        )

    return [head_pivot, emblem_pivot, *arm_pivots]


def build_agent_gemini(root_offset=(0.0, 0.0, 0.0)):
    ox, oy, oz = root_offset
    jewel_mat = make_vertex_color_material(
        "GeminiJewelMat",
        roughness=0.11,
        metallic=0.36,
        coat_weight=1.0,
        coat_roughness=0.03,
        emission_strength=0.18,
    )
    spark_mat = make_material(
        "GeminiMicroSparkMat",
        "#7DD3FC",
        roughness=0.08,
        metallic=0.20,
        emission_hex="#60A5FA",
        emission_strength=1.15,
        coat_weight=1.0,
        coat_roughness=0.03,
    )

    head_pivot = make_empty("HeadPivot", (ox, oy, oz + 1.00))
    main_radius = 0.435
    main_depth = 0.118
    hbm = build_gemini_star_bmesh(main_radius, main_depth, n_ang=64, exponent=0.55)
    star_obj = finalize_mesh("GeminiSparkleBody", hbm, [jewel_mat], parent=head_pivot, smooth=True)
    apply_gemini_vertex_gradient(star_obj.data, main_radius)

    emblem_pivot = make_empty("EmblemPivot", (ox, oy, oz + 1.00))
    mini_center = (0.335, -0.035, 0.305)
    mini_radius = 0.148
    mini_depth = 0.044
    ebm = build_gemini_star_bmesh(mini_radius, mini_depth, n_ang=40, exponent=0.55, center=mini_center)
    mini_obj = finalize_mesh("GeminiCompanionSparkle", ebm, [jewel_mat], parent=emblem_pivot, smooth=True)
    apply_gemini_vertex_gradient(mini_obj.data, mini_radius, center=mini_center)

    arm_pivots = []
    for side_name, sx in (("Left", -1.0), ("Right", 1.0)):
        ap = make_empty(f"{side_name}ArmPivot", (ox + sx * 0.47, oy - 0.04, oz + 0.88))
        arm_pivots.append(ap)
        tilt = Matrix.Rotation(math.radians(sx * -16.0), 3, "Y") @ Matrix.Rotation(math.radians(10.0), 3, "X")
        abm = build_gemini_star_bmesh(0.095, 0.032, n_ang=32, exponent=0.55, rot_matrix=tilt)
        arm_obj = finalize_mesh(f"Gemini{side_name}MicroSpark", abm, [jewel_mat, spark_mat], parent=ap, smooth=True)
        apply_gemini_vertex_gradient(arm_obj.data, 0.095)

    return [head_pivot, emblem_pivot, *arm_pivots]


def build_agent_generic(root_offset=(0.0, 0.0, 0.0)):
    ox, oy, oz = root_offset
    monolith_mat = make_material("TermMonolithMat", "#1D222B", roughness=0.30, metallic=0.52, coat_weight=0.22)
    aluminum_mat = make_material("TermAluminumMat", "#D4DCE6", roughness=0.22, metallic=0.88)
    screen_glass_mat = make_material("TermGlassMat", "#080C12", roughness=0.04, coat_weight=1.0, coat_roughness=0.02)
    cyan_glow_mat = make_material(
        "TermCyanGlowMat",
        "#22D3EE",
        roughness=0.10,
        emission_hex="#22D3EE",
        emission_strength=3.2,
    )
    teal_led_mat = make_material(
        "TermLedMat",
        "#38BDF8",
        roughness=0.15,
        emission_hex="#38BDF8",
        emission_strength=1.8,
    )

    head_pivot = make_empty("HeadPivot", (ox, oy, oz + 1.00))
    hbm = bmesh.new()

    bm_add_box(hbm, (0.0, 0.015, 0.015), (0.48, 0.145, 0.375), mat_index=0, bevel=0.034, bevel_segs=3)
    bm_add_box(hbm, (0.0, -0.052, 0.015), (0.492, 0.028, 0.388), mat_index=1, bevel=0.028, bevel_segs=2)
    bm_add_box(hbm, (0.0, -0.062, 0.015), (0.438, 0.022, 0.334), mat_index=0, bevel=0.018, bevel_segs=2)

    screen_rings = []
    n_u = 14
    n_v = 8
    half_w = 0.206
    half_h = 0.152
    for iv in range(n_v):
        tv = -1.0 + 2.0 * iv / (n_v - 1)
        z_cur = 0.018 + tv * half_h
        ring = []
        for iu in range(n_u):
            tu = -1.0 + 2.0 * iu / (n_u - 1)
            x_cur = tu * half_w
            curve_y = -0.075 - 0.018 * (1.0 - tu * tu) * (1.0 - 0.45 * tv * tv)
            ring.append(Vector((x_cur, curve_y, z_cur)))
        screen_rings.append(ring)
    vert_grid = [[hbm.verts.new(p) for p in row] for row in screen_rings]
    for iv in range(n_v - 1):
        for iu in range(n_u - 1):
            f = hbm.faces.new(
                (
                    vert_grid[iv][iu],
                    vert_grid[iv][iu + 1],
                    vert_grid[iv + 1][iu + 1],
                    vert_grid[iv + 1][iu],
                )
            )
            f.material_index = 2

    def screen_y(x_pos, z_pos):
        tu = max(-1.0, min(1.0, x_pos / half_w))
        tv = max(-1.0, min(1.0, (z_pos - 0.018) / half_h))
        return -0.075 - 0.018 * (1.0 - tu * tu) * (1.0 - 0.45 * tv * tv) - 0.008

    chev_pts = [
        Vector((-0.095, screen_y(-0.095, 0.068), 0.068)),
        Vector((-0.024, screen_y(-0.024, 0.022), 0.022)),
        Vector((-0.095, screen_y(-0.095, -0.024), -0.024)),
    ]
    bm_add_tube(hbm, chev_pts, 0.011, segments=8, mat_index=3)

    cursor_pts = [
        Vector((0.006, screen_y(0.006, -0.028), -0.028)),
        Vector((0.052, screen_y(0.052, -0.028), -0.028)),
        Vector((0.098, screen_y(0.098, -0.028), -0.028)),
    ]
    bm_add_tube(hbm, cursor_pts, 0.011, segments=8, mat_index=3)

    bm_add_box(hbm, (0.160, -0.072, -0.156), (0.032, 0.010, 0.009), mat_index=4, bevel=0.003, bevel_segs=1)

    bm_add_cylinder(hbm, (0.0, 0.015, -0.192), 0.105, 0.132, 0.042, segments=24, mat_index=0)
    bm_add_cylinder(hbm, (0.0, 0.015, -0.228), 0.068, 0.096, 0.036, segments=24, mat_index=1)
    hover_ring = []
    for j in range(28):
        a = 2.0 * math.pi * j / 28
        hover_ring.append(Vector((math.cos(a) * 0.088, 0.015 + math.sin(a) * 0.088, -0.246)))
    bm_add_tube(hbm, hover_ring, 0.009, segments=6, closed=True, mat_index=3)

    finalize_mesh(
        "TerminalMonolithBody",
        hbm,
        [monolith_mat, aluminum_mat, screen_glass_mat, cyan_glow_mat, teal_led_mat],
        parent=head_pivot,
        smooth=True,
    )

    emblem_pivot = make_empty("EmblemPivot", (ox, oy, oz + 1.28))
    ebm = bmesh.new()
    beacon_pts = []
    for j in range(28):
        a = 2.0 * math.pi * j / 28
        beacon_pts.append(Vector((math.cos(a) * 0.115, math.sin(a) * 0.055, 0.0)))
    bm_add_tube(ebm, beacon_pts, 0.009, segments=8, closed=True, mat_index=0)
    for sx in (-1.0, 1.0):
        bm_add_ellipsoid(ebm, (sx * 0.115, 0.0, 0.0), (0.016, 0.016, 0.016), u_segs=10, v_segs=8, mat_index=1)
    finalize_mesh("TerminalBeacon", ebm, [aluminum_mat, cyan_glow_mat], parent=emblem_pivot, smooth=True)

    arm_pivots = []
    for side_name, sx in (("Left", -1.0), ("Right", 1.0)):
        ap = make_empty(f"{side_name}ArmPivot", (ox + sx * 0.345, oy - 0.03, oz + 0.94))
        arm_pivots.append(ap)
        abm = bmesh.new()
        pod_rot = Matrix.Rotation(math.radians(sx * -12.0), 3, "Y")
        bm_add_box(abm, (0.0, 0.0, -0.02), (0.052, 0.092, 0.135), mat_index=0, rot_matrix=pod_rot, bevel=0.016, bevel_segs=2)
        bm_add_box(abm, (sx * 0.022, 0.0, -0.02), (0.014, 0.072, 0.105), mat_index=1, rot_matrix=pod_rot, bevel=0.005, bevel_segs=1)
        bm_add_box(abm, (sx * -0.025, -0.012, -0.02), (0.008, 0.018, 0.078), mat_index=2, rot_matrix=pod_rot, bevel=0.003, bevel_segs=1)
        finalize_mesh(
            f"Terminal{side_name}Wing",
            abm,
            [monolith_mat, aluminum_mat, cyan_glow_mat],
            parent=ap,
            smooth=True,
        )

    return [head_pivot, emblem_pivot, *arm_pivots]


def select_hierarchy(roots):
    bpy.ops.object.select_all(action="DESELECT")

    def walk(obj):
        obj.select_set(True)
        for child in obj.children:
            walk(child)

    for r in roots:
        walk(r)


def export_model(builder_fn, filename):
    clear_scene()
    roots = builder_fn((0.0, 0.0, 0.0))
    select_hierarchy(roots)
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


def render_studio_preview(output_path):
    clear_scene()

    builders = [
        (build_player, (-2.30, 0.0, 0.0)),
        (build_agent_claude, (-1.12, 0.0, 0.0)),
        (build_agent_codex, (0.04, 0.0, 0.0)),
        (build_agent_gemini, (1.20, 0.0, 0.0)),
        (build_agent_generic, (2.34, 0.0, 0.0)),
    ]
    for fn, offset in builders:
        fn(offset)

    floor_mat = make_material("StudioFloorMat", "#ECE6DC", roughness=0.72)
    cyc_bm = bmesh.new()
    cyc_pts = [
        Vector((0.0, -6.0, 0.0)),
        Vector((0.0, 1.4, 0.0)),
        Vector((0.0, 2.2, 0.35)),
        Vector((0.0, 2.8, 1.2)),
        Vector((0.0, 3.0, 4.8)),
    ]
    rings = []
    for p in cyc_pts:
        rings.append([Vector((-9.0, p.y, p.z)), Vector((9.0, p.y, p.z))])
    bm_add_loft(cyc_bm, rings, cap_start=False, cap_end=False, mat_index=0)
    finalize_mesh("StudioBackdrop", cyc_bm, [floor_mat], smooth=True, subsurf=1)

    world = bpy.data.worlds.new("StudioWorld")
    bpy.context.scene.world = world
    world.use_nodes = True
    bg = world.node_tree.nodes.get("Background")
    bg.inputs["Color"].default_value = hex_to_rgba("#F2ECE3", 1.0)
    bg.inputs["Strength"].default_value = 0.55

    def add_area_light(name, loc, target, energy, size, color_hex):
        ldata = bpy.data.lights.new(name=name, type="AREA")
        ldata.energy = energy
        ldata.size = size
        ldata.color = hex_to_rgba(color_hex)[:3]
        lobj = bpy.data.objects.new(name=name, object_data=ldata)
        bpy.context.collection.objects.link(lobj)
        lobj.location = Vector(loc)
        direction = Vector(target) - Vector(loc)
        lobj.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()
        return lobj

    add_area_light("KeyLight", (-3.6, -5.6, 4.6), (0.0, 0.0, 0.95), 420.0, 3.6, "#FFF4E4")
    add_area_light("FillLight", (4.8, -4.4, 2.6), (0.0, 0.0, 0.95), 210.0, 4.4, "#DDE8FF")
    add_area_light("RimLight", (0.4, 3.4, 3.6), (0.0, 0.0, 1.0), 300.0, 5.2, "#FFEBD2")

    cam_data = bpy.data.cameras.new(name="StudioCam")
    cam_data.lens = 50.0
    cam_obj = bpy.data.objects.new("StudioCam", cam_data)
    bpy.context.collection.objects.link(cam_obj)
    cam_pos = Vector((0.45, -8.95, 1.95))
    cam_target = Vector((0.04, 0.0, 0.92))
    cam_obj.location = cam_pos
    cam_obj.rotation_euler = (cam_target - cam_pos).to_track_quat("-Z", "Y").to_euler()

    scene = bpy.context.scene
    scene.camera = cam_obj
    scene.render.engine = "BLENDER_EEVEE_NEXT"
    scene.render.resolution_x = 1280
    scene.render.resolution_y = 640
    scene.render.resolution_percentage = 100
    scene.eevee.taa_render_samples = 64
    scene.view_settings.view_transform = "AgX"
    scene.view_settings.look = "AgX - Medium High Contrast"
    scene.render.filepath = output_path
    bpy.ops.render.render(write_still=True)


def main():
    models = [
        (build_player, "player.glb"),
        (build_agent_claude, "agent-claude.glb"),
        (build_agent_codex, "agent-codex.glb"),
        (build_agent_gemini, "agent-gemini.glb"),
        (build_agent_generic, "agent-generic.glb"),
    ]
    for builder_fn, filename in models:
        path = export_model(builder_fn, filename)
        print(f"EXPORTED {path} ({os.path.getsize(path)} bytes)")
    render_studio_preview(PREVIEW_PATH)
    print(f"RENDERED {PREVIEW_PATH}")


if __name__ == "__main__":
    main()
