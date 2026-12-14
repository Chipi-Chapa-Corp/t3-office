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
        h, w, channels = arr.shape
        color_type = 6 if channels == 4 else 2
        raw = np.ascontiguousarray(arr, dtype=np.uint8)
        sub = np.empty_like(raw)
        sub[:, 0, :] = raw[:, 0, :]
        sub[:, 1:, :] = (raw[:, 1:, :].astype(np.int16) - raw[:, :-1, :].astype(np.int16)) & 0xFF
        rows = b"".join(b"\x01" + sub[y].tobytes() for y in range(h))
    ihdr = struct.pack("!IIBBBBB", w, h, 8, color_type, 0, 0, 0)
    idat = zlib.compress(rows, level=9)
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
    macro_a = tileable_fbm(size, 3, 3, 4, 0.54, seed=701)
    macro_b = tileable_fbm(size, 7, 7, 4, 0.55, seed=702)
    wind_swath = tileable_fbm(size, 4, 12, 3, 0.52, seed=705)
    micro = tileable_fbm(size, 48, 48, 4, 0.58, seed=703)
    clover_field = tileable_fbm(size, 10, 10, 3, 0.52, seed=704)

    c_deep = np.array([67.0, 102.0, 57.0], dtype=np.float32)
    c_base = np.array([79.0, 118.0, 66.0], dtype=np.float32)
    c_lush = np.array([91.0, 133.0, 75.0], dtype=np.float32)
    c_sage = np.array([109.0, 150.0, 85.0], dtype=np.float32)
    c_moss = np.array([82.0, 124.0, 71.0], dtype=np.float32)

    w1 = np.clip((macro_a - 0.25) / 0.48, 0.0, 1.0)[:, :, None]
    w2 = np.clip((macro_b - 0.28) / 0.46, 0.0, 1.0)[:, :, None]
    w_sun = np.clip((wind_swath - 0.42) / 0.36, 0.0, 1.0)[:, :, None] * 0.52
    w_moss = np.clip((clover_field - 0.52) / 0.28, 0.0, 1.0)[:, :, None] * 0.38

    color = c_deep * (1.0 - w1) + c_base * w1
    color = color * (1.0 - w2 * 0.62) + c_lush * (w2 * 0.62)
    color = color * (1.0 - w_sun) + c_sage * w_sun
    color = color * (1.0 - w_moss) + c_moss * w_moss
    color += (micro[:, :, None] - 0.5) * np.array([15.0, 19.0, 11.0], dtype=np.float32)

    height = 0.28 + (macro_a - 0.5) * 0.09 + (wind_swath - 0.5) * 0.06 + (micro - 0.5) * 0.14

    rng = np.random.default_rng(777)

    n_clumps = 4600
    clump_x = rng.uniform(0.0, float(size), n_clumps)
    clump_y = rng.uniform(0.0, float(size), n_clumps)
    clump_dir = rng.uniform(0.0, math.tau, n_clumps)
    blades_per_clump = 7
    n_broad = n_clumps * blades_per_clump

    cx_rep = np.repeat(clump_x, blades_per_clump)
    cy_rep = np.repeat(clump_y, blades_per_clump)
    cdir_rep = np.repeat(clump_dir, blades_per_clump)

    bx = cx_rep + rng.normal(0.0, 3.6, n_broad)
    by = cy_rep + rng.normal(0.0, 3.6, n_broad)
    b_len = rng.uniform(15.0, 32.0, n_broad)
    b_ang = cdir_rep + rng.normal(0.0, 0.65, n_broad)
    b_curve = rng.uniform(-0.56, 0.56, n_broad)
    b_tone = rng.integers(0, 5, n_broad)

    blade_bases = np.array(
        [
            [44.0, 74.0, 39.0],
            [52.0, 86.0, 46.0],
            [58.0, 94.0, 50.0],
            [64.0, 100.0, 54.0],
            [48.0, 80.0, 43.0],
        ],
        dtype=np.float32,
    )
    blade_tips = np.array(
        [
            [98.0, 142.0, 78.0],
            [114.0, 158.0, 88.0],
            [128.0, 170.0, 96.0],
            [142.0, 182.0, 105.0],
            [108.0, 152.0, 84.0],
        ],
        dtype=np.float32,
    )
    shadow_col = np.array([34.0, 58.0, 32.0], dtype=np.float32)

    cos_a = np.cos(b_ang)
    sin_a = np.sin(b_ang)
    perp_x = -sin_a
    perp_y = cos_a
    b_base_rgb = blade_bases[b_tone]
    b_tip_rgb = blade_tips[b_tone]

    sh_x = np.floor(bx - cos_a * 2.0).astype(np.int32) % size
    sh_y = np.floor(by - sin_a * 2.0).astype(np.int32) % size
    for ox, oy in ((0, 0), (1, 0), (-1, 0), (0, 1), (0, -1)):
        px = (sh_x + ox) % size
        py = (sh_y + oy) % size
        color[py, px] = color[py, px] * 0.66 + shadow_col * 0.34
        height[py, px] = np.minimum(height[py, px], 0.18)

    steps = 15
    for s in range(steps):
        t = s / float(steps - 1)
        bend = (t * t) * b_curve * b_len * 0.28
        fx = bx + cos_a * (b_len * t) + perp_x * bend
        fy = by + sin_a * (b_len * t) + perp_y * bend
        px = np.floor(fx).astype(np.int32) % size
        py = np.floor(fy).astype(np.int32) % size
        rgb = b_base_rgb * (1.0 - t) + b_tip_rgb * t
        blend = 0.62 + 0.34 * t
        color[py, px] = color[py, px] * (1.0 - blend) + rgb * blend
        h_val = 0.36 + 0.60 * t
        height[py, px] = np.maximum(height[py, px], h_val)
        if s < 10:
            sx1 = np.floor(fx + perp_x * 1.15).astype(np.int32) % size
            sy1 = np.floor(fy + perp_y * 1.15).astype(np.int32) % size
            b1 = blend * (0.70 if s < 6 else 0.44)
            color[sy1, sx1] = color[sy1, sx1] * (1.0 - b1) + rgb * b1
            height[sy1, sx1] = np.maximum(height[sy1, sx1], h_val * 0.92)
        if s < 6:
            sx2 = np.floor(fx - perp_x * 1.15).astype(np.int32) % size
            sy2 = np.floor(fy - perp_y * 1.15).astype(np.int32) % size
            b2 = blend * 0.52
            color[sy2, sx2] = color[sy2, sx2] * (1.0 - b2) + rgb * b2
            height[sy2, sx2] = np.maximum(height[sy2, sx2], h_val * 0.86)

    n_fine = 38000
    fx0 = rng.uniform(0.0, float(size), n_fine)
    fy0 = rng.uniform(0.0, float(size), n_fine)
    f_len = rng.uniform(6.0, 14.5, n_fine)
    f_ang = rng.uniform(0.0, math.tau, n_fine)
    f_curve = rng.uniform(-0.48, 0.48, n_fine)
    f_tone = rng.integers(0, 5, n_fine)
    f_cos = np.cos(f_ang)
    f_sin = np.sin(f_ang)
    f_px = -f_sin
    f_py = f_cos
    f_base = blade_bases[f_tone]
    f_tip = blade_tips[f_tone]

    fine_steps = 8
    for s in range(fine_steps):
        t = s / float(fine_steps - 1)
        bend = (t * t) * f_curve * f_len * 0.25
        px = np.floor(fx0 + f_cos * (f_len * t) + f_px * bend).astype(np.int32) % size
        py = np.floor(fy0 + f_sin * (f_len * t) + f_py * bend).astype(np.int32) % size
        rgb = f_base * (1.0 - t) + f_tip * t
        blend = 0.44 + 0.40 * t
        color[py, px] = color[py, px] * (1.0 - blend) + rgb * blend
        height[py, px] = np.maximum(height[py, px], 0.44 + 0.50 * t)

    n_clover = 620
    clx = rng.integers(0, size, n_clover)
    cly = rng.integers(0, size, n_clover)
    cl_ang = rng.uniform(0.0, math.tau, n_clover)
    clover_dark = np.array([62.0, 102.0, 56.0], dtype=np.float32)
    clover_lit = np.array([104.0, 146.0, 82.0], dtype=np.float32)
    for leaflet in range(3):
        la = cl_ang + leaflet * (math.tau / 3.0)
        lx = np.floor(clx + np.cos(la) * 2.4).astype(np.int32) % size
        ly = np.floor(cly + np.sin(la) * 2.4).astype(np.int32) % size
        for ox, oy, w in ((0, 0, 0.62), (1, 0, 0.38), (-1, 0, 0.38), (0, 1, 0.38), (0, -1, 0.38)):
            px = (lx + ox) % size
            py = (ly + oy) % size
            c_mix = clover_lit if (ox == 0 and oy == 0) else clover_dark
            color[py, px] = color[py, px] * (1.0 - w) + c_mix * w
            height[py, px] = np.maximum(height[py, px], 0.86)

    n_blossoms = 95
    flx = rng.integers(0, size, n_blossoms)
    fly = rng.integers(0, size, n_blossoms)
    blossom_col = np.array([218.0, 224.0, 192.0], dtype=np.float32)
    for ox, oy, w in ((0, 0, 0.58), (1, 0, 0.28), (0, 1, 0.28)):
        px = (flx + ox) % size
        py = (fly + oy) % size
        color[py, px] = color[py, px] * (1.0 - w) + blossom_col * w
        height[py, px] = np.maximum(height[py, px], 0.92)

    color_u8 = np.clip(color, 0.0, 255.0).astype(np.uint8)
    normal_u8 = height_to_normal(tileable_blur(height, passes=1), strength=3.4)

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


