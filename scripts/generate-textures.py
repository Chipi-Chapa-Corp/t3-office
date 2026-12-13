import math
import os
import random
from PIL import Image, ImageDraw, ImageFilter

OUT_DIR = os.path.join(
    os.path.dirname(os.path.dirname(os.path.abspath(__file__))),
    "packages",
    "web",
    "public",
    "textures",
)
os.makedirs(OUT_DIR, exist_ok=True)


def clamp(v: float, lo: float = 0.0, hi: float = 255.0) -> int:
    return int(max(lo, min(hi, v)))


def height_to_normal(height_img: Image.Image, strength: float = 3.2) -> Image.Image:
    w, h = height_img.size
    src = height_img.load()
    out = Image.new("RGB", (w, h))
    dst = out.load()
    for y in range(h):
        ym = (y - 1) % h
        yp = (y + 1) % h
        for x in range(w):
            xm = (x - 1) % w
            xp = (x + 1) % w
            tl = src[xm, ym] / 255.0
            tc = src[x, ym] / 255.0
            tr = src[xp, ym] / 255.0
            ml = src[xm, y] / 255.0
            mr = src[xp, y] / 255.0
            bl = src[xm, yp] / 255.0
            bc = src[x, yp] / 255.0
            br = src[xp, yp] / 255.0
            dx = (tr + 2.0 * mr + br) - (tl + 2.0 * ml + bl)
            dy = (bl + 2.0 * bc + br) - (tl + 2.0 * tc + tr)
            nx = -dx * strength
            ny = -dy * strength
            nz = 1.0
            inv = 1.0 / math.sqrt(nx * nx + ny * ny + nz * nz)
            dst[x, y] = (
                clamp((nx * inv * 0.5 + 0.5) * 255.0),
                clamp((ny * inv * 0.5 + 0.5) * 255.0),
                clamp((nz * inv * 0.5 + 0.5) * 255.0),
            )
    return out


