import type { SolidShape } from "@t3-office/protocol";
import * as THREE from "three";
import { assemble } from "./assembly.ts";
import { Draft } from "./draft.ts";
import { ballForm, boxForm, circleOf, type Form, sidesFor } from "./forms.ts";
import type { GoodKind } from "../things/goodKinds.ts";
import { measureGood } from "./goodShape.ts";
import { MATTE_CODE, type PackedGeometry, STILL_LEAF } from "./kitFormat.ts";
import { advanceOf, STROKES, widthOfText } from "./lettering.ts";
import { type Axis, longestSide, type Material, materialCode, turnedAxis } from "./materials.ts";
import { Mesh, type Skin } from "./mesh.ts";
import { seeded } from "./random.ts";
import { blend, GLOW_CODE, PAINT_CODE, type Vec } from "./sculptor.ts";

const TAU = Math.PI * 2;
const GLASS_CODE = 100;
const GLASS_SHADES = 90;
const CREASE = 42;
const UNTURNED: Vec = [0, 0, 0];
const UNSTRETCHED: Vec = [1, 1, 1];
const IN_PLACE = new THREE.Matrix4();
const MIRROR = new THREE.Matrix4().makeScale(-1, 1, 1);
const BALLS = [{ slack: 0.0022, least: 6, most: 12, sketched: 6 }, { slack: 0.0012, least: 8, most: 22, sketched: 9 }, { slack: 0.0007, least: 10, most: 32, sketched: 14 }] as const;
const TURNED = { slack: 0.0015, least: 8, most: 40 } as const;
const DRAWN = { slack: 0.0015, least: 5, most: 16 } as const;
const HOOPED = { slack: 0.0015, most: 64 } as const;
const FACETED = 6;
const ARRIS = { share: 0.1, most: 0.005 } as const;
const CORNER_STEPS = [0.009, 0.022, 0.06] as const;
const SCATTER = 7919;
const SHARPEST = 0.5;
const PILLOW_ROWS = 8;
export const PINCH = 0.07;

let isDetailed = false;

export function inDetail<Carved>(carve: () => Carved): Carved {
  isDetailed = true;
  try {
    return carve();
  } finally {
    isDetailed = false;
  }
}

function headingOf(from: Vec, to: Vec): readonly [ahead: number, up: number] {
  const [ahead, up] = [to[0] - from[0], to[2] - from[2]];
  const length = Math.hypot(ahead, up);
  return [ahead / length, up / length];
}

const draft = new Draft();
const local = new THREE.Matrix4();
const world = new THREE.Matrix4();
const facing = new THREE.Matrix3();
const move = new THREE.Vector3();
const spin = new THREE.Quaternion();
const angles = new THREE.Euler();
const size = new THREE.Vector3();

export interface Finish {
  readonly foot?: number;
  readonly glow?: boolean;
  readonly paint?: boolean;
  readonly glass?: boolean;
  readonly sway?: number;
  readonly smooth?: number;
  readonly turn?: Vec;
  readonly code?: number;
  readonly of?: Material;
  readonly grain?: Axis;
}

export interface Patch {
  readonly corners: readonly number[];
  readonly skin: Skin;
}

interface Noted {
  readonly kind: GoodKind;
  readonly start: number;
  readonly count: number;
  readonly isHalf: boolean;
  readonly frame: THREE.Matrix4;
}

function place(at: Vec, turn: Vec = UNTURNED, stretch: Vec = UNSTRETCHED): THREE.Matrix4 {
  if (turn === UNTURNED && stretch === UNSTRETCHED) return local.makeTranslation(at[0], at[1], at[2]);
  spin.setFromEuler(angles.set(turn[0], turn[1], turn[2], "ZYX"));
  return local.compose(move.set(at[0], at[1], at[2]), spin, size.set(stretch[0], stretch[1], stretch[2]));
}

function arrisOf(thinnest: number): number {
  return isDetailed ? Math.min(ARRIS.most, thinnest * ARRIS.share) : 0;
}