def smoothstep_np(edge0: float, edge1: float, x: np.ndarray) -> np.ndarray:
    t = np.clip((x - edge0) / (edge1 - edge0), 0.0, 1.0)
    return t * t * (3.0 - 2.0 * t)


def bleed_rgba_rgb(
    rgb: np.ndarray,
    alpha: np.ndarray,
    fallback_rgb: tuple[float, float, float],
    passes: int = 36,
) -> np.ndarray:
    h, w = alpha.shape
    solid = alpha > 0.14
    col = np.where(solid[:, :, None], rgb, 0.0).astype(np.float32)
    mask = solid.astype(np.float32)
    offsets = (
        (-1, 0, 1.0),
        (1, 0, 1.0),
        (0, -1, 1.0),
        (0, 1, 1.0),
        (-1, -1, 0.7),
        (-1, 1, 0.7),
        (1, -1, 0.7),
        (1, 1, 0.7),
    )
    for _ in range(passes):
        need = mask < 0.5
        if not np.any(need):
            break
        acc_c = np.zeros((h, w, 3), dtype=np.float32)
        acc_w = np.zeros((h, w), dtype=np.float32)
        for dy, dx, wt in offsets:
            y0_s = max(0, -dy)
            y1_s = min(h, h - dy)
            x0_s = max(0, -dx)
            x1_s = min(w, w - dx)
            y0_d = max(0, dy)
            y1_d = min(h, h + dy)
            x0_d = max(0, dx)
            x1_d = min(w, w + dx)
            mw = mask[y0_s:y1_s, x0_s:x1_s] * wt
            acc_w[y0_d:y1_d, x0_d:x1_d] += mw
            acc_c[y0_d:y1_d, x0_d:x1_d] += col[y0_s:y1_s, x0_s:x1_s] * mw[:, :, None]
        fill = need & (acc_w > 1e-4)
        if not np.any(fill):
            break
        col[fill] = acc_c[fill] / acc_w[fill, None]
        mask[fill] = 1.0

    rem = mask < 0.5
    if np.any(rem):
        col[rem] = np.array(fallback_rgb, dtype=np.float32)

    final_rgb = np.where(solid[:, :, None], rgb, col)
    out = np.empty((h, w, 4), dtype=np.uint8)
    out[:, :, :3] = np.clip(final_rgb, 0.0, 255.0).astype(np.uint8)
    out[:, :, 3] = np.clip(alpha * 255.0, 0.0, 255.0).astype(np.uint8)
    return out


