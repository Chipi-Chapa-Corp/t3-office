import type { SolidShape } from "@t3-office/protocol";
import { BUTTON, HALL, PIER, WHEEL_STOP } from "../../motoring/wash/plan.ts";
import { Carver } from "../carver.ts";
import { PAINT } from "../paints.ts";
import { CHROME_CODE, LACQUER_CODE, type Vec } from "../sculptor.ts";

const { half, wall, deep, high, sill } = HALL;
const OUTER = half + wall;
const BACK = deep + wall;
const UP = Math.PI / 2;
const TO_THE_VIEWER: Vec = [UP, 0, 0];
const SIDES = [-1, 1] as const;
const POLISHED = { code: CHROME_CODE } as const;
const GLOSSY = { code: LACQUER_CODE } as const;
const [CREAM, CORAL, TEAL, NAVY, CHROME, DARK] = [0xf6eddb, 0xe26a52, 0x3f9d98, 0x26365e, 0xd8dde2, 0x2b2f38] as const;
const [NEON, BULB, DUCK, BEAK, CAP] = [0xff8fa6, 0xfff0c8, 0xffcf3d, 0xf0802c, 0xf59ab5] as const;
const ROOF = { over: 0.42, front: 0.85, back: 0.16, thick: 0.34, corner: 0.7 } as const;
const BAYS = 5;
const BRICKS = { across: 12, up: 6, foot: sill + 0.1, top: high - 0.22 } as const;
const HEADROOM = { up: 2.62, out: 0.4 } as const;

function roundedRoof(grow: number): readonly (readonly [number, number])[] {
  const [x1, y0, y1] = [OUTER + ROOF.over + grow, -ROOF.front - grow, BACK + ROOF.back + grow];
  const corner = ([cx, cy, from]: readonly [number, number, number]) =>
    Array.from({ length: 9 }, (_, i): readonly [number, number] => {
      const turn = from + (i / 8) * UP;
      return [cx + Math.cos(turn) * ROOF.corner, cy + Math.sin(turn) * ROOF.corner];
    });
  const [x, front, back] = [x1 - ROOF.corner, y0 + ROOF.corner, y1 - ROOF.corner];
  return [[-x, front, UP * 2], [x, front, UP * 3], [x, back, 0], [-x, back, UP]].flatMap((each) => corner(each as [number, number, number]));
}

function floor(a: Carver): void {
  a.box([half * 2, deep + 0.3, 0.014], [0, deep / 2 - 0.15, 0.007], 0xb9c0c4);
  a.box([0.34, deep - 1.4, 0.02], [0, deep / 2 - 0.2, 0.01], DARK);
  for (let i = 0; i < 26; i += 1) a.box([0.3, 0.045, 0.008], [0, 0.72 + i * 0.22, 0.024], 0x8d959c);
  a.mirrored(() => {
    a.tube([[1.62, -0.55, 0.05], [1.3, 0.1, 0.075], [1.16, 0.7, 0.08], [1.16, -WHEEL_STOP.out - 0.2, 0.08]], 0.05, 0xf2b632, 8, GLOSSY);
    for (const y of [0.7, 2.2, 3.7, 5.2]) a.box([0.16, 0.12, 0.03], [1.16, y, 0.022], DARK, 0.008);
  });
  const { high: tall, thick } = WHEEL_STOP;
  for (let i = 0; i < 8; i += 1) a.box([(WHEEL_STOP.half * 2) / 8, thick, tall], [(i - 3.5) * ((WHEEL_STOP.half * 2) / 8), -WHEEL_STOP.out, tall / 2], i % 2 ? DARK : 0xf2b632, 0.02);
}

