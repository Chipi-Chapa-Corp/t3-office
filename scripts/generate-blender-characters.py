import math
import os
import sys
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
    ring_us = [0.12, 0.28, 0.48, 0.68, 0.84, 0.94, 1.0]
    front_rings = []
    back_rings = []

    for u in ring_us[:-1]:
        base_y = depth * ((1.0 - (u ** 1.95)) ** 0.56)
        exp_local = exponent + (2.0 - exponent) * ((1.0 - u) ** 2.3)
        f_ring = []
        b_ring = []
        for a in angles:
            sx, sz = gemini_star_2d(a, radius * u, exp_local)
            ridge = 1.0 + 0.14 * max(0.0, math.cos(4.0 * a)) * (u ** 0.8) * (1.0 - u)
            y_val = base_y * ridge
            f_ring.append(bm.verts.new(transform(Vector((sx, -y_val, sz)))))
            b_ring.append(bm.verts.new(transform(Vector((sx, y_val, sz)))))
        front_rings.append(f_ring)
        back_rings.append(b_ring)

    rim_ring = []
    for a in angles:
        sx, sz = gemini_star_2d(a, radius, exponent)
        rim_ring.append(bm.verts.new(transform(Vector((sx, 0.0, sz)))))

    v_front_center = bm.verts.new(transform(Vector((0.0, -depth * 1.04, 0.0))))
    v_back_center = bm.verts.new(transform(Vector((0.0, depth * 1.04, 0.0))))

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