def composite_over(
    dst_rgb: np.ndarray,
    dst_a: np.ndarray,
    src_rgb: np.ndarray,
    src_a: np.ndarray,
) -> tuple[np.ndarray, np.ndarray]:
    out_a = src_a + dst_a * (1.0 - src_a)
    safe_a = np.maximum(out_a, 1e-5)
    out_rgb = (src_rgb * src_a[:, :, None] + dst_rgb * (dst_a * (1.0 - src_a))[:, :, None]) / safe_a[:, :, None]
    return out_rgb, out_a


def apply_drop_shadow(
    dst_rgb: np.ndarray,
    dst_a: np.ndarray,
    cov: np.ndarray,
    dx: int = 4,
    dy: int = 5,
    strength: float = 0.28,
) -> np.ndarray:
    h, w = cov.shape
    sh = np.zeros_like(cov)
    y0_s = max(0, -dy)
    y1_s = min(h, h - dy)
    x0_s = max(0, -dx)
    x1_s = min(w, w - dx)
    y0_d = max(0, dy)
    y1_d = min(h, h + dy)
    x0_d = max(0, dx)
    x1_d = min(w, w + dx)
    sh[y0_d:y1_d, x0_d:x1_d] = cov[y0_s:y1_s, x0_s:x1_s]
    sh = tileable_blur(sh, passes=2)
    darken = 1.0 - strength * sh * np.clip(dst_a, 0.0, 1.0)
    return dst_rgb * darken[:, :, None]


def paint_twig_segment(
    rgb: np.ndarray,
    alpha: np.ndarray,
    xx: np.ndarray,
    yy: np.ndarray,
    p0: tuple[float, float],
    p1: tuple[float, float],
    r0: float,
    r1: float,
    col_base: tuple[float, float, float],
    col_tip: tuple[float, float, float],
    bend: float = 0.0,
) -> tuple[np.ndarray, np.ndarray]:
    x0, y0 = p0
    x1, y1 = p1
    dx = x1 - x0
    dy = y1 - y0
    seg_len = max(1e-4, math.hypot(dx, dy))
    ux = dx / seg_len
    uy = dy / seg_len
    px = -uy
    py = ux

    rx = xx - x0
    ry = yy - y0
    t = np.clip((rx * ux + ry * uy) / seg_len, 0.0, 1.0)
    lat = (rx * px + ry * py) - bend * 4.0 * t * (1.0 - t)
    along = (rx * ux + ry * uy) - t * seg_len
    dist = np.hypot(lat, along)
    rad = r0 * (1.0 - t) + r1 * t
    cov = np.clip(0.5 - (dist - rad) / 1.4, 0.0, 1.0)
    if not np.any(cov > 1e-3):
        return rgb, alpha

    c0 = np.array(col_base, dtype=np.float32)
    c1 = np.array(col_tip, dtype=np.float32)
    side_lit = np.clip(lat / np.maximum(rad, 0.5), -1.0, 1.0) * 0.14
    twig_rgb = (c0[None, None, :] * (1.0 - t[:, :, None]) + c1[None, None, :] * t[:, :, None]) * (1.0 + side_lit[:, :, None])
    return composite_over(rgb, alpha, twig_rgb, cov)


