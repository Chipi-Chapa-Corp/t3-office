import { Carver } from "../../world/carver.ts";
import { IRON, LIT, STEEL } from "../../world/shopJoinery.ts";
import { blend, GLOW_CODE, type Vec } from "../../world/sculptor.ts";
import type { Placement } from "../../world/plan.ts";
import { climbAlong, type Escalator, ESCALATOR, ESCALATOR_RUN, ESCALATORS, LIFT, MALL, RAILING } from "./mallPlan.ts";

const NAVY = 0x2b3a57;
const PANEL = 0xe9dfca;
const RUBBER = 0x23262b;
const WARM = 0xffd9a0;
const { width, tread, flat, step } = ESCALATOR;
const SKIRT = (width - tread) / 2;
export const HAND = 0.96;
const DEPTH = 0.62;
const PANELS = 9;
const SEAM = 0.05;
const GLOW = 0.07;
const SOFFIT = 0xb9774a;
const LAST = ESCALATOR_RUN;
const BENDS = [0, 0.35, flat - 0.25, flat + 0.25, LAST - flat - 0.25, LAST - flat + 0.25, LAST - 0.35, LAST] as const;

export function soften(along: number): number {
  return (climbAlong(along - 0.25) + climbAlong(along) * 2 + climbAlong(along + 0.25)) / 4;
}

function strip(a: Carver, x: number, low: number, high: number, color: number, from = 0, to = LAST): void {
  const spots = [from, ...BENDS.filter((at) => at > from && at < to), to];
  a.sheet([low, high].map((up) => spots.map((at): Vec => [x, at, soften(at) + up])), [x + (x > 0 ? -1 : 1), LAST / 2, MALL.storey / 2], () => ({ color }));
}

function panelBelow(a: Carver): void {
  const [from, to] = [0.4, LAST - 0.4];
  const pitch = (to - from) / PANELS;
  const seams = Array.from({ length: PANELS + 1 }, (_, i) => from + i * pitch).flatMap((at) => [at - SEAM / 2, at + SEAM / 2]);
  const spots = [0, ...seams, ...BENDS.filter((at) => at > from && at < to), LAST].sort((one, other) => one - other);
  const across = [-width / 2, -GLOW, GLOW, width / 2];
  const isSeam = (at: number) => (at - from + SEAM / 2) % pitch < SEAM;
  a.sheet(
    spots.map((at) => across.map((x): Vec => [x, at, soften(at) - (at < from || at > to ? 0.12 : DEPTH)])),
    [0, LAST / 2, 8],
    (row, column) => {
      const [low, high] = [spots[row]!, spots[row + 1]!];
      const middle = (low + high) / 2;
      if (column === 1 && low > from && high < to) return { color: WARM, code: GLOW_CODE };
      if (isSeam(middle)) return { color: NAVY };
      return { color: Math.floor((middle - from) / pitch) % 2 ? SOFFIT : blend(SOFFIT, 0xffffff, 0.18) };
    },
  );
}

