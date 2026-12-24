import { Carver } from "../world/carver.ts";
import type { Skin } from "../world/mesh.ts";
import { mix, type Vec } from "../world/sculptor.ts";
import { CHROME, DARK, follow, lacquer, PAINTED, RUBBER, spot } from "../world/vehicles/bodyPlan.ts";
import { between, type Coachwork } from "../world/vehicles/coachwork.ts";
import { SIDES } from "../world/vehicles/trim.ts";
import { type Dial, DIAL_FROM, DIAL_SWEEP, type Door, type Helm, type Place } from "./models.ts";

const REFLECTED_SKY = 0xa9cdec;
export const WALL = 0.055;
export const WALNUT: Skin = lacquer(0x7a4a2b);
const IVORY = 0xf6f0df;
const SILL_LIFT = 0.03;
const LEAF_GAP = 0.006;
const LEAF_STEPS = 5;
const LEAF_RAILS = [0, 0.14, 0.4, 0.64, 0.82, 0.93, 1] as const;
const SASH = 0.92;

export interface Trim {
  readonly floor: number;
  readonly hide: number;
  readonly seam: number;
}

export function sideWall(a: Carver, body: Coachwork, { floor, hide, seam }: Trim, from: number, to: number): void {
  const steps = 5;
  const rim = Array.from({ length: steps + 1 }, (_, i) => body.rimAt(mix(from, to, i / steps)));
  a.sheet([rim, rim.map(([side, y, z]): Vec => [side - WALL, y, z - 0.05]), rim.map(([side, y]): Vec => [side - WALL, y, floor])], [0, rim[2]![1], floor], () => ({ color: hide }), 50);
  a.tube(rim, 0.021, seam, 5);
}

export function bucketSeat(a: Carver, { ahead, side, hip }: Place, { hide, seam }: Trim): void {
  const at = (forward: number, up: number) => spot(ahead + forward, side, up);
  a.box([0.5, 0.54, 0.16], at(0.1, hip - 0.1), hide, 0.07, { turn: [0.12, 0, 0] });
  a.box([0.5, 0.15, 0.6], at(-0.235, hip + 0.2), hide, 0.07, { turn: [-0.3, 0, 0] });
  for (const s of SIDES) {
    a.box([0.07, 0.46, 0.13], [side + s * 0.235, -ahead - 0.1, hip - 0.02], hide, 0.032, { turn: [0.12, 0, 0] });
    a.box([0.07, 0.17, 0.46], [side + s * 0.235, -ahead + 0.17, hip + 0.18], hide, 0.032, { turn: [-0.3, 0, 0] });
  }
  for (const k of [-2, -1, 0, 1, 2]) {
    a.tube([at(0.32, hip - 0.012), at(0.1, hip - 0.014), at(-0.09, hip + 0.015)].map(([x, y, z]): Vec => [x + k * 0.068, y, z]), 0.005, seam, 3);
    a.tube([0.08, 0.26, 0.44].map((up): Vec => [side + k * 0.068, -ahead + 0.148 + up * 0.31, hip + up]), 0.005, seam, 3);
  }
}

export function bench(a: Carver, { ahead, side, hip }: Place, { hide, seam }: Trim): void {
  const wide = side * 2 + 0.48;
  a.box([wide, 0.5, 0.15], spot(ahead + 0.08, 0, hip - 0.09), hide, 0.06, { turn: [0.08, 0, 0] });
  a.box([wide, 0.14, 0.56], spot(ahead - 0.22, 0, hip + 0.2), hide, 0.06, { turn: [-0.26, 0, 0] });
  for (let i = 1; i < 8; i += 1) {
    const across = wide * (i / 8 - 0.5);
    a.tube([spot(ahead + 0.31, across, hip - 0.01), spot(ahead - 0.08, across, hip + 0.012)], 0.005, seam, 3);
    a.tube([0.08, 0.26, 0.42].map((up): Vec => [across, -ahead + 0.142 + up * 0.27, hip + up]), 0.005, seam, 3);
  }
}

export function carveDial(a: Carver, { ahead, side, up, tilt, radius }: Dial, marks: number): void {
  a.at(spot(ahead, side, up), [tilt, 0, 0], () => {
    a.cylinder(radius * 1.14, 0.03, [0, 0, -0.022], CHROME.color, 0.006, 20, { code: CHROME.code });
    a.cylinder(radius, 0.012, [0, 0, 0], IVORY, 0, 20);
    for (let i = 0; i <= marks; i += 1) {
      const angle = DIAL_FROM + (DIAL_SWEEP * i) / marks;
      const [sin, cos] = [Math.sin(angle), Math.cos(angle)];
      const isLong = i % 2 === 0;
      a.box([isLong ? 0.005 : 0.003, isLong ? 0.016 : 0.01, 0.002], [-sin * radius * 0.82, -cos * radius * 0.82, 0.0135], i >= marks - 1 ? 0xc0392b : 0x2a2f3c, 0, { turn: [0, 0, -angle] });
    }
  });
}

export function fascia(a: Carver, { ahead, up }: Dial, half: number, height: number, skin: Skin, pad: number): void {
  a.box([half * 2, 0.08, height], spot(ahead + 0.075, 0, up - 0.03), skin.color, 0.026, { code: skin.code, turn: [-0.3, 0, 0] });
  const lip = up + height / 2 - 0.01;
  a.tube([spot(ahead + 0.1, -half + 0.03, lip - 0.015), spot(ahead + 0.125, 0, lip + 0.005), spot(ahead + 0.1, half - 0.03, lip - 0.015)], 0.032, pad, 7);
}