def paint_oak_leaf(
    rgb: np.ndarray,
    alpha: np.ndarray,
    xx: np.ndarray,
    yy: np.ndarray,
    base_xy: tuple[float, float],
    angle_rad: float,
    length: float,
    half_width: float,
    col_base: tuple[float, float, float],
    col_tip: tuple[float, float, float],
    vein_col: tuple[float, float, float],
    n_lobes: int,
    bend: float,
    asym: float,
    mottle: np.ndarray,
) -> tuple[np.ndarray, np.ndarray]:
    bx, by = base_xy
    ca = math.cos(angle_rad)
    sa = math.sin(angle_rad)
    dx = xx - bx
    dy = yy - by
    u = (dx * ca + dy * sa) / length
    v_raw = (-dx * sa + dy * ca) / half_width
    v = v_raw - bend * u * (1.0 - u)

    in_box = (u >= -0.06) & (u <= 1.06) & (np.abs(v) <= 1.45)
    if not np.any(in_box):
        return rgb, alpha

    u_c = np.clip(u, 0.0, 1.0)
    env = np.power(np.maximum(u_c, 1e-4), 0.62) * np.power(np.maximum(1.0 - u_c, 1e-4), 0.68) * 2.75
    side_phase = np.where(v >= 0.0, 0.0, asym)
    lobe_arg = (u_c * float(n_lobes) + side_phase) * math.tau - 0.55 * math.pi
    lobe_wave = 0.5 + 0.5 * np.sin(lobe_arg)
    lobe_env = smoothstep_np(0.08, 0.24, u_c) * smoothstep_np(0.96, 0.78, u_c)
    lobe_mod = 0.58 + 0.50 * np.power(lobe_wave, 0.78) * lobe_env
    petiole_w = 0.085 * (1.0 - smoothstep_np(0.0, 0.14, u_c))
    hw = np.maximum(petiole_w, env * lobe_mod)

    end_cap = np.maximum(-u, u - 1.0) * (length / half_width)
    dist_n = np.where((u >= 0.0) & (u <= 1.0), np.abs(v) - hw, np.hypot(np.maximum(0.0, np.abs(v) - hw), end_cap))
    dist_px = dist_n * half_width
    cov = np.clip(0.5 - dist_px / 1.45, 0.0, 1.0)
    cov = np.where(in_box, cov, 0.0)

    rgb = apply_drop_shadow(rgb, alpha, cov, dx=4, dy=5, strength=0.28)

    c0 = np.array(col_base, dtype=np.float32)
    c1 = np.array(col_tip, dtype=np.float32)
    cv = np.array(vein_col, dtype=np.float32)

    grad = np.clip(u_c * 0.82 + (np.abs(v) / np.maximum(hw, 0.15)) * 0.24, 0.0, 1.0)
    leaf_rgb = c0[None, None, :] * (1.0 - grad[:, :, None]) + c1[None, None, :] * grad[:, :, None]

    fold = np.where(v >= 0.0, 1.06, 0.93)
    edge_rim = smoothstep_np(0.68, 0.98, np.abs(v) / np.maximum(hw, 0.15)) * 0.08
    leaf_rgb = leaf_rgb * (fold[:, :, None] + edge_rim[:, :, None] + (mottle[:, :, None] - 0.5) * 0.12)

    midrib_w = 0.052 * (1.0 - 0.65 * u_c) + 0.012
    midrib = np.exp(-((v / midrib_w) ** 2)) * smoothstep_np(0.0, 0.05, u_c) * (1.0 - smoothstep_np(0.88, 0.98, u_c))

    lat_u = u_c - np.abs(v) * 0.42
    lat_wave = np.abs(np.cos((lat_u * float(n_lobes) + side_phase) * math.tau - 0.55 * math.pi))
    lat_vein = np.exp(-(((1.0 - lat_wave) * 14.0) ** 2))
    lat_vein *= smoothstep_np(0.12, 0.24, u_c) * (1.0 - smoothstep_np(0.82, 0.95, u_c))
    lat_vein *= smoothstep_np(0.03, 0.12, np.abs(v)) * (1.0 - smoothstep_np(0.75, 0.96, np.abs(v) / np.maximum(hw, 0.15)))

    vein_mask = np.clip(midrib * 0.68 + lat_vein * 0.34, 0.0, 0.72)
    leaf_rgb = leaf_rgb * (1.0 - vein_mask[:, :, None]) + cv[None, None, :] * vein_mask[:, :, None]

    return composite_over(rgb, alpha, leaf_rgb, cov)