def build_player(root_offset=(0.0, 0.0, 0.0)):
    hoodie_mat = make_material("HoodieMat", "#4F6EF7", roughness=0.56)
    hood_inner_mat = make_material("HoodInnerMat", "#1D2336", roughness=0.74)
    tee_mat = make_material("TeeMat", "#ECEAE3", roughness=0.66)
    zipper_mat = make_material("ZipperMat", "#2C313D", roughness=0.34, metallic=0.62)
    cord_mat = make_material("CordMat", "#F2F0EA", roughness=0.55)
    aglet_mat = make_material("AgletMat", "#CFD7E2", roughness=0.22, metallic=0.92)
    skin_mat = make_material("SkinMat", "#EDC2A2", roughness=0.44)
    ear_inner_mat = make_material("EarInnerMat", "#D8A182", roughness=0.52)
    hair_mat = make_material("HairMat", "#231B16", roughness=0.42)
    eye_mat = make_material("EyeMat", "#111116", roughness=0.04, coat_weight=1.0, coat_roughness=0.02)
    glint_mat = make_material("GlintMat", "#FFFFFF", roughness=0.06, emission_hex="#FFFFFF", emission_strength=0.65)
    mouth_mat = make_material("MouthMat", "#A95B58", roughness=0.44)
    pants_mat = make_material("PantsMat", "#20242C", roughness=0.68)
    cuff_mat = make_material("CuffMat", "#181B22", roughness=0.72)
    sock_mat = make_material("SockMat", "#ECEAE3", roughness=0.66)
    shoe_upper_mat = make_material("ShoeUpperMat", "#262B35", roughness=0.38)
    shoe_accent_mat = make_material("ShoeAccentMat", "#454D5E", roughness=0.46)
    sole_mat = make_material("SoleMat", "#F3F1EC", roughness=0.34)

    body_pivot = make_empty("BodyPivot", root_offset)

    torso_bm = bmesh.new()
    pelvis_levels = [
        (0.768, 0.136, 0.088, 0.002, 0.84),
        (0.812, 0.148, 0.094, 0.001, 0.84),
        (0.858, 0.144, 0.091, 0.001, 0.84),
    ]
    pelvis_rings = []
    for z, rx, ry, y_off, pwr in pelvis_levels:
        ring = []
        for j in range(14):
            a = 2.0 * math.pi * j / 14
            x, y = squircle_point(a, rx, ry, pwr)
            ring.append(Vector((x, y + y_off, z)))
        pelvis_rings.append(ring)
    bm_add_loft(torso_bm, pelvis_rings, cap_start=True, cap_end=True, mat_index=6)

    torso_levels = [
        (0.818, 0.146, 0.095, 0.000, 0.80),
        (0.875, 0.148, 0.096, -0.002, 0.80),
        (0.965, 0.156, 0.100, -0.003, 0.78),
        (1.075, 0.172, 0.106, -0.002, 0.76),
        (1.185, 0.192, 0.107, 0.002, 0.76),
        (1.268, 0.200, 0.098, 0.004, 0.78),
        (1.314, 0.144, 0.084, 0.005, 0.84),
        (1.342, 0.074, 0.070, 0.005, 0.92),
    ]
    n_seg = 16
    torso_rings = []
    for z, rx, ry, y_off, pwr in torso_levels:
        ring = []
        for j in range(n_seg):
            a = 2.0 * math.pi * j / n_seg
            x, y = squircle_point(a, rx, ry, pwr)
            z_mod = z
            if z > 1.29 and y < 0.0:
                z_mod -= 0.024 * (-y / ry)
            if 1.02 < z < 1.24 and y < 0.0:
                y -= 0.008 * math.cos(math.pi * min(1.0, abs(x) / rx)) ** 2
            if 0.90 < z < 1.06 and y > 0.0:
                y -= 0.007 * (1.0 - min(1.0, abs(x) / rx))
            ring.append(Vector((x, y + y_off, z_mod)))
        torso_rings.append(ring)
    bm_add_loft(torso_bm, torso_rings, cap_start=True, cap_end=True, mat_index=0)

    hem_rings = []
    for z, scale in ((0.786, 0.96), (0.806, 1.00), (0.832, 0.99)):
        ring = []
        for j in range(16):
            a = 2.0 * math.pi * j / 16
            x, y = squircle_point(a, 0.150 * scale, 0.098 * scale, 0.80)
            ring.append(Vector((x, y + 0.000, z)))
        hem_rings.append(ring)
    bm_add_loft(torso_bm, hem_rings, cap_start=True, cap_end=True, mat_index=0)

    collar_pts = []
    collar_radii = []
    for i in range(17):
        t = i / 16.0
        ang = math.radians(-148.0 + 296.0 * t)
        cx = math.sin(ang) * 0.078
        cy = math.cos(ang) * 0.072 + 0.010
        cz = 1.342 + 0.014 * max(0.0, math.cos(ang))
        if abs(ang) > math.radians(118.0):
            ft = (abs(ang) - math.radians(118.0)) / math.radians(30.0)
            cz -= 0.026 * ft
            cx *= 1.0 - 0.30 * ft
        collar_pts.append(Vector((cx, cy, cz)))
        collar_radii.append(0.015 + 0.006 * max(0.0, math.cos(ang)))
    bm_add_tube(
        torso_bm,
        collar_pts,
        collar_radii,
        segments=8,
        cap_start=True,
        cap_end=True,
        mat_index=0,
        profile_scale=(0.75, 1.35),
    )

    hood_drape_rings = []
    for z, rx, ry, yc in (
        (1.205, 0.078, 0.018, 0.118),
        (1.255, 0.102, 0.024, 0.124),
        (1.305, 0.098, 0.022, 0.112),
        (1.344, 0.076, 0.016, 0.088),
    ):
        ring = []
        for j in range(12):
            a = 2.0 * math.pi * j / 12
            ring.append(Vector((math.cos(a) * rx, yc + math.sin(a) * ry, z)))
        hood_drape_rings.append(ring)
    bm_add_loft(torso_bm, hood_drape_rings, cap_start=True, cap_end=True, mat_index=0)

    bm_add_ellipsoid(torso_bm, (0.0, 0.008, 1.334), (0.068, 0.062, 0.022), u_segs=10, v_segs=6, mat_index=1)
    bm_add_ellipsoid(torso_bm, (0.0, -0.026, 1.318), (0.052, 0.044, 0.036), u_segs=10, v_segs=6, mat_index=4)

    zip_pts = [
        Vector((0.0, -0.098, 0.794)),
        Vector((0.0, -0.104, 0.955)),
        Vector((0.0, -0.114, 1.115)),
        Vector((0.0, -0.108, 1.248)),
        Vector((0.0, -0.084, 1.308)),
    ]
    bm_add_tube(torso_bm, zip_pts, [0.0055, 0.0055, 0.0055, 0.0055, 0.005], segments=6, mat_index=5, profile_scale=(1.4, 0.65))
    bm_add_box(torso_bm, (0.0, -0.094, 1.298), (0.009, 0.006, 0.022), mat_index=3, rot_matrix=Matrix.Rotation(math.radians(16.0), 3, "X"))

    for sx in (-1.0, 1.0):
        welt_pts = [
            Vector((sx * 0.118, -0.072, 0.858)),
            Vector((sx * 0.096, -0.088, 0.916)),
            Vector((sx * 0.076, -0.096, 0.968)),
        ]
        bm_add_tube(torso_bm, welt_pts, [0.0065, 0.0072, 0.0058], segments=6, mat_index=1, profile_scale=(0.8, 1.2))

        seam_pts = [
            Vector((sx * 0.096, -0.078, 1.296)),
            Vector((sx * 0.156, -0.046, 1.278)),
            Vector((sx * 0.194, 0.004, 1.264)),
        ]
        bm_add_tube(torso_bm, seam_pts, [0.0042, 0.0042, 0.0042], segments=5, mat_index=1)

        ex = sx * 0.032
        cord_len = 0.118 if sx < 0 else 0.110
        cord_pts = [
            Vector((ex, -0.090, 1.296)),
            Vector((ex + sx * 0.004, -0.110, 1.246)),
            Vector((ex + sx * 0.002, -0.115, 1.296 - cord_len)),
        ]
        bm_add_tube(torso_bm, cord_pts, [0.0038, 0.0038, 0.0036], segments=5, mat_index=2)
        tip = cord_pts[-1]
        bm_add_cylinder(torso_bm, (tip.x, tip.y, tip.z - 0.011), 0.0045, 0.0042, 0.022, segments=6, mat_index=3)

    finalize_mesh(
        "Torso",
        torso_bm,
        [hoodie_mat, hood_inner_mat, cord_mat, aglet_mat, tee_mat, zipper_mat, pants_mat],
        parent=body_pivot,
        subsurf=1,
    )

    head_pivot = make_empty("HeadPivot", (0.0, 0.0, 1.395), parent=body_pivot)

    head_bm = bmesh.new()
    bm_add_cylinder(head_bm, (0.0, 0.006, -0.022), 0.056, 0.047, 0.118, segments=12, mat_index=0)

    def sculpt_head(p):
        x, y, z = p.x, p.y, p.z
        if z < 0.01:
            t = min(1.0, (0.01 - z) / 0.138)
            x *= 1.0 - 0.36 * (t ** 1.35)
            if y < 0.0:
                y *= 1.0 - 0.10 * (t ** 1.4)
                chin = max(0.0, 1.0 - abs(x) / 0.055)
                y -= 0.007 * chin * (t ** 1.6)
                z -= 0.010 * chin * (t ** 1.4)
            else:
                y *= 1.0 - 0.22 * (t ** 1.2)
        else:
            t = min(1.0, (z - 0.01) / 0.120)
            x *= 1.0 - 0.05 * (t ** 2)
        if y < -0.045 and -0.035 < z < 0.025:
            cheek = math.exp(-((abs(x) - 0.062) ** 2) / 0.0014 - ((z - 0.002) ** 2) / 0.0012)
            y -= 0.006 * cheek
            x += math.copysign(0.004 * cheek, x)
        if y < -0.065 and 0.005 < z < 0.048:
            socket = math.exp(-((abs(x) - 0.036) ** 2) / 0.00055 - ((z - 0.022) ** 2) / 0.00048)
            y += 0.007 * socket
        if y < -0.075 and 0.036 < z < 0.062:
            brow = math.exp(-((abs(x) - 0.032) ** 2) / 0.0011 - ((z - 0.046) ** 2) / 0.00025)
            y -= 0.004 * brow
        if y < -0.070 and -0.075 < z < -0.025:
            mouth_plane = math.exp(-(x ** 2) / 0.0014 - ((z + 0.048) ** 2) / 0.0009)
            y += 0.004 * mouth_plane
        return Vector((x, y, z))

    bm_add_ellipsoid(
        head_bm,
        (0.0, 0.004, 0.128),
        (0.094, 0.106, 0.128),
        u_segs=18,
        v_segs=12,
        mat_index=0,
        deform_fn=sculpt_head,
    )

    nose_pts = [
        Vector((0.0, -0.098, 0.152)),
        Vector((0.0, -0.111, 0.126)),
        Vector((0.0, -0.114, 0.113)),
        Vector((0.0, -0.103, 0.107)),
    ]
    bm_add_tube(head_bm, nose_pts, [0.0052, 0.0068, 0.0076, 0.0054], segments=6, mat_index=0, profile_scale=(0.82, 1.05))

    for sx in (-1.0, 1.0):
        ear_rot = Matrix.Rotation(math.radians(sx * -12.0), 3, "Z") @ Matrix.Rotation(
            math.radians(sx * 8.0), 3, "Y"
        )
        bm_add_ellipsoid(
            head_bm,
            (sx * 0.094, 0.008, 0.126),
            (0.013, 0.020, 0.032),
            u_segs=8,
            v_segs=6,
            mat_index=0,
            rot_matrix=ear_rot,
        )
        bm_add_ellipsoid(
            head_bm,
            (sx * 0.097, 0.003, 0.125),
            (0.006, 0.010, 0.017),
            u_segs=6,
            v_segs=4,
            mat_index=1,
            rot_matrix=ear_rot,
        )

    for sx in (-1.0, 1.0):
        eye_rot = Matrix.Rotation(math.radians(sx * 14.0), 3, "Z")
        bm_add_ellipsoid(
            head_bm,
            (sx * 0.034, -0.095, 0.144),
            (0.0125, 0.0085, 0.0105),
            u_segs=10,
            v_segs=6,
            mat_index=2,
            rot_matrix=eye_rot,
        )
        bm_add_ellipsoid(
            head_bm,
            (sx * 0.034 + 0.004, -0.1025, 0.148),
            (0.0030, 0.0025, 0.0032),
            u_segs=6,
            v_segs=4,
            mat_index=3,
        )
        brow_pts = [
            Vector((sx * 0.016, -0.101, 0.166)),
            Vector((sx * 0.036, -0.099, 0.169)),
            Vector((sx * 0.056, -0.090, 0.163)),
        ]
        bm_add_tube(head_bm, brow_pts, [0.0034, 0.0044, 0.0028], segments=5, mat_index=4, profile_scale=(1.0, 0.7))

    def sculpt_hair_cap(p):
        x, y, z = p.x, p.y, p.z
        if z < 0.085 and y < -0.01:
            z = max(z, 0.085 + (-y) * 0.65)
        if z > 0.21:
            crown_lift = 0.022 * math.exp(-((x - 0.018) ** 2 + (y + 0.005) ** 2) / 0.009)
            z += crown_lift
        if y > 0.03 and z < 0.12:
            y += 0.006 * math.exp(-((z - 0.08) ** 2) / 0.004)
        return Vector((x, y, z))

    hair_cap_rings = []
    for i in range(7):
        t = i / 6.0
        phi = math.radians(-18.0 + 108.0 * t)
        ring = []
        for j in range(16):
            theta = 2.0 * math.pi * j / 16
            x = math.cos(phi) * math.cos(theta) * 0.104
            y = math.cos(phi) * math.sin(theta) * 0.114 + 0.010
            z = math.sin(phi) * 0.132 + 0.140
            if y < -0.028:
                cut_lift = (-y - 0.028) * 0.72
                z = max(z, 0.184 + cut_lift)
            if y > 0.025 and i <= 1:
                z -= 0.036 * (1.0 - t * 3.0) * (y / 0.115)
            ring.append(sculpt_hair_cap(Vector((x, y, z))))
        hair_cap_rings.append(ring)
    bm_add_loft(head_bm, hair_cap_rings, cap_start=True, cap_end=True, mat_index=4)

    swept_locks = [
        [
            Vector((-0.044, 0.015, 0.258)),
            Vector((-0.012, -0.048, 0.268)),
            Vector((0.038, -0.088, 0.242)),
            Vector((0.080, -0.072, 0.194)),
        ],
        [
            Vector((-0.036, 0.035, 0.262)),
            Vector((0.012, -0.025, 0.274)),
            Vector((0.062, -0.062, 0.246)),
            Vector((0.094, -0.042, 0.186)),
        ],
        [
            Vector((-0.020, 0.056, 0.258)),
            Vector((0.032, 0.008, 0.268)),
            Vector((0.082, -0.024, 0.232)),
            Vector((0.100, -0.012, 0.168)),
        ],
        [
            Vector((-0.046, -0.015, 0.250)),
            Vector((-0.068, -0.068, 0.228)),
            Vector((-0.086, -0.068, 0.186)),
            Vector((-0.094, -0.042, 0.152)),
        ],
        [
            Vector((-0.056, 0.025, 0.246)),
            Vector((-0.088, -0.015, 0.222)),
            Vector((-0.100, -0.024, 0.172)),
            Vector((-0.096, -0.012, 0.136)),
        ],
        [
            Vector((-0.015, -0.052, 0.254)),
            Vector((0.016, -0.096, 0.230)),
            Vector((0.048, -0.102, 0.200)),
            Vector((0.066, -0.088, 0.182)),
        ],
    ]
    lock_radii = [
        [0.020, 0.028, 0.022, 0.010],
        [0.022, 0.029, 0.024, 0.011],
        [0.020, 0.026, 0.022, 0.010],
        [0.018, 0.022, 0.018, 0.009],
        [0.017, 0.020, 0.016, 0.008],
        [0.016, 0.022, 0.016, 0.008],
    ]
    for pts, rads in zip(swept_locks, lock_radii):
        bm_add_tube(head_bm, pts, rads, segments=6, mat_index=4, profile_scale=(1.45, 0.52))

    for sx in (-1.0, 1.0):
        taper_pts = [
            Vector((sx * 0.096, 0.018, 0.182)),
            Vector((sx * 0.098, -0.006, 0.148)),
            Vector((sx * 0.092, -0.016, 0.118)),
        ]
        bm_add_tube(head_bm, taper_pts, [0.016, 0.012, 0.006], segments=5, mat_index=4, profile_scale=(0.55, 1.25))

    finalize_mesh(
        "Head",
        head_bm,
        [skin_mat, ear_inner_mat, eye_mat, glint_mat, hair_mat],
        parent=head_pivot,
        subsurf=1,
    )

    mouth_bm = bmesh.new()
    mouth_pts = [
        Vector((-0.017, 0.002, 0.002)),
        Vector((-0.006, -0.001, -0.0005)),
        Vector((0.006, -0.001, -0.0005)),
        Vector((0.017, 0.002, 0.002)),
    ]
    bm_add_tube(mouth_bm, mouth_pts, [0.0022, 0.0028, 0.0028, 0.0022], segments=5, mat_index=0)
    finalize_mesh(
        "Mouth",
        mouth_bm,
        [mouth_mat],
        parent=head_pivot,
        location=(0.0, -0.098, 0.068),
        subsurf=1,
    )

    for side_name, sx in (("Left", -1.0), ("Right", 1.0)):
        arm_pivot = make_empty(f"{side_name}ArmPivot", (sx * 0.194, 0.004, 1.266), parent=body_pivot)

        elbow_local = (sx * 0.018, -0.006, -0.255)
        upper_bm = bmesh.new()
        upper_pts = [
            Vector((sx * -0.038, 0.002, -0.008)),
            Vector((sx * -0.002, 0.002, -0.026)),
            Vector((sx * 0.013, 0.001, -0.140)),
            Vector(elbow_local),
        ]
        bm_add_tube(upper_bm, upper_pts, [0.050, 0.048, 0.042, 0.037], segments=10, mat_index=0)
        bm_add_ellipsoid(upper_bm, elbow_local, (0.036, 0.036, 0.036), u_segs=10, v_segs=7, mat_index=0)
        finalize_mesh(
            f"{side_name}UpperArm",
            upper_bm,
            [hoodie_mat],
            parent=arm_pivot,
            subsurf=1,
        )

        elbow_pivot = make_empty(f"{side_name}ElbowPivot", elbow_local, parent=arm_pivot)
        forearm_bm = bmesh.new()
        bm_add_ellipsoid(forearm_bm, (0.0, 0.0, 0.0), (0.0355, 0.0355, 0.0355), u_segs=10, v_segs=7, mat_index=0)
        forearm_pts = [
            Vector((0.0, 0.0, 0.004)),
            Vector((sx * 0.002, -0.010, -0.085)),
            Vector((sx * 0.004, -0.024, -0.172)),
        ]
        bm_add_tube(forearm_bm, forearm_pts, [0.036, 0.034, 0.031], segments=10, mat_index=0)

        cuff_pts = [
            Vector((sx * 0.004, -0.024, -0.165)),
            Vector((sx * 0.004, -0.028, -0.194)),
            Vector((sx * 0.004, -0.030, -0.216)),
        ]
        bm_add_tube(forearm_bm, cuff_pts, [0.033, 0.032, 0.027], segments=10, mat_index=0)

        bm_add_cylinder(forearm_bm, (sx * 0.004, -0.030, -0.224), 0.021, 0.023, 0.030, segments=8, mat_index=1)

        hx, hy, hz = sx * 0.003, -0.032, -0.258
        hand_rot = Matrix.Rotation(math.radians(sx * -8.0), 3, "Y") @ Matrix.Rotation(math.radians(6.0), 3, "X")
        bm_add_ellipsoid(forearm_bm, (hx, hy, hz), (0.016, 0.029, 0.038), u_segs=8, v_segs=6, mat_index=1, rot_matrix=hand_rot)
        bm_add_ellipsoid(forearm_bm, (hx - sx * 0.004, hy - 0.006, hz - 0.036), (0.013, 0.024, 0.030), u_segs=8, v_segs=6, mat_index=1, rot_matrix=hand_rot)
        thumb_pts = [
            Vector((hx - sx * 0.008, hy - 0.020, hz + 0.006)),
            Vector((hx - sx * 0.016, hy - 0.036, hz - 0.012)),
            Vector((hx - sx * 0.014, hy - 0.040, hz - 0.028)),
        ]
        bm_add_tube(forearm_bm, thumb_pts, [0.009, 0.008, 0.006], segments=5, mat_index=1)

        finalize_mesh(
            f"{side_name}Forearm",
            forearm_bm,
            [hoodie_mat, skin_mat],
            parent=elbow_pivot,
            subsurf=1,
        )

        make_empty(f"{side_name}HandAttach", (hx - sx * 0.006, hy - 0.016, hz - 0.018), parent=elbow_pivot)

    for side_name, sx in (("Left", -1.0), ("Right", 1.0)):
        leg_pivot = make_empty(f"{side_name}LegPivot", (sx * 0.082, 0.0, 0.820), parent=body_pivot)
        knee_local = (0.0, -0.006, -0.385)

        thigh_bm = bmesh.new()
        thigh_pts = [
            Vector((0.0, 0.002, 0.020)),
            Vector((0.0, 0.000, -0.185)),
            Vector(knee_local),
        ]
        bm_add_tube(thigh_bm, thigh_pts, [0.070, 0.062, 0.052], segments=10, mat_index=0, profile_scale=(0.94, 1.06))
        bm_add_ellipsoid(thigh_bm, knee_local, (0.049, 0.055, 0.052), u_segs=10, v_segs=7, mat_index=0)
        finalize_mesh(
            f"{side_name}Thigh",
            thigh_bm,
            [pants_mat],
            parent=leg_pivot,
            subsurf=1,
        )

        knee_pivot = make_empty(f"{side_name}KneePivot", knee_local, parent=leg_pivot)
        shin_bm = bmesh.new()
        bm_add_ellipsoid(shin_bm, (0.0, 0.0, 0.0), (0.048, 0.053, 0.050), u_segs=10, v_segs=7, mat_index=0)
        shin_pts = [
            Vector((0.0, 0.0, 0.006)),
            Vector((0.0, 0.006, -0.175)),
            Vector((0.0, 0.008, -0.303)),
        ]
        bm_add_tube(shin_bm, shin_pts, [0.051, 0.045, 0.039], segments=10, mat_index=0, profile_scale=(0.94, 1.06))

        cuff_pts = [
            Vector((0.0, 0.008, -0.295)),
            Vector((0.0, 0.008, -0.321)),
            Vector((0.0, 0.008, -0.335)),
        ]
        bm_add_tube(shin_bm, cuff_pts, [0.042, 0.043, 0.039], segments=10, mat_index=1)
        bm_add_cylinder(shin_bm, (0.0, 0.008, -0.351), 0.032, 0.034, 0.042, segments=8, mat_index=2)

        sole_levels = [
            (-0.435, 0.046, 0.114, -0.034, 0.72),
            (-0.423, 0.049, 0.119, -0.036, 0.72),
            (-0.405, 0.049, 0.119, -0.036, 0.74),
            (-0.397, 0.046, 0.113, -0.034, 0.76),
        ]
        sole_rings = []
        for z, rx, ry, yc, pwr in sole_levels:
            ring = []
            for j in range(12):
                a = 2.0 * math.pi * j / 12
                x, y = squircle_point(a, rx, ry, pwr)
                if y > 0.015:
                    x *= 0.86
                ring.append(Vector((x, y + yc, z)))
            sole_rings.append(ring)
        bm_add_loft(shin_bm, sole_rings, cap_start=True, cap_end=True, mat_index=5)

        upper_levels = [
            (-0.400, 0.045, 0.108, -0.028, 0.76),
            (-0.377, 0.043, 0.096, -0.020, 0.78),
            (-0.355, 0.039, 0.068, -0.004, 0.84),
            (-0.343, 0.036, 0.052, 0.008, 0.88),
        ]
        upper_rings = []
        for z, rx, ry, yc, pwr in upper_levels:
            ring = []
            for j in range(12):
                a = 2.0 * math.pi * j / 12
                x, y = squircle_point(a, rx, ry, pwr)
                ring.append(Vector((x, y + yc, z)))
            upper_rings.append(ring)
        bm_add_loft(shin_bm, upper_rings, cap_start=True, cap_end=True, mat_index=3)

        bm_add_ellipsoid(
            shin_bm,
            (0.0, -0.106, -0.389),
            (0.039, 0.044, 0.020),
            u_segs=8,
            v_segs=6,
            mat_index=3,
        )

        bm_add_box(shin_bm, (0.0, 0.062, -0.369), (0.042, 0.018, 0.044), mat_index=4, bevel=0.005, bevel_segs=1)

        bm_add_ellipsoid(
            shin_bm,
            (0.0, -0.032, -0.349),
            (0.027, 0.018, 0.022),
            u_segs=6,
            v_segs=5,
            mat_index=4,
            rot_matrix=Matrix.Rotation(math.radians(26.0), 3, "X"),
        )

        for lz, ly in ((-0.363, -0.058), (-0.373, -0.074), (-0.381, -0.090)):
            bm_add_box(shin_bm, (0.0, ly, lz), (0.036, 0.008, 0.005), mat_index=5)

        finalize_mesh(
            f"{side_name}Shin",
            shin_bm,
            [pants_mat, cuff_mat, sock_mat, shoe_upper_mat, shoe_accent_mat, sole_mat],
            parent=knee_pivot,
            subsurf=1,
        )

    return [body_pivot]


