import math
import os
import tempfile
import bpy
import bmesh
from mathutils import Matrix, Vector

OUTPUT_DIR = os.path.join(
    os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "packages", "web", "public", "models"
)
PREVIEW_DIR = tempfile.gettempdir()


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


def lerp_rgba(c0, c1, t):
    tc = max(0.0, min(1.0, t))
    return (
        c0[0] + (c1[0] - c0[0]) * tc,
        c0[1] + (c1[1] - c0[1]) * tc,
        c0[2] + (c1[2] - c0[2]) * tc,
        1.0,
    )


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def make_material(
    name,
    base_hex,
    roughness=0.38,
    metallic=0.04,
    emission_hex=None,
    emission_strength=0.0,
    coat_weight=0.15,
    coat_roughness=0.15,
):
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = hex_rgba(base_hex)
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["Metallic"].default_value = metallic
    if "Coat Weight" in bsdf.inputs:
        bsdf.inputs["Coat Weight"].default_value = coat_weight
        bsdf.inputs["Coat Roughness"].default_value = coat_roughness
    if emission_hex is not None and emission_strength > 0.0:
        bsdf.inputs["Emission Color"].default_value = hex_rgba(emission_hex)
        bsdf.inputs["Emission Strength"].default_value = emission_strength
    return mat


def make_unlit_logo_material(name, base_hex=None, use_vcol=False):
    """Exports cleanly as KHR_materials_unlit -> THREE.MeshBasicMaterial with crisp colors."""
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bg = nt.nodes.new("ShaderNodeBackground")
    bg.inputs["Strength"].default_value = 1.0
    if use_vcol:
        vcol = nt.nodes.new("ShaderNodeVertexColor")
        vcol.layer_name = "Color"
        nt.links.new(vcol.outputs["Color"], bg.inputs["Color"])
    else:
        bg.inputs["Color"].default_value = hex_rgba(base_hex or "#FFFFFF")
    nt.links.new(bg.outputs["Background"], out.inputs["Surface"])
    return mat


def make_ink_outline_material(name="InkOutlineMat", hex_color="#1D2535"):
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    mat.use_backface_culling = True
    nt = mat.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bg = nt.nodes.new("ShaderNodeBackground")
    bg.inputs["Color"].default_value = hex_rgba(hex_color)
    bg.inputs["Strength"].default_value = 1.0
    nt.links.new(bg.outputs["Background"], out.inputs["Surface"])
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


def bm_add_beveled_box(bm, center, size, bevel_width=0.025, segments=2, mat_index=0, rot=None):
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
    if bevel_width > 0.0005 and segments > 0:
        max_b = min(sx, sy, sz) * 0.44
        bw = min(bevel_width, max_b)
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
    return vert_set


def bm_add_cylinder(bm, center, radius, depth, segments=14, axis="Z", mat_index=0, bevel=0.0):
    rot = Matrix.Identity(4)
    if axis == "X":
        rot = Matrix.Rotation(math.pi * 0.5, 4, "Y")
    elif axis == "Y":
        rot = Matrix.Rotation(math.pi * 0.5, 4, "X")
    m = Matrix.Translation(Vector(center)) @ rot
    ret = bmesh.ops.create_cone(
        bm,
        cap_ends=True,
        cap_tris=False,
        segments=segments,
        radius1=radius,
        radius2=radius,
        depth=depth,
        matrix=m,
    )
    verts = set(ret["verts"])
    for f in bm.faces:
        if all(v in verts for v in f.verts):
            f.material_index = mat_index
    if bevel > 0.0005:
        cap_edges = []
        for e in bm.edges:
            if e.verts[0] in verts and e.verts[1] in verts and len(e.link_faces) == 2:
                if e.link_faces[0].normal.dot(e.link_faces[1].normal) < 0.35:
                    cap_edges.append(e)
        if cap_edges:
            b_ret = bmesh.ops.bevel(
                bm,
                geom=cap_edges,
                offset=min(bevel, radius * 0.35, depth * 0.35),
                segments=1,
                profile=0.55,
                affect="EDGES",
                clamp_overlap=True,
            )
            for f in b_ret.get("faces", []):
                f.material_index = mat_index


def bm_add_sphere(bm, center, radius, u_segs=12, v_segs=8, mat_index=0, scale=(1.0, 1.0, 1.0)):
    m = Matrix.Translation(Vector(center)) @ Matrix.Diagonal((scale[0], scale[1], scale[2], 1.0))
    ret = bmesh.ops.create_uvsphere(bm, u_segments=u_segs, v_segments=v_segs, radius=radius, matrix=m)
    verts = set(ret["verts"])
    for f in bm.faces:
        if all(v in verts for v in f.verts):
            f.material_index = mat_index


