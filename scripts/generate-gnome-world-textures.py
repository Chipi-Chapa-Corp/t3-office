"""Bake periodic material maps and a contact sheet with NumPy, SciPy and Pillow."""

from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw
from scipy.ndimage import gaussian_filter, map_coordinates
from scipy.spatial import cKDTree


OUT = Path(__file__).resolve().parents[1] / "packages/web/public/textures"
PREVIEW = Path("/tmp/gnome-roads-preview/textures-sheet.png")
N = 1024
Y, X = np.indices((N, N), dtype=np.float32)
rng = np.random.default_rng(8149)


def noise(period, stretch=1):
    rows, cols = round(N / period), max(1, round(N / (period * stretch)))
    grid = rng.standard_normal((rows, cols), dtype=np.float32)
    if rows == cols == N:
        return grid
    return map_coordinates(grid, (Y * (rows / N), X * (cols / N)), mode="grid-wrap", order=1)


def smooth(t):
    t = np.clip(t, 0, 1)
    return t * t * (3 - 2 * t)


def mix(a, b, weight):
    return a + (b - a) * weight[..., None]


def stone(name, count, jitter, palette):
    road = name == "asphalt"
    hall = name == "hallway_terrazzo"
    row, col = np.indices((count, count))
    sites = np.stack((col + row % 2 * 0.5, row), axis=-1).reshape(-1, 2)
    sites += rng.uniform(-jitter, jitter, sites.shape)
    tree = cKDTree(sites % count, boxsize=count)
    warp = 0.78 if hall else 1
    points = np.stack([axis + warp * (noise(48) * 3 + noise(9) + noise(3) * 0.46)
                       for axis in (X, Y)], axis=-1)
    distance, index = tree.query(points * (count / N), k=2)
    edge = (distance[..., 1] - distance[..., 0]).astype("f") * (N / count / 2)
    radius = 4 if road else 2
    edge = gaussian_filter(edge, radius, mode="wrap") - radius * 0.8
    chip = noise(5) * 0.6 + noise(2) * 0.35
    edge += chip * warp
    bevel = smooth((edge - 0.7) / (9 if road else 6))
    face = smooth((edge - 0.25) / (4 if road else 2.8))
    rock = np.array(palette, dtype="f")[rng.integers(len(palette), size=count**2)[index[..., 0]]]
    dust = noise(1)
    strata = noise(32, 2) * 7 + noise(10, 3) * 5 + noise(3) * 5 + dust * 3
    lichen = smooth((noise(13) + noise(4) * 0.75 + dust * 0.45 - 1.9) * 2)
    rock += (strata + bevel * 12 - 12)[..., None]
    rock = mix(rock, (235, 169, 78) if hall else (187, 182, 119), lichen * 0.8)
    earth = np.array([69, 50, 37]) + (chip * 9 + dust * 6)[..., None]
    spread = 3 if hall else 5 if road else 8
    moss = smooth(0.54 + noise(30) + noise(6) * 0.55 + dust * 0.18 - edge / spread)
    turf = np.array([85, 100, 43]) + (noise(4) * 14 + dust * 9)[..., None]
    color = mix(mix(earth, rock, face), turf, moss)
    if hall:
        worn = smooth(edge / 36)
        slab = rock + worn[..., None] * [10, 7, 4]
        mortar = np.array([93, 82, 66]) + (chip * 5 + dust * 3)[..., None]
        color = mix(mix(mortar, slab, smooth(edge / 5)), turf, moss * 0.25)
    polish = bevel * (0.75 + 0.12 * noise(55))
    height = bevel * (5 if road else 3.4) + smooth(edge / 22) * 1.3
    height += strata * 0.033 + chip * 0.23 + moss * (2 + dust * 0.24)
    rough = 234 - polish * (78 if hall else 65) + moss * 18 + strata * 0.65
    return color, height, rough


def forest():
    grain = noise(1)
    tuft = noise(7) + noise(3) * 0.7 + grain * 0.55
    depth = noise(62) * 0.6 + noise(18) * 0.45 + tuft * 0.32
    color = mix(np.array([47, 66, 32]), [143, 157, 57], smooth(0.48 + depth * 0.41))
    color = mix(color, [88, 59, 34], smooth(-depth - 0.58))
    color += (tuft * 9)[..., None]
    height = depth * 1.45 + tuft * 0.48
    dy, dx = np.indices((49, 49)) - 24
    for i in range(650):
        x, y = rng.integers(N, size=2)
        theta = rng.uniform(0, 2 * np.pi)
        for j in range(3 if i < 225 else 1):
            angle = theta + j * 2 * np.pi / 3
            u = dx * np.cos(angle) + dy * np.sin(angle)
            v = dy * np.cos(angle) - dx * np.sin(angle)
            if i < 225:
                size = rng.uniform(6, 11)
                r = np.hypot((u - size) / size, v / (size * 0.76))
                r += smooth(1 - abs(v) / 3) * smooth(u / size - 1) * 0.24
                ridge = np.exp(-v**2) + 0.35 * np.cos((u - abs(v)) * 1.7)
                shade = [91, 135, 47] + (ridge * 18 + u * 1.2 - r * 19)[..., None]
            elif i < 630:
                r = np.hypot(u / 20, (v + u**2 * 0.006) / 1.25)
                shade = [166, 108, 48]
            else:
                r = np.hypot(u / 14, v / 9)
                shade = mix(np.array([146, 78, 35]), [81, 51, 30], smooth(u - 4))
                shade += (18 * np.sin(v * 2) * smooth(u - 4) - r * 20)[..., None]
            pos = ((y + dy) % N, (x + dx) % N)
            alpha = smooth((1 - r) * 5)
            color[pos] = mix(color[pos], shade, alpha)
            height[pos] += alpha * (2 - r)
    return color, height, 228 - depth * 6


