import { type Lump, surfaceOf } from "../../cat/melt.ts";
import type { Carver, Patch } from "../../world/carver.ts";
import { along, cross, LACQUER_CODE, mix, unit, type Vec } from "../../world/sculptor.ts";
import { SIDES } from "../../world/shopJoinery.ts";
import { BARE, PAINT } from "./pelt.ts";

export interface Plume {
  readonly near: Vec;
  readonly flow: Vec;
  readonly long: number;
  readonly wide: number;
  readonly heart: number;
  readonly rim: number;
}

const VANE = [[0, -0.5], [0.42, -1], [0.8, -0.8], [1, 0], [0.8, 0.8], [0.42, 1], [0, 0.5]] as const;
const LIFTS = 0.22;

export function plumes(a: Carver, lumps: readonly Lump<"pelt">[], all: readonly Plume[], isTinted = false): void {
  const settle = surfaceOf(lumps);
  const points: Vec[] = [];
  const dyes: number[] = [];
  const patches: Patch[] = [];
  for (const { near, flow, long, wide, heart, rim } of all) {
    const { point, out } = settle(near);
    const way = unit(along(flow, out, -(flow[0] * out[0] + flow[1] * out[1] + flow[2] * out[2])));
    const side = cross(way, out);
    const spotAt = (down: number, across: number): Vec => {
      const spot = settle(along(along(point, way, down * long), side, across * wide));
      return along(spot.point, spot.out, (down + (1 - Math.abs(across)) * 0.3) * wide * LIFTS);
    };
    const first = points.push(spotAt(0.5, 0)) - 1;
    points.push(...VANE.map(([down, across]) => spotAt(down, across)));
    dyes.push(heart, ...VANE.map(([down]) => (down > 0.5 ? rim : heart)));
    patches.push(...VANE.map((_, i) => ({ corners: [first, first + 1 + ((i + 1) % VANE.length), first + 1 + i], skin: isTinted ? PAINT : BARE })));
  }
  a.patchwork(points, patches, null, 80, dyes);
}

export interface Wing {
  readonly from: Vec;
  readonly to: Vec;
  readonly reach: number;
  readonly rows: number;
  readonly abreast: readonly [number, number];
  readonly long: number;
  readonly wide: readonly [number, number];
  readonly tonesAt: (share: number) => readonly [heart: number, rim: number];
}

export function wingOf({ from, to, reach, rows, abreast, long, wide, tonesAt }: Wing): Plume[] {
  return SIDES.flatMap((side) => Array.from({ length: rows }, (_, row) => {
    const share = row / (rows - 1);
    const count = Math.round(mix(...abreast, share));
    const [heart, rim] = tonesAt(share);
    return Array.from({ length: count }, (__, i): Plume => {
      const turn = -0.45 + ((i + (row % 2) * 0.5) / count) * 2.1;
      const [x, y, z] = along(along([0, 0, 0], from, 1 - share), to, share);
      return { near: [side * (x + Math.cos(turn) * reach), y + Math.sin(turn) * reach, z], flow: [side * (to[0] - from[0]), to[1] - from[1], to[2] - from[2]], long, wide: mix(...wide, share), heart, rim };
    });
  }).flat());
}

export function blade(a: Carver, root: Vec, tip: Vec, out: Vec, wide: number, heart: number, rim: number, isTinted = false): void {
  const way = along(tip, root, -1);
  const side = unit(cross(way, out));
  const spotAt = (down: number, across: number): Vec => along(along(along(root, way, down), side, across * wide), out, (1 - Math.abs(across)) * wide * LIFTS);
  const points = [[0, 0], [0.5, 0], [0.92, 0], [0, -0.55], [0.5, -0.95], [0.92, -0.75], [0, 0.55], [0.5, 0.95], [0.92, 0.75], [1, 0]].map(([down, across]) => spotAt(down!, across!));
  const corners = [[0, 1, 4, 3], [1, 2, 5, 4], [2, 9, 5], [0, 6, 7, 1], [1, 7, 8, 2], [2, 8, 9]];
  const under = points.map((point) => along(point, out, -wide * 0.06));
  const faces = [...corners, ...corners.map((face) => face.map((corner) => corner + points.length).toReversed())];
  const dyes = [heart, heart, heart, rim, rim, rim, rim, rim, rim, rim];
  a.patchwork([...points, ...under], faces.map((face) => ({ corners: face, skin: isTinted ? PAINT : BARE })), null, 80, [...dyes, ...dyes]);
}

type Ring = readonly [y: number, z: number, wide: number, tall: number, dye: number];

const FACETS = 12;

export function beak(a: Carver, rings: readonly Ring[]): void {
  const points = rings.flatMap(([y, z, wide, tall], i): Vec[] => {
    const [before, after] = [rings[Math.max(i - 1, 0)]!, rings[Math.min(i + 1, rings.length - 1)]!];
    const [, back, up] = unit([0, before[1] - after[1], after[0] - before[0]]);
    return Array.from({ length: FACETS }, (_, step) => {
      const turn = (step / FACETS) * Math.PI * 2;
      const ridge = Math.cos(turn) * tall;
      return [Math.sin(turn) * wide, y - back * ridge, z - up * ridge];
    });
  });
  const sides = Array.from({ length: (rings.length - 1) * FACETS }, (_, i) => {
    const next = i % FACETS === FACETS - 1 ? i + 1 - FACETS : i + 1;
    return { corners: [i, i + FACETS, next + FACETS, next], skin: { ...BARE, code: LACQUER_CODE } };
  });
  a.patchwork(points, sides, null, 80, rings.flatMap(([, , , , dye]) => Array.from({ length: FACETS }, () => dye)));
}

export interface Grip {
  readonly hip: Vec;
  readonly perch: Vec;
  readonly radius: number;
  readonly thick: number;
  readonly color: number;
}

export function grip(a: Carver, { hip, perch: [x, y, z], radius, thick, color }: Grip): void {
  const round = radius + thick;
  for (const side of SIDES) {
    a.tube([[side * hip[0], hip[1], hip[2]], [side * x, y, z + round]], thick * 1.25, color, 6, { smooth: 80 });
    for (const ahead of SIDES) for (const spread of SIDES) {
      a.tube([0, 0.7, 1.5, 2.3].map((turn): Vec => [side * x + spread * thick * (0.6 + turn * 0.75), y - ahead * Math.sin(turn) * round, z + Math.cos(turn) * round]), thick * 0.85, color, 5, { smooth: 80 });
    }
  }
}
