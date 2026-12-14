import math
import os
import struct
import zlib
import numpy as np

OUT_DIR = os.path.join(
    os.path.dirname(os.path.dirname(os.path.abspath(__file__))),
    "packages",
    "web",
    "public",
    "textures",
)
os.makedirs(OUT_DIR, exist_ok=True)


def png_chunk(chunk_type: bytes, data: bytes) -> bytes:
    crc = zlib.crc32(chunk_type + data) & 0xFFFFFFFF
    return struct.pack("!I", len(data)) + chunk_type + data + struct.pack("!I", crc)


def save_png(filepath: str, arr: np.ndarray) -> None:
    if arr.ndim == 2:
        h, w = arr.shape
        color_type = 0
        raw = np.ascontiguousarray(arr, dtype=np.uint8)
        rows = b"".join(b"\x00" + raw[y].tobytes() for y in range(h))
    else:
        h, w, _ = arr.shape
        color_type = 2
        raw = np.ascontiguousarray(arr, dtype=np.uint8)
        rows = b"".join(b"\x00" + raw[y].tobytes() for y in range(h))
    ihdr = struct.pack("!IIBBBBB", w, h, 8, color_type, 0, 0, 0)
    idat = zlib.compress(rows, level=6)
    with open(filepath, "wb") as f:
        f.write(b"\x89PNG\r\n\x1a\n")
        f.write(png_chunk(b"IHDR", ihdr))
        f.write(png_chunk(b"IDAT", idat))
        f.write(png_chunk(b"IEND", b""))


def fade(t: np.ndarray) -> np.ndarray:
    return t * t * t * (t * (t * 6.0 - 15.0) + 10.0)


def tileable_noise(
    size: int,
    freq_x: int,
    freq_y: int,
    seed: int,
    offset_x: float = 0.0,
    offset_y: float = 0.0,
) -> np.ndarray:
    rng = np.random.default_rng(seed)
    grid = rng.random((freq_y, freq_x), dtype=np.float32)
    xs = (np.arange(size, dtype=np.float32) / float(size) + offset_x) * float(freq_x)
    ys = (np.arange(size, dtype=np.float32) / float(size) + offset_y) * float(freq_y)
    ix0 = np.floor(xs).astype(np.int32) % freq_x
    iy0 = np.floor(ys).astype(np.int32) % freq_y
    ix1 = (ix0 + 1) % freq_x
    iy1 = (iy0 + 1) % freq_y
    fx = fade(xs - np.floor(xs))[None, :]
    fy = fade(ys - np.floor(ys))[:, None]
    v00 = grid[iy0[:, None], ix0[None, :]]
    v10 = grid[iy0[:, None], ix1[None, :]]
    v01 = grid[iy1[:, None], ix0[None, :]]
    v11 = grid[iy1[:, None], ix1[None, :]]
    top = v00 * (1.0 - fx) + v10 * fx
    bot = v01 * (1.0 - fx) + v11 * fx
    return (top * (1.0 - fy) + bot * fy).astype(np.float32)


def tileable_fbm(
    size: int,
    base_fx: int,
    base_fy: int,
    octaves: int,
    persistence: float,
    seed: int,
) -> np.ndarray:
    acc = np.zeros((size, size), dtype=np.float32)
    amp = 1.0
    total = 0.0
    for i in range(octaves):
        fx = min(size, base_fx * (1 << i))
        fy = min(size, base_fy * (1 << i))
        acc += tileable_noise(size, fx, fy, seed + i * 131) * amp
        total += amp
        amp *= persistence
    return acc / float(total)


def sample_bilinear_wrap(field: np.ndarray, ux: np.ndarray, uy: np.ndarray) -> np.ndarray:
    h, w = field.shape
    x = np.mod(ux, float(w))
    y = np.mod(uy, float(h))
    x0 = np.floor(x).astype(np.int32) % w
    y0 = np.floor(y).astype(np.int32) % h
    x1 = (x0 + 1) % w
    y1 = (y0 + 1) % h
    fx = x - np.floor(x)
    fy = y - np.floor(y)
    top = field[y0, x0] * (1.0 - fx) + field[y0, x1] * fx
    bot = field[y1, x0] * (1.0 - fx) + field[y1, x1] * fx
    return (top * (1.0 - fy) + bot * fy).astype(np.float32)