function walls(a: Carver): void {
  const step = BACK / BAYS;
  a.mirrored(() => {
    a.box([wall, BACK, sill], [half + wall / 2, BACK / 2, sill / 2], CREAM, 0.01, GLOSSY);
    for (const [z, tall, color] of [[0.09, 0.18, NAVY], [0.62, 0.1, TEAL], [0.78, 0.035, CORAL]] as const) a.box([wall + 0.024, BACK, tall], [half + wall / 2, BACK / 2, z], color, 0.004, GLOSSY);
    a.box([wall + 0.1, BACK, 0.07], [half + wall / 2, BACK / 2, sill + 0.03], CHROME, 0.02, POLISHED);
    a.box([wall, BACK, 0.34], [half + wall / 2, BACK / 2, high - 0.17], CREAM, 0.02, GLOSSY);
    for (let i = 1; i <= BAYS; i += 1) a.box([0.09, 0.09, high - sill - 0.3], [half + wall / 2, i * step - (i === BAYS ? wall / 2 : 0), (sill + high - 0.3) / 2 + 0.02], CREAM, 0.02, GLOSSY);
    for (let i = 0; i < BAYS; i += 1) a.box([0.045, step - 0.1, 0.045], [half + wall / 2, (i + 0.5) * step, sill + 0.72], CHROME, 0.012, POLISHED);
    a.cylinder(PIER.radius, high, [PIER.across, -PIER.out, 0], CREAM, 0.02, 28, GLOSSY);
    a.cylinder(PIER.radius + 0.025, 0.2, [PIER.across, -PIER.out, 0], NAVY, 0.02, 28, GLOSSY);
    for (const [i, z] of [1.02, 1.16, 1.3].entries()) a.ring(PIER.radius + 0.004, 0.028, [PIER.across, -PIER.out, z], [CORAL, TEAL, NAVY][i]!, 28, 8);
  });
  a.box([OUTER * 2, wall, high], [0, deep + wall / 2, high / 2], CREAM, 0.01, GLOSSY);
  a.box([half * 2, 0.03, 0.1], [0, deep - 0.012, 0.62], TEAL, 0.004, GLOSSY);
  a.box([half * 2, 0.03, 0.035], [0, deep - 0.012, 0.78], CORAL, 0.004, GLOSSY);
  const [w, h] = [(half * 2 - 0.5) / BRICKS.across, (BRICKS.top - BRICKS.foot) / BRICKS.up];
  for (let row = 0; row < BRICKS.up; row += 1) for (let i = 0; i < BRICKS.across; i += 1) {
    a.box([w - 0.03, wall + 0.05, h - 0.03], [(i - (BRICKS.across - 1) / 2) * w, deep + wall / 2, BRICKS.foot + (row + 0.5) * h], PAINT.glass, 0.03, { glass: true });
  }
}

function roof(a: Carver): void {
  const outline = roundedRoof(0);
  a.plate(outline, ROOF.thick, [0, 0, high], CREAM, 0.07, GLOSSY);
  a.plate(roundedRoof(-0.5), 0.12, [0, 0, high + ROOF.thick], CORAL, 0.04, GLOSSY);
  for (const [grow, z, color, radius, finish] of [[0.03, high + 0.1, NEON, 0.024, { glow: true }], [0.015, high + 0.2, CORAL, 0.03, GLOSSY], [0.03, high + 0.26, 0x9fe8e0, 0.018, { glow: true }]] as const) {
    a.tube(roundedRoof(grow).map(([x, y]): Vec => [x, y, z]), radius, color, 6, { ...finish, isClosed: true });
  }
  a.mirrored(() => {
    for (const y of [1.9, 4.9]) {
      a.box([0.2, 1.9, 0.05], [1.62, y, high - 0.022], CHROME, 0.02, POLISHED);
      a.box([0.12, 1.8, 0.04], [1.62, y, high - 0.055], BULB, 0.015, { glow: true });
    }
  });
}

function sign(a: Carver): void {
  const [y, foot, size] = [-0.32, high + ROOF.thick + 0.14, 0.86];
  const middle = foot + 0.16 + size / 2;
  a.write("CAR WASH", size, [0, y, middle], NAVY, [0, 0, 0], 0.075, GLOSSY);
  a.write("CAR WASH", size, [0, y - 0.066, middle], BULB, [0, 0, 0], 0.024, { glow: true });
  for (const z of [middle - size * 0.36, middle + size * 0.36]) a.tube([[-2.35, y + 0.09, z], [2.35, y + 0.09, z]], 0.022, CHROME, 6, POLISHED);
  for (let i = 0; i < 6; i += 1) {
    const x = (i - 2.5) * 0.86;
    a.tube([[x, y + 0.1, foot - 0.04], [x, y + 0.1, middle + size * 0.42]], 0.024, CHROME, 6, POLISHED);
    a.tube([[x, y + 0.1, middle + size * 0.3], [x, y + 0.75, foot - 0.04]], 0.016, CHROME, 5, POLISHED);
  }
}

