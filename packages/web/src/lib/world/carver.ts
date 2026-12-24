import type { SolidShape } from "@t3-office/protocol";
import * as THREE from "three";
import { assemble } from "./assembly.ts";
import { Draft } from "./draft.ts";
import type { GoodKind } from "../things/goodKinds.ts";
import { measureGood } from "./goodShape.ts";
import { MATTE_CODE, type PackedGeometry, STILL_LEAF } from "./kitFormat.ts";
import { advanceOf, STROKES } from "./lettering.ts";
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
const BALLS = [ballForm(6, 3), ballForm(9, 5), ballForm(14, 8)] as const;
const BEVELLED = boxForm(true);
const SHARP = boxForm(false);
const circles = new Map<number, Float64Array>();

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

interface BoxForm {
  readonly corners: readonly number[];
  readonly ends: readonly number[];
}

interface BallForm extends BoxForm {
  readonly directions: Float64Array;
}

function cornerPoint(corner: number, axis: number): number {
  return corner * 3 + axis;
}

function boxForm(isBevelled: boolean): BoxForm {
  const faces: number[][] = [];
  for (let axis = 0; axis < 3; axis += 1) {
    const b = 1 << ((axis + 1) % 3);
    const c = 1 << ((axis + 2) % 3);
    const ring = [0, b, b | c, c];
    faces.push(ring.toReversed().map((corner) => cornerPoint(corner, axis)), ring.map((corner) => cornerPoint(corner | (1 << axis), axis)));
  }
  if (isBevelled) {
    for (let axis = 0; axis < 3; axis += 1) {
      const [b, c] = [(axis + 1) % 3, (axis + 2) % 3];
      for (const s of [0, 1 << b, 1 << c, (1 << b) | (1 << c)]) {
        const edge = [cornerPoint(s, b), cornerPoint(s | (1 << axis), b), cornerPoint(s | (1 << axis), c), cornerPoint(s, c)];
        const isOutward = s === 0 || s === ((1 << b) | (1 << c));
        faces.push(isOutward ? edge : edge.toReversed());
      }
    }
    for (let corner = 0; corner < 8; corner += 1) {
      const tip = [0, 1, 2].map((axis) => cornerPoint(corner, axis));
      const isOutward = [0, 1, 2].filter((axis) => (corner >> axis) & 1).length % 2 === 1;
      faces.push(isOutward ? tip : tip.toReversed());
    }
  }
  return formOf(faces);
}

function formOf(faces: readonly (readonly number[])[]): BoxForm {
  let end = 0;
  return { corners: faces.flat(), ends: faces.map((face) => (end += face.length)) };
}

function ballForm(sides: number, rows: number): BallForm {
  const directions: number[] = [];
  const rings = Array.from({ length: rows + 1 }, (_, row) => {
    const angle = (row / rows - 0.5) * Math.PI;
    const count = row === 0 || row === rows ? 1 : sides;
    return Array.from({ length: count }, (__, i) => {
      const turn = ((i + (row % 2) / 2) / sides) * TAU;
      return directions.push(Math.cos(turn) * Math.cos(angle), Math.sin(turn) * Math.cos(angle), Math.sin(angle)) / 3 - 1;
    });
  });
  const faces: number[][] = [];
  for (let row = 1; row <= rows; row += 1) {
    const [low, high] = [rings[row - 1]!, rings[row]!];
    for (let i = 0; i < sides; i += 1) {
      const j = (i + 1) % sides;
      if (low.length === 1) faces.push([low[0]!, high[j]!, high[i]!]);
      else if (high.length === 1) faces.push([low[i]!, low[j]!, high[0]!]);
      else if (row % 2) faces.push([low[i]!, low[j]!, high[i]!], [low[j]!, high[j]!, high[i]!]);
      else faces.push([low[i]!, low[j]!, high[j]!], [low[i]!, high[j]!, high[i]!]);
    }
  }
  return { ...formOf(faces), directions: Float64Array.from(directions) };
}

function circleOf(sides: number): Float64Array {
  const known = circles.get(sides);
  if (known) return known;
  const circle = Float64Array.from({ length: sides * 2 }, (_, i) => (i % 2 ? Math.sin : Math.cos)(((i >> 1) / sides) * TAU));
  circles.set(sides, circle);
  return circle;
}

function place(at: Vec, turn: Vec = UNTURNED, stretch: Vec = UNSTRETCHED): THREE.Matrix4 {
  if (turn === UNTURNED && stretch === UNSTRETCHED) return local.makeTranslation(at[0], at[1], at[2]);
  spin.setFromEuler(angles.set(turn[0], turn[1], turn[2], "ZYX"));
  return local.compose(move.set(at[0], at[1], at[2]), spin, size.set(stretch[0], stretch[1], stretch[2]));
}