function widthOf(stretch: Vec = UNSTRETCHED): number {
  return Math.max(stretch[0], stretch[1], stretch[2]);
}

function turnedSides(facets: number, radius: number): number {
  return !isDetailed || facets <= FACETED ? facets : sidesFor(radius, TURNED.slack, TURNED.least, TURNED.most);
}

function trace({ corners, ends }: Form): void {
  for (let face = 0, i = 0; face < ends.length; face += 1) {
    for (; i < ends[face]!; i += 1) draft.corner(corners[i]!);
    draft.close();
  }
}

function join(low: number, high: number, sides: number): void {
  for (let i = 0; i < sides; i += 1) {
    const j = i + 1 === sides ? 0 : i + 1;
    draft.quad(low + i, low + j, high + j, high + i);
  }
}

export class Carver {
  #dice: () => number;
  readonly #mesh = new Mesh();
  readonly #reach: number;
  readonly #stack: THREE.Matrix4[];
  readonly #goods: Noted[] = [];
  #model: { readonly kind: GoodKind; readonly scale: number } | null = null;
  #solids: readonly SolidShape[] | null = null;
  #isLackingSole = false;
  #isGood = false;
  #caster: Carver | null = null;
  #trim: Carver | null = null;
  #half: Mesh | null = null;
  #isMirrored = false;

  constructor(seed: number, reach = 0.7, stack = [new THREE.Matrix4()]) {
    this.#dice = seeded(seed);
    this.#reach = reach;
    this.#stack = stack;
  }

  readonly random = (): number => this.#dice();

  closeUp(draw: () => void, outline: () => void = () => undefined): void {
    const dice = this.#dice;
    this.#dice = seeded(1 + (this.#mesh.cornerCount + (this.#half?.cornerCount ?? 0)) * SCATTER);
    (isDetailed ? draw : outline)();
    this.#dice = dice;
  }

  get caster(): Carver {
    this.#caster ??= new Carver(1, 0, this.#stack);
    return this.#caster;
  }

  get trim(): Carver {
    this.#trim ??= new Carver(1, 0, this.#stack);
    return this.#trim;
  }

  mirrored(draw: () => void): void {
    const wasMirrored = this.#isMirrored;
    this.#isMirrored = true;
    draw();
    this.#isMirrored = wasMirrored;
  }

  at(at: Vec, turn: Vec, draw: () => void, scale = 1): void {
    this.#stack.push(this.#stack.at(-1)!.clone().multiply(place(at, turn, [scale, scale, scale])));
    draw();
    this.#stack.pop();
  }