export function footwell(a: Carver, half: number, cowl: number, back: number, { floor }: Trim, top: number, carpet: number): void {
  a.box([half * 2, cowl - back, 0.03], spot((cowl + back) / 2, 0, floor), carpet);
  a.box([half * 2, 0.05, top - floor], spot(cowl - 0.02, 0, (top + floor) / 2), carpet);
}

export function pedals(a: Carver, { side }: Helm, ahead: number, floor: number): void {
  for (const [across, up] of [[-0.1, 0.12], [0.01, 0.12], [0.13, 0.09]] as const) {
    a.box([0.07, 0.02, 0.1], spot(ahead, side + across, floor + up), RUBBER.color, 0.008, { turn: [0.5, 0, 0] });
    a.tube([spot(ahead + 0.01, side + across, floor + up), spot(ahead + 0.08, side + across, floor + up + 0.06)], 0.009, CHROME.color, 4, { code: CHROME.code });
  }
}

export function gearLever(a: Carver, ahead: number, foot: number, height: number): void {
  a.tube([spot(ahead, 0, foot), spot(ahead + 0.03, 0, foot + height * 0.65), spot(ahead, 0, foot + height)], 0.011, CHROME.color, 6, { code: CHROME.code });
  a.ball(0.03, spot(ahead, 0, foot + height + 0.015), WALNUT.color, 2, { code: WALNUT.code });
}

export function rearMirror(a: Carver, [side, y, up]: Vec, [width, height]: readonly [width: number, height: number]): void {
  a.box([width, 0.02, height], [side, y, up], DARK.color, 0.012);
  a.box([width - 0.018, 0.004, height - 0.018], [side, y + 0.012, up], REFLECTED_SKY, 0.0015, { code: CHROME.code });
}

export function column(a: Carver, { ahead, side, up }: Helm, foot: readonly [ahead: number, up: number]): void {
  a.tube([spot(ahead + 0.02, side, up - 0.008), spot(foot[0], side, foot[1])], 0.022, DARK.color, 8);
}

export function carveHelm(radius: number): Carver {
  const a = new Carver(62, 0.2);
  a.ring(radius, 0.0135, [0, 0, 0], WALNUT.color, 36, 8);
  for (const turn of [0, 1.8, -1.8]) {
    const [sin, cos] = [Math.sin(turn), Math.cos(turn)];
    a.tube([[sin * 0.03, cos * 0.03, -0.028], [sin * radius * 0.55, cos * radius * 0.55, -0.02], [sin * radius * 0.96, cos * radius * 0.96, 0]], 0.0085, CHROME.color, 6, { code: CHROME.code });
  }
  a.cylinder(0.042, 0.03, [0, 0, -0.03], DARK.color, 0.01, 18);
  a.cylinder(0.03, 0.012, [0, 0, -0.004], CHROME.color, 0.005, 18, { code: CHROME.code });
  return a;
}

export function carveDoor(body: Coachwork, { side, front, rear }: Door, { floor, hide, seam }: Trim, frame: Skin | null): Carver {
  const a = new Carver(61, 0.3);
  const { sill, deck, half, skinAt } = body.plan;
  const middleAhead = (front + rear) / 2;
  const aheads = Array.from({ length: LEAF_STEPS + 1 }, (_, i) => mix(front - LEAF_GAP, rear + LEAF_GAP, i / LEAF_STEPS));
  const flip = ([x, y, z]: Vec): Vec => [x * side, y, z];
  const outer = LEAF_RAILS.map((share) => aheads.map((ahead) => flip(body.flank(ahead, mix(follow(sill, ahead), follow(deck, ahead), share)))));
  const inner = aheads.map((ahead) => {
    const [x, y, z] = body.rimAt(ahead);
    return [flip([x, y, z]), flip([x - WALL, y, z - 0.05]), flip([x - WALL, y, floor + SILL_LIFT])] as const;
  });
  const top = outer.at(-1)!;
  const middle: Vec = [side * (half - 0.08), -middleAhead, floor + 0.3];
  const rims = inner.map(([rim]) => rim);
  a.sheet(outer, middle, (row) => skinAt(LEAF_RAILS[row]!, middleAhead), 50);
  a.sheet([top, rims], middle, () => PAINTED, 50);
  a.sheet([rims, inner.map(([, fold]) => fold), inner.map(([, , foot]) => foot)], middle, () => ({ color: hide }), 50);
  for (const end of [0, LEAF_STEPS]) a.sheet([outer.map((row) => row[end]!), outer.map((_, i) => between(inner[end]![2], inner[end]![0], i / (outer.length - 1)))], [0, -middleAhead, floor + 0.3], () => PAINTED);
  a.tube(rims, 0.021, seam, 5);
  const [x, y, z] = body.flank(rear + 0.13, mix(follow(sill, rear), follow(deck, rear), 0.84), 0.016);
  a.box([0.018, 0.12, 0.02], flip([x, y, z]), CHROME.color, 0.007, { code: CHROME.code });
  const pocket = inner[3]![2];
  const long = front - rear;
  a.box([0.03, long * 0.5, 0.14], [pocket[0] - side * 0.012, -middleAhead, floor + 0.16], seam, 0.014);
  a.box([0.03, long * 0.24, 0.026], [pocket[0] - side * 0.02, -middleAhead - 0.05, follow(deck, middleAhead) - 0.14], CHROME.color, 0.01, { code: CHROME.code });
  if (!frame) return a;
  const post = (ahead: number, share: number) => flip(between(body.cabinPoint(false, body.share(ahead)), body.cabinPoint(true, body.share(ahead)), share));
  const [fore, aft] = [front - 0.03, rear + 0.03];
  a.tube([post(fore, 0), post(fore, SASH - 0.08), post(fore - 0.06, SASH), post(aft + 0.06, SASH), post(aft, SASH - 0.08), post(aft, 0)], 0.021, frame.color, 6, { code: frame.code });
  return a;
}