function duck(a: Carver): void {
  a.at([0, 3.1, high + ROOF.thick + 0.1], [0, 0, 0.35], () => {
    const [SMOOTH, BODY] = [{ ...GLOSSY, smooth: 80 }, 0.86];
    a.lathe([[0.3, 0], [0.62, 0.08], [0.86, 0.32], [0.93, 0.58], [0.84, 0.84], [0.6, 1.04], [0.3, 1.14], [0, 1.16]], [0, 0.1, 0.05], DUCK, 36, { ...SMOOTH, stretch: [0.86, 1.16, 1] });
    a.lathe([[0.34, 0], [0.27, 0.2], [0.16, 0.4], [0.05, 0.54], [0, 0.56]], [0, 0.86, 0.66], DUCK, 24, { ...SMOOTH, turn: [-0.7, 0, 0] });
    a.lathe([[0.5, 0], [0.42, 0.16], [0.36, 0.34]], [0, -0.42, 0.88], DUCK, 28, { ...SMOOTH, turn: [0.15, 0, 0] });
    a.ball(0.54, [0, -0.5, 1.56], DUCK, 3, GLOSSY);
    a.at([0, -0.98, 1.5], [0, 0, 0], () => {
      a.ball(0.2, [0, 0, 0.035], BEAK, 3, { ...GLOSSY, stretch: [1.25, 1.35, 0.42] });
      a.ball(0.19, [0, 0.02, -0.05], 0xd96a1e, 3, { ...GLOSSY, stretch: [1.05, 1.1, 0.34] });
      a.mirrored(() => a.ball(0.018, [0.06, -0.15, 0.1], 0x9c4a12, 1, { stretch: [1, 1.6, 0.6] }));
    });
    a.mirrored(() => {
      a.ball(0.1, [0.25, -0.905, 1.72], 0xffffff, 3, { ...GLOSSY, stretch: [0.9, 0.55, 1.15] });
      a.ball(0.068, [0.255, -0.948, 1.72], 0x1c1f2a, 3, { ...GLOSSY, stretch: [0.9, 0.5, 1.15] });
      a.ball(0.02, [0.275, -0.984, 1.752], 0xffffff, 1);
      a.ball(0.1, [0.4, -0.84, 1.52], 0xff9a6b, 2, { stretch: [0.7, 0.42, 0.6] });
      a.ball(0.5, [BODY * 0.84, 0.16, 0.7], 0xffc02a, 3, { ...GLOSSY, stretch: [0.3, 1.12, 0.66], turn: [0.32, 0, -0.1] });
      for (const [i, z] of [0.52, 0.66, 0.8].entries()) a.tube([[0.875, 0.32 + i * 0.05, z], [0.87, 0.52 + i * 0.04, z + 0.05], [0.8, 0.68 + i * 0.03, z + 0.14]], 0.022, 0xe59a14, 6);
    });
    a.lathe([[0.555, 0], [0.62, 0.1], [0.62, 0.24], [0.5, 0.43], [0.27, 0.56], [0, 0.6]], [0, -0.47, 1.66], CAP, 32, { ...SMOOTH, turn: [-0.18, 0, 0] });
    for (let i = 0; i < 20; i += 1) {
      const turn = (i / 20) * Math.PI * 2;
      a.ball(0.075, [Math.cos(turn) * 0.575, -0.47 + Math.sin(turn) * 0.575, 1.67 - Math.sin(turn) * 0.105], 0xffd3de, 2);
    }
    for (const [turn, lean] of [[0.4, 0.35], [1.6, 0.5], [2.8, 0.35], [3.9, 0.5], [5.2, 0.4], [0.9, 0.95], [2.9, 1], [4.8, 1]] as const) {
      a.ball(0.062, [Math.cos(turn) * Math.cos(lean) * 0.61, -0.55 + Math.sin(turn) * Math.cos(lean) * 0.61, 1.78 + Math.sin(lean) * 0.47], 0xffffff, 2, { stretch: [1, 1, 0.7] });
    }
  });
  for (let i = 0; i < 26; i += 1) {
    const [turn, reach, radius] = [i * 2.4, 1 + ((i * 7) % 5) * 0.11, 0.16 + ((i * 11) % 7) * 0.034];
    a.ball(radius, [Math.cos(turn) * reach, 3.15 + Math.sin(turn) * reach * 1.12, high + ROOF.thick + 0.1 + radius * 0.5], [0xffffff, 0xe6f6ff, 0xffe9f0][i % 3]!, 2, GLOSSY);
  }
}

