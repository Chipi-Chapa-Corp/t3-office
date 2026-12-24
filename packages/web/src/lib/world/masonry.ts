import * as THREE from "three";
import { FACADE, type FacadeKind } from "./facadeShader.ts";

export type Point = readonly [number, number, number];
export type Plan = readonly [number, number, number, number];
type Spot = readonly [number, number];

export interface Finish {
  readonly kind: FacadeKind;
  readonly color: number;
  readonly plan?: Plan;
}

export interface Opening {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
  readonly arch?: number;
}

export interface Wall {
  readonly x0: number;
  readonly x1: number;
  readonly y0: number;
  readonly y1: number;
  readonly z?: number;
}

export const FLAT: Plan = [1, 1, 0, 0];
export const BLANK: Plan = [99, 99, 1, 0];
const ARCH_STEPS = 8;

interface Stance {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly turn: number;
}

export function archPoints({ x, y, w, h, arch = 0 }: Opening, grow = 0): Spot[] {
  const half = w / 2 + grow;
  const spring = y + h - arch;
  const rise = arch + (arch > 0 ? grow : 0);
  return Array.from({ length: ARCH_STEPS + 1 }, (_, i) => {
    const angle = Math.PI * (1 - i / ARCH_STEPS);
    return [x + Math.cos(angle) * half, spring + Math.sin(angle) * rise];
  });
}

export class Masonry {
  readonly #position: number[] = [];
  readonly #normal: number[] = [];
  readonly #wall: number[] = [];
  readonly #style: number[] = [];
  readonly #plan: number[] = [];
  readonly #index: number[] = [];
  readonly #tint = new THREE.Color();
  #stance: Stance = { x: 0, y: 0, z: 0, turn: 0 };

  get isEmpty(): boolean {
    return this.#index.length === 0;
  }

  stand(x: number, y: number, z: number, turn: number): void {
    this.#stance = { x, y, z, turn };
  }

  within(x: number, y: number, z: number, turn: number, draw: () => void): void {
    const outer = this.#stance;
    const [cos, sin] = [Math.cos(outer.turn), Math.sin(outer.turn)];
    this.stand(outer.x + x * cos + z * sin, outer.y + y, outer.z - x * sin + z * cos, outer.turn + turn);
    draw();
    this.#stance = outer;
  }

