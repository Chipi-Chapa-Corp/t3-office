import { Carver } from "../../world/carver.ts";
import { advanceOf } from "../../world/lettering.ts";
import type { Placement, Stance } from "../../world/plan.ts";
import { blend } from "../../world/sculptor.ts";
import { BRASS, LIT, OAK, UP } from "../../world/shopJoinery.ts";
import { HALL, MALL, type Unit, UNITS } from "./mallPlan.ts";

export const HIGH = MALL.storey - MALL.slab;
const DOOR = 2.6;
export const HEAD = 2.55;
const CREAM = 0xf4ead8;
const BOARD = 0x26241f;

export interface Front {
  readonly wide: number;
  readonly door: number;
  readonly text: string;
}

type Draw = (a: Carver, front: Front) => void;

function besideDoor({ wide, door }: Front): (readonly [number, number])[] {
  return [[-wide / 2, door - DOOR / 2] as const, [door + DOOR / 2, wide / 2] as const].filter(([from, to]) => to - from > 0.3);
}

function fascia(a: Carver, { wide }: Front, color: number, out = 0.1): void {
  a.box([wide, 0.16 + out, HIGH - HEAD], [0, 0.03 - out / 2, (HIGH + HEAD) / 2], color, 0.015);
}

function letters(a: Carver, { text }: Front, size: number, x: number, z: number, color: number, isLit = true, out = -0.13): void {
  a.write(text, size, [x, out, z], color, [0, 0, 0], size * 0.075, isLit ? LIT : {});
}

function board(a: Carver, { text }: Front, size: number, x: number, z: number, out: number): void {
  const long = [...text].reduce((sum, letter) => sum + advanceOf(letter), 0) * size;
  a.box([long + size * 0.5, 0.04, size * 1.24], [x, out, z], BOARD);
}

const timber: (color: number, sign: number) => Draw = (color, sign) => (a, front) => {
  fascia(a, front, color);
  a.box([front.wide, 0.34, 0.09], [0, -0.08, HIGH - 0.06], blend(color, 0xffffff, 0.12), 0.02);
  letters(a, front, 0.76, 0, (HIGH + HEAD) / 2 - 0.04, sign);
  for (const [from, to] of besideDoor(front)) {
    const [mid, span] = [(from + to) / 2, to - from];
    a.box([span, 0.2, 0.55], [mid, 0, 0.275], color, 0.015);
    const panels = Math.max(1, Math.round(span / 1.1));
    for (let i = 0; i <= panels; i += 1) a.box([0.08, 0.16, HEAD], [from + (i / panels) * span, 0, HEAD / 2], color);
    for (let i = 0; i < panels; i += 1) a.box([span / panels - 0.26, 0.03, 0.32], [from + ((i + 0.5) / panels) * span, -0.105, 0.28], blend(color, 0, 0.16));
    a.box([span, 0.12, 0.05], [mid, 0, 2.16], color);
  }
};

const arches: (color: number, sign: number) => Draw = (color, sign) => (a, front) => {
  const count = Math.max(3, Math.round(front.wide / 2.9));
  const span = front.wide / count;
  for (let i = 0; i < count; i += 1) {
    const x = (i + 0.5 - count / 2) * span;
    const [half, spring] = [span / 2 - 0.2, 1.5];
    const rows = Array.from({ length: 11 }, (_, k) => {
      const turn = (k / 10) * Math.PI;
      return [x - Math.cos(turn) * half, spring + Math.sin(turn) * Math.min(half, 1.15)] as const;
    });
    a.sheet([rows.map(([px, z]) => [px, -0.1, z] as const), rows.map(([px]) => [px, -0.1, HIGH] as const)], [x, 4, 2], () => ({ color }));
    a.sheet([rows.map(([px, z]) => [px, -0.1, z] as const), rows.map(([px, z]) => [px, 0.12, z] as const)], [x, 0, 8], () => ({ color: blend(color, 0, 0.18) }));
    a.tube(rows.map(([px, z]) => [px, -0.11, z] as const), 0.03, BRASS, 4);
    for (const side of [-1, 1]) a.box([0.2, 0.22, spring], [x + side * (span / 2 - 0.1), 0.01, spring / 2], color);
  }
  letters(a, front, 0.62, 0, HIGH - 0.45, sign);
};

function slat(a: Carver, x: number, color: number): void {
  const [high, middle] = [HIGH - HEAD + 0.12, (HIGH + HEAD) / 2 - 0.06];
  a.quad(0.11, high, [x, -0.135, middle], color);
  for (const side of [-1, 1]) a.quad(0.07, high, [x + side * 0.055, -0.1, middle], blend(color, 0, 0.12), { turn: [0, 0, side * UP] });
  a.quad(0.11, 0.07, [x, -0.1, middle - high / 2], blend(color, 0, 0.12), { turn: [UP, 0, 0] });
}