function entrance(a: Carver): void {
  a.mirrored(() => {
    a.tube([[1.5, -HEADROOM.out, high], [1.5, -HEADROOM.out, HEADROOM.up]], 0.012, CHROME, 5, POLISHED);
  });
  a.cylinder(0.075, 3.5, [-1.75, -HEADROOM.out, HEADROOM.up], 0xf2b632, 0.02, 18, { ...GLOSSY, turn: [0, UP, 0] });
  for (const x of [-1.3, -0.95, 0.95, 1.3]) a.cylinder(0.078, 0.18, [x - 0.09, -HEADROOM.out, HEADROOM.up], DARK, 0.004, 18, { turn: [0, UP, 0] });
  a.write("2.4 M", 0.11, [0, -HEADROOM.out - 0.074, HEADROOM.up], DARK, [0, 0, 0], 0.011);
  const { across, out, up } = BUTTON;
  a.at([across, -out, 0], [0, 0, 0], () => {
    a.lathe([[0.17, 0], [0.17, 0.03], [0.12, 0.06], [0.06, 0.09]], [0, 0, 0], NAVY, 28, { ...GLOSSY, smooth: 40 });
    a.cylinder(0.042, up - 0.18, [0, 0, 0.06], CHROME, 0.004, 18, POLISHED);
    a.box([0.3, 0.16, 0.42], [0, 0, up + 0.02], CORAL, 0.06, GLOSSY);
    a.box([0.24, 0.02, 0.34], [0, -0.078, up + 0.02], CREAM, 0.012, GLOSSY);
    a.cylinder(0.072, 0.02, [0, -0.086, up - 0.04], CHROME, 0.006, 26, { ...POLISHED, turn: TO_THE_VIEWER });
    a.lathe([[0.058, 0], [0.06, 0.022], [0.045, 0.036], [0, 0.042]], [0, -0.1, up - 0.04], 0x54d98a, 26, { turn: TO_THE_VIEWER, glow: true, smooth: 60 });
    a.write("WASH", 0.075, [0, -0.0905, up + 0.115], NAVY, [0, 0, 0], 0.0075);
    a.lathe([[0.03, 0], [0.034, 0.02], [0.016, 0.05], [0, 0.056]], [0, 0, up + 0.225], CHROME, 18, { ...POLISHED, smooth: 60 });
  });
}

const SOLIDS: readonly SolidShape[] = [
  ...SIDES.map((side) => ({ x: side * (half + wall / 2), z: -BACK / 2, halfW: wall / 2, halfD: BACK / 2, round: 0, bottom: 0, top: high })),
  ...SIDES.map((side) => ({ x: side * PIER.across, z: PIER.out, halfW: 0, halfD: 0, round: PIER.radius, bottom: 0, top: high })),
  { x: 0, z: -deep - wall / 2, halfW: OUTER, halfD: wall / 2, round: 0, bottom: 0, top: high },
  { x: 0, z: WHEEL_STOP.out, halfW: WHEEL_STOP.half, halfD: WHEEL_STOP.thick / 2, round: 0, bottom: 0, top: WHEEL_STOP.high },
  { x: 0, z: (ROOF.front - BACK) / 2, halfW: OUTER + ROOF.over, halfD: (BACK + ROOF.front) / 2, round: 0, bottom: high, top: high + ROOF.thick },
  { x: BUTTON.across, z: BUTTON.out, halfW: 0, halfD: 0, round: 0.13, bottom: 0, top: BUTTON.up + 0.25 },
];

export function washHall(): Carver {
  const a = new Carver(311, 0.5);
  for (const part of [floor, walls, roof, sign, duck, entrance]) part(a);
  return a.standAs(SOLIDS);
}