def bm_add_tube_strip_2d(bm, points_2d, half_w, y_front, y_back, mat_index=0, closed=False):
    n = len(points_2d)
    if n < 2:
        return
    outer_pts = []
    inner_pts = []
    for i in range(n):
        p = points_2d[i]
        if closed:
            prev_p = points_2d[(i - 1) % n]
            next_p = points_2d[(i + 1) % n]
            t1 = (p - prev_p).normalized()
            t2 = (next_p - p).normalized()
            tang = t1 + t2
            tang = t1 if tang.length < 1e-5 else tang.normalized()
            norm = Vector((-tang.y, tang.x))
            n1 = Vector((-t1.y, t1.x))
            miter = max(0.65, abs(norm.dot(n1)))
            offset = norm * (half_w / min(1.5, miter))
        else:
            if i == 0:
                tang = (points_2d[1] - points_2d[0]).normalized()
            elif i == n - 1:
                tang = (points_2d[-1] - points_2d[-2]).normalized()
            else:
                t1 = (points_2d[i] - points_2d[i - 1]).normalized()
                t2 = (points_2d[i + 1] - points_2d[i]).normalized()
                tang = (t1 + t2).normalized()
            norm = Vector((-tang.y, tang.x))
            offset = norm * half_w
        outer_pts.append(p + offset)
        inner_pts.append(p - offset)

    rings = []
    for i in range(n):
        ox, oz = outer_pts[i].x, outer_pts[i].y
        ix, iz = inner_pts[i].x, inner_pts[i].y
        rings.append((
            bm.verts.new((ox, y_front, oz)),
            bm.verts.new((ix, y_front, iz)),
            bm.verts.new((ix, y_back, iz)),
            bm.verts.new((ox, y_back, oz)),
        ))

    seg_count = n if closed else n - 1
    for i in range(seg_count):
        r0 = rings[i]
        r1 = rings[(i + 1) % n]
        for q in (
            (r0[0], r1[0], r1[1], r0[1]),
            (r0[1], r1[1], r1[2], r0[2]),
            (r0[2], r1[2], r1[3], r0[3]),
            (r0[3], r1[3], r1[0], r0[0]),
        ):
            try:
                f = bm.faces.new(q)
                f.material_index = mat_index
            except ValueError:
                pass
    if not closed:
        for cap in (
            (rings[0][0], rings[0][1], rings[0][2], rings[0][3]),
            (rings[-1][3], rings[-1][2], rings[-1][1], rings[-1][0]),
        ):
            try:
                f = bm.faces.new(cap)
                f.material_index = mat_index
            except ValueError:
                pass


def build_openai_logo(bm, center_z, y_front, y_back, scale=0.132, mat_index=0):
    """Exact 6-petal interlocking OpenAI hexagonal blossom on the front (-Y) screen."""
    r_in = 0.25 * scale
    r_arc = 0.34 * scale
    stroke = 0.044 * scale

    for k in range(6):
        ang = math.radians(k * 60.0 + 30.0)
        ca, sa = math.cos(ang), math.sin(ang)

        def rot2(x, y):
            return Vector((x * ca - y * sa, center_z + x * sa + y * ca))

        h = r_in * math.sqrt(3.0) * 0.5
        x0 = -r_in * 0.50
        x_c = 0.50 * scale
        y_c = -h + r_arc

        pts = []
        for i in range(4):
            t = i / 3.0
            pts.append(rot2(x0 + (x_c - x0) * t, -h))
        a0 = math.radians(-90.0)
        a1 = math.radians(128.0)
        arc_steps = 14
        for i in range(1, arc_steps + 1):
            t = i / arc_steps
            a = a0 + (a1 - a0) * t
            pts.append(rot2(x_c + math.cos(a) * r_arc, y_c + math.sin(a) * r_arc))
        bm_add_tube_strip_2d(bm, pts, stroke, y_front, y_back, mat_index=mat_index, closed=False)