const slats: (color: number, sign: number) => Draw = (color, sign) => (a, front) => {
  fascia(a, front, blend(color, 0, 0.35), 0);
  for (let x = -front.wide / 2 + 0.07; x < front.wide / 2; x += 0.26) slat(a, x, color);
  board(a, front, 0.78, front.door, (HIGH + HEAD) / 2, -0.16);
  letters(a, front, 0.78, front.door, (HIGH + HEAD) / 2, sign, true, -0.21);
  for (const [from, to] of besideDoor(front)) {
    a.box([to - from, 0.5, 0.4], [(from + to) / 2, 0.14, 0.2], color, 0.02);
    for (const x of [from + 0.05, to - 0.05]) a.box([0.07, 0.12, HEAD], [x, 0, HEAD / 2], blend(color, 0, 0.35));
  }
};

const portal: (color: number, light: number) => Draw = (color, light) => (a, front) => {
  fascia(a, front, color, 0.02);
  for (const [from, to] of besideDoor(front)) {
    a.box([to - from, 0.14, 0.12], [(from + to) / 2, 0, 0.06], color);
    a.box([0.1, 0.16, HEAD], [Math.abs(from) > Math.abs(to) ? from + 0.05 : to - 0.05, 0, HEAD / 2], color);
  }
  const [half, top] = [DOOR / 2 + 0.05, HEAD + 0.05];
  a.tube([[front.door - half, -0.12, 0], [front.door - half, -0.12, top - 0.3], [front.door - half + 0.09, -0.12, top - 0.09], [front.door - half + 0.3, -0.12, top], [front.door + half - 0.3, -0.12, top], [front.door + half - 0.09, -0.12, top - 0.09], [front.door + half, -0.12, top - 0.3], [front.door + half, -0.12, 0]], 0.04, light, 6, LIT);
  letters(a, front, 0.8, front.door > 0 ? front.door - 3.4 : front.door + 3.4, (HIGH + HEAD) / 2, light);
};

const awning: (color: number, sign: number) => Draw = (color, sign) => (a, front) => {
  timber(blend(color, 0, 0.3), sign)(a, front);
  const count = Math.round(front.wide / 0.6);
  for (let i = 0; i < count; i += 1) {
    const x = ((i + 0.5) / count - 0.5) * front.wide;
    const stripe = i % 2 ? CREAM : color;
    for (const over of [-UP, UP]) a.quad(front.wide / count, 0.86, [x, -0.48, HEAD - 0.1], stripe, { turn: [0.42 + over, 0, 0] });
    a.quad(front.wide / count, 0.16, [x, -0.875, HEAD - 0.35], stripe);
  }
};

const court: Draw = (a, front) => {
  a.box([front.wide, 0.12, 0.34], [0, 0, HIGH - 0.17], 0x2b3a57, 0.02);
  board(a, front, 0.9, front.wide * 0.22, HIGH - 0.86, -0.1);
  letters(a, front, 0.9, front.wide * 0.22, HIGH - 0.86, 0xffb765, true, -0.15);
  for (let i = 0; i <= 5; i += 1) a.box([0.16, 0.16, HIGH], [(i / 5 - 0.5) * (front.wide - 0.2), 0, HIGH / 2], OAK, 0.012);
};

const DRAWN: Readonly<Record<string, Draw>> = {
  STRIDE: portal(0x2f3a4a, 0xff8a5c),
  "SEVEN NOTES": arches(0x5d3f58, 0xffd9a0),
  FLOWERS: awning(0x6f9468, 0xffe2b0),
  ECHO: portal(0x26282f, 0x7fd8e8),
  BOOKS: timber(0x2f5546, 0xffe2b0),
  OH: slats(0xe0b23e, 0xfff0d0),
  CLOTHES: arches(0xb9654c, 0xfff0d8),
  PHOTO: timber(0xa33f3a, 0xffe9c8),
  TOYS: slats(0x3f86a8, 0xfff0d0),
  "FOOD COURT": court,
  ARCADE: portal(0x352c58, 0xe684d8),
  "BALL WORKSHOP": slats(0xb98a5a, 0xffe2b0),
};

export function frontOf({ name, quad, opens }: Unit): Front {
  const wide = opens === "front" ? quad.x1 - quad.x0 : quad.z1 - quad.z0;
  return { wide, door: name === "BALL WORKSHOP" ? 0 : wide > 9 ? wide * 0.16 : 0, text: name };
}

export const assetOf = (part: "front" | "shutter" | "blind", { name }: Unit) => `${part}_${name.toLowerCase().replaceAll(" ", "_")}`;

export const FRONT_PROPS: Readonly<Record<string, () => Carver>> = Object.fromEntries(
  UNITS.map((unit, i) => [
    assetOf("front", unit),
    () => {
      const a = new Carver(3500 + i, 0);
      DRAWN[unit.name]!(a, frontOf(unit));
      return a;
    },
  ]),
);

export function standsAt({ quad, opens, level }: Unit): Stance {
  const y = level * MALL.storey;
  if (opens === "front") return { x: 0, y, z: HALL.z0, rotY: 0 };
  return { x: opens === "left" ? HALL.x1 : HALL.x0, y, z: (quad.z0 + quad.z1) / 2, rotY: opens === "left" ? -UP : UP };
}

export function placeFronts(): Placement[] {
  return UNITS.map((unit) => ({ ...standsAt(unit), asset: assetOf("front", unit), scale: 1, isShadowless: true }));
}

