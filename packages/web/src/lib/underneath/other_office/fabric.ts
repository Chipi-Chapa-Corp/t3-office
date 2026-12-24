import type { Recipes } from "../../venues/venue.ts";
import { Carver } from "../../world/carver.ts";
import { blend, type Vec } from "../../world/sculptor.ts";
import { WALL } from "./shiftPlan.ts";
import { CEILING, EARTH_TILE, FLOOR_TILE } from "./sizes.ts";

const [TILE, GROUT, SKIRT, FRAME, CAP] = [0x6d6a63, 0x3d3b37, 0x575248, 0x2b2f38, 0x7a6248] as const;
const [EARTH, CLAY, STONE, ROOT, ROOT_TIP, BONE] = [0x33271e, 0x4a3729, 0x625d55, 0x6b543b, 0x8d7452, 0xb9ad93] as const;
const SHADES = 3;
const [RAIL, TIMBER] = [0x4a4e54, 0x4c3b2b] as const;

function rootFrom(a: Carver, at: Vec, length: number, thick: number): void {
  const [bendX, bendY] = [(a.random() - 0.5) * 0.5, (a.random() - 0.5) * 0.5];
  const points = Array.from({ length: 6 }, (_, i): Vec => {
    const share = i / 5;
    return [at[0] + bendX * share * share * length + Math.sin(share * 7 + at[0]) * 0.03, at[1] + bendY * share * share * length, at[2] - share * length];
  });
  a.tube(points, thick, ROOT, 4);
  a.tube(points.slice(3).map(([x, y, z], i): Vec => [x + i * 0.05, y - i * 0.04, z - i * 0.1]), thick * 0.55, ROOT_TIP, 3);
}

function earthTile(seed: number, roots: number, treasure: (a: Carver) => void): Carver {
  const a = new Carver(seed, 0.5);
  const steps = 14;
  const lumps = Array.from({ length: 7 }, () => [a.random() * EARTH_TILE, a.random() * EARTH_TILE, 0.25 + a.random() * 0.3] as const);
  const heightAt = (x: number, y: number) => {
    const isEdge = x === 0 || y === 0 || x === EARTH_TILE || y === EARTH_TILE;
    const hang = lumps.reduce((sum, [lx, ly, deep]) => sum + deep * Math.exp(-((x - lx) ** 2 + (y - ly) ** 2) / 0.5), 0);
    const crumbs = Math.sin(x * 9.1 + seed) * Math.sin(y * 8.3 + seed * 0.7) * 0.035;
    return isEdge ? 0 : crumbs - Math.min(0.5, hang);
  };
  const rows = Array.from({ length: steps + 1 }, (_, row) =>
    Array.from({ length: steps + 1 }, (__, column): Vec => {
      const [x, y] = [(column / steps) * EARTH_TILE, (row / steps) * EARTH_TILE];
      return [x - EARTH_TILE / 2, y - EARTH_TILE / 2, heightAt(x, y)];
    }),
  );
  a.sheet(rows, [0, 0, 6], (row, column) => ({ color: blend(EARTH, CLAY, Math.round(Math.min(1, -rows[row]![column]![2] * 1.6) * SHADES) / SHADES) }), 180);
  for (let i = 0; i < 6; i += 1) {
    const [x, y] = [0.3 + a.random() * 3.4, 0.3 + a.random() * 3.4];
    a.ball(0.05 + a.random() * 0.12, [x - 2, y - 2, heightAt(x, y) + 0.02], STONE, 1, { rough: 0.3 });
  }
  for (let i = 0; i < roots; i += 1) rootFrom(a, [(a.random() - 0.5) * 3.4, (a.random() - 0.5) * 3.4, -0.02], 0.35 + a.random() * 0.75, 0.012 + a.random() * 0.02);
  treasure(a);
  return a;
}

