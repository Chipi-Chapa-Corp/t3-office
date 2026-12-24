import { MODEL_SOLIDS, type SolidShape } from "@t3-office/protocol";
import type { Recipes } from "../../venues/venue.ts";
import { Carver } from "../../world/carver.ts";
import type { Vec } from "../../world/sculptor.ts";
import { type Covered, HEM, MODELS_UNDER, SHEET_SOLIDS, sheetOver } from "./covered.ts";

const [CLOTH, STITCH] = [0xc9c4b6, 0x8d877a] as const;
const TAU = Math.PI * 2;
const SMOOTH = 180;
const SAG = 1.5;
const STEP = 0.02;
const FOLD = { every: 0.34, deep: 0.17, samples: 4 } as const;
const AROUND = { least: 32, most: 64 } as const;
const LOOKS = 240;
const WINDOW = [-4, -3, -2, -1, 0, 1, 2, 3, 4] as const;
const TOP = [0, 0.55, 0.95] as const;
const FALL = [0.02, 0.2, 0.6, 0.95, 0.962, 1] as const;

function distanceTo({ x, z, halfW, halfD, round }: SolidShape, px: number, pz: number): number {
  return Math.max(0, Math.hypot(Math.max(0, Math.abs(px - x) - halfW), Math.max(0, Math.abs(pz - z) - halfD)) - round);
}

function drape(model: Covered, seed: number): Carver {
  const shapes = MODEL_SOLIDS[model];
  const a = new Carver(seed, 0.35);
  const middleOf = (axis: "x" | "z", half: "halfW" | "halfD") => {
    const edges = shapes.flatMap((shape) => [-1, 1].map((side) => shape[axis] + side * (shape[half] + shape.round)));
    return (Math.min(...edges) + Math.max(...edges)) / 2;
  };
  const [x0, z0] = [middleOf("x", "halfW"), middleOf("z", "halfD")];
  const farthest = Math.max(...shapes.map(({ x, z, halfW, halfD, round }) => Math.hypot(Math.abs(x - x0) + halfW, Math.abs(z - z0) + halfD) + round));
  const edgeAt = (angle: number) => {
    for (let far = farthest; far > 0; far -= STEP) if (shapes.some((shape) => distanceTo(shape, x0 + Math.cos(angle) * far, z0 + Math.sin(angle) * far) === 0)) return far + 0.012;
    return 0.05;
  };
  const heightAt = (x: number, z: number) => Math.max(...shapes.map((shape) => shape.top + 0.015 - SAG * distanceTo(shape, x, z)));
  const bare = Array.from({ length: LOOKS }, (_, i) => edgeAt((i / LOOKS) * TAU));
  const rim = bare.map((edge, i) => Math.max(edge, WINDOW.reduce<number>((sum, by) => sum + bare[(i + by + LOOKS) % LOOKS]!, 0) / WINDOW.length));
  const outline = Array.from({ length: LOOKS + 1 }, (_, i): readonly [number, number] => [Math.cos((i / LOOKS) * TAU) * rim[i % LOOKS]!, Math.sin((i / LOOKS) * TAU) * rim[i % LOOKS]!]);
  const walked = outline.reduce<number[]>((sums, [x, z], i) => [...sums, i === 0 ? 0 : sums.at(-1)! + Math.hypot(x - outline[i - 1]![0], z - outline[i - 1]![1])], []);
  const length = walked.at(-1)!;
  const folds = Math.max(6, Math.round(length / FOLD.every));
  const around = Math.min(AROUND.most, Math.max(AROUND.least, folds * FOLD.samples));
  const columns = Array.from({ length: around + 1 }, (_, i) => {
    const share = (i % around) / around;
    const next = walked.findIndex((far) => far > share * length);
    const between = (share * length - walked[next - 1]!) / (walked[next]! - walked[next - 1]!);
    const [x, z] = [0, 1].map((axis) => outline[next - 1]![axis]! + (outline[next]![axis]! - outline[next - 1]![axis]!) * between) as [number, number];
    const edge = Math.hypot(x, z);
    const wave = Math.abs(Math.sin(share * folds * Math.PI + 0.9 * Math.sin(share * TAU * 3 + seed))) * (0.6 + 0.4 * Math.sin(share * TAU * 5 + seed * 1.7));
    return { across: x / edge, deep: z / edge, edge, wave };
  });
  const spot = ({ across, deep }: (typeof columns)[number], far: number, up: number): Vec => [x0 + across * far, -(z0 + deep * far), up];
  const rows = [
    ...TOP.map((share) => columns.map((one) => {
      const far = Math.max(0.0012, one.edge * share);
      return spot(one, far, heightAt(x0 + one.across * far, z0 + one.deep * far));
    })),
    ...FALL.map((fall, row) => columns.map((one) => {
      const up = heightAt(x0 + one.across * one.edge, z0 + one.deep * one.edge);
      const isHem = row >= FALL.length - 2;
      const hang = fall ** 0.6 * (HEM - 0.012 - FOLD.deep * (1 - one.wave)) + (isHem ? 0.008 : 0);
      return spot(one, one.edge + hang, 0.006 + (up - 0.006) * (1 - fall) - 0.01 * Math.sin(fall * Math.PI) * one.wave);
    })),
  ];
  a.sheet(rows, [x0, -z0, 0.2], (row) => ({ color: row === rows.length - 3 ? STITCH : CLOTH }), SMOOTH);
  return a;
}

export const SHEETS: Recipes = Object.fromEntries(MODELS_UNDER.map((model, i) => [sheetOver(model), () => drape(model, 4300 + i).standAs(SHEET_SOLIDS[sheetOver(model)]!)]));
