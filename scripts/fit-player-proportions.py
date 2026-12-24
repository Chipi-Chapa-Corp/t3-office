"""Build the player's width and depth into player.glb, so the scene scales it evenly.

An uneven scale on the whole body bends and stretches every limb that turns inside it.
Rewrites player.glb once; the source model is the one from commit 73a7297.
"""

import json
import struct
from pathlib import Path

MODEL = Path(__file__).resolve().parent.parent / "packages/web/public/models/player.glb"
DRAWN_SCALE = (1.3, 1.12, 1.26)
FIT = tuple(axis / DRAWN_SCALE[1] for axis in DRAWN_SCALE)
FLOATS = 5126


def main():
    data = bytearray(MODEL.read_bytes())
    json_length = struct.unpack_from("<I", data, 12)[0]
    gltf = json.loads(data[20 : 20 + json_length])
    binary = data[28 + json_length :]

    def rewrite(accessor_index, change):
        accessor = gltf["accessors"][accessor_index]
        view = gltf["bufferViews"][accessor["bufferView"]]
        assert accessor["componentType"] == FLOATS and "byteStride" not in view
        size = {"VEC3": 3, "VEC4": 4}[accessor["type"]]
        start = view.get("byteOffset", 0) + accessor.get("byteOffset", 0)
        rows = []
        for i in range(accessor["count"]):
            at = start + i * size * 4
            row = change(struct.unpack_from(f"<{size}f", binary, at))
            struct.pack_into(f"<{size}f", binary, at, *row)
            rows.append(struct.unpack_from(f"<{size}f", binary, at))
        if "min" in accessor:
            accessor["min"] = [min(axis) for axis in zip(*rows)]
            accessor["max"] = [max(axis) for axis in zip(*rows)]

    def widen(vector):
        return tuple(value * fit for value, fit in zip(vector, FIT))

    def turn(normal, fit):
        turned = [value * axis for value, axis in zip(normal, fit)]
        length = sum(value * value for value in turned) ** 0.5
        return (*(value / length for value in turned), *normal[3:])

    done = set()
    for mesh in gltf["meshes"]:
        for primitive in mesh["primitives"]:
            attributes = primitive["attributes"]
            for name, change in (
                ("POSITION", widen),
                ("NORMAL", lambda normal: turn(normal, [1 / fit for fit in FIT])),
                ("TANGENT", lambda tangent: turn(tangent, FIT)),
            ):
                if name in attributes and attributes[name] not in done:
                    done.add(attributes[name])
                    rewrite(attributes[name], change)
    for node in gltf["nodes"]:
        assert "rotation" not in node and "scale" not in node and "matrix" not in node, node["name"]
        if "translation" in node:
            node["translation"] = list(widen(node["translation"]))

    text = json.dumps(gltf, separators=(",", ":"), ensure_ascii=False).encode()
    text += b" " * (-len(text) % 4)
    total = 12 + 8 + len(text) + 8 + len(binary)
    MODEL.write_bytes(
        struct.pack("<III", 0x46546C67, 2, total)
        + struct.pack("<II", len(text), 0x4E4F534A)
        + text
        + struct.pack("<II", len(binary), 0x004E4942)
        + binary
    )


main()