  good(kind: GoodKind, draw: () => void, turn: Vec = UNTURNED): void {
    const [start, startOfHalf] = [this.#mesh.cornerCount, this.#half?.cornerCount ?? 0];
    this.#isLackingSole = this.#isGood = true;
    draw();
    this.#isLackingSole = this.#isGood = false;
    const count = this.#mesh.cornerCount - start;
    const frame = this.#stack.at(-1)!.clone().multiply(place([0, 0, 0], turn));
    this.#goods.push(count > 0 ? { kind, start, count, isHalf: false, frame } : { kind, start: startOfHalf, count: this.#half!.cornerCount - startOfHalf, isHalf: true, frame });
  }

  asModel(kind: GoodKind, scale: number): this {
    this.#model = { kind, scale };
    return this;
  }

  box(dimensions: Vec, at: Vec, color: number, bevel = 0, finish: Finish & { readonly taper?: number } = {}): void {
    const x = dimensions[0] / 2;
    const y = dimensions[1] / 2;
    const z = dimensions[2] / 2;
    const thinnest = Math.min(dimensions[0], dimensions[1], dimensions[2]);
    const round = bevel > 0 ? Math.min(bevel, thinnest * 0.49) : arrisOf(thinnest);
    const taper = finish.taper ?? 1;
    const slopeX = 2 * x * (1 - taper);
    const slopeY = 2 * y * (1 - taper);
    const rise = 2 * (dimensions[2] - 2 * round);
    const form = boxForm(round === 0 ? 0 : isDetailed ? 1 + CORNER_STEPS.filter((least) => round >= least).length : 1);
    draft.clear(true);
    for (let corner = 0; corner < 8; corner += 1) {
      const sx = corner & 1 ? 1 : -1;
      const sy = corner & 2 ? 1 : -1;
      const sz = corner & 4 ? 1 : -1;
      const narrow = sz > 0 ? taper : 1;
      for (const [dx, dy, dz] of form.directions) {
        const point = draft.point(sx * (x - round * (1 - dx)) * narrow, sy * (y - round * (1 - dy)) * narrow, sz * (z - round * (1 - dz)));
        draft.normal(point, sx * dx * rise, sy * dy * rise, sz * dz * rise + dx * slopeX + dy * slopeY);
      }
    }
    trace(form);
    this.#emit(place(at, finish.turn), color, finish);
  }

  quad(width: number, height: number, at: Vec, color: number, finish: Finish = {}): void {
    const [x, z] = [width / 2, height / 2];
    draft.clear();
    draft.point(-x, 0, -z);
    draft.point(x, 0, -z);
    draft.point(x, 0, z);
    draft.point(-x, 0, z);
    draft.quad(0, 1, 2, 3);
    this.#emit(place(at, finish.turn), color, finish);
  }

  lathe(profile: readonly (readonly [number, number])[], at: Vec, color: number, facets: number, finish: Finish & { readonly stretch?: Vec; readonly isOpen?: boolean } = {}): void {
    const sides = turnedSides(facets, profile.reduce((widest, [r]) => Math.max(widest, r), 0) * widthOf(finish.stretch));
    const circle = circleOf(sides);
    draft.clear();
    let below = -1;
    let isBelowPole = false;
    for (let k = 0; k < profile.length; k += 1) {
      const [r, z] = profile[k]!;
      if (k > 0 && Math.hypot(r - profile[k - 1]![0], z - profile[k - 1]![1]) <= 1e-5) continue;
      const isPole = r < 1e-4;
      const ring = draft.pointCount;
      if (isPole) draft.point(r, 0, z);
      else for (let i = 0; i < sides; i += 1) draft.point(circle[i * 2]! * r, circle[i * 2 + 1]! * r, z);
      if (below < 0) {
        if (!isPole && (!finish.isOpen || this.#isLackingSole)) draft.fan(ring, sides, true);
      } else if (isBelowPole !== isPole) {
        for (let i = 0; i < sides; i += 1) {
          const j = i + 1 === sides ? 0 : i + 1;
          if (isBelowPole) draft.triangle(below, ring + j, ring + i);
          else draft.triangle(below + i, below + j, ring);
        }
      } else if (!isPole) join(below, ring, sides);
      below = ring;
      isBelowPole = isPole;
    }
    if (!isBelowPole && !finish.isOpen) draft.fan(below, sides, false);
    this.#isLackingSole = false;
    draft.faceOutward();
    this.#emit(place(at, finish.turn, finish.stretch), color, { grain: "z", ...finish });
  }

  plate(outline: readonly (readonly [number, number])[], height: number, at: Vec, color: number, bevel = 0, finish: Finish = {}): void {
    const count = outline.length;
    const [cx, cy] = [0, 1].map((axis) => outline.reduce((sum, point) => sum + point[axis]!, 0) / count) as [number, number];
    const levels = bevel > 0 ? [[bevel, 0], [0, bevel], [0, height - bevel], [bevel, height]] as const : [[0, 0], [0, height]] as const;
    draft.clear();
    for (const [inset, z] of levels) {
      for (const [x, y] of outline) {
        const share = 1 - inset / (Math.hypot(x - cx, y - cy) || 1);
        draft.point(cx + (x - cx) * share, cy + (y - cy) * share, z);
      }
    }
    for (let level = 1; level < levels.length; level += 1) join((level - 1) * count, level * count, count);
    for (const [z, ring, isTop] of [[0, 0, false], [height, (levels.length - 1) * count, true]] as const) {
      const middle = draft.point(cx, cy, z);
      for (let i = 0; i < count; i += 1) {
        const [a, b] = [ring + i, ring + ((i + 1) % count)];
        if (isTop) draft.triangle(middle, a, b);
        else draft.triangle(middle, b, a);
      }
    }
    draft.faceOutward();
    this.#emit(place(at, finish.turn), color, finish);
  }

  cylinder(radius: number, height: number, at: Vec, color: number, bevel = 0, facets = 16, finish: Finish = {}): void {
    const b = bevel > 0 ? Math.min(bevel, height * 0.45, radius * 0.9) : arrisOf(Math.min(height, radius));
    if (!isDetailed || b > CORNER_STEPS[0]) {
      this.lathe([[radius - b, 0], [radius - b * 0.3, b * 0.3], [radius, b], [radius, height - b], [radius - b * 0.3, height - b * 0.3], [radius - b, height]], at, color, facets, finish);
      return;
    }
    const sides = turnedSides(facets, radius);
    const circle = circleOf(sides);
    draft.clear(true);
    for (const [r, z, across, up] of [[radius - b, 0, 0, -1], [radius, b, 1, 0], [radius, height - b, 1, 0], [radius - b, height, 0, 1]] as const) {
      for (let i = 0; i < sides; i += 1) {
        const [c, s] = [circle[i * 2]!, circle[i * 2 + 1]!];
        draft.normal(draft.point(c * r, s * r, z), c * across, s * across, up);
      }
    }
    draft.fan(0, sides, true);
    for (let ring = 1; ring < 4; ring += 1) join((ring - 1) * sides, ring * sides, sides);
    draft.fan(3 * sides, sides, false);
    this.#isLackingSole = false;
    this.#emit(place(at, finish.turn), color, finish);
  }

  ball(radius: number, at: Vec, color: number, detail: 1 | 2 | 3 = 2, finish: Finish & { readonly stretch?: Vec; readonly rough?: number } = {}): void {
    const { slack, least, most, sketched } = BALLS[detail - 1]!;
    const isLumpy = !isDetailed || finish.rough !== undefined || finish.sway !== undefined;
    const form = ballForm(isLumpy ? sketched : sidesFor(radius * widthOf(finish.stretch), slack, least, most));
    const { directions } = form;
    const wave = this.random() * 20;
    const rough = finish.rough ?? 0;
    draft.clear(true);
    for (let i = 0; i < directions.length; i += 3) {
      const x = directions[i]!;
      const y = directions[i + 1]!;
      const z = directions[i + 2]!;
      const r = rough === 0 ? radius : radius * (1 + rough * Math.sin(x * 3 + wave) * Math.cos(y * 3 - wave + z * 2));
      draft.normal(draft.point(x * r, y * r, z * r), x, y, z);
    }
    trace(form);
    this.#emit(place(at, finish.turn, finish.stretch), color, finish);
  }

  tube(path: readonly Vec[], radius: number, color: number, facets = 8, finish: Finish & { readonly isClosed?: boolean } = {}): void {
    const count = path.length;
    const sides = isDetailed && facets > 4 ? sidesFor(radius, DRAWN.slack, DRAWN.least, DRAWN.most) : facets;
    const circle = circleOf(sides);
    const isClosed = finish.isClosed === true;
    draft.clear();
    let [rx, ry, rz] = [0, 0, 0];
    for (let i = 0; i < count; i += 1) {
      const p = path[i]!;
      const next = path[isClosed ? (i + 1) % count : Math.min(count - 1, i + 1)]!;
      const last = path[isClosed ? (i + count - 1) % count : Math.max(0, i - 1)]!;
      let ax = next[0] - last[0];
      let ay = next[1] - last[1];
      let az = next[2] - last[2];
      const length = Math.sqrt(ax * ax + ay * ay + az * az) || 1;
      ax /= length;
      ay /= length;
      az /= length;
      if (i > 0) {
        const lean = rx * ax + ry * ay + rz * az;
        rx -= ax * lean;
        ry -= ay * lean;
        rz -= az * lean;
      } else if (Math.abs(az) > 0.99) [rx, ry, rz] = [0, az, -ay];
      else [rx, ry, rz] = [ay, -ax, 0];
      const across = Math.sqrt(rx * rx + ry * ry + rz * rz) || 1;
      rx /= across;
      ry /= across;
      rz /= across;
      const fx = ay * rz - az * ry;
      const fy = az * rx - ax * rz;
      const fz = ax * ry - ay * rx;
      for (let k = 0; k < sides; k += 1) {
        const c = circle[k * 2]! * radius;
        const s = circle[k * 2 + 1]! * radius;
        draft.point(p[0] + rx * c + fx * s, p[1] + ry * c + fy * s, p[2] + rz * c + fz * s);
      }
    }
    for (let i = isClosed ? 0 : 1; i < count; i += 1) join(((i + count - 1) % count) * sides, i * sides, sides);
    if (!isClosed) {
      draft.fan(0, sides, true);
      draft.fan((count - 1) * sides, sides, false);
    }
    draft.faceOutward();
    this.#emit(IN_PLACE, color, finish, sides < 6 ? 95 : 70);
  }

  ring(radius: number, thickness: number, at: Vec, color: number, facets: number, sides: number, turn: Vec = UNTURNED, arc = TAU): void {
    const isClosed = arc >= TAU;
    const segments = isDetailed && facets > FACETED ? Math.max(facets, Math.ceil((sidesFor(radius, HOOPED.slack, FACETED, HOOPED.most) * Math.min(arc, TAU)) / TAU)) : facets;
    const path = Array.from({ length: isClosed ? segments : segments + 1 }, (_, i): Vec => [Math.cos((i / segments) * arc) * radius, Math.sin((i / segments) * arc) * radius, 0]);
    this.at(at, turn, () => this.tube(path, thickness, color, sides, { isClosed }));
  }

  skin(left: readonly Vec[], right: readonly Vec[], center: Vec, color: number, finish: Finish = {}): void {
    draft.clear(true);
    for (let i = 0; i < left.length; i += 1) {
      for (const [x, y, z] of [left[i]!, right[i]!]) draft.normal(draft.point(x, y, z), x - center[0], y - center[1], (z - center[2]) * 0.7);
      if (i > 0) draft.quad(i * 2 - 2, i * 2 - 1, i * 2 + 1, i * 2);
    }
    this.#emit(IN_PLACE, color, finish);
  }

  leaf(length: number, width: number, at: Vec, turn: Vec, tip: number, base: number, sway: number): void {
    const rows = 4;
    const edge = (row: number) => {
      const t = row / rows;
      const w = width * Math.sin(Math.PI * Math.min(1, t * 0.92 + 0.06)) ** 0.8 * 0.5;
      const drop = -0.3 * length * t * t;
      draft.point(-w, length * t, drop + 0.25 * w);
      draft.point(0, length * t, drop);
      draft.point(w, length * t, drop + 0.25 * w);
    };
    for (let i = 0; i < rows; i += 1) {
      draft.clear();
      edge(i);
      edge(i + 1);
      draft.quad(0, 1, 4, 3);
      draft.quad(1, 2, 5, 4);
      this.#emit(place(at, turn), blend(base, tip, (i + 1) / rows), { foot: blend(base, tip, i / rows), sway }, 60);
    }
  }

  write(text: string, size: number, at: Vec, color: number, turn: Vec, thickness: number, finish: Finish = {}): void {
    this.#spell(text, size, at, turn, (stroke) => this.tube(stroke, thickness, color, 4, finish));
  }

  print(text: string, size: number, at: Vec, color: number, turn: Vec, thickness: number, finish: Finish = {}): void {
    this.#spell(text, size, at, turn, (stroke) => this.ribbon(stroke, thickness, color, finish));
  }

  #spell(text: string, size: number, at: Vec, turn: Vec, draw: (stroke: readonly Vec[]) => void): void {
    this.at(at, turn, () => {
      let from = -widthOfText(text) / 2;
      for (const letter of text) {
        for (const stroke of letter === " " ? [] : STROKES[letter]!) draw(stroke.map(([x, z]): Vec => [(from + x) * size, 0, (z - 0.5) * size]));
        from += advanceOf(letter);
      }
    });
  }

  pillow([width, depth, thick]: Vec, at: Vec, skinOf: (row: number, column: number) => Skin, dent: number, turn: Vec = UNTURNED): void {
    const share = (i: number) => Math.sin(((i / PILLOW_ROWS) * 2 - 1) * (Math.PI / 2));
    const bow = (u: number, v: number) => u * (1 - PINCH * (1 - v * v) * Math.abs(u));
    this.at(at, turn, () => {
      for (const side of [-1, 1]) {
        const rows = Array.from({ length: PILLOW_ROWS + 1 }, (_, row) =>
          Array.from({ length: PILLOW_ROWS + 1 }, (__, column): Vec => {
            const [u, v] = [share(column), share(row)];
            const plump = Math.sqrt((1 - u ** 4) * (1 - v ** 4)) - dent * Math.exp(-(u * u + v * v) * 9);
            return [bow(u, v) * width * 0.5, bow(v, u) * depth * 0.5, side * plump * thick * 0.5];
          }),
        );
        this.sheet(rows, [0, 0, 0], skinOf, 80);
      }
    });
  }

  ribbon(path: readonly Vec[], half: number, color: number, finish: Finish = {}): void {
    draft.clear();
    path.forEach((point, i) => {
      const [x, y, z] = point;
      const came = i > 0 ? headingOf(path[i - 1]!, point) : headingOf(point, path[1]!);
      const goes = i < path.length - 1 ? headingOf(point, path[i + 1]!) : came;
      const [ahead, up] = [came[0] + goes[0], came[1] + goes[1]];
      const reach = (2 * half) / Math.max(SHARPEST, ahead * ahead + up * up);
      draft.point(x + up * reach, y, z - ahead * reach);
      draft.point(x - up * reach, y, z + ahead * reach);
      if (i > 0) draft.quad(i * 2 - 2, i * 2, i * 2 + 1, i * 2 - 1);
    });
    this.#emit(IN_PLACE, color, finish);
  }

  sheet(rows: readonly (readonly Vec[])[], inside: Vec | null, skinOf: (row: number, column: number) => Skin | null, smooth = CREASE): void {
    const across = rows[0]!.length;
    const patches = rows.slice(1).flatMap((_, row) =>
      Array.from({ length: across - 1 }, (__, column): Patch[] => {
        const skin = skinOf(row, column);
        const low = row * across + column;
        return skin ? [{ corners: [low, low + 1, low + across + 1, low + across], skin }] : [];
      }).flat(),
    );
    this.patchwork(rows.flat(), patches, inside, smooth);
  }

  patchwork(points: readonly Vec[], patches: readonly Patch[], inside: Vec | null, smooth = CREASE, dyes: readonly number[] | null = null): void {
    draft.clear();
    draft.dyes = dyes;
    for (const [x, y, z] of points) draft.point(x, y, z);
    const skins: Skin[] = [];
    for (const { corners, skin } of patches) {
      const ring = corners.filter((corner, i) => !draft.isSamePoint(corner, corners.at(i - 1)!));
      if (ring.length < 3) continue;
      for (const corner of ring) draft.corner(corner);
      draft.close();
      skins.push(skin);
    }
    if (inside) draft.faceOutward(inside);
    this.#emit(IN_PLACE, 0, {}, smooth, skins);
  }

  loft(rings: readonly (readonly Vec[])[], inside: Vec, skinOf: (row: number, side: number) => Skin, smooth = 80): void {
    const sides = Math.max(...rings.map(({ length }) => length));
    const skins: Skin[] = [];
    draft.clear();
    const starts = rings.map((ring) => {
      const start = draft.pointCount;
      for (const [x, y, z] of ring) draft.point(x, y, z);
      return start;
    });
    const spotOf = (row: number, side: number): number => starts[row]! + (side % rings[row]!.length);
    for (let row = 1; row < rings.length; row += 1) {
      for (let side = 0; side < sides; side += 1) {
        const [a, b, c, d] = [spotOf(row - 1, side), spotOf(row - 1, side + 1), spotOf(row, side + 1), spotOf(row, side)];
        if (a === b) draft.triangle(a, c, d);
        else if (c === d) draft.triangle(a, b, c);
        else draft.quad(a, b, c, d);
        skins.push(skinOf(row - 1, side));
      }
    }
    draft.faceOutward(inside);
    this.#emit(IN_PLACE, 0, {}, smooth, skins);
  }

  #codeOf({ glow, paint, glass, sway, code }: Finish): number {
    if (glow) return GLOW_CODE;
    if (paint) return PAINT_CODE;
    if (glass) return GLASS_CODE + Math.floor(this.random() * GLASS_SHADES);
    if (code !== undefined) return code;
    if (sway === undefined) return MATTE_CODE;
    return MATTE_CODE + (this.#isGood ? STILL_LEAF : Math.round(Math.min(1, sway) * 15));
  }

  #emit(matrix: THREE.Matrix4, color: number, finish: Finish, crease = CREASE, skins: Skin[] | null = null): void {
    world.multiplyMatrices(this.#stack.at(-1)!, matrix);
    const material = finish.of ? materialCode(finish.of, turnedAxis(finish.grain ?? longestSide(draft.points, draft.pointCount), world)) : null;
    const half = this.#isMirrored ? draft.halve(world.elements, skins) : "whole";
    if (half === "right") return;
    facing.getNormalMatrix(world);
    const mesh = half === "whole" ? this.#mesh : (this.#half ??= new Mesh());
    mesh.add(draft, matrix, world, facing, color, finish.foot, material ?? this.#codeOf(finish), finish.smooth ?? crease, skins, half === "cut");
  }

  standAs(solids: readonly SolidShape[]): this {
    this.#solids = solids;
    return this;
  }

  build(): PackedGeometry {
    const carved = this.#carve();
    return this.#solids ? { ...carved, solids: this.#solids } : carved;
  }

  #carve(): PackedGeometry {
    const first = this.#mesh.cornerCount;
    if (this.#half) this.#mesh.reflect(this.#half);
    const end = this.#mesh.cornerCount;
    const shaded = this.#mesh.pack(this.#reach);
    const packed = this.#trim ? assemble([{ geometry: shaded, matrix: null }, { geometry: this.#trim.build(), matrix: null }]) : shaded;
    if (this.#model) {
      const { kind, scale } = this.#model;
      const small = { ...packed, position: packed.position.map((part, i) => (i % 4 === 3 ? part : Math.round(part * scale))) };
      return { ...small, goods: [{ kind, start: 0, count: end, ...measureGood(kind, small, 0, end, new THREE.Matrix4()) }] };
    }
    if (this.#goods.length === 0) return packed;
    const goods = this.#goods.flatMap(({ kind, start, count, isHalf, frame }) =>
      isHalf ? [{ kind, start: first + start, count, frame }, { kind, start: end - start - count, count, frame: frame.clone().premultiply(MIRROR).multiply(MIRROR) }] : [{ kind, start, count, frame }],
    );
    return { ...packed, goods: goods.map(({ frame, ...good }) => ({ ...good, ...measureGood(good.kind, packed, good.start, good.count, frame) })) };
  }

  buildCaster(): PackedGeometry | null {
    return this.#caster && this.#caster.build();
  }
}