def timber():
    width = N // 16
    x, y = X / width, Y / width
    horizontal = (np.floor(x) + np.floor(y)) % 8 < 4
    row = np.where(horizontal, np.floor(y), np.floor(x))
    along = np.where(horizontal, x, y - 4) + row
    u, v = along % 8, np.where(horizontal, y, x) % 1
    board = (row + 16 * (np.floor(along / 8) % 2) + 32 * horizontal).astype(int)
    tone, knot_x, knot_y, knots = rng.random((4, 64))[:, board]
    du, dv = u - 0.5 - knot_x * 3, v - 0.18 - knot_y * 0.64
    radius = np.hypot(du * 0.5, dv)
    knot = np.exp(-radius**2 * 24) * (knots > 0.58)
    fibers = noise(2, 14)
    fibers = np.where(horizontal, fibers, fibers.T)
    phase = v * 66 + tone * 40 + noise(36) + 2 * np.sin(u * 1.7 + tone * 8) + dv * knot * 64
    grain = np.sin(phase) * 5 + np.sin(phase * 2.3) * 3 + fibers * 8 + noise(1) * 2
    grain += knot * (16 * np.sin(radius * 105) - 42)
    edge = np.minimum(np.minimum(u, 4 - u), np.minimum(v, 1 - v)) * width
    bevel = smooth((edge - 0.35) / 2.7)
    wood = mix(np.array([112, 59, 33]), [187, 119, 62], tone)
    wood += (grain + 4 * noise(20))[..., None]
    color = mix(np.array([55, 30, 18]), wood, 0.25 + 0.75 * bevel)
    return color, bevel * 1.75 + grain * 0.022, 220 - bevel * 69 - grain * 0.8


def pixels(values):
    return Image.fromarray(np.clip(values, 0, 255).astype("uint8"))


def bake(name, maps, row):
    color, height, rough = maps
    height = gaussian_filter(height, 0.85, mode="wrap")
    dx, dy = [(np.roll(height, 1, axis) - np.roll(height, -1, axis)) / 2 for axis in (1, 0)]
    normal = np.stack([dx, -dy, np.ones_like(dx)], axis=-1)
    normal /= np.linalg.norm(normal, axis=-1, keepdims=True)
    packed = {}
    for column, (kind, data) in enumerate((
        ("color", color), ("normal", normal * 127 + 128), ("rough", rough)
    )):
        image = pixels(data)
        if kind == "rough" and name in ("stone_paver", "park_grass"):
            image = Image.new("L", (N, N), 224 if name == "stone_paver" else 230)
        else:
            if kind == "rough":
                image = pixels(np.round(rough / 5) * 5)
            else:
                image = image.quantize(256, dither=Image.Dither.NONE)
            image.save(OUT / f"{name}_{kind}.png", compress_level=9)
        packed[kind] = np.asarray(image.convert("RGB"), dtype="f")
        preview = image.convert("RGB").resize((320, 320), Image.Resampling.LANCZOS)
        sheet.paste(preview, (column * 324, row * 348 + 24))
        draw.text((column * 324 + 4, row * 348 + 4), f"{name}   /   {kind}", fill="wheat")
    normal = (packed["normal"] - 128) / 127
    light = np.maximum(0, normal @ [-0.62, 0.52, 0.58])
    gloss = np.clip(normal @ [-0.35, 0.29, 0.89], 0, 1) ** 28
    lit = packed["color"] * np.sqrt(0.29 + light * 1.33)[..., None] * [1.08, 1, 0.88]
    lit += gloss[..., None] * (255 - packed["rough"]) * 0.35
    tiled = np.roll(lit, (N // 2, N // 2), axis=(0, 1))
    sheet.paste(pixels(tiled).resize((320, 320), Image.Resampling.LANCZOS), (972, row * 348 + 24))
    draw.text((976, row * 348 + 4), "lit   /   seams centered", fill="wheat")


if __name__ == "__main__":
    sheet = Image.new("RGB", (1296, 1740), "#221d18")
    draw = ImageDraw.Draw(sheet)
    bake("asphalt", stone("asphalt", 15, 0.32, [
        [126, 103, 85], [134, 116, 95], [107, 96, 90], [118, 99, 80], [101, 90, 83]]), 0)
    bake("stone_paver", stone("stone_paver", 7, 0.39, [
        [171, 148, 111], [151, 139, 119], [161, 143, 115], [142, 131, 116]]), 1)
    bake("park_grass", forest(), 2)
    bake("hallway_terrazzo", stone("hallway_terrazzo", 6, 0.34, [
        [126, 111, 95], [114, 105, 91], [139, 120, 97], [105, 99, 94]]), 3)
    bake("oak_herringbone", timber(), 4)
    PREVIEW.parent.mkdir(parents=True, exist_ok=True)
    sheet.save(PREVIEW)
