import { FACADE, type FacadeKind, NIGHT } from "./facadeShader.ts";
import { edgeReach, FLAT_BAYS, type PackedMasonry, type PackedOutline, pair, PLAN_STEPS, QuadStore, type Reach, spot } from "./quadStore.ts";
import { PER_METRE, Stance } from "./stance.ts";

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
export const QUOINED: Plan = [99, 99, 1, 1];
const SEED_STEPS = 65535;
export const MASONRY_UNIT = 1 / PER_METRE;
export const UNPACK_PLAN = `/ vec4(vec3(${PLAN_STEPS}.0), ${SEED_STEPS}.0)`;
const THIN = 0.1;
const ARCH_STEPS = 6;
const ARCH_COS = Float64Array.from({ length: ARCH_STEPS + 1 }, (_, i) => Math.cos(Math.PI * (1 - i / ARCH_STEPS)));
const ARCH_SIN = Float64Array.from({ length: ARCH_STEPS + 1 }, (_, i) => Math.sin(Math.PI * (1 - i / ARCH_STEPS)));

export function fromLeft(a: Opening, b: Opening): number {
  return a.x - b.x;
}

function lookOf(kind: FacadeKind, color: number): number {
  const paint = (color >> 16) | (color & 0xff00) | ((color & 255) << 16);
  return kind === "plain" ? paint : paint | (FACADE[kind] << 24);
}

function baysOf(plan: Plan): number {
  return plan === FLAT ? FLAT_BAYS : pair(plan[0] * PLAN_STEPS, plan[1] * PLAN_STEPS);
}

const UNGLAZED: ReadonlySet<FacadeKind> = new Set(["brick", "stucco", "stone", "clapboard"]);

function baysOfBlock(kind: FacadeKind): number {
  return baysOf(UNGLAZED.has(kind) ? BLANK : FLAT);
}

function seedsOf(plan: Plan): number {
  return plan === FLAT ? 0 : pair(plan[2] * PLAN_STEPS, plan[3] * SEED_STEPS);
}

export class Masonry {
  readonly #stance: Stance;
  readonly #store: QuadStore;

  constructor(stance: Stance, room = 1024) {
    this.#stance = stance;
    this.#store = new QuadStore(room);
  }

  open(): void {
    this.#store.open();
  }

  lightAtNight(night: keyof typeof NIGHT): void {
    this.#store.night = NIGHT[night] << 24;
  }

  indoors(draw: () => void): void {
    this.#store.plainKind = FACADE.inside << 24;
    draw();
    this.#store.plainKind = 0;
  }

  pack(): PackedMasonry {
    return this.#store.pack();
  }

  outline(): PackedOutline {
    return this.#store.outline();
  }

  within(x: number, y: number, z: number, turn: number, draw: () => void, lean?: number): void {
    this.#stance.within(x, y, z, turn, draw, lean);
  }