def build_agent_claude(root_offset=(0.0, 0.0, 0.0)):
    ox, oy, oz = root_offset
    coral_mat = make_material(
        "ClaudeCoralMat",
        "#D96F4C",
        roughness=0.33,
        metallic=0.05,
        coat_weight=0.26,
        coat_roughness=0.18,
    )
    spark_mat = make_material(
        "ClaudeSparkMat",
        "#FFE6CE",
        roughness=0.14,
        emission_hex="#FFBD8A",
        emission_strength=1.55,
        coat_weight=0.5,
    )

    head_pivot = make_empty("HeadPivot", (ox, oy, oz + 1.00))
    hbm = bmesh.new()

    hub_rings = []
    hub_levels = [
        (-0.084, 0.092),
        (-0.078, 0.122),
        (-0.056, 0.140),
        (0.000, 0.146),
        (0.056, 0.140),
        (0.078, 0.122),
        (0.084, 0.092),
    ]
    for hy, hr in hub_levels:
        ring = []
        for j in range(24):
            a = 2.0 * math.pi * j / 24
            ring.append(Vector((math.cos(a) * hr, hy, math.sin(a) * hr)))
        hub_rings.append(ring)
    bm_add_loft(hbm, hub_rings, cap_start=True, cap_end=True, mat_index=0)

    spoke_specs = [
        (6.0, 0.440, 0.030),
        (35.0, 0.372, 0.027),
        (64.0, 0.448, 0.031),
        (94.0, 0.395, 0.028),
        (124.0, 0.436, 0.030),
        (155.0, 0.366, 0.027),
        (184.0, 0.446, 0.031),
        (213.0, 0.380, 0.028),
        (243.0, 0.442, 0.031),
        (273.0, 0.392, 0.028),
        (303.0, 0.432, 0.030),
        (335.0, 0.374, 0.027),
    ]

    n_prof = 16
    ray_stations = [
        (0.00, 0.80, 0.082),
        (0.18, 0.90, 0.082),
        (0.56, 1.02, 0.080),
        (0.84, 1.08, 0.076),
        (0.93, 1.00, 0.068),
        (0.975, 0.72, 0.048),
        (0.996, 0.34, 0.022),
    ]

    for deg, length, wt in spoke_specs:
        a = math.radians(deg)
        dx, dz = math.cos(a), math.sin(a)
        px, pz = -dz, dx
        r_start = 0.072
        rings = []
        for t, w_mul, d_y in ray_stations:
            r_cur = r_start + t * (length - r_start)
            cx_r = dx * r_cur
            cz_r = dz * r_cur
            half_w = wt * w_mul
            ring = []
            for j in range(n_prof):
                pa = 2.0 * math.pi * j / n_prof
                pu, pv = squircle_point(pa, half_w, d_y, power=0.58)
                ring.append(Vector((cx_r + px * pu, pv, cz_r + pz * pu)))
            rings.append(ring)
        bm_add_loft(hbm, rings, cap_start=True, cap_end=True, mat_index=0)

    finalize_mesh(
        "ClaudeStarburst",
        hbm,
        [coral_mat],
        parent=head_pivot,
        smooth=True,
    )

    emblem_pivot = make_empty("EmblemPivot", (ox, oy, oz + 1.00))
    ebm = bmesh.new()
    motes = [
        (0.49, -0.06, 0.29, 0.020),
        (-0.46, 0.07, 0.32, 0.016),
        (0.38, 0.09, -0.36, 0.015),
        (-0.42, -0.08, -0.30, 0.018),
    ]
    for mx, my, mz, mr in motes:
        bm_add_ellipsoid(ebm, (mx, my, mz), (mr * 0.85, mr * 0.85, mr * 1.25), u_segs=8, v_segs=6, mat_index=0)
    finalize_mesh("ClaudeSparkMotes", ebm, [spark_mat], parent=emblem_pivot, smooth=True)

    arm_pivots = []
    fin_stations = [
        (-0.086, 0.008, 0.008),
        (-0.060, 0.023, 0.022),
        (-0.015, 0.030, 0.028),
        (0.038, 0.025, 0.023),
        (0.072, 0.015, 0.014),
        (0.088, 0.006, 0.006),
    ]
    for side_name, sx in (("Left", -1.0), ("Right", 1.0)):
        ap = make_empty(f"{side_name}ArmPivot", (ox + sx * 0.54, oy - 0.03, oz + 0.90))
        arm_pivots.append(ap)
        abm = bmesh.new()
        fin_rings = []
        for fz, frx, fry in fin_stations:
            ring = []
            for j in range(12):
                pa = 2.0 * math.pi * j / 12
                pu, pv = squircle_point(pa, frx, fry, power=0.62)
                ring.append(Vector((pu, pv, fz)))
            fin_rings.append(ring)
        bm_add_loft(abm, fin_rings, cap_start=True, cap_end=True, mat_index=0)
        bm_add_ellipsoid(abm, (0.0, 0.0, -0.102), (0.010, 0.010, 0.013), u_segs=8, v_segs=6, mat_index=1)
        fin_rot = Matrix.Rotation(math.radians(sx * -18.0), 3, "Y") @ Matrix.Rotation(math.radians(10.0), 3, "X")
        for v in abm.verts:
            v.co = fin_rot @ v.co
        finalize_mesh(
            f"Claude{side_name}Fin",
            abm,
            [coral_mat, spark_mat],
            parent=ap,
            smooth=True,
        )

    return [head_pivot, emblem_pivot, *arm_pivots]