def tileable_blur(arr: np.ndarray, passes: int = 1) -> np.ndarray:
    out = arr.astype(np.float32, copy=True)
    for _ in range(passes):
        out = 0.25 * np.roll(out, -1, axis=1) + 0.50 * out + 0.25 * np.roll(out, 1, axis=1)
        out = 0.25 * np.roll(out, -1, axis=0) + 0.50 * out + 0.25 * np.roll(out, 1, axis=0)
    return out


def height_to_normal(height_01: np.ndarray, strength: float) -> np.ndarray:
    h = height_01.astype(np.float32)
    tl = np.roll(np.roll(h, 1, axis=0), 1, axis=1)
    tc = np.roll(h, 1, axis=0)
    tr = np.roll(np.roll(h, 1, axis=0), -1, axis=1)
    ml = np.roll(h, 1, axis=1)
    mr = np.roll(h, -1, axis=1)
    bl = np.roll(np.roll(h, -1, axis=0), 1, axis=1)
    bc = np.roll(h, -1, axis=0)
    br = np.roll(np.roll(h, -1, axis=0), -1, axis=1)
    dx = (tr + 2.0 * mr + br) - (tl + 2.0 * ml + bl)
    dy = (bl + 2.0 * bc + br) - (tl + 2.0 * tc + tr)
    nx = -dx * strength
    ny = -dy * strength
    nz = np.ones_like(h)
    inv = 1.0 / np.sqrt(nx * nx + ny * ny + nz * nz)
    rgb = np.stack(
        [
            np.clip((nx * inv * 0.5 + 0.5) * 255.0, 0.0, 255.0),
            np.clip((ny * inv * 0.5 + 0.5) * 255.0, 0.0, 255.0),
            np.clip((nz * inv * 0.5 + 0.5) * 255.0, 0.0, 255.0),
        ],
        axis=-1,
    )
    return rgb.astype(np.uint8)


