import { FACADE, type FacadeKind } from "./facadeShader.ts";
import { grown, type PackedGeometry } from "./kitFormat.ts";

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

export interface Heading {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly turn: number;
}

export interface PackedOutline {
  readonly position: Int16Array<ArrayBuffer>;
  readonly normal: Int8Array<ArrayBuffer>;
  readonly index: PackedGeometry["index"];
  readonly center: Point;
  readonly radius: number;
}

export interface PackedMasonry extends PackedOutline {
  readonly wall: Uint16Array<ArrayBuffer>;
  readonly style: Uint8Array<ArrayBuffer>;
  readonly plan: Uint16Array<ArrayBuffer>;
  readonly coarseCount: number;
}

export const FLAT: Plan = [1, 1, 0, 0];
export const BLANK: Plan = [99, 99, 1, 0];
export const QUOINED: Plan = [99, 99, 1, 1];
const PER_METRE = 512;
const SPOTS_PER_METRE = 512;
const PLAN_STEPS = 512;
const SEED_STEPS = 65535;
export const MASONRY_UNIT = 1 / PER_METRE;
export const UNPACK_WALL = `/ ${SPOTS_PER_METRE}.0`;
export const UNPACK_PLAN = `/ vec4(vec3(${PLAN_STEPS}.0), ${SEED_STEPS}.0)`;
const ROUND_INT16 = 0x10000 + 0.5;
const FINE_WIDTH = 0.1;
const ARCH_STEPS = 6;
const ARCH_COS = Float64Array.from({ length: ARCH_STEPS + 1 }, (_, i) => Math.cos(Math.PI * (1 - i / ARCH_STEPS)));
const ARCH_SIN = Float64Array.from({ length: ARCH_STEPS + 1 }, (_, i) => Math.sin(Math.PI * (1 - i / ARCH_STEPS)));

function pair(low: number, high: number): number {
  return (low + 0.5) | ((high + 0.5) << 16);
}

const FLAT_BAYS = pair(PLAN_STEPS, PLAN_STEPS);

export class Masonry {
  #originX = 0;
  #originZ = 0;
  #room = 1024;
  #position = new Int16Array(this.#room * 16);
  #normal = new Uint32Array(this.#room * 4);
  #wall = new Uint32Array(this.#room * 8);
  #style = new Uint32Array(this.#room * 4);
  #plan = new Uint32Array(this.#room * 8);
  #isFine = new Uint8Array(this.#room);
  #count = 0;
  #x = 0;
  #y = 0;
  #z = 0;
  #turn = 0;
  #cos = 1;
  #sin = 0;
  #lean = 0;

  clear(originX: number, originZ: number): void {
    this.#originX = originX;
    this.#originZ = originZ;
    this.#count = 0;
  }

  stand(x: number, y: number, z: number, turn: number): void {
    this.#x = x - this.#originX;
    this.#y = y;
    this.#z = z - this.#originZ;
    this.#turn = turn;
    this.#cos = Math.cos(turn);
    this.#sin = Math.sin(turn);
    this.#lean = 0;
  }

  at(x: number, y: number, z: number): Heading {
    const out = z + y * this.#lean;
    return {
      x: this.#originX + this.#x + x * this.#cos + out * this.#sin,
      y: this.#y + y,
      z: this.#originZ + this.#z - x * this.#sin + out * this.#cos,
      turn: this.#turn,
    };
  }

  within(x: number, y: number, z: number, turn: number, draw: () => void, lean = this.#lean): void {
    const [fromX, fromY, fromZ, fromTurn, cos, sin, fromLean] = [this.#x, this.#y, this.#z, this.#turn, this.#cos, this.#sin, this.#lean];
    const out = z + y * fromLean;
    this.#x = fromX + x * cos + out * sin;
    this.#y = fromY + y;
    this.#z = fromZ - x * sin + out * cos;
    this.#lean = lean;
    this.#turn = fromTurn + turn;
    this.#cos = Math.cos(this.#turn);
    this.#sin = Math.sin(this.#turn);
    draw();
    this.#x = fromX;
    this.#y = fromY;
    this.#z = fromZ;
    this.#turn = fromTurn;
    this.#cos = cos;
    this.#sin = sin;
    this.#lean = fromLean;
  }

  #grow(): void {
    this.#room *= 2;
    this.#position = grown(this.#position, new Int16Array(this.#room * 16));
    this.#normal = grown(this.#normal, new Uint32Array(this.#room * 4));
    this.#wall = grown(this.#wall, new Uint32Array(this.#room * 8));
    this.#style = grown(this.#style, new Uint32Array(this.#room * 4));
    this.#plan = grown(this.#plan, new Uint32Array(this.#room * 8));
    this.#isFine = grown(this.#isFine, new Uint8Array(this.#room));
  }