function frame(): Carver {
  const a = new Carver(3201, 0);
  for (const side of [-1, 1]) {
    const [outer, inner] = [(side * width) / 2, (side * tread) / 2];
    strip(a, outer, -DEPTH, 0.14, PANEL, 0.35, LAST - 0.35);
    strip(a, inner, -0.1, 0.14, STEEL);
    a.sheet([outer, inner].map((x) => BENDS.map((at): Vec => [x, at, soften(at) + 0.14])), [0, LAST / 2, -4], () => ({ color: blend(STEEL, 0, 0.12) }));
    strip(a, outer * 1.002, -DEPTH, -DEPTH + 0.09, NAVY, 0.35, LAST - 0.35);
    const rail = BENDS.map((at): Vec => [(outer + inner) / 2, at, soften(at) + HAND]);
    const [first, last] = [rail[0]!, rail.at(-1)!];
    const round = ([x, y, z]: Vec, out: number): Vec[] => [[x, y + out * 0.16, z - 0.03], [x, y + out * 0.3, z - 0.2], [x, y + out * 0.3, z - 0.5], [x, y + out * 0.12, z - 0.72]];
    a.tube([...round(first, -1).toReversed(), ...rail, ...round(last, 1)], 0.034, RUBBER, 6);
    a.tube(BENDS.map((at): Vec => [(outer + inner) / 2, at, soften(at) + 0.19]), 0.012, WARM, 4, LIT);
    for (const [at, out] of [[0, -1], [LAST, 1]] as const) a.box([SKIRT - 0.02, 0.5, 0.2], [(outer + inner) / 2, at + out * 0.12, soften(at) + 0.08], NAVY, 0.03);
  }
  panelBelow(a);
  for (const [at, turn] of [[0.28, 0], [LAST - 0.28, 1]] as const) {
    a.box([tread, 0.62, 0.02], [0, at, soften(at) - 0.004], blend(STEEL, 0, 0.25));
    for (let i = 0; i < 13; i += 1) a.quad(0.024, 0.1, [((i + 0.5) / 13 - 0.5) * tread, at + (turn ? -0.36 : 0.36), soften(at) + 0.012], 0xe6c14a, { turn: [-Math.PI / 2, 0, 0] });
  }
  return a;
}

function stair(): Carver {
  const a = new Carver(3202, 0);
  a.box([tread - 0.02, step - 0.012, 0.03], [0, 0, -0.015], blend(STEEL, 0, 0.3));
  a.box([tread - 0.02, 0.02, 0.22], [0, -step / 2 + 0.012, -0.12], blend(STEEL, 0, 0.45));
  for (let i = 0; i < 9; i += 1) a.box([0.03, step - 0.03, 0.008], [((i + 0.5) / 9 - 0.5) * (tread - 0.05), 0, 0.003], blend(STEEL, 0, 0.12));
  for (const side of [-1, 1]) a.box([0.018, step - 0.02, 0.01], [side * (tread / 2 - 0.02), 0, 0.004], 0xe6c14a);
  return a;
}

const STEPS = Math.floor((ESCALATOR_RUN - 0.6) / step);

export function placeEscalator({ from, x, foot, heading }: Escalator): Placement {
  return { asset: "escalator", x, y: from * MALL.storey, z: foot, rotY: heading < 0 ? 0 : Math.PI, scale: 1 };
}

export function stepsAt(clock: number): Placement[] {
  return ESCALATORS.flatMap((escalator) => {
    const { from, x, foot, heading, goesUp } = escalator;
    const moved = (((clock * ESCALATOR.speed) % step) + step) % step;
    return Array.from({ length: STEPS }, (_, i): Placement => {
      const along = 0.3 + i * step + (goesUp ? moved : step - moved);
      return { asset: "escalator_step", x, y: from * MALL.storey + soften(along) + 0.006, z: foot + heading * along, rotY: heading < 0 ? 0 : Math.PI, scale: 1, isShadowless: true };
    });
  });
}

const CAR = LIFT.car;
const CAR_W = CAR.x1 - CAR.x0;
const CAR_D = CAR.z1 - CAR.z0;
const BRASS = 0xc9a053;

function shaft(): Carver {
  const a = new Carver(3203, 0);
  const top = MALL.storey * MALL.storeys + LIFT.height + 0.55;
  const [hw, hd] = [CAR_W / 2 + 0.1, CAR_D / 2 + 0.1];
  for (const x of [-hw, hw]) for (const y of [-hd, hd]) a.box([0.1, 0.1, top], [x, y, top / 2], NAVY);
  for (let level = 0; level <= MALL.storeys; level += 1) {
    for (const up of [0.06, LIFT.height + 0.1]) {
      const z = level * MALL.storey + up;
      if (level > 0 || up > 1) for (const x of [-hw, hw]) a.box([0.08, hd * 2, 0.1], [x, 0, z], NAVY);
      if (level > 0 || up > 1) a.box([hw * 2, 0.08, 0.1], [0, -hd, z], NAVY);
      if (up > 1) a.box([hw * 2, 0.08, 0.1], [0, hd, z], NAVY);
    }
    a.box([0.12, 0.05, 0.34], [hw + 0.12, hd + 0.03, level * MALL.storey + 1.15], BRASS, 0.01);
    for (const [k, up] of [1.08, 1.22].entries()) a.cylinder(0.032, 0.02, [hw + 0.12, hd + 0.055, level * MALL.storey + up], k ? 0xffe2a8 : WARM, 0, 12, { turn: [-Math.PI / 2, 0, 0], glow: true });
  }
  a.box([hw * 2 + 0.2, hd * 2 + 0.2, 0.12], [0, 0, top + 0.06], NAVY, 0.02);
  a.cylinder(0.3, 0.09, [0, 0, top - 0.09], IRON, 0.01, 16);
  return a;
}