def build_claude_logo(bm, center_z, y_front, y_back, scale=0.128, mat_index=0):
    """Crisp Anthropic Claude 12-ray starburst logo in warm terracotta-coral."""
    bm_add_cylinder(
        bm,
        (0.0, (y_front + y_back) * 0.5, center_z),
        radius=0.26 * scale,
        depth=abs(y_back - y_front),
        segments=16,
        axis="Y",
        mat_index=mat_index,
    )
    spokes = [
        (8.0, 0.98, 0.125),
        (37.0, 0.78, 0.105),
        (66.0, 1.02, 0.125),
        (95.0, 0.84, 0.110),
        (124.0, 0.96, 0.122),
        (155.0, 0.76, 0.105),
        (185.0, 1.00, 0.125),
        (214.0, 0.80, 0.108),
        (244.0, 0.98, 0.124),
        (274.0, 0.85, 0.110),
        (304.0, 0.96, 0.122),
        (336.0, 0.78, 0.106),
    ]
    for deg, length_mul, w_mul in spokes:
        a = math.radians(deg)
        dx, dz = math.cos(a), math.sin(a)
        px, pz = -dz, dx
        r0 = 0.14 * scale
        r1 = length_mul * scale
        w0 = w_mul * scale * 0.82
        w1 = w_mul * scale * 0.44
        pts_front = [
            bm.verts.new((dx * r0 + px * w0, y_front, center_z + dz * r0 + pz * w0)),
            bm.verts.new((dx * r1 + px * w1, y_front, center_z + dz * r1 + pz * w1)),
            bm.verts.new((dx * (r1 + w1 * 0.7), y_front, center_z + dz * (r1 + w1 * 0.7))),
            bm.verts.new((dx * r1 - px * w1, y_front, center_z + dz * r1 - pz * w1)),
            bm.verts.new((dx * r0 - px * w0, y_front, center_z + dz * r0 - pz * w0)),
        ]
        pts_back = [
            bm.verts.new((dx * r0 + px * w0, y_back, center_z + dz * r0 + pz * w0)),
            bm.verts.new((dx * r1 + px * w1, y_back, center_z + dz * r1 + pz * w1)),
            bm.verts.new((dx * (r1 + w1 * 0.7), y_back, center_z + dz * (r1 + w1 * 0.7))),
            bm.verts.new((dx * r1 - px * w1, y_back, center_z + dz * r1 - pz * w1)),
            bm.verts.new((dx * r0 - px * w0, y_back, center_z + dz * r0 - pz * w0)),
        ]
        try:
            ff = bm.faces.new(pts_front)
            ff.material_index = mat_index
            fb = bm.faces.new(list(reversed(pts_back)))
            fb.material_index = mat_index
            for j in range(len(pts_front)):
                jn = (j + 1) % len(pts_front)
                fs = bm.faces.new((pts_front[j], pts_back[j], pts_back[jn], pts_front[jn]))
                fs.material_index = mat_index
        except ValueError:
            pass


def build_antigravity_logo(bm, center_z, y_front, y_back, scale=0.132, mat_index=0):
    """Exact Antigravity rainbow curved A-arch logo matching the T3 sidebar icon."""
    # Construct smooth arch ribbon from bottom-left foot -> apex -> bottom-right foot
    # Outer curve: smooth bell/parabolic arch; Inner cutout: graceful inverted U arch!
    # We build a grid of quads (n_u along the arch, n_v across thickness) for silky-smooth rainbow vertex colors!
    n_u = 36
    n_v = 5

    # Normalized arch coordinates in [-1, 1] x [-0.95, 0.95]
    outer_pts = []
    inner_pts = []
    for i in range(n_u + 1):
        u = -1.0 + 2.0 * (i / n_u)  # -1 (left foot) .. 0 (apex) .. +1 (right foot)
        au = abs(u)
        # Outer curve: graceful inverted-U bell with gently flaring feet
        x_out = u * (0.94 * scale)
        z_out = center_z + (1.58 * math.exp(-3.1 * (au ** 2.0)) - 0.72) * scale

        # Inner cutout arch: deep sleek inverted-U cutout matching the Antigravity A-arch!
        x_in = u * (0.68 * scale)
        z_in = center_z + (1.06 * math.exp(-3.6 * (au ** 2.0)) - 0.86) * scale
        if au > 0.78:
            blend = ((au - 0.78) / 0.22) ** 1.25
            x_in = x_in * (1.0 - blend) + (u * 0.94 * scale) * blend
            z_in = z_in * (1.0 - blend) + (z_out - 0.05 * scale) * blend

        outer_pts.append((x_out, z_out))
        inner_pts.append((x_in, z_in))

    # Create front & back vertex grids
    front_grid = []
    back_grid = []
    for i in range(n_u + 1):
        xo, zo = outer_pts[i]
        xi, zi = inner_pts[i]
        f_row = []
        b_row = []
        for j in range(n_v + 1):
            v = j / n_v
            x = xi + (xo - xi) * v
            z = zi + (zo - zi) * v
            f_row.append(bm.verts.new((x, y_front, z)))
            b_row.append(bm.verts.new((x, y_back, z)))
        front_grid.append(f_row)
        back_grid.append(b_row)

    for i in range(n_u):
        for j in range(n_v):
            try:
                ff = bm.faces.new((
                    front_grid[i][j],
                    front_grid[i + 1][j],
                    front_grid[i + 1][j + 1],
                    front_grid[i][j + 1],
                ))
                ff.material_index = mat_index
                fb = bm.faces.new((
                    back_grid[i][j],
                    back_grid[i][j + 1],
                    back_grid[i + 1][j + 1],
                    back_grid[i + 1][j],
                ))
                fb.material_index = mat_index
            except ValueError:
                pass
        # Outer rim & inner rim side walls
        for side_j, flip in ((0, False), (n_v, True)):
            try:
                if not flip:
                    fs = bm.faces.new((
                        front_grid[i][side_j],
                        back_grid[i][side_j],
                        back_grid[i + 1][side_j],
                        front_grid[i + 1][side_j],
                    ))
                else:
                    fs = bm.faces.new((
                        front_grid[i][side_j],
                        front_grid[i + 1][side_j],
                        back_grid[i + 1][side_j],
                        back_grid[i][side_j],
                    ))
                fs.material_index = mat_index
            except ValueError:
                pass


