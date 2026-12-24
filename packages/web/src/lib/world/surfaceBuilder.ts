import { Color } from "three";
import type { GroundPainter, Quad, SurfaceKind } from "./plan.ts";

export const SURFACE = {
  flat: 0,
  lawn: 1,
  asphalt: 2,
  pavers: 3,
  herringbone: 4,
  gravel: 5,
  oak: 6,
  tile: 7,
  arcade: 8,
  rug: 9,
  deck: 10,
  water: 11,
  soil: 12,
  checker: 13,
  court: 14,
  skate: 15,
} as const satisfies Record<SurfaceKind, number>;

export interface PackedSurface {
  readonly position: Float32Array<ArrayBuffer>;
  readonly normal: Float32Array<ArrayBuffer>;
  readonly tone: Float32Array<ArrayBuffer>;
  readonly local: Float32Array<ArrayBuffer>;
  readonly index: Uint16Array<ArrayBuffer>;
  readonly drawOrder: number;
}

export class SurfaceBuilder implements GroundPainter {
  readonly #position: number[] = [];
  readonly #normal: number[] = [];
  readonly #tone: number[] = [];
  readonly #local: number[] = [];
  readonly #index: number[] = [];
  readonly #color = new Color();
  readonly #drawOrder: number;
  readonly #holes: Quad[] = [];

  constructor(drawOrder: number) {
    this.#drawOrder = drawOrder;
  }