def generate_foliage_oak() -> None:
    size = 512
    yy, xx = np.mgrid[0:size, 0:size].astype(np.float32)
    mottle = tileable_fbm(size, 6, 6, 3, 0.55, seed=1101)
    rgb = np.zeros((size, size, 3), dtype=np.float32)
    alpha = np.zeros((size, size), dtype=np.float32)

    twigs = [
        ((256.0, 418.0), (254.0, 260.0), 4.6, 2.4, 5.0),
        ((255.0, 368.0), (168.0, 314.0), 3.2, 1.5, -7.0),
        ((255.0, 360.0), (344.0, 306.0), 3.2, 1.5, 7.0),
        ((254.0, 298.0), (174.0, 214.0), 2.8, 1.4, -5.0),
        ((254.0, 292.0), (338.0, 208.0), 2.8, 1.4, 5.0),
        ((254.0, 260.0), (252.0, 152.0), 2.4, 1.2, -3.0),
    ]
    for p0, p1, r0, r1, bd in twigs:
        rgb, alpha = paint_twig_segment(
            rgb, alpha, xx, yy, p0, p1, r0, r1, (72.0, 52.0, 37.0), (96.0, 72.0, 50.0), bend=bd
        )

    back_leaves = [
        ((244.0, 412.0), math.radians(-148.0), 144.0, 44.0, 4, 0.16, 0.16),
        ((270.0, 404.0), math.radians(-32.0), 138.0, 43.0, 4, -0.15, -0.14),
        ((172.0, 326.0), math.radians(-172.0), 142.0, 44.0, 4, 0.13, 0.12),
        ((338.0, 314.0), math.radians(-10.0), 136.0, 43.0, 4, -0.14, -0.15),
        ((198.0, 256.0), math.radians(-132.0), 152.0, 46.0, 4, 0.16, 0.14),
        ((312.0, 248.0), math.radians(-46.0), 146.0, 46.0, 4, -0.15, -0.12),
    ]
    for base_xy, ang, length, hw, lobes, bd, asym in back_leaves:
        rgb, alpha = paint_oak_leaf(
            rgb, alpha, xx, yy, base_xy, ang, length, hw,
            (38.0, 70.0, 40.0), (58.0, 98.0, 55.0), (80.0, 122.0, 68.0),
            lobes, bd, asym, mottle,
        )

    mid_leaves = [
        ((238.0, 370.0), math.radians(-124.0), 146.0, 46.0, 4, 0.12, 0.14),
        ((274.0, 358.0), math.radians(-54.0), 144.0, 46.0, 4, -0.12, -0.16),
        ((186.0, 290.0), math.radians(-156.0), 146.0, 45.0, 4, 0.14, 0.15),
        ((326.0, 282.0), math.radians(-22.0), 148.0, 45.0, 4, -0.14, -0.13),
        ((226.0, 218.0), math.radians(-118.0), 154.0, 47.0, 4, 0.11, 0.12),
        ((286.0, 210.0), math.radians(-62.0), 148.0, 47.0, 4, -0.11, -0.15),
    ]
    for base_xy, ang, length, hw, lobes, bd, asym in mid_leaves:
        rgb, alpha = paint_oak_leaf(
            rgb, alpha, xx, yy, base_xy, ang, length, hw,
            (58.0, 99.0, 53.0), (86.0, 134.0, 68.0), (112.0, 158.0, 86.0),
            lobes, bd, asym, mottle,
        )

    top_leaves = [
        ((254.0, 316.0), math.radians(-94.0), 144.0, 45.0, 4, 0.08, 0.12),
        ((206.0, 244.0), math.radians(-138.0), 146.0, 45.0, 4, 0.13, 0.14),
        ((308.0, 236.0), math.radians(-38.0), 140.0, 44.0, 4, -0.12, -0.14),
        ((240.0, 178.0), math.radians(-108.0), 146.0, 44.0, 4, 0.11, 0.12),
        ((274.0, 184.0), math.radians(-70.0), 138.0, 43.0, 4, -0.10, -0.13),
    ]
    for base_xy, ang, length, hw, lobes, bd, asym in top_leaves:
        rgb, alpha = paint_oak_leaf(
            rgb, alpha, xx, yy, base_xy, ang, length, hw,
            (84.0, 128.0, 66.0), (116.0, 160.0, 86.0), (144.0, 186.0, 106.0),
            lobes, bd, asym, mottle,
        )

    rgba = bleed_rgba_rgb(rgb, alpha, fallback_rgb=(42.0, 77.0, 44.0))
    save_png(os.path.join(OUT_DIR, "foliage_oak.png"), rgba)


