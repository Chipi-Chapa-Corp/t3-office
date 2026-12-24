import type { Carver } from "../carver.ts";
import type { Skin } from "../mesh.ts";
import { CHROME_CODE, mix, type Vec } from "../sculptor.ts";
import { CHROME, DARK, follow, spot } from "./bodyPlan.ts";
import { WINDOW_TINT } from "./cabin.ts";
import type { Coachwork } from "./coachwork.ts";
import { type Seating, SIDES } from "./trim.ts";

const GLASS: Skin = { color: 0xffffff, code: CHROME_CODE };
const TEAL = 0x74f0dc;

export interface Tub {
  readonly floor: number;
  readonly lining: number;
  readonly piping: number;
}

export function carveTub(body: Coachwork, a: Carver, { floor, lining, piping }: Tub): void {
  const { cabin, arches, deck, half } = body.plan;
  const [cowl, boot] = [cabin.foot.front - cabin.foot.bow.depth, cabin.foot.rear + cabin.foot.stern.depth];
  const steps = body.isFar ? 4 : 14;
  const rim = Array.from({ length: steps + 1 }, (_, i) => body.rimAt(mix(cowl, boot, i / steps)));
  const middle = (cowl + boot) / 2;
  a.mirrored(() => {
    a.sheet([rim, rim.map(([side, y]): Vec => [side - 0.03, y, floor])], spot(middle, half * 9, floor), () => ({ color: lining }));
    a.box([half * 2 - 0.16, cowl - boot, 0.03], spot(middle, 0, floor), 0x4d5a78);
    for (const end of [cowl, boot]) a.box([body.rimAt(end)[0] * 2, 0.05, follow(deck, end) - floor], spot(end, 0, (follow(deck, end) + floor) / 2), lining);
    if (body.isFar) return;
    a.tube(rim, 0.026, piping, 5);
    for (const { at, radius, up } of arches) {
      const [front, rear] = [Math.min(cowl, at + radius), Math.max(boot, at - radius)];
      if (front - rear > 0.2) a.box([0.24, front - rear, up + radius - floor], spot((front + rear) / 2, body.rimAt(at)[0] - 0.1, (up + radius + floor) / 2), lining, 0.03);
    }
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