def color_antigravity_logo_mesh(mesh, center_z, scale=0.132):
    """Paint the exact Google/Antigravity rainbow gradient onto the arch logo vertex colors."""
    vcol = mesh.color_attributes.new(name="Color", type="BYTE_COLOR", domain="CORNER")
    c_red = hex_rgba("#FF5442")
    c_yellow = hex_rgba("#FFCC29")
    c_green = hex_rgba("#38D978")
    c_cyan = hex_rgba("#39B6FF")
    c_blue = hex_rgba("#3373FF")

    for poly in mesh.polygons:
        for loop_idx in poly.loop_indices:
            v = mesh.vertices[mesh.loops[loop_idx].vertex_index].co
            nx = v.x / max(1e-5, scale)       # ~ -0.95 .. +0.95
            nz = (v.z - center_z) / max(1e-5, scale)  # ~ -0.85 .. +0.85
            # Diagonal/radial blend matching the user's Antigravity sidebar icon:
            # Top-right apex = warm coral-red -> yellow at top-center -> emerald green upper-left -> sky cyan mid -> royal blue lower legs!
            if nz > 0.12:
                # Top crown: green on left (-x) -> yellow center -> coral-red on upper-right (+x)
                tx = max(0.0, min(1.0, (nx + 0.55) / 1.10))
                if tx < 0.48:
                    top_col = lerp_rgba(c_green, c_yellow, tx / 0.48)
                else:
                    top_col = lerp_rgba(c_yellow, c_red, (tx - 0.48) / 0.52)
                # Blend down toward cyan/blue near nz = 0.12
                tz = max(0.0, min(1.0, (nz - 0.12) / 0.46))
                mid_col = lerp_rgba(c_cyan, c_blue, max(0.0, min(1.0, (nx + 0.4) / 0.9)))
                col = lerp_rgba(mid_col, top_col, tz)
            else:
                # Lower legs: cyan on upper-left flaring smoothly into vibrant royal blue toward feet & right leg
                tb = max(0.0, min(1.0, (-nz + 0.12) / 0.78))
                left_bias = max(0.0, min(1.0, (nx + 0.8) / 1.6))
                col = lerp_rgba(c_cyan, c_blue, max(0.0, min(1.0, tb * 0.75 + left_bias * 0.45)))
            vcol.data[loop_idx].color = col


def build_generic_logo(bm, center_z, y_front, y_back, scale=0.125, mat_index=0):
    """Crisp stylized terminal '>_' icon for generic agents."""
    stroke = 0.095 * scale
    chevron = [
        Vector((-0.72 * scale, center_z + 0.44 * scale)),
        Vector((-0.10 * scale, center_z + 0.02 * scale)),
        Vector((-0.72 * scale, center_z - 0.40 * scale)),
    ]
    bm_add_tube_strip_2d(bm, chevron, stroke, y_front, y_back, mat_index=mat_index, closed=False)
    bar = [
        Vector((0.08 * scale, center_z - 0.40 * scale)),
        Vector((0.76 * scale, center_z - 0.40 * scale)),
    ]
    bm_add_tube_strip_2d(bm, bar, stroke, y_front, y_back, mat_index=mat_index, closed=False)