  #vertex(x: number, y: number, z: number, nx: number, ny: number, nz: number, u: number, v: number, halfU: number, halfV: number, kind: SurfaceKind): number {
    this.#position.push(x, y, z);
    this.#normal.push(nx, ny, nz);
    this.#tone.push(this.#color.r, this.#color.g, this.#color.b, SURFACE[kind]);
    this.#local.push(u, v, halfU, halfV);
    return this.#position.length / 3 - 1;
  }

  rect(q: Quad, y: number, kind: SurfaceKind, color: number, curb = 0): this {
    this.#color.set(color);
    const cx = (q.x0 + q.x1) / 2;
    const cz = (q.z0 + q.z1) / 2;
    const hw = (q.x1 - q.x0) / 2;
    const hd = (q.z1 - q.z0) / 2;
    const corners = [[-hw, -hd], [-hw, hd], [hw, hd], [hw, -hd]] as const;
    const [a, b, c, d] = corners.map(([u, v]) => this.#vertex(cx + u, y, cz + v, 0, 1, 0, u, v, hw, hd, kind)) as [number, number, number, number];
    this.#index.push(a, b, c, a, c, d);
    if (curb === 0) return this;
    this.#color.multiplyScalar(0.78);
    corners.forEach(([u, v], i) => {
      const [nu, nv] = corners[(i + 1) % 4]!;
      const nx = Math.sign(nu + u);
      const nz = Math.sign(nv + v);
      const ring = [[u, v, y - curb], [nu, nv, y - curb], [nu, nv, y], [u, v, y]] as const;
      const [p, r, s, t] = ring.map(([lu, lv, ly]) => this.#vertex(cx + lu, ly, cz + lv, nx, 0, nz, 0, 0, 1, 1, "flat")) as [number, number, number, number];
      this.#index.push(p, r, s, p, s, t);
    });
    return this;
  }

  disc(x: number, z: number, rx: number, rz: number, y: number, kind: SurfaceKind, color: number, wobble = 0, turn = 0): this {
    this.#color.set(color);
    const center = this.#vertex(x, y, z, 0, 1, 0, 0, 0, rx, rz, kind);
    const steps = 44;
    for (let i = 0; i <= steps; i += 1) {
      const a = (i / steps) * Math.PI * 2;
      const r = 1 + wobble * (Math.sin(a * 2 + turn) * 0.6 + Math.sin(a * 3 + turn * 2.3) * 0.4);
      const u = Math.cos(a) * rx * r;
      const v = Math.sin(a) * rz * r;
      const at = this.#vertex(x + u, y, z + v, 0, 1, 0, u / r, v / r, rx, rz, kind);
      if (i > 0) this.#index.push(center, at, at - 1);
    }
    return this;
  }

  path(points: readonly (readonly [number, number])[], width: number, y: number, kind: SurfaceKind, color: number): this {
    this.#color.set(color);
    let length = 0;
    points.forEach(([x, z], i) => {
      const [px, pz] = points[Math.max(0, i - 1)]!;
      const [qx, qz] = points[Math.min(points.length - 1, i + 1)]!;
      const span = Math.hypot(qx - px, qz - pz);
      const nx = -(qz - pz) / span;
      const nz = (qx - px) / span;
      if (i > 0) length += Math.hypot(x - px, z - pz);
      const left = this.#vertex(x + (nx * width) / 2, y, z + (nz * width) / 2, 0, 1, 0, length, -width / 2, 1000, width / 2, kind);
      this.#vertex(x - (nx * width) / 2, y, z - (nz * width) / 2, 0, 1, 0, length, width / 2, 1000, width / 2, kind);
      if (i > 0) this.#index.push(left - 2, left, left - 1, left - 1, left, left + 1);
    });
    return this;
  }

  strip(near: readonly (readonly [number, number])[], far: readonly (readonly [number, number])[], y: number, kind: SurfaceKind, color: number, curb = 0): this {
    this.#color.set(color);
    const rows = near.map(([x, z], i) => {
      const [fx, fz] = far[i]!;
      return [this.#vertex(x, y, z, 0, 1, 0, 0, 0, 1000, 1000, kind), this.#vertex(fx, y, fz, 0, 1, 0, 0, 0, 1000, 1000, kind)] as const;
    });
    for (let i = 1; i < rows.length; i += 1) {
      const [a, b] = rows[i - 1]!;
      const [c, d] = rows[i]!;
      this.#index.push(a, c, b, b, c, d);
    }
    if (curb === 0) return this;
    this.#color.multiplyScalar(0.78);
    for (const [line, side] of [[near, -1], [far, 1]] as const) {
      for (let i = 1; i < line.length; i += 1) {
        const [x0, z0] = line[i - 1]!;
        const [x1, z1] = line[i]!;
        const span = Math.hypot(x1 - x0, z1 - z0);
        const nx = (side * (z1 - z0)) / span;
        const nz = (-side * (x1 - x0)) / span;
        const [a, b, c, d] = ([[x0, z0, y], [x1, z1, y], [x1, z1, y - curb], [x0, z0, y - curb]] as const).map(([x, z, h]) =>
          this.#vertex(x, h, z, nx, 0, nz, 0, 0, 1, 1, "flat"),
        ) as [number, number, number, number];
        if (side === 1) this.#index.push(a, b, c, a, c, d);
        else this.#index.push(a, c, b, a, d, c);
      }
    }
    return this;
  }

  field(q: Quad, cell: number, heightAt: (x: number, z: number) => number, kind: SurfaceKind, color: number): this {
    this.#color.set(color);
    const first = this.#position.length / 3;
    const columns = Math.max(1, Math.round((q.x1 - q.x0) / cell));
    const rows = Math.max(1, Math.round((q.z1 - q.z0) / cell));
    for (let j = 0; j <= rows; j += 1) {
      for (let i = 0; i <= columns; i += 1) {
        const x = q.x0 + ((q.x1 - q.x0) * i) / columns;
        const z = q.z0 + ((q.z1 - q.z0) * j) / rows;
        const e = 0.8;
        const nx = heightAt(x - e, z) - heightAt(x + e, z);
        const nz = heightAt(x, z - e) - heightAt(x, z + e);
        const n = Math.hypot(nx, 2 * e, nz);
        this.#vertex(x, heightAt(x, z), z, nx / n, (2 * e) / n, nz / n, 0, 0, 1000, 1000, kind);
      }
    }
    const row = columns + 1;
    for (let j = 0; j < rows; j += 1) {
      for (let i = 0; i < columns; i += 1) {
        const a = first + j * row + i;
        this.#index.push(a, a + row, a + row + 1, a, a + row + 1, a + 1);
      }
    }
    return this;
  }

  dig(hole: Quad): void {
    this.#holes.push(hole);
  }

  #between(a: number, b: number, share: number): number {
    const add = (values: number[], size: number) => {
      for (let i = 0; i < size; i += 1) values.push(values[a * size + i]! + (values[b * size + i]! - values[a * size + i]!) * share);
    };
    add(this.#position, 3);
    add(this.#normal, 3);
    add(this.#tone, 4);
    add(this.#local, 4);
    return this.#position.length / 3 - 1;
  }

  #cut(corners: readonly number[], axis: 0 | 2, limit: number): readonly [below: number[], above: number[]] {
    const [below, above]: [number[], number[]] = [[], []];
    corners.forEach((corner, i) => {
      const next = corners[(i + 1) % corners.length]!;
      const [from, to] = [this.#position[corner * 3 + axis]! - limit, this.#position[next * 3 + axis]! - limit];
      if (from <= 0) below.push(corner);
      if (from >= 0) above.push(corner);
      if (from * to >= 0) return;
      const crossing = this.#between(corner, next, from / (from - to));
      below.push(crossing);
      above.push(crossing);
    });
    return [below, above];
  }

  #openHole({ x0, x1, z0, z1 }: Quad): void {
    const kept: number[] = [];
    const keep = (corners: readonly number[]) => {
      for (let i = 2; i < corners.length; i += 1) kept.push(corners[0]!, corners[i - 1]!, corners[i]!);
    };
    const index = this.#index.splice(0);
    for (let i = 0; i < index.length; i += 3) {
      const triangle = index.slice(i, i + 3);
      const [xs, zs] = ([0, 2] as const).map((axis) => triangle.map((corner) => this.#position[corner * 3 + axis]!)) as [number[], number[]];
      if (Math.max(...xs) <= x0 || Math.min(...xs) >= x1 || Math.max(...zs) <= z0 || Math.min(...zs) >= z1) {
        keep(triangle);
        continue;
      }
      const [west, pastWest] = this.#cut(triangle, 0, x0);
      const [across, east] = this.#cut(pastWest, 0, x1);
      const [north, pastNorth] = this.#cut(across, 2, z0);
      const [, south] = this.#cut(pastNorth, 2, z1);
      for (const part of [west, east, north, south]) keep(part);
    }
    for (const corner of kept) this.#index.push(corner);
  }

  pack(): PackedSurface {
    for (const hole of this.#holes) this.#openHole(hole);
    return {
      position: new Float32Array(this.#position),
      normal: new Float32Array(this.#normal),
      tone: new Float32Array(this.#tone),
      local: new Float32Array(this.#local),
      index: new Uint16Array(this.#index),
      drawOrder: this.#drawOrder,
    };
  }
}