def generate_oak_wide_plank() -> None:
    size = 1024
    num_planks = 8
    plank_h = size // num_planks
    joint_offsets = [164, 628, 392, 864, 248, 736, 504, 84]
    plank_palette = [
        (190.0, 162.0, 128.0),
        (197.0, 169.0, 134.0),
        (185.0, 157.0, 123.0),
        (194.0, 166.0, 131.0),
        (188.0, 160.0, 126.0),
        (199.0, 172.0, 138.0),
        (186.0, 158.0, 124.0),
        (193.0, 165.0, 130.0),
    ]

    base_grain = tileable_fbm(size, 4, 32, 4, 0.52, seed=101)
    fine_pore = tileable_fbm(size, 16, 256, 3, 0.55, seed=202)
    warp_y = tileable_fbm(size, 4, 16, 3, 0.50, seed=303) - 0.5
    cathedral_n = tileable_fbm(size, 2, 8, 3, 0.50, seed=404)

    yy, xx = np.mgrid[0:size, 0:size].astype(np.float32)
    plank_row = (yy // plank_h).astype(np.int32)
    local_y = yy - plank_row * plank_h

    color = np.zeros((size, size, 3), dtype=np.float32)
    height = np.full((size, size), 0.78, dtype=np.float32)
    rough = np.full((size, size), 0.74, dtype=np.float32)

    for row in range(num_planks):
        y0 = row * plank_h
        y1 = y0 + plank_h
        jx = joint_offsets[row]
        x_slice = xx[y0:y1, :]
        y_slice = local_y[y0:y1, :]
        seg_id = ((x_slice - jx) % size >= (size // 2)).astype(np.int32)

        for seg in (0, 1):
            mask = seg_id == seg
            tone_idx = (row * 3 + seg * 5) % len(plank_palette)
            br, bg, bb = plank_palette[tone_idx]
            ox = float((row * 211 + seg * 439) % size)
            oy = float((row * 137 + seg * 293) % size)

            wy = sample_bilinear_wrap(warp_y, x_slice + ox, y_slice + oy)
            gr = sample_bilinear_wrap(base_grain, x_slice + ox * 0.5, y_slice + oy + wy * 22.0)
            pr = sample_bilinear_wrap(fine_pore, x_slice + ox, y_slice + oy + wy * 6.0)
            ct = sample_bilinear_wrap(cathedral_n, x_slice * 0.5 + ox, y_slice * 1.4 + oy)

            ring_wave = np.sin((y_slice * 0.14 + wy * 4.5 + ct * 3.8 + seg * 1.7) * math.tau)
            ring_soft = 0.5 + 0.5 * ring_wave

            val_shift = (gr - 0.5) * 14.0 + (ring_soft - 0.5) * 7.5 + (pr - 0.5) * 7.0
            r_ch = br + val_shift
            g_ch = bg + val_shift * 0.88
            b_ch = bb + val_shift * 0.72

            color[y0:y1, :, 0] = np.where(mask, r_ch, color[y0:y1, :, 0])
            color[y0:y1, :, 1] = np.where(mask, g_ch, color[y0:y1, :, 1])
            color[y0:y1, :, 2] = np.where(mask, b_ch, color[y0:y1, :, 2])

            h_local = 0.78 + (gr - 0.5) * 0.06 + (pr - 0.5) * 0.08 + (ring_soft - 0.5) * 0.03
            height[y0:y1, :] = np.where(mask, h_local, height[y0:y1, :])

            r_local = 0.74 + (0.5 - ring_soft) * 0.05 + (0.5 - pr) * 0.07 + (seg - 0.5) * 0.02
            rough[y0:y1, :] = np.where(mask, r_local, rough[y0:y1, :])

        dist_h = np.minimum(y_slice, plank_h - 1.0 - y_slice)
        dist_j0 = np.abs(((x_slice - jx + size * 0.5) % size) - size * 0.5)
        dist_j1 = np.abs(((x_slice - (jx + size // 2) + size * 0.5) % size) - size * 0.5)
        dist_v = np.minimum(dist_j0, dist_j1)

        bevel_h = np.clip(dist_h / 3.8, 0.0, 1.0)
        bevel_v = np.clip(dist_v / 2.6, 0.0, 1.0)
        bevel = np.minimum(bevel_h, bevel_v)
        bevel_smooth = bevel * bevel * (3.0 - 2.0 * bevel)

        shade = 0.74 + 0.26 * bevel_smooth
        color[y0:y1, :, :] *= shade[:, :, None]
        height[y0:y1, :] = height[y0:y1, :] * (0.35 + 0.65 * bevel_smooth)
        rough[y0:y1, :] = rough[y0:y1, :] * bevel_smooth + 0.88 * (1.0 - bevel_smooth)

    color_u8 = np.clip(color, 0.0, 255.0).astype(np.uint8)
    rough_u8 = np.clip(rough * 255.0, 170.0, 226.0).astype(np.uint8)
    normal_u8 = height_to_normal(tileable_blur(height, passes=1), strength=1.7)

    save_png(os.path.join(OUT_DIR, "oak_herringbone_color.png"), color_u8)
    save_png(os.path.join(OUT_DIR, "oak_herringbone_normal.png"), normal_u8)
    save_png(os.path.join(OUT_DIR, "oak_herringbone_rough.png"), rough_u8)


def generate_charcoal_basalt() -> None:
    size = 1024
    tiles = 2
    tile_sz = size // tiles

    cloud_lo = tileable_fbm(size, 4, 4, 4, 0.55, seed=501)
    cloud_hi = tileable_fbm(size, 24, 24, 4, 0.52, seed=502)
    warp_x = (tileable_fbm(size, 4, 4, 3, 0.5, seed=503) - 0.5) * 90.0
    warp_y = (tileable_fbm(size, 4, 4, 3, 0.5, seed=504) - 0.5) * 90.0
    vein_src = tileable_fbm(size, 6, 6, 4, 0.55, seed=505)
    fleck_n = tileable_noise(size, 256, 256, seed=506)

    yy, xx = np.mgrid[0:size, 0:size].astype(np.float32)
    vein_w = sample_bilinear_wrap(vein_src, xx + warp_x, yy + warp_y)
    vein = np.exp(-((np.abs(vein_w - 0.5) * 14.0) ** 2))

    slab_x = (xx // tile_sz).astype(np.int32)
    slab_y = (yy // tile_sz).astype(np.int32)
    slab_tones = np.array(
        [
            [38.0, 42.0, 50.0],
            [42.0, 46.0, 55.0],
            [40.0, 44.0, 53.0],
            [37.0, 41.0, 49.0],
        ],
        dtype=np.float32,
    )
    slab_idx = (slab_y * 2 + slab_x) % 4

    base_rgb = slab_tones[slab_idx]
    tone_mod = (cloud_lo - 0.5) * 8.5 + (cloud_hi - 0.5) * 4.5
    vein_mod = vein * 5.2
    dark_fleck = np.where(fleck_n > 0.92, -3.5, np.where(fleck_n < 0.06, 3.0, 0.0))

    color = np.zeros((size, size, 3), dtype=np.float32)
    color[:, :, 0] = base_rgb[:, :, 0] + tone_mod + vein_mod * 0.95 + dark_fleck
    color[:, :, 1] = base_rgb[:, :, 1] + tone_mod * 1.02 + vein_mod * 0.92 + dark_fleck
    color[:, :, 2] = base_rgb[:, :, 2] + tone_mod * 1.08 + vein_mod * 0.85 + dark_fleck

    lx = xx % tile_sz
    ly = yy % tile_sz
    dx = np.minimum(lx, tile_sz - 1.0 - lx)
    dy = np.minimum(ly, tile_sz - 1.0 - ly)
    edge = np.minimum(dx, dy)

    grout = np.clip((edge - 1.2) / 3.2, 0.0, 1.0)
    grout_s = grout * grout * (3.0 - 2.0 * grout)

    grout_col = np.array([24.0, 27.0, 33.0], dtype=np.float32)
    color = color * grout_s[:, :, None] + grout_col[None, None, :] * (1.0 - grout_s[:, :, None])

    height = 0.82 + (cloud_lo - 0.5) * 0.06 + (cloud_hi - 0.5) * 0.05 - vein * 0.03
    height = height * (0.28 + 0.72 * grout_s)

    rough = 0.68 + (0.5 - cloud_lo) * 0.09 + (cloud_hi - 0.5) * 0.06 - vein * 0.05
    rough = rough * grout_s + 0.90 * (1.0 - grout_s)

    color_u8 = np.clip(color, 0.0, 255.0).astype(np.uint8)
    rough_u8 = np.clip(rough * 255.0, 152.0, 232.0).astype(np.uint8)
    normal_u8 = height_to_normal(tileable_blur(height, passes=1), strength=2.3)

    save_png(os.path.join(OUT_DIR, "hallway_terrazzo_color.png"), color_u8)
    save_png(os.path.join(OUT_DIR, "hallway_terrazzo_normal.png"), normal_u8)
    save_png(os.path.join(OUT_DIR, "hallway_terrazzo_rough.png"), rough_u8)


def generate_botanical_meadow() -> None:
    size = 1024
    macro_a = tileable_fbm(size, 4, 4, 4, 0.55, seed=701)
    macro_b = tileable_fbm(size, 8, 8, 4, 0.55, seed=702)
    micro = tileable_fbm(size, 64, 64, 4, 0.58, seed=703)
    clover_field = tileable_fbm(size, 12, 12, 3, 0.52, seed=704)

    c_deep = np.array([49.0, 70.0, 51.0], dtype=np.float32)
    c_mid = np.array([56.0, 80.0, 56.0], dtype=np.float32)
    c_lush = np.array([65.0, 91.0, 62.0], dtype=np.float32)
    c_warm = np.array([75.0, 94.0, 63.0], dtype=np.float32)

    w1 = np.clip((macro_a - 0.28) / 0.44, 0.0, 1.0)[:, :, None]
    w2 = np.clip((macro_b - 0.30) / 0.44, 0.0, 1.0)[:, :, None]
    w_warm = np.clip((clover_field - 0.54) / 0.28, 0.0, 1.0)[:, :, None] * 0.45

    color = c_deep * (1.0 - w1) + c_mid * w1
    color = color * (1.0 - w2 * 0.55) + c_lush * (w2 * 0.55)
    color = color * (1.0 - w_warm) + c_warm * w_warm
    color += (micro[:, :, None] - 0.5) * np.array([11.0, 14.0, 9.0], dtype=np.float32)

    height = 0.36 + (macro_a - 0.5) * 0.08 + (micro - 0.5) * 0.16

    rng = np.random.default_rng(777)
    n_blades = 34000
    bx = rng.uniform(0.0, float(size), n_blades)
    by = rng.uniform(0.0, float(size), n_blades)
    b_len = rng.uniform(5.5, 16.5, n_blades)
    b_ang = rng.uniform(0.0, math.tau, n_blades)
    b_curve = rng.uniform(-0.45, 0.45, n_blades)
    b_tone = rng.integers(0, 4, n_blades)

    blade_bases = np.array(
        [
            [40.0, 59.0, 42.0],
            [47.0, 68.0, 47.0],
            [52.0, 75.0, 52.0],
            [58.0, 78.0, 51.0],
        ],
        dtype=np.float32,
    )
    blade_tips = np.array(
        [
            [62.0, 88.0, 60.0],
            [72.0, 99.0, 67.0],
            [82.0, 106.0, 70.0],
            [68.0, 93.0, 63.0],
        ],
        dtype=np.float32,
    )

    steps = 8
    cos_a = np.cos(b_ang)
    sin_a = np.sin(b_ang)
    perp_x = -sin_a
    perp_y = cos_a

    b_base_rgb = blade_bases[b_tone]
    b_tip_rgb = blade_tips[b_tone]

    for s in range(steps):
        t = s / float(steps - 1)
        bend = (t * t) * b_curve * b_len * 0.25
        px = np.floor(bx + cos_a * (b_len * t) + perp_x * bend).astype(np.int32) % size
        py = np.floor(by + sin_a * (b_len * t) + perp_y * bend).astype(np.int32) % size
        rgb = b_base_rgb * (1.0 - t) + b_tip_rgb * t
        blend = 0.52 + 0.34 * t
        color[py, px] = color[py, px] * (1.0 - blend) + rgb * blend
        h_tip = 0.48 + 0.42 * t
        height[py, px] = np.maximum(height[py, px], h_tip)
        if s < 5:
            px2 = (px + np.where(perp_x >= 0.0, 1, -1)) % size
            py2 = (py + np.where(perp_y >= 0.0, 1, -1)) % size
            b2 = blend * 0.42
            color[py2, px2] = color[py2, px2] * (1.0 - b2) + rgb * b2
            height[py2, px2] = np.maximum(height[py2, px2], h_tip * 0.85)

    n_tufts = 420
    tx = rng.integers(0, size, n_tufts)
    ty = rng.integers(0, size, n_tufts)
    for ox, oy in ((-1, 0), (1, 0), (0, -1), (0, 1), (0, 0)):
        px = (tx + ox) % size
        py = (ty + oy) % size
        color[py, px] = color[py, px] * 0.55 + np.array([86.0, 108.0, 71.0], dtype=np.float32) * 0.45
        height[py, px] = np.maximum(height[py, px], 0.86)

    color = tileable_blur(color, passes=0)
    color_u8 = np.clip(color, 0.0, 255.0).astype(np.uint8)
    normal_u8 = height_to_normal(tileable_blur(height, passes=1), strength=2.6)

    save_png(os.path.join(OUT_DIR, "park_grass_color.png"), color_u8)
    save_png(os.path.join(OUT_DIR, "park_grass_normal.png"), normal_u8)


def generate_asphalt() -> None:
    size = 1024
    wear_band = tileable_fbm(size, 4, 2, 3, 0.5, seed=801)
    mottle = tileable_fbm(size, 12, 12, 4, 0.55, seed=802)
    grit_mid = tileable_fbm(size, 128, 128, 3, 0.62, seed=803)
    grit_hi = tileable_noise(size, 512, 512, seed=804)
    pebble = tileable_noise(size, 256, 256, seed=805)

    base = np.array([42.0, 45.0, 53.0], dtype=np.float32)
    color = np.broadcast_to(base, (size, size, 3)).copy()

    band_mod = (wear_band - 0.5) * 7.0
    mottle_mod = (mottle - 0.5) * 6.5
    grit_mod = (grit_mid - 0.5) * 9.0 + (grit_hi - 0.5) * 8.5

    bright_peb = np.where(pebble > 0.86, 7.5, np.where(pebble < 0.14, -6.5, 0.0))
    warm_peb = np.where((pebble > 0.78) & (pebble <= 0.86), 3.5, 0.0)

    color[:, :, 0] += band_mod + mottle_mod + grit_mod + bright_peb + warm_peb * 1.1
    color[:, :, 1] += band_mod + mottle_mod + grit_mod + bright_peb + warm_peb * 0.9
    color[:, :, 2] += band_mod * 1.05 + mottle_mod * 1.05 + grit_mod + bright_peb * 0.95

    height = (
        0.50
        + (mottle - 0.5) * 0.10
        + (grit_mid - 0.5) * 0.28
        + (grit_hi - 0.5) * 0.24
        + np.where(pebble > 0.82, 0.14, 0.0)
    )

    rough = (
        0.85
        + (0.5 - wear_band) * 0.06
        + (0.5 - mottle) * 0.05
        + (0.5 - grit_mid) * 0.06
        - np.where(pebble > 0.84, 0.06, 0.0)
    )

    color_u8 = np.clip(color, 26.0, 74.0).astype(np.uint8)
    rough_u8 = np.clip(rough * 255.0, 198.0, 236.0).astype(np.uint8)
    normal_u8 = height_to_normal(tileable_blur(height, passes=1), strength=2.4)

    save_png(os.path.join(OUT_DIR, "asphalt_color.png"), color_u8)
    save_png(os.path.join(OUT_DIR, "asphalt_normal.png"), normal_u8)
    save_png(os.path.join(OUT_DIR, "asphalt_rough.png"), rough_u8)


def generate_stone_paver() -> None:
    size = 1024
    rows = 4
    cols = 2
    row_h = size // rows
    col_w = size // cols

    vein_base = tileable_fbm(size, 6, 24, 4, 0.54, seed=901)
    warp = (tileable_fbm(size, 6, 12, 3, 0.50, seed=902) - 0.5) * 32.0
    stone_grain = tileable_fbm(size, 48, 48, 4, 0.58, seed=903)
    pits = tileable_noise(size, 256, 256, seed=904)

    yy, xx = np.mgrid[0:size, 0:size].astype(np.float32)
    color = np.zeros((size, size, 3), dtype=np.float32)
    height = np.full((size, size), 0.80, dtype=np.float32)

    paver_palette = [
        (148.0, 143.0, 134.0),
        (142.0, 138.0, 129.0),
        (153.0, 148.0, 138.0),
        (145.0, 140.0, 131.0),
        (150.0, 145.0, 136.0),
        (140.0, 136.0, 127.0),
        (155.0, 150.0, 140.0),
        (144.0, 139.0, 130.0),
    ]

    for r in range(rows):
        y0 = r * row_h
        y1 = y0 + row_h
        x_shift = (col_w // 2) if (r % 2 == 1) else 0
        xs = (xx[y0:y1, :] + x_shift) % size
        ys = yy[y0:y1, :] - y0
        c_idx = (xs // col_w).astype(np.int32)
        lx = xs - c_idx * col_w

        for c in range(cols):
            mask = c_idx == c
            pr, pg, pb = paver_palette[(r * 2 + c) % len(paver_palette)]
            ox = float((r * 193 + c * 389) % size)
            oy = float((r * 271 + c * 157) % size)
            wp = sample_bilinear_wrap(warp, xs + ox, ys + oy)
            vn = sample_bilinear_wrap(vein_base, xs + ox, ys + oy + wp)
            gr = sample_bilinear_wrap(stone_grain, xs + ox, ys + oy)
            pt = sample_bilinear_wrap(pits, xs + ox, ys + oy)
            pit_dip = np.where(pt < 0.045, -10.0, 0.0)
            mod = (vn - 0.5) * 14.0 + (gr - 0.5) * 10.0 + pit_dip

            color[y0:y1, :, 0] = np.where(mask, pr + mod, color[y0:y1, :, 0])
            color[y0:y1, :, 1] = np.where(mask, pg + mod * 0.96, color[y0:y1, :, 1])
            color[y0:y1, :, 2] = np.where(mask, pb + mod * 0.90, color[y0:y1, :, 2])

            h_loc = 0.80 + (vn - 0.5) * 0.07 + (gr - 0.5) * 0.09 + np.where(pt < 0.045, -0.10, 0.0)
            height[y0:y1, :] = np.where(mask, h_loc, height[y0:y1, :])

        dist_x = np.minimum(lx, col_w - 1.0 - lx)
        dist_y = np.minimum(ys, row_h - 1.0 - ys)
        edge = np.minimum(dist_x, dist_y)

        mortar = np.clip((edge - 2.2) / 4.2, 0.0, 1.0)
        mortar_s = mortar * mortar * (3.0 - 2.0 * mortar)
        mortar_col = np.array([100.0, 96.0, 89.0], dtype=np.float32)

        color[y0:y1, :, :] = (
            color[y0:y1, :, :] * mortar_s[:, :, None]
            + mortar_col[None, None, :] * (1.0 - mortar_s[:, :, None])
        )
        height[y0:y1, :] = height[y0:y1, :] * (0.24 + 0.76 * mortar_s)

    color_u8 = np.clip(color, 0.0, 255.0).astype(np.uint8)
    normal_u8 = height_to_normal(tileable_blur(height, passes=1), strength=2.4)

    save_png(os.path.join(OUT_DIR, "stone_paver_color.png"), color_u8)
    save_png(os.path.join(OUT_DIR, "stone_paver_normal.png"), normal_u8)


def main() -> None:
    generate_oak_wide_plank()
    generate_charcoal_basalt()
    generate_botanical_meadow()
    generate_asphalt()
    generate_stone_paver()
    print("Generated 13 studio PBR textures in", OUT_DIR)


if __name__ == "__main__":
    main()
