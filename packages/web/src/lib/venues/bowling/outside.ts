import { SIGNS } from "../../world/houseRow.ts";
import { BLANK, type Finish, type Opening, type Point } from "../../world/masonry.ts";
import { blend } from "../../world/sculptor.ts";
import { signBand } from "../../world/shopfront.ts";
import type { Site } from "../../world/site.ts";
import { HALL, PLINTH, THICK, YARD } from "./hall.ts";
import { TONE } from "./palette.ts";

export const OUTER = { half: HALL.halfWidth + THICK, back: HALL.back - THICK, eaves: HALL.height + 0.25, crown: HALL.height + 1.2, top: HALL.height + 1.4 } as const;
const CANOPY = { up: HALL.drop + 2.62, thick: 0.18, out: 1.1 } as const;
const STUCCO: Finish = { kind: "stucco", color: 0xf0e2c4, plan: BLANK };
const SIDE: Finish = { kind: "stucco", color: 0x3f8f8a, plan: BLANK };
const SUNK = { steps: 7, depth: 0.42 } as const;
const ZINC = 0x6f8791;
const BULB = 0xffd58a;
const ARC = 8;
const PIN: readonly (readonly [share: number, reach: number])[] = [[0, 0.07], [0.12, 0.125], [0.3, 0.159], [0.45, 0.125], [0.57, 0.078], [0.61, 0.066], [0.65, 0.06], [0.69, 0.063], [0.78, 0.076], [0.87, 0.085], [0.95, 0.06], [1, 0.001]];
const STRIPES = new Set([5, 7]);

type Outline = readonly (readonly [up: number, reach: number])[];

function ballOutline(radius: number, rings: number): Outline {
  return Array.from({ length: rings + 1 }, (_, i) => {
    const angle = Math.PI * (i / rings - 0.5);
    return [radius + Math.sin(angle) * radius, Math.max(0.001, Math.cos(angle) * radius)];
  });
}

function pinOutline(height: number): Outline {
  return PIN.map(([up, reach]) => [up * height, reach * height]);
}

const paintOfPin = (ring: number) => (STRIPES.has(ring) ? TONE.coral : TONE.pin);

function turnOut({ stone }: Site, x: number, y: number, z: number, outline: Outline, paint: (ring: number) => number): void {
  for (let ring = 1; ring < outline.length; ring += 1) {
    const [[low, wide], [high, narrow]] = [outline[ring - 1]!, outline[ring]!];
    stone.tube(x, y + low, z, high - low, wide, narrow, 12, paint(ring), false);
  }
}

function raiseFromWall({ stone }: Site, x: number, y: number, outline: Outline, paint: (ring: number) => number, lean = 0): void {
  const { steps, depth } = SUNK;
  const spot = ([up, reach]: Outline[number], step: number): Point => {
    const angle = Math.PI * (step / steps - 0.5);
    return [x + up * lean + Math.sin(angle) * reach, y + up, Math.cos(angle) * reach * depth];
  };
  for (let ring = 1; ring < outline.length; ring += 1) {
    const [low, high] = [outline[ring - 1]!, outline[ring]!];
    for (let step = 0; step < steps; step += 1) stone.quad(spot(low, step), spot(low, step + 1), spot(high, step + 1), spot(high, step), "plain", paint(ring));
  }
}

function arch(i: number): readonly [x: number, y: number] {
  const angle = Math.PI * (1 - i / ARC);
  return [Math.cos(angle) * (OUTER.half + 0.12), OUTER.eaves + Math.sin(angle) * (OUTER.crown - OUTER.eaves)];
}

function raiseRoof({ stone }: Site): void {
  const back = OUTER.back - 0.12;
  for (let i = 0; i < ARC; i += 1) {
    const [[x0, y0], [x1, y1]] = [arch(i), arch(i + 1)];
    stone.quad([x0, y0, -0.2], [x1, y1, -0.2], [x1, y1, back], [x0, y0, back], "slate", ZINC, [1, 1, 0, 0.3]);
    stone.quad([x1, OUTER.eaves, back], [x0, OUTER.eaves, back], [x0, y0, back], [x1, y1, back], SIDE.kind, SIDE.color, BLANK);
  }
}

function raiseFront(site: Site, openings: readonly Opening[]): void {
  const { stone } = site;
  const { half, top } = OUTER;
  stone.pierced({ x0: -half, x1: half, y0: 0, y1: top }, openings, STUCCO, { depth: -HALL.front, color: TONE.coral });
  const [left, right] = openings.map(({ x, w }) => [x - w / 2, x + w / 2]).toSorted((a, b) => a[0]! - b[0]!) as [[number, number], [number, number]];
  for (const [from, to] of [[-half, left[0]], [left[1], right[0]], [right[1], half]] as const) stone.relief((from + to) / 2, 0, to - from, HALL.drop + 0.42, PLINTH, TONE.navy);
  stone.relief((right[0] + right[1]) / 2, 0, right[1] - right[0], HALL.drop + 0.42, PLINTH, TONE.navy);
  stone.relief(0, CANOPY.up, half * 2 + 0.1, CANOPY.thick, CANOPY.out, TONE.coral);
  stone.relief(0, CANOPY.up + CANOPY.thick, half * 2 + 0.1, 0.05, CANOPY.out + 0.04, TONE.cream);
  for (let i = 0; i < 16; i += 1) stone.box(-half + ((i + 0.5) * half * 2) / 16, CANOPY.up + 0.045, CANOPY.out + 0.035, 0.09, 0.09, 0.07, BULB, "lamp");
  stone.relief(0, top, half * 2 + 0.14, 0.16, 0.12, TONE.navy, -0.06);
  stone.box(0, OUTER.eaves, -0.16, half * 2, top - OUTER.eaves, 0.3, STUCCO.color);
}

