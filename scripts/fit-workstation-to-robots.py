"""Reshape the exported desk and chair so a seated robot can reach the keyboard.

The desk keeps its shape: the keyboard shrinks to a robot-sized board in the middle of the front edge,
the mouse lands next to it. The chair gets a gas lift: everything above the base hangs on SeatPivot.
Reads and rewrites desk.glb and ergo-chair.glb; the source models are the ones from commit 560f182.
"""

import os
import bpy
from mathutils import Vector

MODELS_DIR = os.path.join(
    os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "packages", "web", "public", "models"
)

DESK_MAT_TOP = 0.853
KEYBOARD_BOX = ((-0.58, 0.32), (0.13, 0.45), (0.85, 0.94))
KEYBOARD_SCALE = 0.75
KEYBOARD_CENTER = (0.0, 0.455)
MOUSE_BOX = ((0.46, 0.65), (0.16, 0.44), (0.80, 0.95))
MOUSE_SCALE = 0.7
MOUSE_CENTER = (0.442, 0.482)

SEAT_BOTTOM = 0.30
PISTON_TOP = 0.42
PISTON_REACH = 0.32


def load(name):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=os.path.join(MODELS_DIR, f"{name}.glb"), merge_vertices=False)
    return next(o for o in bpy.context.scene.objects if o.type == "MESH")


def save(name):
    bpy.ops.object.select_all(action="SELECT")
    bpy.ops.export_scene.gltf(
        filepath=os.path.join(MODELS_DIR, f"{name}.glb"),
        export_format="GLB",
        use_selection=True,
        export_yup=True,
        export_apply=False,
        export_normals=True,
        export_materials="EXPORT",
    )


def loose_parts(mesh):
    """Vertex indices of every connected piece; the export splits vertices, so equal positions connect too."""
    parent = {}

    def find(key):
        parent.setdefault(key, key)
        while parent[key] != key:
            parent[key] = parent[parent[key]]
            key = parent[key]
        return key

    keys = [(round(v.co.x, 4), round(v.co.y, 4), round(v.co.z, 4)) for v in mesh.vertices]
    for polygon in mesh.polygons:
        first, *rest = (find((keys[i], polygon.material_index)) for i in polygon.vertices)
        for other in rest:
            parent[find(other)] = find(first)
    parts = {}
    for polygon in mesh.polygons:
        parts.setdefault(find((keys[polygon.vertices[0]], polygon.material_index)), set()).update(polygon.vertices)
    return [sorted(part) for part in parts.values()]


def bounds(mesh, part):
    points = [mesh.vertices[i].co for i in part]
    low = Vector(min(p[axis] for p in points) for axis in range(3))
    high = Vector(max(p[axis] for p in points) for axis in range(3))
    return low, high


def is_inside(low, high, box):
    (x0, x1), (front0, front1), (z0, z1) = box
    return x0 <= low.x and high.x <= x1 and front0 <= -high.y and -low.y <= front1 and z0 <= low.z and high.z <= z1


def move_group(mesh, parts, box, scale, center, expected_parts):
    group = [part for part in parts if is_inside(*bounds(mesh, part), box)]
    assert len(group) == expected_parts, f"expected {expected_parts} parts in {box}, found {len(group)}"
    low, high = bounds(mesh, [i for part in group for i in part])
    middle = (low + high) / 2
    for part in group:
        for i in part:
            co = mesh.vertices[i].co
            co.x = center[0] + (co.x - middle.x) * scale
            co.y = -center[1] + (co.y - middle.y) * scale
            co.z = DESK_MAT_TOP + (co.z - DESK_MAT_TOP) * scale


def fit_desk():
    desk = load("desk")
    parts = loose_parts(desk.data)
    move_group(desk.data, parts, KEYBOARD_BOX, KEYBOARD_SCALE, KEYBOARD_CENTER, 70)
    move_group(desk.data, parts, MOUSE_BOX, MOUSE_SCALE, MOUSE_CENTER, 2)
    save("desk")


def fit_chair():
    chair = load("ergo-chair")
    lifted = set()
    for part in loose_parts(chair.data):
        low, high = bounds(chair.data, part)
        is_piston = low.z < SEAT_BOTTOM < high.z < PISTON_TOP
        if is_piston:
            for i in part:
                if chair.data.vertices[i].co.z < SEAT_BOTTOM:
                    chair.data.vertices[i].co.z -= PISTON_REACH
        if is_piston or low.z > SEAT_BOTTOM:
            lifted.update(part)
    assert lifted, "the chair has no seat above its base"

    bpy.context.view_layer.objects.active = chair
    chair.select_set(True)
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="DESELECT")
    bpy.ops.object.mode_set(mode="OBJECT")
    for vertex in chair.data.vertices:
        vertex.select = vertex.index in lifted
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.separate(type="SELECTED")
    bpy.ops.object.mode_set(mode="OBJECT")

    seat = next(o for o in bpy.context.scene.objects if o.type == "MESH" and o is not chair)
    seat.name = "ErgoChairSeat"
    pivot = bpy.data.objects.new("SeatPivot", None)
    bpy.context.collection.objects.link(pivot)
    seat.parent = pivot
    save("ergo-chair")


if __name__ == "__main__":
    fit_desk()
    fit_chair()
