import io
import json
import pathlib
import struct

import numpy as np
from PIL import Image

MODELS = pathlib.Path(__file__).resolve().parent.parent / "packages/web/public/models"
JSON_CHUNK, BINARY_CHUNK = 0x4E4F534A, 0x004E4942
UNUSED_WITHOUT_TEXTURES = ("TEXCOORD_0", "TEXCOORD_1", "TANGENT")


def read_glb(path):
    data = path.read_bytes()
    json_length = struct.unpack_from("<I", data, 12)[0]
    return json.loads(data[20 : 20 + json_length]), data[28 + json_length :]


def write_glb(path, document, binary):
    text = json.dumps(document, separators=(",", ":")).encode()
    text += b" " * (-len(text) % 4)
    binary += b"\0" * (-len(binary) % 4)
    chunks = struct.pack("<II", len(text), JSON_CHUNK) + text + struct.pack("<II", len(binary), BINARY_CHUNK) + binary
    path.write_bytes(struct.pack("<4sII", b"glTF", 2, 12 + len(chunks)) + chunks)


def view_bytes(document, binary, index):
    view = document["bufferViews"][index]
    start = view.get("byteOffset", 0)
    return binary[start : start + view["byteLength"]]


def average(document, binary, reference, is_color):
    image = document["images"][document["textures"][reference["index"]]["source"]]
    pixels = np.asarray(Image.open(io.BytesIO(view_bytes(document, binary, image["bufferView"]))).convert("RGB")) / 255
    if is_color:
        pixels = np.where(pixels <= 0.04045, pixels / 12.92, ((pixels + 0.055) / 1.055) ** 2.4)
    return pixels.reshape(-1, 3).mean(axis=0)


def flatten(document, binary):
    for material in document["materials"]:
        material.pop("normalTexture", None)
        surface = material["pbrMetallicRoughness"]
        color = surface.pop("baseColorTexture", None)
        if color:
            red, green, blue, alpha = surface.get("baseColorFactor", [1, 1, 1, 1])
            surface["baseColorFactor"] = [*(np.array([red, green, blue]) * average(document, binary, color, True)).tolist(), alpha]
        finish = surface.pop("metallicRoughnessTexture", None)
        if finish:
            _, roughness, metallic = average(document, binary, finish, False).tolist()
            surface["roughnessFactor"] = surface.get("roughnessFactor", 1) * roughness
            surface["metallicFactor"] = surface.get("metallicFactor", 1) * metallic
    for mesh in document["meshes"]:
        for primitive in mesh["primitives"]:
            for name in UNUSED_WITHOUT_TEXTURES:
                primitive["attributes"].pop(name, None)
    for key in ("images", "textures", "samplers"):
        document.pop(key, None)


def pack(document, binary):
    used = {}
    for mesh in document["meshes"]:
        for primitive in mesh["primitives"]:
            for index in [*primitive["attributes"].values(), primitive.get("indices")]:
                if index is not None:
                    used.setdefault(index, len(used))
    for mesh in document["meshes"]:
        for primitive in mesh["primitives"]:
            primitive["attributes"] = {name: used[index] for name, index in primitive["attributes"].items()}
            if "indices" in primitive:
                primitive["indices"] = used[primitive["indices"]]
    accessors = [document["accessors"][index] for index in used]
    views, packed = {}, b""
    for accessor in accessors:
        index = accessor["bufferView"]
        if index not in views:
            view = {**document["bufferViews"][index], "byteOffset": len(packed)}
            views[index] = (len(views), view)
            packed += view_bytes(document, binary, index)
            packed += b"\0" * (-len(packed) % 4)
        accessor["bufferView"] = views[index][0]
    document["accessors"] = accessors
    document["bufferViews"] = [view for _, view in views.values()]
    document["buffers"] = [{"byteLength": len(packed)}]
    return packed


for path in sorted(MODELS.rglob("*.glb")):
    document, binary = read_glb(path)
    if "images" not in document:
        continue
    before = path.stat().st_size
    flatten(document, binary)
    write_glb(path, document, pack(document, binary))
    print(f"{path.relative_to(MODELS)}: {before // 1024} -> {path.stat().st_size // 1024} KB")