export const FABRIC = {
  floor_tile: () => {
    const a = new Carver(4101, 0.1);
    a.box([FLOOR_TILE, FLOOR_TILE, 0.08], [0, 0, -0.045], GROUT);
    for (const x of [-0.5, 0.5]) for (const y of [-0.5, 0.5]) a.box([0.985, 0.985, 0.02], [x, y, -0.01], blend(TILE, GROUT, a.random() * 0.35), 0.006);
    return a;
  },
  room_floor: () => {
    const a = new Carver(4102, 0.1);
    a.box([FLOOR_TILE, FLOOR_TILE, 0.06], [0, 0, -0.05], GROUT);
    for (let i = 0; i < 8; i += 1) a.box([0.244, FLOOR_TILE - 0.006, 0.02], [-0.875 + i * 0.25, 0, -0.012], blend(0x6e5439, 0x4b3a2a, a.random()), 0.004);
    return a;
  },
  wall_panel: () => {
    const a = new Carver(4103, 0.3);
    a.box([1, WALL.thick, 0.46], [0, 0, 0.23], SKIRT);
    a.box([1, WALL.thick + 0.05, 0.05], [0, 0, 0.485], CAP, 0.012);
    a.box([1, WALL.thick * 0.7, 0.09], [0, 0, WALL.high - 0.045], FRAME);
    a.box([1, 0.02, WALL.high - 0.6], [0, 0, 0.51 + (WALL.high - 0.6) / 2], 0x46493f);
    for (let i = 0; i < 5; i += 1) for (const side of [-1, 1]) a.box([0.008, 0.012, WALL.high - 0.62], [i / 5 - 0.4, side * 0.013, 0.51 + (WALL.high - 0.6) / 2], 0x3a3d35, 0.003);
    return a;
  },
  wall_post: () => {
    const a = new Carver(4104, 0.3);
    a.box([0.19, WALL.thick + 0.07, WALL.high + 0.08], [0, 0, (WALL.high + 0.08) / 2], FRAME, 0.012);
    return a;
  },
  wall_earth: () => {
    const a = new Carver(4105, 0.4);
    const rows = Array.from({ length: 5 }, (_, row) => Array.from({ length: 5 }, (__, column): Vec => [column / 4 - 0.5, row === 0 || row === 4 ? 0 : -a.random() * 0.2, WALL.high + (row / 4) * (CEILING - WALL.high)]));
    a.sheet(rows, [0, 5, 2.6], (row) => ({ color: blend(CLAY, EARTH, row / 3) }), 180);
    return a;
  },
  earth_plain: () => earthTile(4111, 5, () => undefined),
  earth_roots: () => earthTile(4112, 16, () => undefined),
  earth_bones: () => earthTile(4113, 7, (a) => {
    a.at([0.4, 0.2, -0.32], [0, 0, 0.7], () => {
      a.box([0.62, 1.6, 0.05], [0, 0, 0.06], TIMBER, 0.01);
      for (const side of [-1, 1]) a.box([0.03, 1.6, 0.16], [side * 0.31, 0, 0.02], TIMBER, 0.006);
      a.tube([[0.34, -0.5, -0.02], [0.4, -0.5, -0.1], [0.4, -0.28, -0.1], [0.34, -0.28, -0.02]], 0.012, 0x8a7440, 5);
    });
    a.tube([[-1.1, -0.6, -0.3], [-0.95, -0.55, -0.36], [-0.7, -0.5, -0.33]], 0.022, BONE, 6);
  }),
  buried_door: () => {
    const a = new Carver(4121, 0.6);
    for (let i = 0; i < 16; i += 1) {
      const up = a.random() ** 1.6 * 1.9;
      a.ball(0.45 + a.random() * 0.4, [(a.random() - 0.5) * 1.05, -(1 - up / 2.4) * a.random() * 0.6, up], blend(EARTH, CLAY, a.random()), 2, { rough: 0.22, stretch: [1, 0.8, 0.75] });
    }
    for (let i = 0; i < 7; i += 1) a.ball(0.07 + a.random() * 0.1, [(a.random() - 0.5) * 1.3, -0.45 - a.random() * 0.4, 0.05], STONE, 1, { rough: 0.25 });
    a.box([0.09, 0.05, 1.9], [0.4, -0.52, 0.8], TIMBER, 0.01, { turn: [0.32, 0, 0.5] });
    return a;
  },
  broken_edge: () => {
    const a = new Carver(4131, 0.4);
    const teeth = Array.from({ length: 13 }, (_, i): readonly [number, number] => [-0.5 + i / 12, i === 0 || i === 12 ? 0.02 : 0.05 + a.random() * 0.3]);
    a.plate([[-0.5, -0.05], [0.5, -0.05], ...teeth.toReversed()], 0.1, [0, 0, -0.1], TILE, 0);
    a.box([1, 0.3, 0.5], [0, -0.1, -0.36], GROUT);
    for (const x of [-0.38, -0.12, 0.2, 0.41]) a.tube([[x, 0, -0.2], [x + 0.02, 0.3, -0.22], [x + 0.05, 0.42 + a.random() * 0.2, -0.4]], 0.012, 0x7a5136, 5);
    return a;
  },
  rope_rail: () => {
    const a = new Carver(4132, 0.2);
    for (const side of [-0.5, 0.5]) {
      a.cylinder(0.025, 0.95, [side, 0, 0], RAIL, 0.004, 8);
      a.ball(0.045, [side, 0, 0.97], 0x8a7440, 2);
      a.cylinder(0.13, 0.03, [side, 0, 0], RAIL, 0.008, 12);
    }
    a.tube(Array.from({ length: 9 }, (_, i): Vec => [-0.5 + i / 8, 0, 0.9 - 0.16 * (1 - ((i - 4) / 4) ** 2)]), 0.022, 0x7a2f33, 6);
    return a;
  },
  pit_wall: () => {
    const a = new Carver(4133, 0.6);
    const rows = Array.from({ length: 9 }, (_, row) => Array.from({ length: 5 }, (__, column): Vec => [column - 2, a.random() * 0.35 + row * 0.08, -row]));
    a.sheet(rows, [0, 6, -4], (row, column) => ({ color: blend(CLAY, 0x14110f, Math.min(1, row / 8 + ((column + row) % 3) * 0.08)) }), 60);
    return a;
  },
} satisfies Recipes;