function car(): Carver {
  const a = new Carver(3204, 0);
  a.box([CAR_W, CAR_D, 0.1], [0, 0, -0.05], blend(NAVY, 0, 0.2), 0.012);
  a.box([CAR_W - 0.12, CAR_D - 0.12, 0.012], [0, 0, 0.004], 0xa66f45);
  a.box([CAR_W, CAR_D, 0.12], [0, 0, LIFT.height + 0.06], NAVY, 0.02);
  a.box([CAR_W - 0.5, CAR_D - 0.5, 0.02], [0, 0, LIFT.height - 0.01], WARM, 0, LIT);
  for (const x of [-1, 1]) for (const y of [-1, 1]) a.box([0.05, 0.05, LIFT.height], [x * (CAR_W / 2 - 0.025), y * (CAR_D / 2 - 0.025), LIFT.height / 2], BRASS, 0.006);
  for (const z of [0.12, RAILING - 0.12]) {
    a.tube([[-CAR_W / 2 + 0.08, CAR_D / 2 - 0.1, z], [-CAR_W / 2 + 0.08, -CAR_D / 2 + 0.08, z], [CAR_W / 2 - 0.08, -CAR_D / 2 + 0.08, z], [CAR_W / 2 - 0.08, CAR_D / 2 - 0.1, z]], z > 0.5 ? 0.024 : 0.014, z > 0.5 ? BRASS : STEEL, 6);
  }
  for (const side of [-1, 1]) {
    a.box([0.05, 0.24, 0.3], [side * (CAR_W / 2 - 0.05), 0, LIFT.hand], BRASS, 0.008);
    const x = side * (CAR_W / 2 - 0.085);
    a.tube([-0.06, 0, 0.06].map((y): Vec => [x, y, LIFT.hand + side * (0.04 - Math.abs(y))]), 0.012, WARM, 4, LIT);
  }
  for (let i = 0; i < 4; i += 1) a.tube([[(i % 2 ? 1 : -1) * 0.12, (i < 2 ? 1 : -1) * 0.1, LIFT.height + 0.12], [(i % 2 ? 1 : -1) * 0.12, (i < 2 ? 1 : -1) * 0.1, LIFT.height + 0.4]], 0.012, IRON, 4);
  return a;
}

function gate(): Carver {
  const a = new Carver(3205, 0);
  const [wide, bars] = [CAR_W / 2, 6];
  for (const z of [0.08, RAILING]) a.box([wide, 0.03, 0.035], [wide / 2, 0, z], BRASS, 0.006);
  for (let i = 0; i < bars; i += 1) {
    const [from, to] = [(wide * i) / bars, (wide * (i + 1)) / bars];
    a.box([0.018, 0.024, RAILING - 0.08], [to - 0.009, 0, (RAILING + 0.08) / 2], BRASS);
    for (const [low, high] of [[0.1, 0.6], [0.6, 0.1], [0.6, RAILING - 0.02], [RAILING - 0.02, 0.6]] as const) a.tube([[from, 0, low], [to, 0, high]], 0.007, STEEL, 4);
  }
  return a;
}

export const ESCALATOR_PROPS: Readonly<Record<string, () => Carver>> = { escalator: frame, escalator_step: stair, lift_shaft: shaft, lift_car: car, lift_gate: gate };