def finalize_mesh(name, bm, materials, parent=None, smooth=False, outline_mat=None, outline_thickness=0.0):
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
    if parent is not None:
        obj.parent = parent
        obj.matrix_parent_inverse = Matrix.Identity(4)

    if outline_mat is not None and outline_thickness > 0.0:
        obm = bmesh.new()
        obm.from_mesh(mesh)
        bmesh.ops.remove_doubles(obm, verts=obm.verts, dist=0.003)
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
        if parent is not None:
            oobj.parent = parent
            oobj.matrix_parent_inverse = Matrix.Identity(4)
        return obj, oobj

    return obj, None


def build_stylized_robot(
    brand_name,
    accent_hex,
    trim_hex,
    logo_builder,
    logo_hex="#FFFFFF",
    logo_vcol=False,
    root_offset=(0.0, 0.0, 0.0),
):
    ox, oy, oz = root_offset

    white_mat = make_material(
        f"RobotWhiteMat_{brand_name}",
        "#F7F9FD",
        roughness=0.32,
        metallic=0.02,
        coat_weight=0.22,
        coat_roughness=0.18,
    )
    slate_mat = make_material(
        f"RobotSlateMat_{brand_name}",
        "#2F3A4B",
        roughness=0.48,
        metallic=0.08,
        coat_weight=0.06,
    )
    bezel_mat = make_material(
        f"RobotBezelMat_{brand_name}",
        "#232F40",
        roughness=0.36,
        metallic=0.10,
        coat_weight=0.18,
    )
    screen_mat = make_material(
        f"RobotScreenMat_{brand_name}",
        "#151D29",
        roughness=0.14,
        metallic=0.04,
        coat_weight=0.65,
        coat_roughness=0.08,
    )
    accent_glow_mat = make_material(
        f"RobotAccentGlowMat_{brand_name}",
        accent_hex,
        roughness=0.22,
        metallic=0.0,
        emission_hex=accent_hex,
        emission_strength=1.10,
    )
    trim_mat = make_material(
        f"RobotTrimMat_{brand_name}",
        trim_hex,
        roughness=0.34,
        metallic=0.06,
    )
    logo_mat = make_unlit_logo_material(
        f"RobotLogoMat_{brand_name}",
        base_hex=logo_hex,
        use_vcol=logo_vcol,
    )
    ink_mat = make_ink_outline_material()

    body_pivot = make_empty("BodyPivot", (ox, oy, oz))

    # --- TORSO + BACKPACK + NECK ---
    tbm = bmesh.new()
    bm_add_beveled_box(tbm, (0.0, 0.0, 0.37), (0.22, 0.175, 0.085), bevel_width=0.018, segments=1, mat_index=1)
    bm_add_beveled_box(tbm, (0.0, 0.0, 0.54), (0.31, 0.23, 0.265), bevel_width=0.036, segments=2, mat_index=0)
    bm_add_beveled_box(tbm, (0.0, -0.006, 0.434), (0.316, 0.228, 0.025), bevel_width=0.007, segments=1, mat_index=4)
    bm_add_cylinder(tbm, (0.0, 0.0, 0.695), radius=0.066, depth=0.075, segments=12, axis="Z", mat_index=1)
    bm_add_beveled_box(tbm, (0.0, 0.134, 0.545), (0.21, 0.08, 0.205), bevel_width=0.020, segments=1, mat_index=1)
    bm_add_beveled_box(tbm, (0.0, 0.164, 0.545), (0.174, 0.058, 0.162), bevel_width=0.016, segments=1, mat_index=0)
    finalize_mesh(
        "RobotTorso",
        tbm,
        [white_mat, slate_mat, bezel_mat, accent_glow_mat, trim_mat],
        parent=body_pivot,
        smooth=False,
        outline_mat=ink_mat,
        outline_thickness=0.012,
    )

    cbm = bmesh.new()
    bm_add_cylinder(cbm, (0.0, -0.118, 0.552), radius=0.070, depth=0.024, segments=18, axis="Y", mat_index=0, bevel=0.005)
    bm_add_cylinder(cbm, (0.0, -0.128, 0.552), radius=0.046, depth=0.014, segments=18, axis="Y", mat_index=1, bevel=0.003)
    bm_add_beveled_box(cbm, (0.0, 0.196, 0.575), (0.064, 0.015, 0.024), bevel_width=0.004, segments=1, mat_index=1)
    finalize_mesh(
        "RobotChestCore",
        cbm,
        [bezel_mat, accent_glow_mat],
        parent=body_pivot,
        smooth=True,
    )

    # --- HEAD PIVOT ---
    head_pivot = make_empty("HeadPivot", (0.0, 0.0, 0.72), parent=body_pivot)

    hbm = bmesh.new()
    bm_add_beveled_box(hbm, (0.0, 0.015, 0.230), (0.51, 0.34, 0.40), bevel_width=0.052, segments=2, mat_index=0)
    bm_add_beveled_box(hbm, (0.0, -0.145, 0.230), (0.455, 0.062, 0.352), bevel_width=0.034, segments=2, mat_index=1)
    for sx in (-1.0, 1.0):
        bm_add_beveled_box(hbm, (sx * 0.262, 0.015, 0.230), (0.064, 0.205, 0.205), bevel_width=0.020, segments=2, mat_index=1)
    bm_add_cylinder(hbm, (0.0, 0.0, 0.0), radius=0.052, depth=0.12, segments=12, axis="Z", mat_index=2)
    finalize_mesh(
        "RobotHeadShell",
        hbm,
        [white_mat, bezel_mat, slate_mat],
        parent=head_pivot,
        smooth=False,
        outline_mat=ink_mat,
        outline_thickness=0.014,
    )

    # Dark screen + glowing side ear panels
    sbm = bmesh.new()
    bm_add_beveled_box(sbm, (0.0, -0.172, 0.230), (0.39, 0.020, 0.288), bevel_width=0.016, segments=1, mat_index=0)
    for sx in (-1.0, 1.0):
        bm_add_beveled_box(sbm, (sx * 0.295, 0.015, 0.230), (0.018, 0.132, 0.132), bevel_width=0.010, segments=1, mat_index=1)
    finalize_mesh(
        "RobotFaceScreen",
        sbm,
        [screen_mat, accent_glow_mat],
        parent=head_pivot,
        smooth=False,
    )

    # Brand logo as its own crisp unlit mesh (supports rainbow vertex colors cleanly!)
    lbm = bmesh.new()
    logo_builder(lbm, center_z=0.230, y_front=-0.191, y_back=-0.180, mat_index=0)
    logo_obj, _ = finalize_mesh(
        "RobotBrandLogo",
        lbm,
        [logo_mat],
        parent=head_pivot,
        smooth=logo_vcol,
    )
    if logo_vcol:
        color_antigravity_logo_mesh(logo_obj.data, center_z=0.230, scale=0.132)

    # --- ARMS: shoulder -> elbow -> wrist -> knuckles ---
    limb_mats = [white_mat, slate_mat, trim_mat]
    for side_name, sx in (("Left", -1.0), ("Right", 1.0)):
        shoulder = make_empty(f"{side_name}ArmPivot", (sx * 0.230, 0.0, 0.615), parent=body_pivot)
        ubm = bmesh.new()
        bm_add_sphere(ubm, (0.0, 0.0, 0.0), 0.055, u_segs=10, v_segs=8, mat_index=1)
        bm_add_beveled_box(ubm, (0.0, 0.0, -0.080), (0.094, 0.094, 0.100), bevel_width=0.020, segments=1, mat_index=0)
        finalize_mesh(f"Robot{side_name}UpperArm", ubm, limb_mats, parent=shoulder, outline_mat=ink_mat, outline_thickness=0.011)

        elbow = make_empty(f"{side_name}ElbowPivot", (0.0, 0.0, -0.155), parent=shoulder)
        fbm = bmesh.new()
        bm_add_sphere(fbm, (0.0, 0.0, 0.0), 0.045, u_segs=10, v_segs=8, mat_index=1)
        bm_add_beveled_box(fbm, (0.0, 0.0, -0.078), (0.098, 0.098, 0.098), bevel_width=0.020, segments=1, mat_index=0)
        bm_add_beveled_box(fbm, (0.0, 0.0, -0.128), (0.104, 0.104, 0.024), bevel_width=0.006, segments=1, mat_index=2)
        finalize_mesh(f"Robot{side_name}Forearm", fbm, limb_mats, parent=elbow, outline_mat=ink_mat, outline_thickness=0.011)

        wrist = make_empty(f"{side_name}HandPivot", (0.0, 0.0, -0.155), parent=elbow)
        hbm = bmesh.new()
        bm_add_sphere(hbm, (0.0, 0.0, 0.0), 0.034, u_segs=10, v_segs=8, mat_index=1)
        bm_add_beveled_box(hbm, (0.0, 0.0, -0.046), (0.098, 0.050, 0.064), bevel_width=0.016, segments=2, mat_index=1)
        thumb_tilt = Matrix.Rotation(math.radians(sx * 34.0), 3, "Y") @ Matrix.Rotation(math.radians(24.0), 3, "X")
        bm_add_beveled_box(hbm, (sx * -0.056, 0.012, -0.066), (0.027, 0.028, 0.052), bevel_width=0.009, segments=1, mat_index=1, rot=thumb_tilt)
        finalize_mesh(f"Robot{side_name}Hand", hbm, limb_mats, parent=wrist, outline_mat=ink_mat, outline_thickness=0.008)

        fingertip_bend = Matrix.Rotation(math.radians(42.0), 3, "X")
        for finger_name, finger_xs in (("Index", (-0.034,)), ("Fingers", (0.0, 0.034))):
            knuckle = make_empty(f"{side_name}{finger_name}Pivot", (0.0, 0.0, -0.074), parent=wrist)
            kbm = bmesh.new()
            for fx in finger_xs:
                bm_add_beveled_box(kbm, (sx * fx, 0.0, -0.014), (0.029, 0.032, 0.040), bevel_width=0.009, segments=1, mat_index=1)
                bm_add_beveled_box(kbm, (sx * fx, 0.009, -0.039), (0.027, 0.027, 0.034), bevel_width=0.009, segments=1, mat_index=1, rot=fingertip_bend)
            finalize_mesh(f"Robot{side_name}{finger_name}", kbm, limb_mats, parent=knuckle, outline_mat=ink_mat, outline_thickness=0.007)

    # --- LEGS: hip -> knee -> ankle, chunky boots ---
    boot_mats = [white_mat, slate_mat, accent_glow_mat]
    for side_name, sx in (("Left", -1.0), ("Right", 1.0)):
        hip = make_empty(f"{side_name}LegPivot", (sx * 0.108, 0.0, 0.355), parent=body_pivot)
        tbm = bmesh.new()
        bm_add_sphere(tbm, (0.0, 0.0, -0.015), 0.054, u_segs=10, v_segs=8, mat_index=1)
        bm_add_beveled_box(tbm, (0.0, 0.0, -0.115), (0.124, 0.132, 0.154), bevel_width=0.024, segments=1, mat_index=0)
        bm_add_beveled_box(tbm, (0.0, -0.002, -0.125), (0.128, 0.136, 0.026), bevel_width=0.006, segments=1, mat_index=1)
        finalize_mesh(f"Robot{side_name}Thigh", tbm, boot_mats, parent=hip, outline_mat=ink_mat, outline_thickness=0.012)

        knee = make_empty(f"{side_name}KneePivot", (0.0, 0.0, -0.190), parent=hip)
        sbm = bmesh.new()
        bm_add_sphere(sbm, (0.0, 0.0, 0.0), 0.052, u_segs=10, v_segs=8, mat_index=1)
        bm_add_beveled_box(sbm, (0.0, -0.004, -0.056), (0.136, 0.148, 0.070), bevel_width=0.022, segments=2, mat_index=0)
        finalize_mesh(f"Robot{side_name}Shin", sbm, boot_mats, parent=knee, outline_mat=ink_mat, outline_thickness=0.012)

        ankle = make_empty(f"{side_name}AnklePivot", (0.0, 0.0, -0.110), parent=knee)
        fbm = bmesh.new()
        bm_add_sphere(fbm, (0.0, 0.0, 0.0), 0.044, u_segs=10, v_segs=8, mat_index=1)
        bm_add_beveled_box(fbm, (0.0, -0.036, -0.002), (0.152, 0.224, 0.054), bevel_width=0.022, segments=2, mat_index=0)
        bm_add_beveled_box(fbm, (0.0, -0.036, -0.020), (0.156, 0.228, 0.022), bevel_width=0.005, segments=1, mat_index=2)
        bm_add_beveled_box(fbm, (0.0, -0.036, -0.040), (0.156, 0.230, 0.030), bevel_width=0.007, segments=1, mat_index=1)
        finalize_mesh(f"Robot{side_name}Foot", fbm, boot_mats, parent=ankle, outline_mat=ink_mat, outline_thickness=0.012)

    return [body_pivot]