  face(corners: readonly [Point, Point, Point, Point], spots: readonly [Spot, Spot, Spot, Spot], size: Spot, { kind, color, plan = FLAT }: Finish): void {
    const [a, b, , d] = corners;
    const c = corners[2];
    const [ux, uy, uz] = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    const [vx, vy, vz] = [d[0] - b[0], d[1] - b[1], d[2] - b[2]];
    const [nx, ny, nz] = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx];
    const n = Math.hypot(nx, ny, nz);
    const { x, y, z, turn } = this.#stance;
    const [cos, sin] = [Math.cos(turn), Math.sin(turn)];
    this.#tint.set(color);
    const first = this.#position.length / 3;
    corners.forEach(([px, py, pz], i) => {
      this.#position.push(x + px * cos + pz * sin, y + py, z - px * sin + pz * cos);
      this.#normal.push((nx * cos + nz * sin) / n, ny / n, (nz * cos - nx * sin) / n);
      this.#wall.push(...spots[i]!, ...size);
      this.#style.push(this.#tint.r, this.#tint.g, this.#tint.b, FACADE[kind]);
      this.#plan.push(...plan);
    });
    this.#index.push(first, first + 1, first + 2, first, first + 2, first + 3);
  }

  quad(a: Point, b: Point, c: Point, d: Point, kind: FacadeKind, color: number, plan: Plan = FLAT): void {
    const width = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    const height = Math.hypot(d[0] - a[0], d[1] - a[1], d[2] - a[2]);
    this.face([a, b, c, d], [[0, 0], [width, 0], [width, height], [0, height]], [width, height], { kind, color, plan });
  }

  upright(x0: number, x1: number, y0: number, y1: number, z: number, finish: Finish): void {
    this.quad([x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z], finish.kind, finish.color, finish.plan);
  }

  pierced(wall: Wall, openings: readonly Opening[], finish: Finish, reveal: { readonly depth: number; readonly color: number } | null): void {
    const { x0, x1, y0, y1, z = 0 } = wall;
    const size: Spot = [x1 - x0, y1 - y0];
    const patch = (corners: readonly [Spot, Spot, Spot, Spot]) => {
      const [a, b, c, d] = corners;
      const at = ([x, y]: Spot): Point => [x, y, z];
      const spot = ([x, y]: Spot): Spot => [x - x0, y - y0];
      this.face([at(a), at(b), at(c), at(d)], [spot(a), spot(b), spot(c), spot(d)], size, finish);
    };
    const rect = (left: number, right: number, low: number, high: number) => {
      if (right - left > 0.001 && high - low > 0.001) patch([[left, low], [right, low], [right, high], [left, high]]);
    };
    let from = x0;
    for (const opening of openings.toSorted((a, b) => a.x - b.x)) {
      const { x, y, w, h, arch = 0 } = opening;
      const [left, right, top] = [x - w / 2, x + w / 2, y + h];
      rect(from, left, y0, y1);
      rect(left, right, y0, y);
      const side = (a: Spot, b: Spot) => {
        if (reveal) this.quad([...a, z], [...b, z], [...b, z - reveal.depth], [...a, z - reveal.depth], "plain", reveal.color);
      };
      side([left, y], [left, top - arch]);
      side([right, top - arch], [right, y]);
      side([right, y], [left, y]);
      if (arch > 0) {
        const curve = archPoints(opening);
        for (let i = 1; i < curve.length; i += 1) {
          const [a, b] = [curve[i - 1]!, curve[i]!];
          patch([a, b, [b[0], y1], [a[0], y1]]);
          side(a, b);
        }
      } else {
        rect(left, right, top, y1);
        side([left, top], [right, top]);
      }
      from = right;
    }
    rect(from, x1, y0, y1);
  }

  relief(x: number, y: number, w: number, h: number, out: number, color: number, z = 0, kind: FacadeKind = "plain"): void {
    const [x0, x1, y1, front] = [x - w / 2, x + w / 2, y + h, z + out];
    this.quad([x0, y, front], [x1, y, front], [x1, y1, front], [x0, y1, front], kind, color);
    this.quad([x1, y, front], [x1, y, z], [x1, y1, z], [x1, y1, front], "plain", color);
    this.quad([x0, y, z], [x0, y, front], [x0, y1, front], [x0, y1, z], "plain", color);
    this.quad([x0, y1, front], [x1, y1, front], [x1, y1, z], [x0, y1, z], "plain", color);
    this.quad([x0, y, z], [x1, y, z], [x1, y, front], [x0, y, front], "plain", color);
  }

  archway(opening: Opening, width: number, out: number, color: number, z = 0): void {
    const [inner, outer] = [archPoints(opening), archPoints(opening, width)];
    const front = z + out;
    for (let i = 1; i < inner.length; i += 1) {
      const [a, b, c, d] = [inner[i - 1]!, inner[i]!, outer[i]!, outer[i - 1]!];
      this.quad([...a, front], [...b, front], [...c, front], [...d, front], "plain", color);
      this.quad([...d, front], [...c, front], [...c, z], [...d, z], "plain", color);
    }
  }

  beam([ax, ay]: Spot, [bx, by]: Spot, width: number, out: number, color: number, z = 0): void {
    const length = Math.hypot(bx - ax, by - ay);
    const [nx, ny] = [((ay - by) / length) * (width / 2), ((bx - ax) / length) * (width / 2)];
    const front = z + out;
    const [p, q, r, s] = [[ax - nx, ay - ny], [bx - nx, by - ny], [bx + nx, by + ny], [ax + nx, ay + ny]] as const;
    this.quad([...p, front], [...q, front], [...r, front], [...s, front], "plain", color);
    this.quad([...s, front], [...r, front], [...r, z], [...s, z], "plain", color);
    this.quad([...p, z], [...q, z], [...q, front], [...p, front], "plain", color);
  }

  walls(x0: number, x1: number, z0: number, z1: number, y0: number, y1: number, front: Finish | null, side: Finish, back: Finish): void {
    if (front) this.upright(x0, x1, y0, y1, z1, front);
    this.quad([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], side.kind, side.color, side.plan);
    this.quad([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], side.kind, side.color, side.plan);
    this.quad([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], back.kind, back.color, back.plan);
  }

  box(x: number, y: number, z: number, w: number, h: number, d: number, color: number, kind: FacadeKind = "plain", top: FacadeKind = kind): void {
    const [x0, x1, z0, z1] = [x - w / 2, x + w / 2, z - d / 2, z + d / 2];
    const finish = { kind, color };
    this.walls(x0, x1, z0, z1, y, y + h, finish, finish, finish);
    this.quad([x0, y + h, z1], [x1, y + h, z1], [x1, y + h, z0], [x0, y + h, z0], top, color);
    this.quad([x0, y, z0], [x1, y, z0], [x1, y, z1], [x0, y, z1], "plain", color);
  }

  tube(x: number, y: number, z: number, h: number, low: number, high: number, sides: number, color: number, isCapped = true): void {
    for (let i = 0; i < sides; i += 1) {
      const a = (i / sides) * Math.PI * 2;
      const b = ((i + 1) / sides) * Math.PI * 2;
      const at = (angle: number, r: number, level: number): Point => [x + Math.sin(angle) * r, level, z + Math.cos(angle) * r];
      this.quad(at(a, low, y), at(b, low, y), at(b, high, y + h), at(a, high, y + h), "plain", color);
      if (isCapped && high > 0.02) this.quad([x, y + h, z], at(a, high, y + h), at(b, high, y + h), [x, y + h, z], "plain", color);
    }
  }

  build(): THREE.BufferGeometry {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(this.#position, 3));
    geometry.setAttribute("normal", new THREE.Float32BufferAttribute(this.#normal, 3));
    geometry.setAttribute("wall", new THREE.Float32BufferAttribute(this.#wall, 4));
    geometry.setAttribute("style", new THREE.Float32BufferAttribute(this.#style, 4));
    geometry.setAttribute("plan", new THREE.Float32BufferAttribute(this.#plan, 4));
    geometry.setIndex(this.#index);
    return geometry;
  }
}