function raiseSign(site: Site): void {
  const { stone } = site;
  const [x, y, w, h] = [1.15, CANOPY.up + 0.62, 6.1, 1.05];
  stone.relief(x, y - 0.16, w + 0.32, h + 0.32, 0.1, TONE.coral);
  signBand(site, SIGNS.indexOf("BOWLING"), x, y, w, h, 0.24, TONE.navy);
  for (let i = 0; i < 20; i += 1) for (const edge of [y - 0.08, y + h + 0.08]) stone.box(x - w / 2 + ((i + 0.5) * w) / 20, edge - 0.035, 0.12, 0.07, 0.07, 0.07, BULB, "lamp");
  const deck = CANOPY.up + CANOPY.thick + 0.05;
  turnOut(site, -3.55, deck, 0.7, pinOutline(4.3), paintOfPin);
  turnOut(site, -2.45, deck, 0.6, ballOutline(0.46, 7), () => TONE.teal);
}

function raiseSides(site: Site): void {
  const { stone } = site;
  const { half, back, eaves } = OUTER;
  stone.walls(-half, half, back, 0, 0, eaves, null, SIDE, SIDE);
  stone.within(half, 0, back / 2, Math.PI / 2, () => {
    const reach = -back / 2;
    stone.relief(0, 0, reach * 2, HALL.drop + 0.42, PLINTH, TONE.navy);
    stone.relief(0, eaves - 0.42, reach * 2, 0.16, 0.06, TONE.coral);
    stone.relief(0, eaves - 0.2, reach * 2, 0.16, 0.06, TONE.cream);
    const ground = HALL.drop + 0.42;
    raiseFromWall(site, YARD.ball.at, ground, ballOutline(YARD.ball.radius, 8), () => TONE.coral);
    for (const [i, streak] of [0.55, 1.1, 1.65, 2.1].entries()) stone.relief(-10.2 + (i % 2) * 0.3, ground + streak, 2.6 - (i % 2) * 0.7, 0.1, 0.02, TONE.cream);
    for (const [x, lean] of [[-5.2, 0.42], [-3, 0.2], [-0.9, 0], [0.7, 0], [2.3, 0], [3.9, 0]] as const) raiseFromWall(site, x, ground, pinOutline(YARD.pins.height), paintOfPin, lean);
    furnishYard(site);
  });
}

function furnishYard({ stone }: Site): void {
  const { back, eaves } = OUTER;
  const ground = HALL.drop;
  const { door } = YARD;
  stone.relief(door, ground, 1.34, 2.36, 0.07, TONE.cream);
  stone.relief(door, ground + 0.06, 1.06, 2.16, 0.1, TONE.coral);
  for (const up of [0.24, 1.02]) stone.relief(door, ground + up, 0.78, 0.62, 0.125, 0xc8553b);
  stone.box(door, ground + 1.76, 0.1, 0.5, 0.26, 0.03, BULB, "lamp");
  stone.box(door + 0.4, ground + 1.04, 0.1, 0.035, 0.2, 0.07, TONE.brass);
  stone.box(door, ground - 0.12, 0.36, 1.6, 0.1, 0.72, 0xb9b2a4);
  stone.relief(door, ground + 2.5, 1.5, 0.08, 0.62, ZINC);
  stone.box(door, ground + 2.4, 0.34, 0.16, 0.1, 0.16, BULB, "lamp");
  for (const [x, up, out, w, h, tone] of [[8.7, 0, 0.42, 0.72, 0.5, 0xb98a54], [8.76, 0.5, 0.4, 0.6, 0.42, 0xcfa06a], [9.5, 0, 0.4, 0.66, 0.44, 0xa87a48]] as const) {
    stone.box(x, ground + up, out, w, h, 0.56, tone);
    for (const at of [0.08, 0.5, 0.92]) stone.box(x, ground + up + at * h - 0.035, out + 0.02, w + 0.03, 0.07, 0.57, blend(tone, TONE.ink, 0.25));
  }
  for (const x of [back / 2 + 0.35, 5.6, -back / 2 - 0.35]) {
    stone.tube(x, ground, 0.11, eaves - 0.3 - ground, 0.055, 0.055, 10, ZINC, true);
    for (const up of [0.4, 1.9, 3.3]) stone.box(x, ground + up, 0.07, 0.17, 0.05, 0.14, 0x55686f);
    stone.box(x, eaves - 0.32, 0.12, 0.26, 0.24, 0.24, ZINC);
  }
}

export function raiseOutside(site: Site, openings: readonly Opening[]): void {
  site.stone.lightAtNight("floodlit");
  raiseSides(site);
  raiseFront(site, openings);
  raiseSign(site);
  raiseRoof(site);
}