function trace({ corners, ends }: BoxForm): void {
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
  readonly random: () => number;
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
    this.random = seeded(seed);
    this.#reach = reach;
    this.#stack = stack;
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
    const round = Math.min(bevel, Math.min(dimensions[0], dimensions[1], dimensions[2]) * 0.49);
    const taper = finish.taper ?? 1;
    const slopeX = 2 * x * (1 - taper);
    const slopeY = 2 * y * (1 - taper);
    const rise = 2 * (dimensions[2] - 2 * round);
    draft.clear(true);
    for (let corner = 0; corner < 8; corner += 1) {
      const sx = corner & 1 ? 1 : -1;
      const sy = corner & 2 ? 1 : -1;
      const sz = corner & 4 ? 1 : -1;
      const narrow = sz > 0 ? taper : 1;
      const side = draft.point(sx * x * narrow, sy * (y - round) * narrow, sz * (z - round));
      draft.point(sx * (x - round) * narrow, sy * y * narrow, sz * (z - round));
      draft.point(sx * (x - round) * narrow, sy * (y - round) * narrow, sz * z);
      draft.normal(side, sx * rise, 0, slopeX);
      draft.normal(side + 1, 0, sy * rise, slopeY);
      draft.normal(side + 2, 0, 0, sz);
    }
    trace(round > 0 ? BEVELLED : SHARP);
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

  lathe(profile: readonly (readonly [number, number])[], at: Vec, color: number, sides: number, finish: Finish & { readonly stretch?: Vec; readonly isOpen?: boolean } = {}): void {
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
    this.#emit(place(at, finish.turn, finish.stretch), color, finish);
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

  cylinder(radius: number, height: number, at: Vec, color: number, bevel = 0, sides = 16, finish: Finish = {}): void {
    const b = Math.min(bevel, height * 0.45, radius * 0.9);
    this.lathe([[radius - b, 0], [radius - b * 0.3, b * 0.3], [radius, b], [radius, height - b], [radius - b * 0.3, height - b * 0.3], [radius - b, height]], at, color, sides, finish);
  }

  ball(radius: number, at: Vec, color: number, detail: 1 | 2 | 3 = 2, finish: Finish & { readonly stretch?: Vec; readonly rough?: number } = {}): void {
    const form = BALLS[detail - 1]!;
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

  tube(path: readonly Vec[], radius: number, color: number, sides = 8, finish: Finish & { readonly isClosed?: boolean } = {}): void {
    const count = path.length;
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

  ring(radius: number, thickness: number, at: Vec, color: number, segments: number, sides: number, turn: Vec = UNTURNED, arc = TAU): void {
    const isClosed = arc >= TAU;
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
    const total = [...text].reduce((sum, letter) => sum + advanceOf(letter), 0) - 0.22;
    this.at(at, turn, () => {
      let from = -total / 2;
      for (const letter of text) {
        for (const stroke of letter === " " ? [] : STROKES[letter]!) draw(stroke.map(([x, z]): Vec => [(from + x) * size, 0, (z - 0.5) * size]));
        from += advanceOf(letter);
      }
    });
  }

  ribbon(path: readonly Vec[], half: number, color: number, finish: Finish = {}): void {
    draft.clear();
    path.forEach(([x, y, z], i) => {
      const [last, next] = [path[Math.max(0, i - 1)]!, path[Math.min(path.length - 1, i + 1)]!];
      const [ahead, up] = [next[0] - last[0], next[2] - last[2]];
      const reach = half / Math.hypot(ahead, up);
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
    for (const { corners } of patches) {
      for (const corner of corners) draft.corner(corner);
      draft.close();
    }
    if (inside) draft.faceOutward(inside);
    this.#emit(IN_PLACE, 0, {}, smooth, patches.map(({ skin }) => skin));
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
    const half = this.#isMirrored ? draft.halve(world.elements, skins) : "whole";
    if (half === "right") return;
    facing.getNormalMatrix(world);
    const mesh = half === "whole" ? this.#mesh : (this.#half ??= new Mesh());
    mesh.add(draft, matrix, world, facing, color, finish.foot, this.#codeOf(finish), finish.smooth ?? crease, skins, half === "cut");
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
      return { ...small, goods: [{ kind, start: 0, count: end, ...measureGood(small, 0, end, new THREE.Matrix4()) }] };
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