  #lay(
    ax: number, ay: number, az: number,
    bx: number, by: number, bz: number,
    cx: number, cy: number, cz: number,
    dx: number, dy: number, dz: number,
    look: number, bays = FLAT_BAYS, seeds = 0, reach?: Reach,
  ): void {
    this.#place(ax, ay, az, bx, by, bz, cx, cy, cz, dx, dy, dz);
    const width = Math.sqrt((bx - ax) * (bx - ax) + (by - ay) * (by - ay) + (bz - az) * (bz - az));
    const height = Math.sqrt((dx - ax) * (dx - ax) + (dy - ay) * (dy - ay) + (dz - az) * (dz - az));
    this.#store.put(0, 1, 2, 3, width, height, this.#facing(cx - ax, cy - ay, cz - az, dx - bx, dy - by, dz - bz), look, bays, seeds, reach);
  }

  #place(
    ax: number, ay: number, az: number,
    bx: number, by: number, bz: number,
    cx: number, cy: number, cz: number,
    dx: number, dy: number, dz: number,
  ): void {
    const stance = this.#stance;
    const store = this.#store;
    store.mark(0, stance, ax, ay, az);
    store.mark(1, stance, bx, by, bz);
    store.mark(2, stance, cx, cy, cz);
    store.mark(3, stance, dx, dy, dz);
  }

  #facing(px: number, py: number, pz: number, qx: number, qy: number, qz: number): number {
    const nx = py * qz - pz * qy;
    const ny = pz * qx - px * qz;
    const nz = px * qy - py * qx;
    const scale = 127 / Math.sqrt(nx * nx + ny * ny + nz * nz);
    return this.#stance.facing(nx * scale, ny * scale, nz * scale);
  }

  #sheet(x0: number, x1: number, y0: number, y1: number, z: number, look: number, bays = FLAT_BAYS, seeds = 0): void {
    this.#place(x0, y0, z, x1, y0, z, x1, y1, z, x0, y1, z);
    this.#store.put(0, 1, 2, 3, x1 - x0, y1 - y0, this.#stance.front, look, bays, seeds);
  }

  #block(x0: number, x1: number, y0: number, y1: number, z0: number, z1: number): void {
    const stance = this.#stance;
    const store = this.#store;
    store.mark(0, stance, x0, y0, z1);
    store.mark(1, stance, x1, y0, z1);
    store.mark(2, stance, x1, y1, z1);
    store.mark(3, stance, x0, y1, z1);
    store.mark(4, stance, x0, y0, z0);
    store.mark(5, stance, x1, y0, z0);
    store.mark(6, stance, x1, y1, z0);
    store.mark(7, stance, x0, y1, z0);
  }

  face([a, b, c, d]: readonly [Point, Point, Point, Point], spots: readonly [Spot, Spot, Spot, Spot], size: Spot, { kind, color, plan = FLAT }: Finish): void {
    this.#place(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2], d[0], d[1], d[2]);
    const facing = this.#facing(c[0] - a[0], c[1] - a[1], c[2] - a[2], d[0] - b[0], d[1] - b[1], d[2] - b[2]);
    this.#store.spread(spot(size[0], size[1]), spot(spots[0][0], spots[0][1]), spot(spots[1][0], spots[1][1]), spot(spots[2][0], spots[2][1]), spot(spots[3][0], spots[3][1]), facing, lookOf(kind, color), baysOf(plan), seedsOf(plan));
  }

  quad(a: Point, b: Point, c: Point, d: Point, kind: FacadeKind, color: number, plan: Plan = FLAT): void {
    this.#lay(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2], d[0], d[1], d[2], lookOf(kind, color), baysOf(plan), seedsOf(plan));
  }

  upright(x0: number, x1: number, y0: number, y1: number, z: number, { kind, color, plan = FLAT }: Finish): void {
    this.#sheet(x0, x1, y0, y1, z, lookOf(kind, color), baysOf(plan), seedsOf(plan));
  }

  #patch(x0: number, y0: number, size: number, z: number, look: number, bays: number, seeds: number, left: number, low: number, right: number, high: number, leftTop: number, rightTop: number): void {
    this.#place(left, low, z, right, high, z, right, rightTop, z, left, leftTop, z);
    this.#store.spread(size, spot(left - x0, low - y0), spot(right - x0, high - y0), spot(right - x0, rightTop - y0), spot(left - x0, leftTop - y0), this.#stance.front, look, bays, seeds);
  }

  pierced({ x0, x1, y0, y1, z = 0 }: Wall, openings: readonly Opening[], { kind, color, plan = FLAT }: Finish, reveal: { readonly depth: number; readonly color: number } | null): void {
    const look = lookOf(kind, color);
    const bays = baysOf(plan);
    const seeds = seedsOf(plan);
    const size = spot(x1 - x0, y1 - y0);
    const panel = (left: number, right: number, low: number, high: number) => {
      if (right - left > 0.001 && high - low > 0.001) this.#patch(x0, y0, size, z, look, bays, seeds, left, low, right, low, high, high);
    };
    let from = x0;
    for (let at = 0; at < openings.length; at += 1) {
      const { x, y, w, h, arch = 0 } = openings[at]!;
      const left = x - w / 2;
      const right = x + w / 2;
      const top = y + h;
      const spring = top - arch;
      panel(from, left, y0, y1);
      panel(left, right, y0, y);
      if (arch === 0) panel(left, right, top, y1);
      for (let i = 1; arch > 0 && i <= ARCH_STEPS; i += 1) {
        this.#patch(x0, y0, size, z, look, bays, seeds, x + (ARCH_COS[i - 1]! * w) / 2, spring + ARCH_SIN[i - 1]! * arch, x + (ARCH_COS[i]! * w) / 2, spring + ARCH_SIN[i]! * arch, y1, y1);
      }
      if (reveal) this.#jambs(left, right, y, spring, x, arch, z, reveal.depth, lookOf("plain", reveal.color));
      from = right;
    }
    panel(from, x1, y0, y1);
  }

  #jambs(left: number, right: number, y: number, spring: number, x: number, arch: number, z: number, depth: number, look: number): void {
    const store = this.#store;
    const stance = this.#stance;
    const wide = right - left;
    const high = spring - y;
    this.#block(left, right, y, spring, z - depth, z);
    store.edge(0, 3, 7, 4, high, depth, depth, stance.left, look);
    store.edge(2, 1, 5, 6, high, depth, depth, stance.right, look);
    store.edge(1, 0, 4, 5, wide, depth, depth, Stance.DOWN, look);
    if (arch === 0) return store.edge(3, 2, 6, 7, wide, depth, depth, Stance.UP, look);
    const side = edgeReach(depth, 1, 1);
    for (let i = 1; i <= ARCH_STEPS; i += 1) {
      const ax = x + (ARCH_COS[i - 1]! * wide) / 2;
      const ay = spring + ARCH_SIN[i - 1]! * arch;
      const bx = x + (ARCH_COS[i]! * wide) / 2;
      const by = spring + ARCH_SIN[i]! * arch;
      this.#lay(ax, ay, z, bx, by, z, bx, by, z - depth, ax, ay, z - depth, look, FLAT_BAYS, 0, side);
    }
  }

  relief(x: number, y: number, w: number, h: number, out: number, color: number, z = 0, kind: FacadeKind = "plain"): void {
    const x0 = x - w / 2;
    const x1 = x + w / 2;
    const y1 = y + h;
    const front = z + out;
    const wide = x1 - x0;
    const high = y1 - y;
    const deep = front - z;
    const plain = lookOf("plain", color);
    const store = this.#store;
    const stance = this.#stance;
    this.#block(x0, x1, y, y1, z, front);
    store.put(0, 1, 2, 3, wide, high, stance.front, lookOf(kind, color), baysOfBlock(kind));
    store.edge(1, 5, 6, 2, deep, high, deep, stance.right, plain);
    store.edge(4, 0, 3, 7, deep, high, deep, stance.left, plain);
    store.edge(4, 5, 1, 0, wide, deep, deep, Stance.DOWN, plain);
    if (out > THIN) store.edge(3, 2, 6, 7, wide, deep, deep, Stance.UP, plain);
  }

  lining({ x, y, w, h }: Opening, width: number, out: number, color: number): void {
    const x0 = x - w / 2;
    const x1 = x + w / 2;
    const y1 = y + h;
    const a = x0 - width;
    const b = x1 + width;
    const top = y1 + width;
    const plain = lookOf("plain", color);
    const store = this.#store;
    const stance = this.#stance;
    this.#block(a, b, y, top, 0, out);
    store.edge(4, 0, 3, 7, out, top - y, out, stance.left, plain);
    store.edge(1, 5, 6, 2, out, top - y, out, stance.right, plain);
    store.mark(8, stance, x0, y, out);
    store.mark(9, stance, x1, y, out);
    store.mark(10, stance, x1, y1, out);
    store.mark(11, stance, x0, y1, out);
    store.mark(12, stance, x0, y, 0);
    store.mark(13, stance, x1, y, 0);
    store.mark(14, stance, x1, y1, 0);
    store.mark(15, stance, x0, y1, 0);
    store.mark(16, stance, a, y1, out);
    store.mark(17, stance, b, y1, out);
    store.put(0, 8, 11, 16, x0 - a, y1 - y, stance.front, plain);
    store.put(9, 1, 17, 10, b - x1, y1 - y, stance.front, plain);
    store.put(16, 17, 2, 3, b - a, top - y1, stance.front, plain);
    store.edge(8, 12, 15, 11, out, y1 - y, out, stance.right, plain);
    store.edge(13, 9, 10, 14, out, y1 - y, out, stance.left, plain);
    store.edge(15, 14, 10, 11, x1 - x0, out, out, Stance.DOWN, plain);
  }

  archway({ x, y, w, h, arch = 0 }: Opening, width: number, out: number, color: number, z = 0): void {
    const half = w / 2;
    const spring = y + h - arch;
    const front = z + out;
    const wide = half + width;
    const high = arch > 0 ? arch + width : 0;
    const plain = lookOf("plain", color);
    const side = edgeReach(out, 1, 1);
    for (let i = 1; i <= ARCH_STEPS; i += 1) {
      const cosA = ARCH_COS[i - 1]!;
      const sinA = ARCH_SIN[i - 1]!;
      const cosB = ARCH_COS[i]!;
      const sinB = ARCH_SIN[i]!;
      const cx = x + cosB * wide;
      const cy = spring + sinB * high;
      const dx = x + cosA * wide;
      const dy = spring + sinA * high;
      this.#lay(x + cosA * half, spring + sinA * arch, front, x + cosB * half, spring + sinB * arch, front, cx, cy, front, dx, dy, front, plain);
      this.#lay(dx, dy, front, cx, cy, front, cx, cy, z, dx, dy, z, plain, FLAT_BAYS, 0, side);
      if (out > THIN) this.#lay(x + cosB * half, spring + sinB * arch, front, x + cosA * half, spring + sinA * arch, front, x + cosA * half, spring + sinA * arch, z, x + cosB * half, spring + sinB * arch, z, plain, FLAT_BAYS, 0, side);
    }
  }

  beam([ax, ay]: Spot, [bx, by]: Spot, width: number, out: number, color: number, z = 0): void {
    const half = width / 2 / Math.sqrt((bx - ax) * (bx - ax) + (by - ay) * (by - ay));
    const nx = (ay - by) * half;
    const ny = (bx - ax) * half;
    const plain = lookOf("plain", color);
    const side = edgeReach(out, 1, 1);
    const front = z + out;
    this.#lay(ax - nx, ay - ny, front, bx - nx, by - ny, front, bx + nx, by + ny, front, ax + nx, ay + ny, front, plain, FLAT_BAYS, 0, 0);
    this.#lay(ax + nx, ay + ny, front, bx + nx, by + ny, front, bx + nx, by + ny, z, ax + nx, ay + ny, z, plain, FLAT_BAYS, 0, side);
    this.#lay(ax - nx, ay - ny, z, bx - nx, by - ny, z, bx - nx, by - ny, front, ax - nx, ay - ny, front, plain, FLAT_BAYS, 0, side);
  }

  walls(x0: number, x1: number, z0: number, z1: number, y0: number, y1: number, front: Finish | null, side: Finish, back: Finish | null): void {
    if (front) this.upright(x0, x1, y0, y1, z1, front);
    this.#block(x0, x1, y0, y1, z0, z1);
    const { right, left, back: rear } = this.#stance;
    const [wide, high, deep] = [x1 - x0, y1 - y0, z1 - z0];
    const { plan = FLAT } = side;
    const [look, bays, seeds] = [lookOf(side.kind, side.color), baysOf(plan), seedsOf(plan)];
    this.#store.put(1, 5, 6, 2, deep, high, right, look, bays, seeds);
    this.#store.put(4, 0, 3, 7, deep, high, left, look, bays, seeds);
    if (!back) return;
    const { plan: backPlan = FLAT } = back;
    this.#store.put(5, 4, 7, 6, wide, high, rear, lookOf(back.kind, back.color), baysOf(backPlan), seedsOf(backPlan));
  }

  box(x: number, y: number, z: number, w: number, h: number, d: number, color: number, kind: FacadeKind = "plain", top: FacadeKind = kind): void {
    const x0 = x - w / 2;
    const x1 = x + w / 2;
    const y1 = y + h;
    const z0 = z - d / 2;
    const z1 = z + d / 2;
    this.#block(x0, x1, y, y1, z0, z1);
    const { front, right, left, back } = this.#stance;
    const wide = x1 - x0;
    const high = y1 - y;
    const deep = z1 - z0;
    const [look, bays] = [lookOf(kind, color), baysOfBlock(kind)];
    this.#store.put(0, 1, 2, 3, wide, high, front, look, bays);
    this.#store.put(1, 5, 6, 2, deep, high, right, look, bays);
    this.#store.put(4, 0, 3, 7, deep, high, left, look, bays);
    this.#store.put(5, 4, 7, 6, wide, high, back, look, bays);
    this.#store.put(3, 2, 6, 7, wide, deep, Stance.UP, lookOf(top, color));
    this.#store.put(4, 5, 1, 0, wide, deep, Stance.DOWN, lookOf("plain", color));
  }

  tube(x: number, y: number, z: number, h: number, low: number, high: number, sides: number, color: number, isCapped = true): void {
    const plain = lookOf("plain", color);
    const top = y + h;
    let sinA = 0;
    let cosA = 1;
    for (let i = 1; i <= sides; i += 1) {
      const angle = (i / sides) * Math.PI * 2;
      const sinB = Math.sin(angle);
      const cosB = Math.cos(angle);
      const ax = x + sinA * high;
      const az = z + cosA * high;
      const bx = x + sinB * high;
      const bz = z + cosB * high;
      this.#lay(x + sinA * low, y, z + cosA * low, x + sinB * low, y, z + cosB * low, bx, top, bz, ax, top, az, plain);
      if (isCapped && high > 0.02) this.#lay(x, top, z, ax, top, az, bx, top, bz, x, top, z, plain);
      sinA = sinB;
      cosA = cosB;
    }
  }
}
