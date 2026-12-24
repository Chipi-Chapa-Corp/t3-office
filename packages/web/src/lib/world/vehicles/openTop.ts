import type { Carver } from "../carver.ts";
import type { Skin } from "../mesh.ts";
import { CHROME_CODE, mix, type Vec } from "../sculptor.ts";
import { CHROME, DARK, follow, spot } from "./bodyPlan.ts";
import { WINDOW_TINT } from "./cabin.ts";
import { type Coachwork, WELL_DEPTH } from "./coachwork.ts";
import { type Seating, SIDES } from "./trim.ts";

const GLASS: Skin = { color: 0xffffff, code: CHROME_CODE };
const TEAL = 0x74f0dc;
const MAT = 0x4d5a78;
const LINING = 0.03;
const RIM_STEP = 0.3;

export interface Tub {
  readonly floor: number;
  readonly lining: number;
  readonly piping: number;
}

export function carveTub(body: Coachwork, a: Carver, { floor, lining, piping }: Tub): void {
  const { cabin, arches, deck, half } = body.plan;
  const [cowl, boot] = [cabin.foot.front - cabin.foot.bow.depth, cabin.foot.rear + cabin.foot.stern.depth];
  const edges = arches.flatMap(({ at, radius }) => [at + radius, at - radius]).filter((edge) => edge < cowl && edge > boot);
  const cuts = [cowl, ...edges, boot];
  const rimOf = (from: number, to: number) => {
    const steps = body.isFar ? 1 : Math.ceil((from - to) / RIM_STEP);
    return Array.from({ length: steps + 1 }, (_, i) => body.rimAt(mix(from, to, i / steps)));
  };
  a.mirrored(() => {
    for (const [i, to] of cuts.slice(1).entries()) {
      const from = cuts[i]!;
      const middle = (from + to) / 2;
      const arch = arches.find(({ at, radius }) => Math.abs(at - middle) < radius);
      const base = arch ? arch.up + arch.radius + LINING : floor;
      const reach = half - (arch ? WELL_DEPTH + LINING : 0.08);
      const rim = rimOf(from, to);
      a.sheet([rim, rim.map(([side, y]): Vec => [side - LINING, y, base])], spot(middle, half * 9, floor), () => ({ color: lining }));
      a.box([reach * 2, from - to, 0.03], spot(middle, 0, floor), MAT);
      if (!arch || body.isFar) continue;
      const width = body.rimAt(middle)[0] - reach;
      a.box([width, from - to, LINING], spot(middle, reach + width / 2, base), lining);
      a.box([LINING, from - to, base - floor], spot(middle, reach, (base + floor) / 2), lining);
      for (const end of [from, to]) a.box([width, LINING, base - floor], spot(end, reach + width / 2, (base + floor) / 2), lining);
    }
    for (const end of [cowl, boot]) a.box([body.rimAt(end)[0] * 2, 0.05, follow(deck, end) - floor], spot(end, 0, (follow(deck, end) + floor) / 2), lining);
    if (!body.isFar) a.tube(rimOf(cowl, boot), 0.026, piping, 5);
  });
}

export function farSeats(a: Carver, { rows, hip, side, width, back, color }: Seating, floor: number): void {
  for (const ahead of rows) a.box([side * 2 + width, 0.14, hip + back - floor], spot(ahead - 0.2, 0, (hip + back + floor) / 2), color);
}

export function windscreen(body: Coachwork, a: Carver, glass: Carver): void {
  const edge = body.plan.cabin.windscreen;
  const steps = body.isFar ? 2 : 8;
  const rows = [0, 0.5, 1].map((v) => Array.from({ length: steps + 1 }, (_, i) => body.screenPoint(mix(-edge, edge, i / steps), v)));
  if (body.isFar) {
    a.mirrored(() => a.sheet([rows[0]!, rows[2]!], body.inside, () => WINDOW_TINT));
    return;
  }
  glass.mirrored(() => glass.sheet(rows, body.inside, () => GLASS, 60));
  const [low, middle, high] = rows as [Vec[], Vec[], Vec[]];
  a.tube([...low, middle.at(-1)!, ...high.toReversed(), middle[0]!], 0.022, CHROME.color, 5, { isClosed: true, code: CHROME.code });
}

export function antenna(body: Coachwork, a: Carver, foot: Vec, height: number, lean: number): void {
  const tip: Vec = [foot[0], foot[1] + lean, foot[2] + height];
  a.tube([foot, [foot[0], foot[1] + lean * 0.35, foot[2] + height * 0.55], tip], 0.011, CHROME.color, 4, { code: CHROME.code });
  a.ball(0.055, tip, TEAL, body.isFar ? 1 : 2, { glow: true });
}

export function autopilot(body: Coachwork, a: Carver, color: number): void {
  if (body.isFar) return;
  const { cabin, deck, crown } = body.plan;
  const cowl = cabin.foot.front - cabin.foot.bow.depth;
  const up = follow(deck, cowl) + crown;
  a.box([body.rimAt(cowl)[0] * 2 - 0.06, 0.2, 0.16], spot(cowl - 0.06, 0, up - 0.07), color, 0.06);
  a.at(spot(cowl - 0.12, 0, up + 0.07), [0.24, 0, 0], () => {
    a.box([0.42, 0.06, 0.2], [0, 0, 0], DARK.color, 0.028);
    for (const s of SIDES) a.box([0.045, 0.012, 0.08], [s * 0.075, 0.032, 0.01], TEAL, 0.005, { glow: true });
  });
}

export function checks(body: Coachwork, a: Carver, from: number, to: number, up: number, size: number, color: number): void {
  if (body.isFar) return;
  const count = Math.floor((from - to) / size);
  a.mirrored(() => {
    for (let i = 0; i < count; i += 1) {
      const [side, y, z] = body.flank(from - (i + 0.5) * size, up + (i % 2 === 0 ? size / 2 : -size / 2));
      a.box([0.012, size, size], [side, y, z], color);
    }
  });
}
