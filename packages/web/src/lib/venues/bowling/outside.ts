import { SIGNS } from "../../world/houseRow.ts";
import type { Opening } from "../../world/masonry.ts";
import { signBand } from "../../world/shopfront.ts";
import type { Site } from "../../world/site.ts";
import { HALL, THICK } from "./hall.ts";
import { TONE } from "./palette.ts";

export const OUTER = { half: HALL.halfWidth + THICK, back: HALL.back - THICK, eaves: HALL.height + 0.25, crown: HALL.height + 1.2, top: HALL.height + 1.4 } as const;
const CANOPY = { up: HALL.drop + 2.62, thick: 0.18, out: 1.1 } as const;
const STUCCO = 0xf0e2c4;
const SIDE = 0x3f8f8a;
const ZINC = 0x6f8791;
const BULB = 0xffd58a;
const ARC = 8;
const PIN: readonly (readonly [share: number, reach: number])[] = [[0, 0.07], [0.12, 0.125], [0.3, 0.159], [0.45, 0.125], [0.57, 0.078], [0.61, 0.066], [0.65, 0.06], [0.69, 0.063], [0.78, 0.076], [0.87, 0.085], [0.95, 0.06], [1, 0.001]];
const STRIPES = new Set([5, 7]);

function raisePin({ stone }: Site, x: number, y: number, z: number, height: number, lean = 0): void {
  stone.within(x, y, z, Math.PI / 2, () => {
    for (let i = 1; i < PIN.length; i += 1) {
      const [[low, wide], [high, narrow]] = [PIN[i - 1]!, PIN[i]!];
      stone.tube(0, low * height, 0, (high - low) * height, wide * height, narrow * height, 12, STRIPES.has(i) ? TONE.coral : TONE.pin, false);
    }
  }, lean);
}

function raiseBall({ stone }: Site, x: number, y: number, z: number, radius: number, color: number): void {
  const rings = 7;
  for (let i = 0; i < rings; i += 1) {
    const [low, high] = [i, i + 1].map((ring) => -Math.PI / 2 + (Math.PI * ring) / rings) as [number, number];
    stone.tube(x, y + Math.sin(low) * radius, z, (Math.sin(high) - Math.sin(low)) * radius, Math.max(0.001, Math.cos(low) * radius), Math.max(0.001, Math.cos(high) * radius), 14, color, false);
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
    stone.quad([x1, OUTER.eaves, back], [x0, OUTER.eaves, back], [x0, y0, back], [x1, y1, back], "stucco", SIDE);
  }
}

function raiseFront(site: Site, openings: readonly Opening[]): void {
  const { stone } = site;
  const { half, top } = OUTER;
  stone.pierced({ x0: -half, x1: half, y0: 0, y1: top }, openings, { kind: "stucco", color: STUCCO }, { depth: -HALL.front, color: TONE.coral });
  const [left, right] = openings.map(({ x, w }) => [x - w / 2, x + w / 2]).toSorted((a, b) => a[0]! - b[0]!) as [[number, number], [number, number]];
  for (const [from, to] of [[-half, left[0]], [left[1], right[0]], [right[1], half]] as const) stone.relief((from + to) / 2, 0, to - from, HALL.drop + 0.42, 0.05, TONE.navy);
  stone.relief((right[0] + right[1]) / 2, 0, right[1] - right[0], HALL.drop + 0.42, 0.05, TONE.navy);
  stone.relief(0, CANOPY.up, half * 2 + 0.1, CANOPY.thick, CANOPY.out, TONE.coral);
  stone.relief(0, CANOPY.up + CANOPY.thick, half * 2 + 0.1, 0.05, CANOPY.out + 0.04, TONE.cream);
  for (let i = 0; i < 16; i += 1) stone.box(-half + ((i + 0.5) * half * 2) / 16, CANOPY.up + 0.045, CANOPY.out + 0.035, 0.09, 0.09, 0.07, BULB, "lamp");
  stone.relief(0, top, half * 2 + 0.14, 0.16, 0.12, TONE.navy, -0.06);
  stone.box(0, OUTER.eaves, -0.16, half * 2, top - OUTER.eaves, 0.3, STUCCO, "stucco");
}

function raiseSign(site: Site): void {
  const { stone } = site;
  const [x, y, w, h] = [1.15, CANOPY.up + 0.62, 6.1, 1.05];
  stone.relief(x, y - 0.16, w + 0.32, h + 0.32, 0.1, TONE.coral);
  signBand(site, SIGNS.indexOf("BOWLING"), x, y, w, h, 0.24, TONE.navy);
  for (let i = 0; i < 20; i += 1) for (const edge of [y - 0.08, y + h + 0.08]) stone.box(x - w / 2 + ((i + 0.5) * w) / 20, edge - 0.035, 0.12, 0.07, 0.07, 0.07, BULB, "lamp");
  raisePin(site, -3.55, CANOPY.up + CANOPY.thick + 0.05, 0.52, 4.3);
  raiseBall(site, -2.45, CANOPY.up + CANOPY.thick + 0.5, 0.6, 0.46, TONE.teal);
}

function raiseSides(site: Site): void {
  const { stone } = site;
  const { half, back, eaves } = OUTER;
  stone.walls(-half, half, back, 0, 0, eaves, null, { kind: "stucco", color: SIDE }, { kind: "stucco", color: SIDE });
  stone.within(half, 0, back / 2, Math.PI / 2, () => {
    const reach = -back / 2;
    stone.relief(0, 0, reach * 2, HALL.drop + 0.42, 0.05, TONE.navy);
    stone.relief(0, eaves - 0.42, reach * 2, 0.16, 0.06, TONE.coral);
    stone.relief(0, eaves - 0.2, reach * 2, 0.16, 0.06, TONE.cream);
    const ground = HALL.drop + 0.42;
    raiseBall(site, -7.4, ground + 1.25, 0, 1.25, TONE.coral);
    for (const [i, streak] of [0.55, 1.1, 1.65, 2.1].entries()) stone.relief(-10.2 + (i % 2) * 0.3, ground + streak, 2.6 - (i % 2) * 0.7, 0.1, 0.02, TONE.cream);
    for (const [x, lean] of [[-4.6, 0.42], [-2.6, 0.2], [-0.9, 0], [0.7, 0], [2.3, 0], [3.9, 0]] as const) raisePin(site, x, ground, 0.03, 2.75, lean);
  });
}

export function raiseOutside(site: Site, openings: readonly Opening[]): void {
  raiseSides(site);
  raiseFront(site, openings);
  raiseSign(site);
  raiseRoof(site);
}