def paint_pine_needle_shoot(
    rgb: np.ndarray,
    alpha: np.ndarray,
    xx: np.ndarray,
    yy: np.ndarray,
    p0: tuple[float, float],
    p1: tuple[float, float],
    n_pairs: int,
    needle_len: float,
    needle_width: float,
    col_base: tuple[float, float, float],
    col_tip: tuple[float, float, float],
    seed: int,
) -> tuple[np.ndarray, np.ndarray]:
    rng = np.random.default_rng(seed)
    x0, y0 = p0
    x1, y1 = p1
    dx = x1 - x0
    dy = y1 - y0
    shoot_len = max(1e-4, math.hypot(dx, dy))
    base_ang = math.atan2(dy, dx)

    c0 = np.array(col_base, dtype=np.float32)
    c1 = np.array(col_tip, dtype=np.float32)

    acc_cov = np.zeros_like(alpha)
    acc_rgb = np.zeros_like(rgb)

    for i in range(n_pairs):
        u = (i + 0.35) / float(n_pairs)
        sx = x0 + dx * u
        sy = y0 + dy * u
        taper = (1.0 - 0.56 * (u ** 1.35)) * (0.62 + 0.38 * smoothstep_np(0.0, 0.14, np.array([u]))[0])
        for side in (-1.0, 1.0):
            splay = side * rng.uniform(0.50, 0.96)
            ang = base_ang + splay
            nlen = needle_len * taper * rng.uniform(0.80, 1.18)
            nw = needle_width * rng.uniform(0.85, 1.15)
            ca = math.cos(ang)
            sa = math.sin(ang)

            min_x = max(0, int(min(sx, sx + ca * nlen) - nw - 3))
            max_x = min(rgb.shape[1], int(max(sx, sx + ca * nlen) + nw + 4))
            min_y = max(0, int(min(sy, sy + sa * nlen) - nw - 3))
            max_y = min(rgb.shape[0], int(max(sy, sy + sa * nlen) + nw + 4))
            if max_x <= min_x or max_y <= min_y:
                continue

            sub_x = xx[min_y:max_y, min_x:max_x] - sx
            sub_y = yy[min_y:max_y, min_x:max_x] - sy
            along = sub_x * ca + sub_y * sa
            lat = -sub_x * sa + sub_y * ca
            t = np.clip(along / max(1.0, nlen), 0.0, 1.0)
            rad = nw * (1.0 - 0.72 * t)
            dist = np.hypot(lat, along - t * nlen)
            cov = np.clip(0.5 - (dist - rad) / 1.2, 0.0, 1.0)
            if not np.any(cov > 1e-3):
                continue

            tone_jit = float(rng.uniform(-0.08, 0.10))
            grad = np.clip(t * 0.78 + u * 0.28 + tone_jit, 0.0, 1.0)
            n_rgb = c0[None, None, :] * (1.0 - grad[:, :, None]) + c1[None, None, :] * grad[:, :, None]

            old_c = acc_cov[min_y:max_y, min_x:max_x]
            old_r = acc_rgb[min_y:max_y, min_x:max_x]
            out_c = cov + old_c * (1.0 - cov)
            safe = np.maximum(out_c, 1e-5)
            acc_rgb[min_y:max_y, min_x:max_x] = (
                n_rgb * cov[:, :, None] + old_r * (old_c * (1.0 - cov))[:, :, None]
            ) / safe[:, :, None]
            acc_cov[min_y:max_y, min_x:max_x] = out_c

    rgb = apply_drop_shadow(rgb, alpha, acc_cov, dx=3, dy=4, strength=0.22)
    return composite_over(rgb, alpha, acc_rgb, acc_cov)