def build_agent_codex(root_offset=(0.0, 0.0, 0.0)):
    ox, oy, oz = root_offset
    obsidian_mat = make_material(
        "CodexObsidianMat",
        "#1D212A",
        roughness=0.22,
        metallic=0.42,
        coat_weight=0.78,
        coat_roughness=0.09,
    )
    silver_mat = make_material(
        "CodexSilverMat",
        "#E2E6EE",
        roughness=0.22,
        metallic=0.78,
        coat_weight=0.35,
        coat_roughness=0.12,
    )
    emerald_accent_mat = make_material(
        "CodexEmeraldAccentMat",
        "#10A37F",
        roughness=0.12,
        emission_hex="#10A37F",
        emission_strength=1.8,
    )

    head_pivot = make_empty("HeadPivot", (ox, oy, oz + 1.00))
    hbm = bmesh.new()

    tube_profile = []
    n_prof = 16
    for j in range(n_prof):
        a = 2.0 * math.pi * j / n_prof
        u, v = squircle_point(a, 1.0, 1.0, power=0.62)
        tube_profile.append((u, v))

    h = 0.150
    d = 0.214
    r_arc = d / math.sqrt(3.0)
    y_amp = 0.026

    def weave_y(u):
        if u < 0.04:
            t = u / 0.04
            return y_amp * (0.35 + 0.65 * math.sin(t * math.pi * 0.5))
        if u < 0.26:
            t = (u - 0.04) / 0.22
            s = t * t * (3.0 - 2.0 * t)
            return y_amp * (1.0 - 2.0 * s)
        if u < 0.44:
            return -y_amp
        if u < 0.94:
            t = (u - 0.44) / 0.50
            s = t * t * (3.0 - 2.0 * t)
            return y_amp * (-1.0 + 2.0 * s)
        t = (u - 0.94) / 0.06
        return y_amp * (1.0 - 0.65 * (t * t))

    def radius_scale(u):
        if u < 0.04:
            t = u / 0.04
            return 0.68 + 0.32 * math.sin(t * math.pi * 0.5)
        if u > 0.95:
            t = (1.0 - u) / 0.05
            return 0.68 + 0.32 * math.sin(t * math.pi * 0.5)
        return 1.0

    for k in range(6):
        ang = math.radians(60.0 * k + 30.0)
        ca, sa = math.cos(ang), math.sin(ang)

        def rot_xz(x_loc, z_loc, y_loc):
            return Vector((x_loc * ca - z_loc * sa, y_loc, x_loc * sa + z_loc * ca))

        v0x, v0z = h, 0.0
        v1x, v1z = 0.5 * h, (math.sqrt(3.0) * 0.5) * h
        u0x, u0z = -0.5, math.sqrt(3.0) * 0.5
        psx, psz = v1x + d * u0x, v1z + d * u0z
        cx_arc, cz_arc = v1x - d, v1z + r_arc

        raw_2d = []
        start_ext = 0.014
        raw_2d.append((v0x - start_ext * u0x, v0z - start_ext * u0z))
        n_straight = 14
        for i in range(n_straight):
            t = i / n_straight
            raw_2d.append((v0x + t * (psx - v0x), v0z + t * (psz - v0z)))

        n_arc = 28
        for i in range(n_arc + 1):
            a = math.radians(30.0 + 240.0 * i / n_arc)
            raw_2d.append((cx_arc + r_arc * math.cos(a), cz_arc + r_arc * math.sin(a)))

        end_x, end_z = raw_2d[-1]
        raw_2d.append((end_x + 0.018, end_z))

        cum_len = [0.0]
        for i in range(1, len(raw_2d)):
            dx = raw_2d[i][0] - raw_2d[i - 1][0]
            dz = raw_2d[i][1] - raw_2d[i - 1][1]
            cum_len.append(cum_len[-1] + math.hypot(dx, dz))
        total_len = cum_len[-1]

        pts = []
        radii = []
        for i, (px_2d, pz_2d) in enumerate(raw_2d):
            u_param = cum_len[i] / total_len
            pts.append(rot_xz(px_2d, pz_2d, weave_y(u_param)))
            radii.append(radius_scale(u_param))

        bm_add_tube(
            hbm,
            pts,
            radii,
            cap_start=True,
            cap_end=True,
            closed=False,
            mat_index=0,
            profile_scale=(0.048, 0.044),
            profile_points=tube_profile,
            fixed_up=(0.0, 1.0, 0.0),
        )

    finalize_mesh(
        "CodexRosetteKnot",
        hbm,
        [obsidian_mat],
        parent=head_pivot,
        smooth=True,
    )

    emblem_pivot = make_empty("EmblemPivot", (ox, oy, oz + 1.00))
    ebm = bmesh.new()
    for j in range(3):
        a = math.radians(120.0 * j + 25.0)
        nx = math.cos(a) * 0.535
        nz = math.sin(a) * 0.535
        ny = 0.045 * (1.0 if j % 2 == 0 else -1.0)
        bm_add_ellipsoid(ebm, (nx, ny, nz), (0.014, 0.014, 0.014), u_segs=8, v_segs=6, mat_index=0)
    finalize_mesh("CodexOrbitNodes", ebm, [silver_mat], parent=emblem_pivot, smooth=True)

    arm_pivots = []
    for side_name, sx in (("Left", -1.0), ("Right", 1.0)):
        ap = make_empty(f"{side_name}ArmPivot", (ox + sx * 0.52, oy - 0.03, oz + 0.90))
        arm_pivots.append(ap)
        abm = bmesh.new()
        pod_rot = Matrix.Rotation(math.radians(sx * -14.0), 3, "Y") @ Matrix.Rotation(math.radians(8.0), 3, "X")
        bm_add_box(abm, (0.0, 0.0, -0.020), (0.054, 0.062, 0.142), mat_index=0, rot_matrix=pod_rot, bevel=0.018, bevel_segs=2)
        bm_add_box(abm, (sx * 0.020, -0.006, -0.020), (0.020, 0.044, 0.106), mat_index=1, rot_matrix=pod_rot, bevel=0.008, bevel_segs=2)
        bm_add_box(abm, (sx * -0.025, -0.018, -0.020), (0.008, 0.014, 0.064), mat_index=2, rot_matrix=pod_rot, bevel=0.003, bevel_segs=1)
        finalize_mesh(
            f"Codex{side_name}Pod",
            abm,
            [obsidian_mat, silver_mat, emerald_accent_mat],
            parent=ap,
            smooth=True,
        )

    return [head_pivot, emblem_pivot, *arm_pivots]


