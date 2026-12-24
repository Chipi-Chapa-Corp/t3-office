import * as THREE from "three";
import { KIT_UNIT, LEAF_CORNERS, MATTE_CODE, type PackedGeometry, packGeometry, packSkin } from "./kitFormat.ts";

export type Vec = readonly [number, number, number];

export const PAINT_CODE = 237;
export const GLOW_CODE = 215;

const tint = new THREE.Color();

export function mix(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function blend(a: number, b: number, t: number): number {
  const channel = (shift: number) => Math.round(mix((a >> shift) & 255, (b >> shift) & 255, Math.max(0, Math.min(1, t))));
  return (channel(16) << 16) | (channel(8) << 8) | channel(0);
}

export function unit([x, y, z]: Vec): Vec {
  const n = Math.hypot(x, y, z) || 1;
  return [x / n, y / n, z / n];
}

export function cross(a: Vec, b: Vec): Vec {
  return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
}

export function along(p: Vec, d: Vec, t: number): Vec {
  return [p[0] + d[0] * t, p[1] + d[1] * t, p[2] + d[2] * t];
}

export class Sculptor {
  readonly #position: number[] = [];
  readonly #normal: number[] = [];
  readonly #tone: number[] = [];
  readonly #index: number[] = [];
  code = MATTE_CODE;
  skin = 0;

  vertex(p: Vec, n: Vec, color: number, sway = 0): number {
    this.#position.push(p[0], p[1], p[2], 0);
    this.#normal.push(n[0], n[1], n[2], this.skin / 127);
    tint.setHex(color, THREE.LinearSRGBColorSpace);
    this.#tone.push(tint.r, tint.g, tint.b, sway > 0 ? (MATTE_CODE + Math.round(Math.min(1, sway) * 15)) / 255 : this.code / 255);
    return this.#position.length / 4 - 1;
  }

  triangle(a: number, b: number, c: number): void {
    this.#index.push(a, b, c);
  }

  card(x: number, y: number, z: number, half: number, nx: number, ny: number, nz: number, color: number, skin: number, code: number): void {
    const first = this.#position.length / 4;
    LEAF_CORNERS.forEach(([u, v], corner) => {
      this.#position.push(((x + (u * half) / 2) * KIT_UNIT) / 32767, ((y + v * half) * KIT_UNIT) / 32767, ((z + (u * half) / 2) * KIT_UNIT) / 32767, 0);
      this.#normal.push(nx / 127, ny / 127, nz / 127, packSkin(skin + corner) / 127);
      this.#tone.push((color >> 16) / 255, ((color >> 8) & 255) / 255, (color & 255) / 255, code / 255);
    });
    this.#index.push(first, first + 1, first + 2, first, first + 2, first + 3);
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
      const row = Array.from({ length: sides + 1 }, (_, i) => {
        const a = (i / sides) * Math.PI * 2;
        const n: Vec = [right[0] * Math.cos(a) + front[0] * Math.sin(a), right[1] * Math.cos(a) + front[1] * Math.sin(a), right[2] * Math.cos(a) + front[2] * Math.sin(a)];
        const r = radii[ring]! * (1 + lobes * Math.max(0, Math.cos(a * 5)) * Math.max(0, 1 - ring / 2));
        return this.vertex(along(p, n, r), n, color(ring, i % sides), sway(ring));
      });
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
      const row = Array.from({ length: sides + 1 }, (_, i) => {
        const a = (i / sides) * Math.PI * 2;
        const n: Vec = [Math.cos(a) * flat, y, -Math.sin(a) * flat];
        const k = wobble([Math.cos(a) * flat, y, -Math.sin((i % sides) / sides * Math.PI * 2) * flat]);
        return this.vertex([center[0] + n[0] * radius[0] * k, center[1] + y * radius[1] * k, center[2] + n[2] * radius[2] * k], unit([n[0] / radius[0], n[1] / radius[1], n[2] / radius[2]]), color(y * 0.5 + 0.5), sway);
      });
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
    return packGeometry(
      Int16Array.from(this.#position, (v) => Math.round((v / KIT_UNIT) * 32767)),
      Int8Array.from(this.#normal, (v) => Math.round(v * 127)),
      Uint8Array.from(this.#tone, (v) => Math.round(v * 255)),
      this.#index,
    );
  }
}
