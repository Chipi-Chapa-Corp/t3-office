import { Carver } from "../carver.ts";
import { blend, type Vec } from "../sculptor.ts";
import { BRASS, IRON, LIT, UP } from "../shopJoinery.ts";
import { SHOP } from "../shopPlan.ts";
import { CABINET, HATCH, STAIRS, WELL } from "./cellarPlan.ts";

const RENDER = 0xb3a795;
const BRICKS = [0x9a6049, 0xa8705a, 0x8a5342] as const;
const CONCRETE = 0xa9a49a;
const COPING = 0xc6beb0;
const RAIL = 0x2b3a57;
const PAINTED_STEEL = 0x8b9a8c;
const WARM = 0xffd9a0;
const LEAF = 0x3f5a63;

const { width, lead, tread, risers, landing, wall, depth } = STAIRS;
const { length, rise, landingFrom } = WELL;
const DEEP = depth + 0.1;
const HEAD = HATCH.height - depth;
const RAIL_X = width + wall / 2;
const FRAME = 0.07;
const POST_STEP = 1.17;
const BAR_STEP = 0.146;

function slab(a: Carver, [x0, x1]: readonly [number, number], [y0, y1]: readonly [number, number], [z0, z1]: readonly [number, number], color: number, bevel = 0): void {
  a.box([x1 - x0, y1 - y0, z1 - z0], [(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2], color, bevel);
}

function lineWell(a: Carver): void {
  const [near, far] = [-HATCH.out - HATCH.width / 2 - FRAME, -HATCH.out + HATCH.width / 2 + FRAME];
  const line = (x: number, [from, to]: readonly [number, number], low: number, side: 1 | -1) =>
    a.quad(to - from, 0.02 - low, [x, (from + to) / 2, (0.02 + low) / 2], RENDER, { turn: [0, 0, side * UP] });
  line(width, [0, length], -DEEP, -1);
  line(0, [0, near], -DEEP, 1);
  line(0, [far, length], -DEEP, 1);
  line(0, [near, far], HEAD + FRAME, 1);
  a.quad(width, DEEP + 0.02, [width / 2, length, (0.02 - DEEP) / 2], RENDER);
  slab(a, [width - 0.03, width + wall + 0.03], [0, length + wall + 0.03], [0.02, 0.1], COPING, 0.015);
  slab(a, [0.02, width - 0.03], [length - 0.03, length + wall + 0.03], [0.02, 0.1], COPING, 0.015);
}

function showBricks(a: Carver): void {
  for (const [from, course, rows] of [[1.5, 3, 3], [2.95, 9, 4], [4.7, 4, 3]] as const) {
    for (let row = 0; row < rows; row += 1) {
      for (let i = 0; i < rows - Math.abs(row - 1); i += 1) {
        const [at, z] = [from + i * 0.25 + (row % 2) * 0.125, -0.09 * (course + row)];
        slab(a, [width - 0.007, width + 0.01], [at, at + 0.235], [z, z + 0.075], BRICKS[(i + row) % BRICKS.length]!);
      }
    }
  }
}

function laySteps(a: Carver): void {
  slab(a, [0, width], [0, lead], [-0.4, 0], COPING, 0.01);
  for (let step = 1; step < risers; step += 1) {
    const [edge, top] = [lead + step * tread, -step * rise];
    a.quad(width, tread, [width / 2, edge - tread / 2, top], CONCRETE, { turn: [-UP, 0, 0] });
    a.quad(width, rise, [width / 2, edge, top - rise / 2], CONCRETE, { turn: [0, 0, Math.PI] });
  }
  slab(a, [0, width], [landingFrom - 0.01, length], [-DEEP - 0.05, -depth], blend(CONCRETE, 0, 0.08));
}

function trimSteps(a: Carver): void {
  for (let step = 1; step < risers; step += 1) {
    const [edge, top] = [lead + step * tread, -step * rise];
    slab(a, [0.02, width - 0.02], [edge - 0.035, edge + 0.006], [top - 0.03, top + 0.004], COPING);
  }
  slab(a, [0.12, 0.72], [-HATCH.out - 0.42, -HATCH.out + 0.42], [-depth, -depth + 0.02], 0x3b3733, 0.008);
  for (let i = 0; i < 5; i += 1) slab(a, [1.0 + i * 0.05, 1.025 + i * 0.05], [landingFrom + landing - 0.42, landingFrom + landing - 0.16], [-depth, -depth + 0.012], IRON);
}

function railIn(a: Carver): void {
  const runs: readonly (readonly [Vec, Vec])[] = [
    [[RAIL_X, 0.12, 0.1], [RAIL_X, length + wall / 2, 0.1]],
    [[RAIL_X, length + wall / 2, 0.1], [0.07, length + wall / 2, 0.1]],
  ];
  for (const [[x0, y0, z], [x1, y1]] of runs) {
    const long = Math.hypot(x1 - x0, y1 - y0);
    const spot = (at: number, up: number): Vec => [x0 + ((x1 - x0) * at) / long, y0 + ((y1 - y0) * at) / long, z + up];
    const posts = Math.max(1, Math.round(long / POST_STEP));
    for (let i = 0; i <= posts; i += 1) {
      const at = (i / posts) * long;
      a.box([0.045, 0.045, 0.94], spot(at, 0.47), RAIL, 0.006);
      a.ball(0.034, spot(at, 0.97), RAIL, 1);
    }
    const bars = Math.round(long / BAR_STEP);
    for (let i = 1; i < bars; i += 1) a.box([0.016, 0.016, 0.76], spot((i / bars) * long, 0.48), RAIL);
    for (const up of [0.1, 0.88]) a.tube([spot(0, up), spot(long, up)], up > 0.5 ? 0.024 : 0.014, RAIL, 6);
  }
  const grip = (y: number): Vec => [width - 0.07, y, 0.86 - Math.min(depth, Math.max(0, ((y - lead) / tread + 0.5) * rise))];
  a.tube([grip(0.34), grip(landingFrom), grip(landingFrom + 0.3)], 0.02, RAIL, 7);
  for (const y of [0.6, 2.2, 3.9]) a.tube([[width, y, grip(y)[2] - 0.07], [width - 0.07, y, grip(y)[2] - 0.05], grip(y)], 0.011, RAIL, 5);
}

function wireUp(a: Carver): void {
  const [x, y] = [CABINET.x, 0.42];
  slab(a, [x - 0.31, x + 0.31], [y - 0.17, y + 0.17], [0, 0.08], CONCRETE);
  slab(a, [x - 0.29, x + 0.29], [y - 0.15, y + 0.15], [0.08, 0.98], PAINTED_STEEL, 0.015);
  slab(a, [x - CABINET.halfWidth, x + CABINET.halfWidth], [y - 0.18, y + 0.18], [0.98, 1.03], blend(PAINTED_STEEL, 0, 0.12), 0.015);
  slab(a, [x - 0.004, x + 0.004], [y - 0.156, y - 0.14], [0.12, 0.95], blend(PAINTED_STEEL, 0, 0.5));
  for (let i = 0; i < 4; i += 1) for (const side of [-1, 1]) slab(a, [x + side * 0.15 - 0.09, x + side * 0.15 + 0.09], [y - 0.157, y - 0.14], [0.78 + i * 0.035, 0.79 + i * 0.035], blend(PAINTED_STEEL, 0, 0.45));
  a.cylinder(0.014, 0.02, [x + 0.05, y - 0.15, 0.55], BRASS, 0, 8, { turn: [UP, 0, 0] });
  const cable = 0x23262b;
  const [slot, floor] = [length - 0.05, -depth + 2.2];
  a.tube([[x, y + 0.15, 0.2], [x - 0.02, y + 0.34, 0.03], [width + wall + 0.09, y + 0.7, 0.03], [width + wall + 0.09, slot, 0.03], [width + wall + 0.02, slot + 0.02, 0.125], [width - 0.05, slot, 0.125], [width - 0.055, slot, -0.1], [width - 0.055, slot - 0.02, floor], [width - 0.2, slot - 0.03, floor], [0.06, slot - 0.03, floor - 0.04], [0.03, -HATCH.out + HATCH.width / 2 + 0.05, floor - 0.04]], 0.021, cable, 6, { smooth: 80 });
  for (const at of [0.35, 0.62, 0.9]) slab(a, [width * at - 0.012, width * at + 0.012], [length - 0.075, length], [floor - 0.06, floor + 0.03], IRON);
}

function hangLamp(a: Carver): void {
  const [y, z] = [-HATCH.out, HEAD + 0.24];
  a.box([0.05, 0.27, 0.15], [0.025, y, z], IRON, 0.02);
  a.ball(0.062, [0.075, y, z], WARM, 2, { ...LIT, stretch: [0.9, 1.7, 1] });
  for (const at of [-0.07, 0, 0.07]) a.tube([[0.03, y + at, z - 0.075], [0.125, y + at, z - 0.05], [0.14, y + at, z], [0.125, y + at, z + 0.05], [0.03, y + at, z + 0.075]], 0.006, IRON, 4);
}

function frameHatch(a: Carver): void {
  const [near, far] = [-HATCH.out - HATCH.width / 2, -HATCH.out + HATCH.width / 2];
  for (const [from, to] of [[near - FRAME, near], [far, far + FRAME]] as const) slab(a, [-SHOP.wall - 0.02, 0.03], [from, to], [-depth, HEAD + FRAME], blend(LEAF, 0, 0.3));
  slab(a, [-SHOP.wall - 0.02, 0.03], [near, far], [HEAD, HEAD + FRAME], blend(LEAF, 0, 0.3));
  slab(a, [-SHOP.wall, 0.02], [near, far], [-DEEP, -depth + 0.004], COPING);
}

function broom(a: Carver): void {
  a.tube([[width - 0.32, length - 0.2, -depth + 0.1], [width - 0.12, length - 0.04, -depth + 1.42]], 0.014, 0xc79a62, 6);
  a.box([0.32, 0.07, 0.08], [width - 0.32, length - 0.2, -depth + 0.1], 0x7c4a34, 0.012, { turn: [0, 0.1, 0] });
  a.box([0.3, 0.055, 0.07], [width - 0.325, length - 0.2, -depth + 0.035], 0xd8b46a, 0, { taper: 0.94 });
}

export const CELLAR_PROPS = {
  cellar_steps: () => {
    const a = new Carver(940, 0.7);
    lineWell(a);
    laySteps(a);
    return a;
  },
  cellar_railing: () => {
    const a = new Carver(942, 0);
    showBricks(a);
    trimSteps(a);
    railIn(a);
    wireUp(a);
    frameHatch(a);
    hangLamp(a);
    broom(a);
    return a;
  },
  cellar_door: () => {
    const a = new Carver(941, 0);
    const [w, h] = [HATCH.width - 0.05, HATCH.height - 0.03];
    a.box([w, 0.045, h], [w / 2, 0, h / 2 + 0.015], LEAF, 0.01);
    for (const side of [-1, 1]) {
      a.box([w - 0.06, 0.012, 0.26], [w / 2, side * 0.026, 0.17], 0x9aa2a4, 0.004);
      a.ring(0.17, 0.02, [w / 2, side * 0.025, 1.52], 0x9aa2a4, 20, 6, [UP, 0, 0]);
      a.cylinder(0.155, 0.006, [w / 2, side * 0.024, 1.52], WARM, 0, 20, { ...LIT, turn: [side * UP, 0, 0] });
      for (const at of [-0.05, 0.05]) for (const isUpright of [true, false]) a.box(isUpright ? [0.007, 0.006, 0.3] : [0.3, 0.006, 0.007], [w / 2 + (isUpright ? at : 0), side * 0.034, 1.52 + (isUpright ? 0 : at)], IRON);
      a.box([0.06, 0.02, 0.2], [w - 0.09, side * 0.03, 1.02], 0x9aa2a4, 0.006);
      a.tube([[w - 0.09, side * 0.03, 1.05], [w - 0.09, side * 0.085, 1.05], [w - 0.22, side * 0.085, 1.05]], 0.012, 0xc4c8c8, 7);
    }
    for (const z of [0.3, 1.02, 1.78]) a.cylinder(0.02, 0.13, [0.004, 0, z], IRON, 0, 8);
    a.box([w - 0.02, 0.02, 0.012], [w / 2, 0, 0.007], WARM, 0, LIT);
    a.box([0.012, 0.02, h - 0.1], [w + 0.011, 0, h / 2], WARM, 0, LIT);
    return a;
  },
} satisfies Readonly<Record<string, () => Carver>>;