def build_agent_gemini(root_offset=(0.0, 0.0, 0.0)):
    ox, oy, oz = root_offset
    jewel_mat = make_vertex_color_material(
        "GeminiJewelMat",
        roughness=0.07,
        metallic=0.34,
        coat_weight=1.0,
        coat_roughness=0.02,
        emission_strength=0.18,
    )
    spark_mat = make_material(
        "GeminiMicroSparkMat",
        "#7DD3FC",
        roughness=0.08,
        metallic=0.22,
        emission_hex="#60A5FA",
        emission_strength=1.15,
        coat_weight=1.0,
        coat_roughness=0.03,
    )

    head_pivot = make_empty("HeadPivot", (ox, oy, oz + 1.00))
    main_radius = 0.440
    main_depth = 0.130
    hbm = build_gemini_star_bmesh(main_radius, main_depth, n_ang=64, exponent=0.55)
    star_obj = finalize_mesh("GeminiSparkleBody", hbm, [jewel_mat], parent=head_pivot, smooth=True)
    apply_gemini_vertex_gradient(star_obj.data, main_radius)

    emblem_pivot = make_empty("EmblemPivot", (ox, oy, oz + 1.00))
    mini_center = (0.340, -0.038, 0.308)
    mini_radius = 0.150
    mini_depth = 0.056
    ebm = build_gemini_star_bmesh(mini_radius, mini_depth, n_ang=40, exponent=0.55, center=mini_center)
    mini_obj = finalize_mesh("GeminiCompanionSparkle", ebm, [jewel_mat], parent=emblem_pivot, smooth=True)
    apply_gemini_vertex_gradient(mini_obj.data, mini_radius, center=mini_center)

    arm_pivots = []
    for side_name, sx in (("Left", -1.0), ("Right", 1.0)):
        ap = make_empty(f"{side_name}ArmPivot", (ox + sx * 0.47, oy - 0.04, oz + 0.88))
        arm_pivots.append(ap)
        tilt = Matrix.Rotation(math.radians(sx * -16.0), 3, "Y") @ Matrix.Rotation(math.radians(10.0), 3, "X")
        abm = build_gemini_star_bmesh(0.098, 0.040, n_ang=32, exponent=0.55, rot_matrix=tilt)
        arm_obj = finalize_mesh(f"Gemini{side_name}MicroSpark", abm, [jewel_mat, spark_mat], parent=ap, smooth=True)
        apply_gemini_vertex_gradient(arm_obj.data, 0.098)

    return [head_pivot, emblem_pivot, *arm_pivots]


