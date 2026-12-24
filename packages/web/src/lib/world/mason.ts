import * as THREE from "three";
import { Draft } from "./draft.ts";
import type { PackedGeometry } from "./kitFormat.ts";
import { Mesh, type Skin } from "./mesh.ts";
import { blend, type Vec } from "./sculptor.ts";
import type { Coat, Group, ShapeKind, Shapes, Stroke } from "./strokes.ts";

const TAU = Math.PI * 2;
const LEAF_ROWS = 4;
const UNTURNED: Vec = [0, 0, 0];
const UNSTRETCHED: Vec = [1, 1, 1];
const IN_PLACE = new THREE.Matrix4();
const frames = new WeakMap<Group, THREE.Matrix4>();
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
const scale = new THREE.Vector3();

type Emit = (matrix: THREE.Matrix4, coat: Coat, skins?: readonly Required<Skin>[]) => void;
type Craft = { readonly [K in ShapeKind]: (shape: Shapes[K], emit: Emit) => void };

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

function place(at: Vec, turn: Vec | null, stretch: Vec | null = null): THREE.Matrix4 {
  if (turn === null && stretch === null) return local.makeTranslation(at[0], at[1], at[2]);
  const [tx, ty, tz] = turn ?? UNTURNED;
  const [sx, sy, sz] = stretch ?? UNSTRETCHED;
  spin.setFromEuler(angles.set(tx, ty, tz, "ZYX"));
  return local.compose(move.set(at[0], at[1], at[2]), spin, scale.set(sx, sy, sz));
}

function frameOf(group: Group | null): THREE.Matrix4 {
  if (group === null) return IN_PLACE;
  const known = frames.get(group);
  if (known) return known;
  const frame = frameOf(group.parent).clone().multiply(place(group.at, group.turn));
  frames.set(group, frame);
  return frame;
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

const CRAFT: Craft = {
  box({ size, at, turn, bevel, taper, coat }, emit) {
    const x = size[0] / 2;
    const y = size[1] / 2;
    const z = size[2] / 2;
    const round = Math.min(bevel, Math.min(size[0], size[1], size[2]) * 0.49);
    const slopeX = 2 * x * (1 - taper);
    const slopeY = 2 * y * (1 - taper);
    const rise = 2 * (size[2] - 2 * round);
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
    emit(place(at, turn), coat);
  },

  quad({ width, height, at, turn, coat }, emit) {
    const [x, z] = [width / 2, height / 2];
    draft.clear();
    draft.point(-x, 0, -z);
    draft.point(x, 0, -z);
    draft.point(x, 0, z);
    draft.point(-x, 0, z);
    draft.quad(0, 1, 2, 3);
    emit(place(at, turn), coat);
  },

  lathe({ profile, at, turn, stretch, sides, coat }, emit) {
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
        if (!isPole) draft.fan(ring, sides, true);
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
    if (!isBelowPole) draft.fan(below, sides, false);
    draft.faceOutward();
    emit(place(at, turn, stretch), coat);
  },

  plate({ outline, height, at, turn, bevel, coat }, emit) {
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
    emit(place(at, turn), coat);
  },

  ball({ radius, at, turn, stretch, detail, rough, wave, coat }, emit) {
    const form = BALLS[detail - 1]!;
    const { directions } = form;
    draft.clear(true);
    for (let i = 0; i < directions.length; i += 3) {
      const x = directions[i]!;
      const y = directions[i + 1]!;
      const z = directions[i + 2]!;
      const r = rough === 0 ? radius : radius * (1 + rough * Math.sin(x * 3 + wave) * Math.cos(y * 3 - wave + z * 2));
      draft.normal(draft.point(x * r, y * r, z * r), x, y, z);
    }
    trace(form);
    emit(place(at, turn, stretch), coat);
  },

  tube({ path, radius, sides, isClosed, coat }, emit) {
    const count = path.length;
    const circle = circleOf(sides);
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
    emit(IN_PLACE, coat);
  },

  skin({ left, right, center, coat }, emit) {
    draft.clear(true);
    for (let i = 0; i < left.length; i += 1) {
      for (const [x, y, z] of [left[i]!, right[i]!]) draft.normal(draft.point(x, y, z), x - center[0], y - center[1], (z - center[2]) * 0.7);
      if (i > 0) draft.quad(i * 2 - 2, i * 2 - 1, i * 2 + 1, i * 2);
    }
    emit(IN_PLACE, coat);
  },

  leaf({ length, width, at, turn, coat }, emit) {
    const base = coat.foot!;
    const edge = (row: number) => {
      const t = row / LEAF_ROWS;
      const w = width * Math.sin(Math.PI * Math.min(1, t * 0.92 + 0.06)) ** 0.8 * 0.5;
      const drop = -0.3 * length * t * t;
      draft.point(-w, length * t, drop + 0.25 * w);
      draft.point(0, length * t, drop);
      draft.point(w, length * t, drop + 0.25 * w);
    };
    for (let i = 0; i < LEAF_ROWS; i += 1) {
      draft.clear();
      edge(i);
      edge(i + 1);
      draft.quad(0, 1, 4, 3);
      draft.quad(1, 2, 5, 4);
      emit(place(at, turn), { ...coat, color: blend(base, coat.color, (i + 1) / LEAF_ROWS), foot: blend(base, coat.color, i / LEAF_ROWS) });
    }
  },

  sheet({ rows, inside, skins, coat }, emit) {
    const across = rows[0]!.length;
    const worn: Required<Skin>[] = [];
    draft.clear();
    for (const row of rows) for (const [x, y, z] of row) draft.point(x, y, z);
    for (let row = 1; row < rows.length; row += 1) {
      for (let column = 1; column < across; column += 1) {
        const skin = skins[row - 1]![column - 1]!;
        if (!skin) continue;
        const [low, high] = [(row - 1) * across + column, row * across + column];
        draft.quad(low - 1, low, high, high - 1);
        worn.push(skin);
      }
    }
    draft.faceOutward(inside);
    emit(IN_PLACE, coat, worn);
  },
};

function draw<K extends ShapeKind>(mesh: Mesh, { kind, shape, group }: Stroke<K>): void {
  const frame = frameOf(group);
  CRAFT[kind](shape, (matrix, { color, foot, code, smooth }, skins) => {
    world.multiplyMatrices(frame, matrix);
    facing.getNormalMatrix(world);
    mesh.add(draft, matrix, world, facing, color, foot, code, smooth, skins ?? null);
  });
}

export function raise(strokes: Iterable<Stroke>, reach: number): PackedGeometry {
  const mesh = new Mesh();
  for (const stroke of strokes) draw(mesh, stroke);
  return mesh.pack(reach);
}