def generate_oak_herringbone() -> None:
    size = 1024
    stave_w = 64
    stave_l = 256
    step = 128

    color = Image.new("RGB", (size, size), (176, 134, 92))
    height = Image.new("L", (size, size), 180)
    rough = Image.new("L", (size, size), 130)

    c_px = color.load()
    h_px = height.load()
    r_px = rough.load()

    def hash2(a: int, b: int) -> float:
        n = (a * 374761393 + b * 668265263) ^ (a * 1274126177)
        n = (n ^ (n >> 13)) * 1274126177
        return ((n ^ (n >> 16)) & 0xFFFF) / 65535.0

    palette = [
        (194, 152, 108),
        (184, 140, 96),
        (174, 130, 88),
        (202, 160, 118),
        (166, 122, 82),
        (189, 146, 102),
        (179, 136, 94),
    ]

    for y in range(size):
        for x in range(size):
            u = (x + y) % size
            v = (x - y) % size

            cell_u = u // stave_w
            cell_v = v // stave_w
            parity = (cell_u + cell_v) % 4

            band = (u // stave_w)
            is_a = (band % 2) == 0

            if is_a:
                local_w = u % stave_w
                shift_v = (band // 2) * stave_w
                vv = (v + shift_v) % size
                plank_idx = vv // stave_l
                local_l = vv % stave_l
                pid_a, pid_b = band % (size // stave_w), plank_idx % (size // stave_l)
            else:
                v_band = v // stave_w
                local_w = v % stave_w
                shift_u = (v_band // 2) * stave_w
                uu = (u + shift_u) % size
                plank_idx = uu // stave_l
                local_l = uu % stave_l
                pid_a, pid_b = (v_band % (size // stave_w)) + 97, plank_idx % (size // stave_l)

            base = palette[int(hash2(pid_a, pid_b) * len(palette)) % len(palette)]
            seed = hash2(pid_a * 7 + 3, pid_b * 11 + 5)

            grain_wave = math.sin((local_w * 0.42 + math.sin(local_l * 0.04 + seed * 12.0) * 2.2) + seed * 20.0)
            fine_grain = math.sin(local_w * 1.35 + local_l * 0.02 + seed * 31.0)
            cathedral = math.sin(math.hypot((local_w - stave_w * (0.3 + 0.4 * seed)) * 0.25, (local_l - stave_l * seed) * 0.04))
            grain = grain_wave * 9.0 + fine_grain * 4.0 + cathedral * 5.0

            edge_w = min(local_w, stave_w - 1 - local_w)
            edge_l = min(local_l, stave_l - 1 - local_l)
            edge = min(edge_w, edge_l)

            if edge <= 1:
                bevel = 0.48
                h_val = 42
                r_val = 218
            elif edge == 2:
                bevel = 0.80
                h_val = 128
                r_val = 165
            elif edge == 3:
                bevel = 0.94
                h_val = 168
                r_val = 135
            else:
                bevel = 1.0
                h_val = clamp(185 + grain * 1.4, 145, 225)
                r_val = clamp(118 + (seed - 0.5) * 26 - grain * 0.9, 82, 168)

            r = clamp((base[0] + grain) * bevel)
            g = clamp((base[1] + grain * 0.86) * bevel)
            b = clamp((base[2] + grain * 0.68) * bevel)
            c_px[x, y] = (r, g, b)
            h_px[x, y] = h_val
            r_px[x, y] = r_val

    normal = height_to_normal(height.filter(ImageFilter.GaussianBlur(0.5)), strength=2.6)
    color.save(os.path.join(OUT_DIR, "oak_herringbone_color.png"), optimize=True)
    normal.save(os.path.join(OUT_DIR, "oak_herringbone_normal.png"), optimize=True)
    rough.save(os.path.join(OUT_DIR, "oak_herringbone_rough.png"), optimize=True)


def generate_hallway_terrazzo() -> None:
    size = 1024
    tile = 256
    rng = random.Random(42)

    color = Image.new("RGB", (size, size), (42, 44, 52))
    height = Image.new("L", (size, size), 192)
    rough = Image.new("L", (size, size), 110)

    c_draw = ImageDraw.Draw(color)
    h_draw = ImageDraw.Draw(height)
    r_draw = ImageDraw.Draw(rough)

    tile_tones = [(44, 46, 54), (40, 42, 50), (47, 49, 57), (42, 44, 52)]
    for ty in range(4):
        for tx in range(4):
            tone = tile_tones[(ty * 3 + tx) % len(tile_tones)]
            x0, y0 = tx * tile, ty * tile
            c_draw.rectangle([x0, y0, x0 + tile - 1, y0 + tile - 1], fill=tone)
            rv = 104 + ((tx * 7 + ty * 13) % 18)
            r_draw.rectangle([x0, y0, x0 + tile - 1, y0 + tile - 1], fill=rv)

    chip_colors = [
        (78, 82, 94),
        (112, 108, 102),
        (146, 134, 118),
        (28, 30, 36),
        (64, 68, 80),
        (178, 166, 148),
    ]
    for _ in range(1600):
        cx = rng.randint(0, size - 1)
        cy = rng.randint(0, size - 1)
        rad = rng.uniform(2.0, 9.5)
        n_pts = rng.randint(4, 7)
        pts = []
        for k in range(n_pts):
            ang = (k / n_pts) * math.tau + rng.uniform(-0.3, 0.3)
            rr = rad * rng.uniform(0.55, 1.15)
            pts.append((cx + math.cos(ang) * rr, cy + math.sin(ang) * rr))
        col = rng.choice(chip_colors)
        chip_r = rng.randint(68, 102)
        for ox in (-size, 0, size):
            for oy in (-size, 0, size):
                if -20 <= cx + ox <= size + 20 and -20 <= cy + oy <= size + 20:
                    shifted = [(px + ox, py + oy) for px, py in pts]
                    c_draw.polygon(shifted, fill=col)
                    r_draw.polygon(shifted, fill=chip_r)
                    h_draw.polygon(shifted, fill=198)

    for i in range(4):
        p = i * tile
        c_draw.rectangle([0, p, size - 1, p + 3], fill=(24, 26, 32))
        c_draw.rectangle([p, 0, p + 3, size - 1], fill=(24, 26, 32))
        h_draw.rectangle([0, p, size - 1, p + 3], fill=55)
        h_draw.rectangle([p, 0, p + 3, size - 1], fill=55)
        r_draw.rectangle([0, p, size - 1, p + 3], fill=215)
        r_draw.rectangle([p, 0, p + 3, size - 1], fill=215)

    normal = height_to_normal(height.filter(ImageFilter.GaussianBlur(0.8)), strength=3.0)
    color.save(os.path.join(OUT_DIR, "hallway_terrazzo_color.png"), optimize=True)
    normal.save(os.path.join(OUT_DIR, "hallway_terrazzo_normal.png"), optimize=True)
    rough.save(os.path.join(OUT_DIR, "hallway_terrazzo_rough.png"), optimize=True)


def generate_park_grass() -> None:
    size = 512
    rng = random.Random(101)
    color = Image.new("RGB", (size, size), (56, 104, 62))
    height = Image.new("L", (size, size), 128)
    c_draw = ImageDraw.Draw(color)
    h_draw = ImageDraw.Draw(height)

    patches = [(48, 92, 54), (66, 118, 68), (52, 98, 58), (74, 126, 72), (44, 86, 50)]
    for _ in range(900):
        cx = rng.randint(0, size - 1)
        cy = rng.randint(0, size - 1)
        r = rng.randint(8, 34)
        col = rng.choice(patches)
        for ox in (-size, 0, size):
            for oy in (-size, 0, size):
                if -40 <= cx + ox <= size + 40 and -40 <= cy + oy <= size + 40:
                    c_draw.ellipse([cx + ox - r, cy + oy - r, cx + ox + r, cy + oy + r], fill=col)

    color = color.filter(ImageFilter.GaussianBlur(4.0))
    c_draw = ImageDraw.Draw(color)
    blades = [(84, 142, 76), (62, 114, 62), (96, 152, 82), (46, 88, 48)]
    for _ in range(5500):
        x = rng.randint(0, size - 1)
        y = rng.randint(0, size - 1)
        dx = rng.randint(-3, 3)
        dy = rng.randint(-7, -2)
        c_draw.line([(x, y), (x + dx, y + dy)], fill=rng.choice(blades), width=1)
        h_draw.line([(x, y), (x + dx, y + dy)], fill=rng.randint(145, 220), width=1)

    normal = height_to_normal(height.filter(ImageFilter.GaussianBlur(0.6)), strength=2.2)
    color.save(os.path.join(OUT_DIR, "park_grass_color.png"), optimize=True)
    normal.save(os.path.join(OUT_DIR, "park_grass_normal.png"), optimize=True)


if __name__ == "__main__":
    generate_oak_herringbone()
    generate_hallway_terrazzo()
    generate_park_grass()
    print("Generated PBR textures in", OUT_DIR)