def build_agent_generic(root_offset=(0.0, 0.0, 0.0)):
    ox, oy, oz = root_offset
    cream_mat = make_material(
        "CrtCreamMat",
        "#EFE8D8",
        roughness=0.34,
        metallic=0.04,
        coat_weight=0.28,
        coat_roughness=0.16,
    )
    cream_trim_mat = make_material(
        "CrtCreamTrimMat",
        "#D8CEBC",
        roughness=0.42,
        metallic=0.04,
    )
    graphite_mat = make_material(
        "CrtGraphiteMat",
        "#242933",
        roughness=0.36,
        metallic=0.35,
    )
    screen_glass_mat = make_material(
        "CrtGlassMat",
        "#09111B",
        roughness=0.04,
        coat_weight=1.0,
        coat_roughness=0.02,
    )
    cyan_face_mat = make_material(
        "CrtCyanFaceMat",
        "#2CF0FF",
        roughness=0.10,
        emission_hex="#22D3EE",
        emission_strength=3.3,
    )
    thruster_glow_mat = make_material(
        "CrtThrusterGlowMat",
        "#5EC8FF",
        roughness=0.10,
        emission_hex="#38BDF8",
        emission_strength=2.8,
    )
    brass_mat = make_material(
        "CrtBrassMat",
        "#D8A84E",
        roughness=0.24,
        metallic=0.88,
    )
    led_mat = make_material(
        "CrtPowerLedMat",
        "#FF825C",
        roughness=0.15,
        emission_hex="#FF754A",
        emission_strength=2.2,
    )

    head_pivot = make_empty("HeadPivot", (ox, oy, oz + 1.00))
    hbm = bmesh.new()

    shell_levels = [
        (-0.172, 0.258, 0.208, 0.015, 0.62),
        (-0.152, 0.284, 0.230, 0.015, 0.62),
        (-0.075, 0.288, 0.234, 0.015, 0.64),
        (0.045, 0.276, 0.222, 0.015, 0.68),
        (0.095, 0.224, 0.180, 0.020, 0.74),
        (0.195, 0.184, 0.146, 0.024, 0.78),
        (0.242, 0.148, 0.118, 0.024, 0.82),
    ]
    n_seg = 28
    shell_rings = []
    for y_cur, rx, rz, z_off, pwr in shell_levels:
        ring = []
        for j in range(n_seg):
            a = 2.0 * math.pi * j / n_seg
            px, pz = squircle_point(a, rx, rz, pwr)
            ring.append(Vector((px, y_cur, pz + z_off)))
        shell_rings.append(ring)
    bm_add_loft(hbm, shell_rings, cap_start=True, cap_end=True, mat_index=0)

    bezel_levels = [
        (-0.174, 0.214, 0.156, 0.024, 0.56),
        (-0.162, 0.208, 0.150, 0.024, 0.56),
        (-0.148, 0.196, 0.140, 0.024, 0.58),
    ]
    bezel_rings = []
    for y_cur, rx, rz, z_off, pwr in bezel_levels:
        ring = []
        for j in range(24):
            a = 2.0 * math.pi * j / 24
            px, pz = squircle_point(a, rx, rz, pwr)
            ring.append(Vector((px, y_cur, pz + z_off)))
        bezel_rings.append(ring)
    bm_add_loft(hbm, bezel_rings, cap_start=False, cap_end=True, mat_index=2)

    for sx in (-1.0, 1.0):
        for vz in (-0.045, 0.015, 0.075):
            bm_add_box(hbm, (sx * 0.286, -0.010, vz), (0.012, 0.115, 0.016), mat_index=1, bevel=0.004, bevel_segs=1)

    bm_add_cylinder(
        hbm,
        (0.176, -0.176, -0.174),
        0.011,
        0.011,
        0.012,
        segments=10,
        mat_index=6,
        rot_matrix=Matrix.Rotation(math.radians(90.0), 3, "X"),
    )
    bm_add_cylinder(
        hbm,
        (0.128, -0.176, -0.174),
        0.014,
        0.014,
        0.014,
        segments=10,
        mat_index=2,
        rot_matrix=Matrix.Rotation(math.radians(90.0), 3, "X"),
    )

    screen_zc = 0.024
    half_w = 0.196
    half_h = 0.140
    screen_rings = []
    for r_frac in (0.18, 0.42, 0.68, 0.88, 1.0):
        ring = []
        for j in range(24):
            a = 2.0 * math.pi * j / 24
            px, pz_rel = squircle_point(a, half_w * r_frac, half_h * r_frac, 0.58)
            tu = px / half_w
            tv = pz_rel / half_h
            curve_y = -0.160 - 0.028 * (1.0 - tu * tu) * (1.0 - 0.55 * tv * tv)
            ring.append(Vector((px, curve_y, screen_zc + pz_rel)))
        screen_rings.append(ring)
    bm_add_loft(hbm, screen_rings, cap_start=True, cap_end=False, mat_index=3)

    def screen_y(x_pos, z_pos):
        tu = max(-1.0, min(1.0, x_pos / half_w))
        tv = max(-1.0, min(1.0, (z_pos - screen_zc) / half_h))
        return -0.160 - 0.028 * (1.0 - tu * tu) * (1.0 - 0.55 * tv * tv) - 0.008

    for sx in (-1.0, 1.0):
        ex = sx * 0.084
        ez = 0.056
        bm_add_ellipsoid(
            hbm,
            (ex, screen_y(ex, ez), ez),
            (0.023, 0.011, 0.029),
            u_segs=12,
            v_segs=8,
            mat_index=4,
        )

    smile_pts = []
    n_smile = 11
    for i in range(n_smile):
        t = -1.0 + 2.0 * i / (n_smile - 1)
        sx_cur = t * 0.060
        sz_cur = -0.042 + 0.036 * (t * t)
        smile_pts.append(Vector((sx_cur, screen_y(sx_cur, sz_cur), sz_cur)))
    bm_add_tube(hbm, smile_pts, 0.0105, segments=8, mat_index=4)

    bm_add_cylinder(hbm, (0.0, 0.005, -0.232), 0.118, 0.144, 0.042, segments=22, mat_index=1)
    bm_add_cylinder(hbm, (0.0, 0.005, -0.276), 0.074, 0.112, 0.054, segments=22, mat_index=2)
    bm_add_cylinder(hbm, (0.0, 0.005, -0.306), 0.052, 0.066, 0.016, segments=20, mat_index=5)
    hover_ring = []
    for j in range(24):
        a = 2.0 * math.pi * j / 24
        hover_ring.append(Vector((math.cos(a) * 0.086, 0.005 + math.sin(a) * 0.086, -0.316)))
    bm_add_tube(hbm, hover_ring, 0.010, segments=6, closed=True, mat_index=5)

    finalize_mesh(
        "VintageCrtBody",
        hbm,
        [cream_mat, cream_trim_mat, graphite_mat, screen_glass_mat, cyan_face_mat, thruster_glow_mat, led_mat],
        parent=head_pivot,
        smooth=True,
    )

    emblem_pivot = make_empty("EmblemPivot", (ox, oy, oz + 1.248))
    ebm = bmesh.new()
    bm_add_cylinder(ebm, (0.0, 0.0, 0.006), 0.094, 0.084, 0.024, segments=20, mat_index=0)
    bm_add_cylinder(ebm, (0.0, 0.0, 0.022), 0.068, 0.060, 0.012, segments=18, mat_index=1)

    for sx in (-1.0, 1.0):
        base_pos = Vector((sx * 0.052, 0.0, 0.024))
        ant_rot = Matrix.Rotation(math.radians(sx * -26.0), 3, "Y") @ Matrix.Rotation(math.radians(6.0), 3, "X")
        coil_pts = []
        n_coil = 40
        turns = 3.5
        coil_h = 0.086
        coil_r = 0.022
        for i in range(n_coil):
            t = i / (n_coil - 1)
            a = 2.0 * math.pi * turns * t
            r_cur = coil_r * (0.35 + 0.65 * math.sin(t * math.pi))
            local_p = Vector((math.cos(a) * r_cur, math.sin(a) * r_cur, t * coil_h))
            coil_pts.append(base_pos + ant_rot @ local_p)
        bm_add_tube(ebm, coil_pts, 0.0062, segments=6, mat_index=0)

        stem_pts = [
            base_pos + ant_rot @ Vector((0.0, 0.0, coil_h - 0.004)),
            base_pos + ant_rot @ Vector((0.0, 0.0, coil_h + 0.082)),
        ]
        bm_add_tube(ebm, stem_pts, [0.0066, 0.0046], segments=6, mat_index=0)
        tip_pos = base_pos + ant_rot @ Vector((0.0, 0.0, coil_h + 0.095))
        bm_add_ellipsoid(ebm, tip_pos, (0.022, 0.022, 0.022), u_segs=10, v_segs=8, mat_index=0)
        bm_add_ellipsoid(ebm, tip_pos + ant_rot @ Vector((0.0, 0.0, 0.016)), (0.011, 0.011, 0.009), u_segs=8, v_segs=6, mat_index=2)

    finalize_mesh("VintageCrtAntennae", ebm, [brass_mat, graphite_mat, cyan_face_mat], parent=emblem_pivot, smooth=True)

    arm_pivots = []
    for side_name, sx in (("Left", -1.0), ("Right", 1.0)):
        ap = make_empty(f"{side_name}ArmPivot", (ox + sx * 0.395, oy - 0.048, oz + 0.91))
        arm_pivots.append(ap)
        abm = bmesh.new()
        paw_rot = Matrix.Rotation(math.radians(sx * -18.0), 3, "Y") @ Matrix.Rotation(math.radians(14.0), 3, "X")
        bm_add_ellipsoid(abm, (0.0, 0.0, -0.015), (0.056, 0.068, 0.082), u_segs=14, v_segs=10, mat_index=0, rot_matrix=paw_rot)
        bm_add_ellipsoid(
            abm,
            paw_rot @ Vector((sx * -0.028, -0.026, -0.022)),
            (0.036, 0.042, 0.046),
            u_segs=10,
            v_segs=8,
            mat_index=1,
            rot_matrix=paw_rot,
        )
        bm_add_ellipsoid(
            abm,
            paw_rot @ Vector((sx * -0.036, -0.052, 0.018)),
            (0.022, 0.026, 0.030),
            u_segs=8,
            v_segs=6,
            mat_index=0,
            rot_matrix=paw_rot,
        )
        for fz, fy in ((-0.072, -0.038), (-0.076, -0.014), (-0.068, 0.012)):
            bm_add_ellipsoid(
                abm,
                paw_rot @ Vector((sx * -0.022, fy, fz)),
                (0.014, 0.015, 0.015),
                u_segs=8,
                v_segs=6,
                mat_index=1,
            )
        wrist_ring = []
        for j in range(16):
            a = 2.0 * math.pi * j / 16
            p_loc = Vector((sx * -0.054, math.cos(a) * 0.030, -0.010 + math.sin(a) * 0.036))
            wrist_ring.append(paw_rot @ p_loc)
        bm_add_tube(abm, wrist_ring, 0.0065, segments=6, closed=True, mat_index=2)
        finalize_mesh(
            f"VintageCrt{side_name}Paw",
            abm,
            [cream_mat, graphite_mat, cyan_face_mat],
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
        (build_player, (-2.38, 0.0, 0.0)),
        (build_agent_claude, (-1.18, 0.0, 0.0)),
        (build_agent_codex, (0.04, 0.0, 0.0)),
        (build_agent_gemini, (1.24, 0.0, 0.0)),
        (build_agent_generic, (2.42, 0.0, 0.0)),
    ]
    for idx, (fn, offset) in enumerate(builders):
        turn_parent = make_empty(f"PreviewTurntable_{idx}", offset)
        roots = fn((0.0, 0.0, 0.0))
        for r in roots:
            r.parent = turn_parent
            r.matrix_parent_inverse = Matrix.Identity(4)
        turn_parent.rotation_euler = (0.0, 0.0, math.radians(-24.0))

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
    bg.inputs["Strength"].default_value = 0.62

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

    add_area_light("KeyLight", (-3.8, -5.2, 4.6), (0.0, 0.0, 0.95), 480.0, 3.4, "#FFF5E6")
    add_area_light("FillLight", (4.8, -4.4, 2.6), (0.0, 0.0, 0.95), 240.0, 4.2, "#DDE8FF")
    add_area_light("RimLight", (0.8, 3.2, 3.6), (0.0, 0.0, 1.0), 380.0, 5.2, "#FFF0DC")

    cam_data = bpy.data.cameras.new(name="StudioCam")
    cam_data.lens = 52.0
    cam_obj = bpy.data.objects.new("StudioCam", cam_data)
    bpy.context.collection.objects.link(cam_obj)
    cam_pos = Vector((0.35, -8.35, 2.28))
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
    args = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
    only_player = "--player-only" in args
    models = [
        (build_player, "player.glb"),
        (build_agent_claude, "agent-claude.glb"),
        (build_agent_codex, "agent-codex.glb"),
        (build_agent_gemini, "agent-gemini.glb"),
        (build_agent_generic, "agent-generic.glb"),
    ]
    if only_player:
        models = [models[0]]
    for builder_fn, filename in models:
        path = export_model(builder_fn, filename)
        print(f"EXPORTED {path} ({os.path.getsize(path)} bytes)")
    if not only_player:
        render_studio_preview(PREVIEW_PATH)
        print(f"RENDERED {PREVIEW_PATH}")


if __name__ == "__main__":
    main()