  #lay(
    ax: number, ay: number, az: number,
    bx: number, by: number, bz: number,
    cx: number, cy: number, cz: number,
    dx: number, dy: number, dz: number,
    kind: FacadeKind, color: number, plan: Plan,
  ): void {
    const width = Math.sqrt((bx - ax) * (bx - ax) + (by - ay) * (by - ay) + (bz - az) * (bz - az));
    const height = Math.sqrt((dx - ax) * (dx - ax) + (dy - ay) * (dy - ay) + (dz - az) * (dz - az));
    this.#mark(width, height, 0, 0, width, 0, width, height, 0, height);
    this.#isFine[this.#count] = width < FINE_WIDTH || height < FINE_WIDTH ? 1 : 0;
    this.#place(ax, ay, az, bx, by, bz, cx, cy, cz, dx, dy, dz, kind, color, plan);
  }

  #mark(w: number, h: number, au: number, av: number, bu: number, bv: number, cu: number, cv: number, du: number, dv: number): void {
    if (this.#count === this.#room) this.#grow();
    const wall = this.#wall;
    const at = this.#count * 8;
    const size = pair(w * SPOTS_PER_METRE, h * SPOTS_PER_METRE);
    wall[at] = pair(au * SPOTS_PER_METRE, av * SPOTS_PER_METRE);
    wall[at + 1] = size;
    wall[at + 2] = pair(bu * SPOTS_PER_METRE, bv * SPOTS_PER_METRE);
    wall[at + 3] = size;
    wall[at + 4] = pair(cu * SPOTS_PER_METRE, cv * SPOTS_PER_METRE);
    wall[at + 5] = size;
    wall[at + 6] = pair(du * SPOTS_PER_METRE, dv * SPOTS_PER_METRE);
    wall[at + 7] = size;
  }

  #place(
    ax: number, ay: number, az: number,
    bx: number, by: number, bz: number,
    cx: number, cy: number, cz: number,
    dx: number, dy: number, dz: number,
    kind: FacadeKind, color: number, plan: Plan,
  ): void {
    const quad = this.#count;
    this.#count = quad + 1;
    const east = this.#x * PER_METRE + ROUND_INT16;
    const up = this.#y * PER_METRE + ROUND_INT16;
    const south = this.#z * PER_METRE + ROUND_INT16;
    const cos = this.#cos;
    const sin = this.#sin;
    const lean = this.#lean;
    const cosine = cos * PER_METRE;
    const sine = sin * PER_METRE;
    const position = this.#position;
    const at = quad * 16;
    position[at] = (east + ax * cosine + (az + ay * lean) * sine) | 0;
    position[at + 1] = (up + ay * PER_METRE) | 0;
    position[at + 2] = (south - ax * sine + (az + ay * lean) * cosine) | 0;
    position[at + 4] = (east + bx * cosine + (bz + by * lean) * sine) | 0;
    position[at + 5] = (up + by * PER_METRE) | 0;
    position[at + 6] = (south - bx * sine + (bz + by * lean) * cosine) | 0;
    position[at + 8] = (east + cx * cosine + (cz + cy * lean) * sine) | 0;
    position[at + 9] = (up + cy * PER_METRE) | 0;
    position[at + 10] = (south - cx * sine + (cz + cy * lean) * cosine) | 0;
    position[at + 12] = (east + dx * cosine + (dz + dy * lean) * sine) | 0;
    position[at + 13] = (up + dy * PER_METRE) | 0;
    position[at + 14] = (south - dx * sine + (dz + dy * lean) * cosine) | 0;
    const nx = (cy - ay) * (dz - bz) - (cz - az) * (dy - by);
    const ny = (cz - az) * (dx - bx) - (cx - ax) * (dz - bz);
    const nz = (cx - ax) * (dy - by) - (cy - ay) * (dx - bx);
    const scale = 127 / Math.sqrt(nx * nx + ny * ny + nz * nz);
    const facing = (Math.round((nx * cos + nz * sin) * scale) & 255) | ((Math.round(ny * scale) & 255) << 8) | ((Math.round((nz * cos - nx * sin) * scale) & 255) << 16);
    const style = (color >> 16) | (color & 0xff00) | ((color & 255) << 16) | (FACADE[kind] << 24);
    const isFlat = plan === FLAT;
    const bays = isFlat ? FLAT_BAYS : pair(plan[0] * PLAN_STEPS, plan[1] * PLAN_STEPS);
    const seeds = isFlat ? 0 : pair(plan[2] * PLAN_STEPS, plan[3] * SEED_STEPS);
    const normal = this.#normal;
    const styles = this.#style;
    const plans = this.#plan;
    for (let vertex = quad * 4; vertex < quad * 4 + 4; vertex += 1) {
      normal[vertex] = facing;
      styles[vertex] = style;
      plans[vertex * 2] = bays;
      plans[vertex * 2 + 1] = seeds;
    }
  }

  face([a, b, c, d]: readonly [Point, Point, Point, Point], spots: readonly [Spot, Spot, Spot, Spot], size: Spot, { kind, color, plan = FLAT }: Finish): void {
    this.#mark(size[0], size[1], spots[0][0], spots[0][1], spots[1][0], spots[1][1], spots[2][0], spots[2][1], spots[3][0], spots[3][1]);
    this.#isFine[this.#count] = 0;
    this.#place(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2], d[0], d[1], d[2], kind, color, plan);
  }

  quad(a: Point, b: Point, c: Point, d: Point, kind: FacadeKind, color: number, plan: Plan = FLAT): void {
    this.#lay(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2], d[0], d[1], d[2], kind, color, plan);
  }

  upright(x0: number, x1: number, y0: number, y1: number, z: number, { kind, color, plan = FLAT }: Finish): void {
    this.#lay(x0, y0, z, x1, y0, z, x1, y1, z, x0, y1, z, kind, color, plan);
  }

  #patch({ x0, x1, y0, y1, z = 0 }: Wall, { kind, color, plan = FLAT }: Finish, left: number, low: number, right: number, high: number, leftTop: number, rightTop: number): void {
    this.#mark(x1 - x0, y1 - y0, left - x0, low - y0, right - x0, high - y0, right - x0, rightTop - y0, left - x0, leftTop - y0);
    this.#isFine[this.#count] = 0;
    this.#place(left, low, z, right, high, z, right, rightTop, z, left, leftTop, z, kind, color, plan);
  }

  #panel(wall: Wall, finish: Finish, left: number, right: number, low: number, high: number): void {
    if (right - left > 0.001 && high - low > 0.001) this.#patch(wall, finish, left, low, right, low, high, high);
  }

  pierced(wall: Wall, openings: readonly Opening[], finish: Finish, reveal: { readonly depth: number; readonly color: number } | null): void {
    const { x0, x1, y0, y1, z = 0 } = wall;
    const jamb = (ax: number, ay: number, bx: number, by: number) => {
      if (reveal) this.#lay(ax, ay, z, bx, by, z, bx, by, z - reveal.depth, ax, ay, z - reveal.depth, "plain", reveal.color, FLAT);
    };
    let from = x0;
    for (const { x, y, w, h, arch = 0 } of openings.toSorted((a, b) => a.x - b.x)) {
      const [left, right, top] = [x - w / 2, x + w / 2, y + h];
      const spring = top - arch;
      this.#panel(wall, finish, from, left, y0, y1);
      this.#panel(wall, finish, left, right, y0, y);
      jamb(left, y, left, spring);
      jamb(right, spring, right, y);
      jamb(right, y, left, y);
      if (arch > 0) {
        for (let i = 1; i <= ARCH_STEPS; i += 1) {
          const [ax, ay] = [x + (ARCH_COS[i - 1]! * w) / 2, spring + ARCH_SIN[i - 1]! * arch];
          const [bx, by] = [x + (ARCH_COS[i]! * w) / 2, spring + ARCH_SIN[i]! * arch];
          this.#patch(wall, finish, ax, ay, bx, by, y1, y1);
          jamb(ax, ay, bx, by);
        }
      } else {
        this.#panel(wall, finish, left, right, top, y1);
        jamb(left, top, right, top);
      }
      from = right;
    }
    this.#panel(wall, finish, from, x1, y0, y1);
  }

  relief(x: number, y: number, w: number, h: number, out: number, color: number, z = 0, kind: FacadeKind = "plain"): void {
    const x0 = x - w / 2;
    const x1 = x + w / 2;
    const y1 = y + h;
    const front = z + out;
    this.#lay(x0, y, front, x1, y, front, x1, y1, front, x0, y1, front, kind, color, FLAT);
    this.#lay(x1, y, front, x1, y, z, x1, y1, z, x1, y1, front, "plain", color, FLAT);
    this.#lay(x0, y, z, x0, y, front, x0, y1, front, x0, y1, z, "plain", color, FLAT);
    this.#lay(x0, y, z, x1, y, z, x1, y, front, x0, y, front, "plain", color, FLAT);
    if (out > FINE_WIDTH) this.#lay(x0, y1, front, x1, y1, front, x1, y1, z, x0, y1, z, "plain", color, FLAT);
  }

  lining({ x, y, w, h }: Opening, width: number, out: number, color: number): void {
    const [x0, x1, y1] = [x - w / 2, x + w / 2, y + h];
    const [a, b, top] = [x0 - width, x1 + width, y1 + width];
    this.#lay(a, y, out, x0, y, out, x0, y1, out, a, y1, out, "plain", color, FLAT);
    this.#lay(x1, y, out, b, y, out, b, y1, out, x1, y1, out, "plain", color, FLAT);
    this.#lay(a, y1, out, b, y1, out, b, top, out, a, top, out, "plain", color, FLAT);
    this.#lay(a, y, 0, a, y, out, a, top, out, a, top, 0, "plain", color, FLAT);
    this.#lay(b, y, out, b, y, 0, b, top, 0, b, top, out, "plain", color, FLAT);
    this.#lay(x0, y, out, x0, y, 0, x0, y1, 0, x0, y1, out, "plain", color, FLAT);
    this.#lay(x1, y, 0, x1, y, out, x1, y1, out, x1, y1, 0, "plain", color, FLAT);
    this.#lay(x0, y1, 0, x1, y1, 0, x1, y1, out, x0, y1, out, "plain", color, FLAT);
  }

  archway({ x, y, w, h, arch = 0 }: Opening, width: number, out: number, color: number, z = 0): void {
    const [half, spring, front] = [w / 2, y + h - arch, z + out];
    const [wide, high] = [half + width, arch > 0 ? arch + width : 0];
    for (let i = 1; i <= ARCH_STEPS; i += 1) {
      const [cosA, sinA, cosB, sinB] = [ARCH_COS[i - 1]!, ARCH_SIN[i - 1]!, ARCH_COS[i]!, ARCH_SIN[i]!];
      const [cx, cy, dx, dy] = [x + cosB * wide, spring + sinB * high, x + cosA * wide, spring + sinA * high];
      this.#lay(x + cosA * half, spring + sinA * arch, front, x + cosB * half, spring + sinB * arch, front, cx, cy, front, dx, dy, front, "plain", color, FLAT);
      this.#lay(dx, dy, front, cx, cy, front, cx, cy, z, dx, dy, z, "plain", color, FLAT);
    }
  }

  beam([ax, ay]: Spot, [bx, by]: Spot, width: number, out: number, color: number, z = 0): void {
    const half = width / 2 / Math.sqrt((bx - ax) * (bx - ax) + (by - ay) * (by - ay));
    const nx = (ay - by) * half;
    const ny = (bx - ax) * half;
    const front = z + out;
    this.#lay(ax - nx, ay - ny, front, bx - nx, by - ny, front, bx + nx, by + ny, front, ax + nx, ay + ny, front, "plain", color, FLAT);
    this.#lay(ax + nx, ay + ny, front, bx + nx, by + ny, front, bx + nx, by + ny, z, ax + nx, ay + ny, z, "plain", color, FLAT);
    this.#lay(ax - nx, ay - ny, z, bx - nx, by - ny, z, bx - nx, by - ny, front, ax - nx, ay - ny, front, "plain", color, FLAT);
  }

  walls(x0: number, x1: number, z0: number, z1: number, y0: number, y1: number, front: Finish | null, side: Finish, back: Finish): void {
    if (front) this.upright(x0, x1, y0, y1, z1, front);
    const plan = side.plan ?? FLAT;
    this.#lay(x1, y0, z1, x1, y0, z0, x1, y1, z0, x1, y1, z1, side.kind, side.color, plan);
    this.#lay(x0, y0, z0, x0, y0, z1, x0, y1, z1, x0, y1, z0, side.kind, side.color, plan);
    this.#lay(x1, y0, z0, x0, y0, z0, x0, y1, z0, x1, y1, z0, back.kind, back.color, back.plan ?? FLAT);
  }

  box(x: number, y: number, z: number, w: number, h: number, d: number, color: number, kind: FacadeKind = "plain", top: FacadeKind = kind): void {
    const x0 = x - w / 2;
    const x1 = x + w / 2;
    const z0 = z - d / 2;
    const z1 = z + d / 2;
    const y1 = y + h;
    this.#lay(x0, y, z1, x1, y, z1, x1, y1, z1, x0, y1, z1, kind, color, FLAT);
    this.#lay(x1, y, z1, x1, y, z0, x1, y1, z0, x1, y1, z1, kind, color, FLAT);
    this.#lay(x0, y, z0, x0, y, z1, x0, y1, z1, x0, y1, z0, kind, color, FLAT);
    this.#lay(x1, y, z0, x0, y, z0, x0, y1, z0, x1, y1, z0, kind, color, FLAT);
    this.#lay(x0, y1, z1, x1, y1, z1, x1, y1, z0, x0, y1, z0, top, color, FLAT);
    this.#lay(x0, y, z0, x1, y, z0, x1, y, z1, x0, y, z1, "plain", color, FLAT);
  }

  tube(x: number, y: number, z: number, h: number, low: number, high: number, sides: number, color: number, isCapped = true): void {
    const top = y + h;
    let [sinA, cosA] = [0, 1];
    for (let i = 1; i <= sides; i += 1) {
      const angle = (i / sides) * Math.PI * 2;
      const [sinB, cosB] = [Math.sin(angle), Math.cos(angle)];
      const [ax, az, bx, bz] = [x + sinA * high, z + cosA * high, x + sinB * high, z + cosB * high];
      this.#lay(x + sinA * low, y, z + cosA * low, x + sinB * low, y, z + cosB * low, bx, top, bz, ax, top, az, "plain", color, FLAT);
      if (isCapped && high > 0.02) this.#lay(x, top, z, ax, top, az, bx, top, bz, x, top, z, "plain", color, FLAT);
      [sinA, cosA] = [sinB, cosB];
    }
  }

  outline(): PackedOutline {
    return { ...this.#shape(), index: this.#order().index };
  }

  pack(): PackedMasonry {
    const vertices = this.#count * 4;
    return {
      ...this.#shape(),
      ...this.#order(),
      wall: new Uint16Array(this.#wall.slice(0, vertices * 2).buffer),
      style: new Uint8Array(this.#style.slice(0, vertices).buffer),
      plan: new Uint16Array(this.#plan.slice(0, vertices * 2).buffer),
    };
  }

  #shape(): Omit<PackedOutline, "index"> {
    const position = this.#position.slice(0, this.#count * 16);
    let [west, low, north] = [32767, 32767, 32767];
    let [east, high, south] = [-32768, -32768, -32768];
    for (let at = 0; at < position.length; at += 4) {
      const x = position[at]!;
      const y = position[at + 1]!;
      const z = position[at + 2]!;
      if (x < west) west = x;
      if (x > east) east = x;
      if (y < low) low = y;
      if (y > high) high = y;
      if (z < north) north = z;
      if (z > south) south = z;
    }
    const center: Point = [(west + east) / 2, (low + high) / 2, (north + south) / 2];
    const radius = Math.sqrt((east - west) ** 2 + (high - low) ** 2 + (south - north) ** 2) / 2;
    return { position, normal: new Int8Array(this.#normal.slice(0, this.#count * 4).buffer), center, radius };
  }

  #order(): Pick<PackedMasonry, "index" | "coarseCount"> {
    const count = this.#count;
    const index = count * 4 < 65536 ? new Uint16Array(count * 6) : new Uint32Array(count * 6);
    let to = 0;
    let coarseCount = 0;
    for (const fine of [0, 1]) {
      for (let quad = 0; quad < count; quad += 1) {
        if (this.#isFine[quad] !== fine) continue;
        const first = quad * 4;
        index[to] = first;
        index[to + 1] = first + 1;
        index[to + 2] = first + 2;
        index[to + 3] = first;
        index[to + 4] = first + 2;
        index[to + 5] = first + 3;
        to += 6;
      }
      if (fine === 0) coarseCount = to;
    }
    return { index, coarseCount };
  }
}