AGENT_SPECS = [
    ("Codex", "agent-codex.glb", "#34EED4", "#24B5A4", build_openai_logo, "#FFFFFF", False),
    ("Claude", "agent-claude.glb", "#F28056", "#D6653C", build_claude_logo, "#EE825A", False),
    ("Gemini", "agent-gemini.glb", "#4AA8FF", "#3478D6", build_antigravity_logo, "#FFFFFF", True),
    ("Generic", "agent-generic.glb", "#34EED4", "#24B5A4", build_generic_logo, "#FFFFFF", False),
]


def export_agent(brand_name, filename, accent_hex, trim_hex, logo_fn, logo_hex, logo_vcol):
    clear_scene()
    build_stylized_robot(brand_name, accent_hex, trim_hex, logo_fn, logo_hex=logo_hex, logo_vcol=logo_vcol)
    bpy.ops.object.select_all(action="SELECT")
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


def render_robot_lineup(output_path):
    clear_scene()
    os.makedirs(os.path.dirname(output_path), exist_ok=True)

    xs = [-1.45, -0.48, 0.48, 1.45]
    for idx, (brand_name, _fn, accent_hex, trim_hex, logo_fn, logo_hex, logo_vcol) in enumerate(AGENT_SPECS):
        roots = build_stylized_robot(
            brand_name,
            accent_hex,
            trim_hex,
            logo_fn,
            logo_hex=logo_hex,
            logo_vcol=logo_vcol,
            root_offset=(xs[idx], 0.0, 0.0),
        )
        root = roots[0]
        turn = -16.0 if idx % 2 == 0 else 16.0
        root.rotation_euler = (0.0, 0.0, math.radians(turn))

    grass_mat = make_material("PreviewGrassMat", "#64DA43", roughness=0.82, metallic=0.0, coat_weight=0.0)
    gbm = bmesh.new()
    bm_add_beveled_box(gbm, (0.0, 0.0, -0.05), (18.0, 16.0, 0.10), bevel_width=0.0, segments=0, mat_index=0)
    finalize_mesh("PreviewGround", gbm, [grass_mat], smooth=False)

    world = bpy.data.worlds.new("SunnyToonWorld")
    bpy.context.scene.world = world
    world.use_nodes = True
    nt = world.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputWorld")
    mix = nt.nodes.new("ShaderNodeMixShader")
    lp = nt.nodes.new("ShaderNodeLightPath")
    bg_cam = nt.nodes.new("ShaderNodeBackground")
    bg_cam.inputs["Color"].default_value = hex_rgba("#5CB8FF")
    bg_cam.inputs["Strength"].default_value = 1.0
    bg_gi = nt.nodes.new("ShaderNodeBackground")
    bg_gi.inputs["Color"].default_value = hex_rgba("#F8FAFF")
    bg_gi.inputs["Strength"].default_value = 0.78
    nt.links.new(lp.outputs["Is Camera Ray"], mix.inputs["Fac"])
    nt.links.new(bg_gi.outputs["Background"], mix.inputs[1])
    nt.links.new(bg_cam.outputs["Background"], mix.inputs[2])
    nt.links.new(mix.outputs["Shader"], out.inputs["Surface"])

    sun_data = bpy.data.lights.new("SunKey", type="SUN")
    sun_data.energy = 2.6
    sun_data.color = hex_rgba("#FFFBF2")[:3]
    sun_data.angle = math.radians(1.5)
    sun_obj = bpy.data.objects.new("SunKey", sun_data)
    bpy.context.collection.objects.link(sun_obj)
    sun_obj.rotation_euler = (math.radians(48.0), math.radians(18.0), math.radians(-145.0))

    cam_data = bpy.data.cameras.new("LineupCam")
    cam_data.lens = 48.0
    cam_obj = bpy.data.objects.new("LineupCam", cam_data)
    bpy.context.collection.objects.link(cam_obj)
    cam_pos = Vector((0.0, -4.9, 1.32))
    cam_target = Vector((0.0, 0.0, 0.62))
    cam_obj.location = cam_pos
    cam_obj.rotation_euler = (cam_target - cam_pos).to_track_quat("-Z", "Y").to_euler()

    scene = bpy.context.scene
    scene.camera = cam_obj
    scene.render.engine = "BLENDER_EEVEE_NEXT"
    scene.render.resolution_x = 1280
    scene.render.resolution_y = 640
    scene.eevee.taa_render_samples = 48
    scene.view_settings.view_transform = "Standard"
    scene.render.filepath = output_path
    bpy.ops.render.render(write_still=True)


def main():
    for brand_name, filename, accent_hex, trim_hex, logo_fn, logo_hex, logo_vcol in AGENT_SPECS:
        out = export_agent(brand_name, filename, accent_hex, trim_hex, logo_fn, logo_hex, logo_vcol)
        print(f"EXPORTED {out} ({os.path.getsize(out)} bytes)")
    preview = os.path.join(PREVIEW_DIR, "robots_lineup_v2.png")
    render_robot_lineup(preview)
    print(f"RENDERED {preview}")


if __name__ == "__main__":
    main()