def generate_foliage_pine() -> None:
    size = 512
    yy, xx = np.mgrid[0:size, 0:size].astype(np.float32)
    rgb = np.zeros((size, size, 3), dtype=np.float32)
    alpha = np.zeros((size, size), dtype=np.float32)

    shoots = [
        ((256.0, 472.0), (256.0, 56.0), 30, 58.0),
        ((256.0, 412.0), (112.0, 294.0), 22, 54.0),
        ((256.0, 410.0), (400.0, 290.0), 22, 54.0),
        ((256.0, 336.0), (96.0, 212.0), 20, 50.0),
        ((256.0, 334.0), (416.0, 208.0), 20, 50.0),
        ((256.0, 256.0), (126.0, 144.0), 17, 46.0),
        ((256.0, 252.0), (386.0, 140.0), 17, 46.0),
        ((256.0, 178.0), (174.0, 88.0), 13, 40.0),
        ((256.0, 176.0), (338.0, 86.0), 13, 40.0),
    ]

    for idx, (p0, p1, n_p, n_len) in enumerate(shoots):
        rgb, alpha = paint_pine_needle_shoot(
            rgb, alpha, xx, yy, p0, p1, n_p, n_len * 1.12, 4.3,
            (30.0, 62.0, 48.0), (44.0, 84.0, 64.0), seed=2100 + idx * 17,
        )

    for idx, (p0, p1, _, _) in enumerate(shoots):
        r0 = 5.4 if idx == 0 else 3.2
        r1 = 1.6 if idx == 0 else 1.2
        rgb, alpha = paint_twig_segment(
            rgb, alpha, xx, yy, p0, p1, r0, r1, (82.0, 56.0, 39.0), (104.0, 74.0, 52.0), bend=0.0
        )

    for idx, (p0, p1, n_p, n_len) in enumerate(shoots):
        rgb, alpha = paint_pine_needle_shoot(
            rgb, alpha, xx, yy, p0, p1, n_p, n_len * 0.96, 3.8,
            (46.0, 91.0, 69.0), (68.0, 118.0, 88.0), seed=2300 + idx * 19,
        )

    for idx, (p0, p1, n_p, n_len) in enumerate(shoots):
        rgb, alpha = paint_pine_needle_shoot(
            rgb, alpha, xx, yy, p0, p1, max(10, n_p // 2), n_len * 0.80, 3.4,
            (66.0, 115.0, 86.0), (96.0, 148.0, 110.0), seed=2500 + idx * 23,
        )

    rgba = bleed_rgba_rgb(rgb, alpha, fallback_rgb=(34.0, 70.0, 54.0))
    rgba[:, :, :3] = (rgba[:, :, :3] // 2) * 2
    save_png(os.path.join(OUT_DIR, "foliage_pine.png"), rgba)


def paint_ovate_leaf(
    rgb: np.ndarray,
    alpha: np.ndarray,
    xx: np.ndarray,
    yy: np.ndarray,
    base_xy: tuple[float, float],
    angle_rad: float,
    length: float,
    half_width: float,
    col_base: tuple[float, float, float],
    col_tip: tuple[float, float, float],
    vein_col: tuple[float, float, float],
    bend: float,
    mottle: np.ndarray,
) -> tuple[np.ndarray, np.ndarray]:
    bx, by = base_xy
    ca = math.cos(angle_rad)
    sa = math.sin(angle_rad)
    dx = xx - bx
    dy = yy - by
    u = (dx * ca + dy * sa) / length
    v_raw = (-dx * sa + dy * ca) / half_width
    v = v_raw - bend * u * (1.0 - u)

    in_box = (u >= -0.05) & (u <= 1.05) & (np.abs(v) <= 1.35)
    if not np.any(in_box):
        return rgb, alpha

    u_c = np.clip(u, 0.0, 1.0)
    serrate = 1.0 + 0.04 * np.sin(u_c * 12.0 * math.pi) * smoothstep_np(0.15, 0.30, u_c) * (1.0 - smoothstep_np(0.84, 0.98, u_c))
    hw = np.power(np.maximum(0.0, np.sin(np.power(u_c, 0.78) * math.pi)), 0.92) * serrate
    end_cap = np.maximum(-u, u - 1.0) * (length / half_width)
    dist_n = np.where((u >= 0.0) & (u <= 1.0), np.abs(v) - hw, np.hypot(np.maximum(0.0, np.abs(v) - hw), end_cap))
    cov = np.clip(0.5 - (dist_n * half_width) / 1.35, 0.0, 1.0)
    cov = np.where(in_box, cov, 0.0)

    rgb = apply_drop_shadow(rgb, alpha, cov, dx=3, dy=4, strength=0.25)

    c0 = np.array(col_base, dtype=np.float32)
    c1 = np.array(col_tip, dtype=np.float32)
    cv = np.array(vein_col, dtype=np.float32)

    grad = np.clip(u_c * 0.78 + (np.abs(v) / np.maximum(hw, 0.15)) * 0.22, 0.0, 1.0)
    leaf_rgb = c0[None, None, :] * (1.0 - grad[:, :, None]) + c1[None, None, :] * grad[:, :, None]
    fold = np.where(v >= 0.0, 1.07, 0.93)
    leaf_rgb = leaf_rgb * (fold[:, :, None] + (mottle[:, :, None] - 0.5) * 0.10)

    midrib = np.exp(-((v / (0.065 * (1.0 - 0.65 * u_c) + 0.015)) ** 2)) * smoothstep_np(0.0, 0.08, u_c) * (1.0 - smoothstep_np(0.86, 0.98, u_c))
    lat_u = u_c - np.abs(v) * 0.45
    lat_v = np.exp(-(((1.0 - np.abs(np.cos(lat_u * 6.0 * math.pi))) * 11.0) ** 2))
    lat_v *= smoothstep_np(0.14, 0.25, u_c) * (1.0 - smoothstep_np(0.78, 0.94, u_c)) * smoothstep_np(0.05, 0.14, np.abs(v))
    vm = np.clip(midrib * 0.58 + lat_v * 0.26, 0.0, 0.65)
    leaf_rgb = leaf_rgb * (1.0 - vm[:, :, None]) + cv[None, None, :] * vm[:, :, None]

    return composite_over(rgb, alpha, leaf_rgb, cov)


def paint_ivory_blossom(
    rgb: np.ndarray,
    alpha: np.ndarray,
    xx: np.ndarray,
    yy: np.ndarray,
    center: tuple[float, float],
    radius: float,
    rot: float,
) -> tuple[np.ndarray, np.ndarray]:
    cx, cy = center
    dx = xx - cx
    dy = yy - cy
    r = np.hypot(dx, dy)
    in_box = r <= radius * 1.45
    if not np.any(in_box):
        return rgb, alpha

    ang = np.arctan2(dy, dx) - rot
    petal_shape = 0.62 + 0.38 * np.power(0.5 + 0.5 * np.cos(5.0 * ang), 0.72)
    dist = r - radius * petal_shape
    cov = np.clip(0.5 - dist / 1.25, 0.0, 1.0)
    cov = np.where(in_box, cov, 0.0)

    rgb = apply_drop_shadow(rgb, alpha, cov, dx=3, dy=4, strength=0.30)

    rn = np.clip(r / max(radius, 1.0), 0.0, 1.0)
    inner_col = np.array([228.0, 216.0, 184.0], dtype=np.float32)
    outer_col = np.array([247.0, 241.0, 224.0], dtype=np.float32)
    stamen_col = np.array([216.0, 178.0, 86.0], dtype=np.float32)

    petal_rgb = inner_col[None, None, :] * (1.0 - rn[:, :, None]) + outer_col[None, None, :] * rn[:, :, None]
    petal_shade = 0.94 + 0.08 * np.cos(5.0 * ang)
    petal_rgb = petal_rgb * petal_shade[:, :, None]

    stamen = np.clip(0.5 - (r - radius * 0.24) / 1.1, 0.0, 1.0)
    petal_rgb = petal_rgb * (1.0 - stamen[:, :, None]) + stamen_col[None, None, :] * stamen[:, :, None]

    return composite_over(rgb, alpha, petal_rgb, cov)


def generate_foliage_bush() -> None:
    size = 512
    yy, xx = np.mgrid[0:size, 0:size].astype(np.float32)
    mottle = tileable_fbm(size, 6, 6, 3, 0.55, seed=3101)
    rgb = np.zeros((size, size, 3), dtype=np.float32)
    alpha = np.zeros((size, size), dtype=np.float32)

    stems = [
        ((256.0, 424.0), (256.0, 200.0), 3.6, 1.6, 3.0),
        ((256.0, 394.0), (164.0, 316.0), 2.8, 1.4, -8.0),
        ((256.0, 390.0), (348.0, 312.0), 2.8, 1.4, 8.0),
        ((256.0, 336.0), (156.0, 212.0), 2.4, 1.2, -6.0),
        ((256.0, 332.0), (356.0, 208.0), 2.4, 1.2, 6.0),
    ]
    for p0, p1, r0, r1, bd in stems:
        rgb, alpha = paint_twig_segment(
            rgb, alpha, xx, yy, p0, p1, r0, r1, (68.0, 51.0, 36.0), (92.0, 72.0, 50.0), bend=bd
        )

    back_leaves = [
        ((232.0, 428.0), math.radians(-156.0), 114.0, 35.0, 0.16),
        ((282.0, 420.0), math.radians(-24.0), 108.0, 34.0, -0.15),
        ((164.0, 358.0), math.radians(-172.0), 116.0, 36.0, 0.14),
        ((346.0, 344.0), math.radians(-8.0), 110.0, 35.0, -0.14),
        ((158.0, 274.0), math.radians(-146.0), 118.0, 36.0, 0.16),
        ((352.0, 266.0), math.radians(-32.0), 112.0, 35.0, -0.16),
        ((198.0, 202.0), math.radians(-124.0), 118.0, 36.0, 0.13),
        ((312.0, 198.0), math.radians(-52.0), 114.0, 35.0, -0.13),
    ]
    for base_xy, ang, length, hw, bd in back_leaves:
        rgb, alpha = paint_ovate_leaf(
            rgb, alpha, xx, yy, base_xy, ang, length, hw,
            (42.0, 82.0, 49.0), (62.0, 108.0, 62.0), (88.0, 134.0, 78.0),
            bd, mottle,
        )

    mid_leaves = [
        ((236.0, 386.0), math.radians(-132.0), 116.0, 36.0, 0.13),
        ((276.0, 380.0), math.radians(-46.0), 112.0, 35.0, -0.13),
        ((192.0, 322.0), math.radians(-160.0), 118.0, 36.0, 0.15),
        ((320.0, 314.0), math.radians(-20.0), 114.0, 35.0, -0.15),
        ((186.0, 248.0), math.radians(-138.0), 118.0, 36.0, 0.12),
        ((326.0, 240.0), math.radians(-40.0), 116.0, 36.0, -0.12),
        ((230.0, 180.0), math.radians(-112.0), 118.0, 36.0, 0.10),
        ((282.0, 176.0), math.radians(-68.0), 114.0, 35.0, -0.10),
        ((254.0, 344.0), math.radians(-94.0), 112.0, 35.0, 0.08),
        ((260.0, 268.0), math.radians(-86.0), 114.0, 35.0, -0.08),
    ]
    for base_xy, ang, length, hw, bd in mid_leaves:
        rgb, alpha = paint_ovate_leaf(
            rgb, alpha, xx, yy, base_xy, ang, length, hw,
            (64.0, 114.0, 64.0), (92.0, 145.0, 80.0), (120.0, 168.0, 98.0),
            bd, mottle,
        )

    front_leaves = [
        ((220.0, 312.0), math.radians(-124.0), 104.0, 33.0, 0.13),
        ((292.0, 306.0), math.radians(-54.0), 104.0, 33.0, -0.13),
        ((202.0, 234.0), math.radians(-144.0), 102.0, 32.0, 0.11),
        ((310.0, 226.0), math.radians(-34.0), 100.0, 32.0, -0.11),
        ((242.0, 208.0), math.radians(-106.0), 104.0, 33.0, 0.09),
        ((274.0, 204.0), math.radians(-72.0), 102.0, 32.0, -0.09),
        ((254.0, 152.0), math.radians(-92.0), 108.0, 33.0, 0.06),
    ]
    for base_xy, ang, length, hw, bd in front_leaves:
        rgb, alpha = paint_ovate_leaf(
            rgb, alpha, xx, yy, base_xy, ang, length, hw,
            (84.0, 136.0, 74.0), (118.0, 168.0, 96.0), (148.0, 194.0, 118.0),
            bd, mottle,
        )

    blossoms = [
        ((210.0, 266.0), 19.0, 0.35),
        ((302.0, 224.0), 17.5, 1.15),
        ((262.0, 174.0), 16.5, 2.05),
    ]
    for center, rad, rot in blossoms:
        rgb, alpha = paint_ivory_blossom(rgb, alpha, xx, yy, center, rad, rot)

    rgba = bleed_rgba_rgb(rgb, alpha, fallback_rgb=(46.0, 87.0, 53.0))
    save_png(os.path.join(OUT_DIR, "foliage_bush.png"), rgba)


def main() -> None:
    generate_oak_wide_plank()
    generate_charcoal_basalt()
    generate_botanical_meadow()
    generate_asphalt()
    generate_stone_paver()
    generate_foliage_oak()
    generate_foliage_pine()
    generate_foliage_bush()
    print("Generated 16 studio PBR and botanical foliage textures in", OUT_DIR)


if __name__ == "__main__":
    main()
