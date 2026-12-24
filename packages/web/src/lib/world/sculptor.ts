import { grown, LEAF_CORNERS, MATTE_CODE, type PackedGeometry, packIndex, packSkin, TO_UNIT } from "./kitFormat.ts";

export type Vec = readonly [number, number, number];

export const PAINT_CODE = 237;
export const LACQUER_CODE = 230;
export const GLOW_CODE = 215;
export const CHROME_CODE = 205;
export const LAMP_CODES = { parked: 210, brake: 211, left: 212, right: 213 } as const;

export function mix(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function blend(a: number, b: number, t: number): number {
  const share = Math.max(0, Math.min(1, t));
  const red = mix(a >> 16, b >> 16, share);
  const green = mix((a >> 8) & 255, (b >> 8) & 255, share);
  const blue = mix(a & 255, b & 255, share);
  return (Math.round(red) << 16) | (Math.round(green) << 8) | Math.round(blue);
}

export function unit([x, y, z]: Vec): Vec {
  const n = Math.sqrt(x * x + y * y + z * z) || 1;
  return [x / n, y / n, z / n];
}

export function cross(a: Vec, b: Vec): Vec {
  return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
}

export function along(p: Vec, d: Vec, t: number): Vec {
  return [p[0] + d[0] * t, p[1] + d[1] * t, p[2] + d[2] * t];
}

export class Sculptor {
  #position = new Int16Array(1024 * 4);
  #normal = new Int8Array(1024 * 4);
  #tone = new Uint8Array(1024 * 4);
  #index = new Uint32Array(4096);
  #count = 0;
  #cornerCount = 0;
  code = MATTE_CODE;
  skin = 0;

  #makeRoom(vertices: number): void {
    const size = this.#position.length;
    if ((this.#count + vertices) * 4 <= size) return;
    this.#position = grown(this.#position, new Int16Array(size * 2));
    this.#normal = grown(this.#normal, new Int8Array(size * 2));
    this.#tone = grown(this.#tone, new Uint8Array(size * 2));
  }

  vertex(p: Vec, n: Vec, color: number, sway = 0): number {
    this.#makeRoom(1);
    const at = this.#count * 4;
    this.#position[at] = Math.round(p[0] * TO_UNIT);
    this.#position[at + 1] = Math.round(p[1] * TO_UNIT);
    this.#position[at + 2] = Math.round(p[2] * TO_UNIT);
    this.#normal[at] = Math.round(n[0] * 127);
    this.#normal[at + 1] = Math.round(n[1] * 127);
    this.#normal[at + 2] = Math.round(n[2] * 127);
    this.#normal[at + 3] = packSkin(this.skin);
    this.#tone[at] = color >> 16;
    this.#tone[at + 1] = color >> 8;
    this.#tone[at + 2] = color;
    this.#tone[at + 3] = sway > 0 ? MATTE_CODE + Math.round(Math.min(1, sway) * 15) : this.code;
    this.#count += 1;
    return this.#count - 1;
  }

  triangle(a: number, b: number, c: number): void {
    if (a === b || b === c || c === a) return;
    const at = this.#cornerCount;
    if (at + 3 > this.#index.length) this.#index = grown(this.#index, new Uint32Array(this.#index.length * 2));
    this.#index[at] = a;
    this.#index[at + 1] = b;
    this.#index[at + 2] = c;
    this.#cornerCount = at + 3;
  }

  card(x: number, y: number, z: number, half: number, nx: number, ny: number, nz: number, color: number, skin: number, code: number): void {
    this.#makeRoom(4);
    const first = this.#count;
    for (let corner = 0; corner < 4; corner += 1) {
      const at = (first + corner) * 4;
      const across = (LEAF_CORNERS[corner]![0] * half) / 2;
      this.#position[at] = x + across;
      this.#position[at + 1] = y + LEAF_CORNERS[corner]![1] * half;
      this.#position[at + 2] = z + across;
      this.#normal[at] = nx;
      this.#normal[at + 1] = ny;
      this.#normal[at + 2] = nz;
      this.#normal[at + 3] = packSkin(skin + corner);
      this.#tone[at] = color >> 16;
      this.#tone[at + 1] = color >> 8;
      this.#tone[at + 2] = color;
      this.#tone[at + 3] = code;
    }
    this.#count += 4;
    this.triangle(first, first + 1, first + 2);
    this.triangle(first, first + 2, first + 3);
  }

  face(points: readonly Vec[], color: number | readonly number[], sway = 0): void {
    const [a, b, c] = points as [Vec, Vec, Vec];
    const n = unit(cross([b[0] - a[0], b[1] - a[1], b[2] - a[2]], [c[0] - a[0], c[1] - a[1], c[2] - a[2]]));
    const ids = points.map((p, i) => this.vertex(p, n, typeof color === "number" ? color : color[i]!, sway));
    for (let i = 2; i < ids.length; i += 1) this.triangle(ids[0]!, ids[i - 1]!, ids[i]!);
  }

  box(x: number, y: number, z: number, w: number, h: number, d: number, color: number): void {
    const [x0, x1, y0, y1, z0, z1] = [x - w / 2, x + w / 2, y, y + h, z - d / 2, z + d / 2];
    const low = blend(color, 0, 0.12);
    this.face([[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]], [low, low, color, color]);
    this.face([[x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0]], [low, low, color, color]);
    this.face([[x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1]], [low, low, color, color]);
    this.face([[x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]], [low, low, color, color]);
    this.face([[x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0]], color);
    this.face([[x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]], low);
  }

  tube(path: readonly Vec[], radii: readonly number[], sides: number, color: (ring: number, side: number) => number, sway: (ring: number) => number = () => 0, lobes = 0): void {
    let previous: number[] = [];
    path.forEach((p, ring) => {
      const next = path[Math.min(path.length - 1, ring + 1)]!;
      const last = path[Math.max(0, ring - 1)]!;
      const axis = unit([next[0] - last[0], next[1] - last[1], next[2] - last[2]]);
      const right = unit(cross(Math.abs(axis[1]) > 0.95 ? [1, 0, 0] : [0, 1, 0], axis));
      const front = cross(axis, right);
      const row = Array.from({ length: sides }, (_, i) => {
        const a = (i / sides) * Math.PI * 2;
        const n: Vec = [right[0] * Math.cos(a) + front[0] * Math.sin(a), right[1] * Math.cos(a) + front[1] * Math.sin(a), right[2] * Math.cos(a) + front[2] * Math.sin(a)];
        const r = radii[ring]! * (1 + lobes * Math.max(0, Math.cos(a * 5)) * Math.max(0, 1 - ring / 2));
        return this.vertex(along(p, n, r), n, color(ring, i), sway(ring));
      });
      row.push(row[0]!);
      for (let i = 0; i < sides && previous.length > 0; i += 1) {
        this.triangle(previous[i]!, previous[i + 1]!, row[i + 1]!);
        this.triangle(previous[i]!, row[i + 1]!, row[i]!);
      }
      previous = row;
    });
  }

  dome(center: Vec, radius: Vec, rings: number, sides: number, color: (up: number) => number, wobble: (n: Vec) => number = () => 1, from = -1, sway = 0): void {
    let previous: number[] = [];
    for (let j = 0; j <= rings; j += 1) {
      const y = mix(from, 1, j / rings);
      const flat = Math.sqrt(Math.max(0, 1 - y * y));
      const row = Array.from({ length: flat === 0 ? 1 : sides }, (_, i) => {
        const a = (i / sides) * Math.PI * 2;
        const n: Vec = [Math.cos(a) * flat, y, -Math.sin(a) * flat];
        const k = wobble(n);
        return this.vertex([center[0] + n[0] * radius[0] * k, center[1] + y * radius[1] * k, center[2] + n[2] * radius[2] * k], unit([n[0] / radius[0], n[1] / radius[1], n[2] / radius[2]]), color(y * 0.5 + 0.5), sway);
      });
      while (row.length <= sides) row.push(row[0]!);
      for (let i = 0; i < sides && previous.length > 0; i += 1) {
        this.triangle(previous[i]!, previous[i + 1]!, row[i + 1]!);
        this.triangle(previous[i]!, row[i + 1]!, row[i]!);
      }
      previous = row;
    }
  }

  leaf(root: Vec, direction: Vec, facing: Vec, length: number, width: number, normal: Vec, low: number, high: number, sway: number): void {
    const side = unit(cross(direction, facing));
    const middle = along(root, direction, length * 0.45);
    const lift = along(middle, facing, length * 0.1);
    const a = this.vertex(root, normal, low, sway);
    const b = this.vertex(along(lift, side, width / 2), normal, blend(low, high, 0.55), sway);
    const c = this.vertex(along(root, direction, length), normal, high, sway);
    const d = this.vertex(along(lift, side, -width / 2), normal, blend(low, high, 0.75), sway);
    this.triangle(a, b, c);
    this.triangle(a, c, d);
  }

  build(): PackedGeometry {
    const end = this.#count * 4;
    return {
      position: this.#position.slice(0, end),
      normal: this.#normal.slice(0, end),
      tone: this.#tone.slice(0, end),
      index: packIndex(this.#index.subarray(0, this.#cornerCount), this.#count),
    };
  }
}
