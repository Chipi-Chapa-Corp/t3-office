import { Carver } from "../../../world/carver.ts";
import { blend, type Vec } from "../../../world/sculptor.ts";
import { hangingLine } from "./gearModels.ts";
import { DECK, halfWidthAt, HATCH, LANTERN, MASTS, NEST, RAIL, SEA } from "./ship.ts";

const WOOD = { deck: 0xb79a72, worn: 0x9a7c58, dark: 0x3d2a20, hull: 0x2b2624, rail: 0x6d4a31, bone: 0xe9dfc8 } as const;
const BRASS = 0xc79a4b;
const IRON = 0x34363a;
const ROPE = 0xb39b6e;
const SAIL = 0xcfc7b2;
const TAU = Math.PI * 2;
const UPWARD = { turn: [-Math.PI / 2, 0, 0] } as const;
const PLANK = 0.25;
const TOP = -DECK.straight + DECK.bow;
const STERN = -DECK.stern;

function deck(): Carver {
  const a = new Carver(1511, 0.3);
  for (let i = 0; i < (DECK.half * 2) / PLANK; i += 1) {
    const x = -DECK.half + (i + 0.5) * PLANK;
    const end = -DECK.straight + DECK.bow * Math.sqrt(1 - (Math.min(DECK.half, Math.abs(x) + PLANK / 2) / DECK.half) ** 2);
    const runs = Math.abs(x) < HATCH.x ? [[STERN, -HATCH.out], [HATCH.out, end]] as const : [[STERN, end]] as const;
    for (const [from, to] of runs) {
      let y: number = from;
      while (y < to - 0.01) {
        const next = Math.min(to, y + 2.4 + a.random() * 2.6);
        a.quad(PLANK - 0.012, next - y - 0.012, [x, (y + next) / 2, 0], blend(WOOD.deck, WOOD.worn, a.random()), UPWARD);
        y = next;
      }
    }
  }
  for (const side of [-1, 1]) {
    a.box([0.16, HATCH.out * 2 + 0.32, 0.18], [side * (HATCH.x + 0.08), 0, 0.03], WOOD.dark, 0.03);
    a.box([0.05, HATCH.out * 2 + 0.2, -SEA], [side * (HATCH.x + 0.03), 0, SEA / 2 - 0.06], WOOD.hull);
    a.box([HATCH.x * 2 + 0.32, 0.16, 0.18], [0, side * (HATCH.out + 0.08), 0.03], WOOD.dark, 0.03);
    a.box([HATCH.x * 2, 0.05, -SEA], [0, side * (HATCH.out + 0.03), SEA / 2 - 0.06], WOOD.hull);
  }
  for (const y of [-HATCH.out / 3, HATCH.out / 3]) a.box([HATCH.x * 2, 0.07, 0.1], [0, y, -0.04], BRASS, 0.015);
  a.box([0.07, HATCH.out * 2, 0.1], [0, 0, -0.04], BRASS, 0.015);
  return a;
}

function outline(): readonly (readonly [number, number])[] {
  const bow = Array.from({ length: 13 }, (_, i) => -DECK.straight + (i / 12) * DECK.bow);
  return [STERN, -6, 0, ...bow].map((y) => [halfWidthAt(-y), y]);
}

function hull(): Carver {
  const a = new Carver(1512, 0.4);
  const line = outline();
  for (const side of [-1, 1]) {
    const at = (level: number, wide: number) => line.map(([half, y]): Vec => [side * half * wide, y * (level < -1 ? 0.98 : 1), level]);
    a.sheet([at(-3.9, 0.72), at(-2.2, 0.95), at(-0.5, 1.04), at(-0.1, 1.035), at(RAIL.height, 1.02)], [0, 0, -1], (row) => ({ color: row === 2 ? WOOD.bone : WOOD.hull }), 60);
    a.sheet([at(0, 0.985), at(RAIL.height, 0.99)], [side * 40, 0, 0.5], () => ({ color: WOOD.rail }), 60);
    a.tube(line.map(([half, y]): Vec => [side * half, y, RAIL.height + 0.03]), 0.11, WOOD.dark, 8);
    line.slice(0, -2).forEach(([half, y], i) => {
      const [far, ahead] = line[i + 1]!;
      for (const share of [0.25, 0.75]) a.box([0.09, 0.14, RAIL.height], [side * (half + (far - half) * share) * 0.975, y + (ahead - y) * share, RAIL.height / 2], WOOD.dark, 0.02);
    });
  }
  a.box([DECK.half * 2, 0.14, RAIL.height + 4], [0, STERN - 0.05, (RAIL.height - 4) / 2], WOOD.hull, 0.03);
  a.box([DECK.half * 2, 0.05, RAIL.height], [0, STERN + 0.04, RAIL.height / 2], WOOD.rail);
  a.write("NANTUCKET", 0.5, [0, STERN - 0.13, -0.6], BRASS, [0, 0, 0], 0.03);
  for (const up of [0.05, -1.1]) a.box([DECK.half * 2 - 0.3, 0.05, 0.07], [0, STERN - 0.13, up], WOOD.bone, 0.014);
  a.tube([[0, TOP - 0.6, 1], [0, TOP + 2, 1.6], [0, TOP + 5.2, 2.6]], 0.15, WOOD.dark, 10);
  return a;
}

function ladderOfRopes(a: Carver, y: number, side: number, up: number): void {
  const [foot, head] = [halfWidthAt(-y) * side, 0.35 * side];
  const at = (share: number, along: number): Vec => [foot + (head - foot) * share, y + along * (1 - share * 0.8), RAIL.height + share * (up - RAIL.height)];
  for (const along of [-0.55, 0, 0.55]) a.tube([at(0, along), at(1, along)], 0.018, ROPE, 4);
  for (let rung = 1; rung < 15; rung += 1) a.tube([at(rung / 16, -0.55), at(rung / 16, 0.55)], 0.011, ROPE, 4);
}

function rigging(): Carver {
  const a = new Carver(1513, 0.4);
  for (const [i, out] of MASTS.entries()) {
    const y = -out;
    const side = i ? 1 : -1;
    a.tube([[side * 0.2, y, LANTERN.up - 0.1], [side * 0.45, y, LANTERN.up + 0.08], [side * LANTERN.x, y, LANTERN.up + 0.02]], 0.018, IRON, 6);
    a.lathe([[0.3, 0], [0.3, 0.1], [0.27, 0.13], [0.25, 0.4], [0.22, 7], [0.14, 14]], [0, y, 0], WOOD.rail, 20, { smooth: 40 });
    for (const up of [0.7, 1.05, 6.8]) a.ring(0.25, 0.035, [0, y, up], IRON, 14, 5);
    for (const [up, wide] of [[6.6, 4.4], [10.4, 3.2]] as const) {
      a.tube([[-wide, y - 0.25, up], [0, y - 0.32, up + 0.05], [wide, y - 0.25, up]], 0.1, WOOD.dark, 8);
      a.tube(Array.from({ length: 13 }, (_, i): Vec => [(i / 6 - 1) * wide * 0.94, y - 0.34, up + 0.16 + 0.05 * Math.abs(Math.sin(i * 1.55))]), 0.19, SAIL, 9, { smooth: 70 });
      for (let tie = -3; tie <= 3; tie += 1) a.ring(0.2, 0.016, [(tie / 3.4) * wide, y - 0.32, up + 0.14], ROPE, 10, 4, [0, Math.PI / 2, 0]);
    }
    for (const way of [-1, 1]) {
      ladderOfRopes(a, y, way, 6.5);
      const rail = way * (halfWidthAt(out + 1.2) - 0.16);
      a.box([0.1, 1.3, 0.06], [rail, y - 1.2, 0.86], WOOD.dark, 0.014);
      for (const along of [-0.42, 0, 0.42]) hangingLine(a, [rail - way * 0.01, y - 1.2 + along, 0.9], -way * (Math.PI / 2));
    }
  }
  a.tube([[0, -MASTS[0], 13.6], [0, 0, 11.6], [0, -MASTS[1], 13.6]], 0.02, ROPE, 4);
  a.tube([[0, TOP + 5, 2.6], [0, -MASTS[0], 13.4]], 0.025, ROPE, 4);
  a.at([0, -NEST.out, NEST.up - 0.05], [0, 0, 0], () => a.lathe([[0.5, 0], [0.62, 0.05], [0.58, 0.8], [0.62, 0.86]], [0, 0, 0], WOOD.worn, 14, { isOpen: true, smooth: 50 }));
  return a;
}

function wheel(): Carver {
  const a = new Carver(1517, 0);
  const facing = [Math.PI / 2, 0, 0] as const;
  a.ring(0.56, 0.046, [0, 0, 0], WOOD.rail, 36, 9, facing);
  for (const reach of [0.53, 0.59]) a.ring(reach, 0.01, [0, -0.043, 0], BRASS, 36, 5, facing);
  a.lathe([[0, 0.1], [0.05, 0.095], [0.06, 0.08], [0.115, 0.07], [0.13, 0.04], [0.13, -0.05], [0.11, -0.08]], [0, 0, 0], WOOD.dark, 22, { turn: facing, smooth: 45 });
  a.ring(0.09, 0.009, [0, -0.078, 0], BRASS, 22, 6, facing);
  const spindle = [[0.024, 0.11], [0.03, 0.2], [0.02, 0.24], [0.032, 0.28], [0.022, 0.33], [0.026, 0.52], [0.026, 0.6], [0.016, 0.625], [0.03, 0.66], [0.034, 0.71], [0.024, 0.77], [0.028, 0.79], [0, 0.81]] as const;
  for (let i = 0; i < 8; i += 1) a.lathe(spindle, [0, 0, 0], i ? WOOD.rail : BRASS, 10, { turn: [0, (i / 8) * TAU, 0], smooth: 60 });
  return a;
}

function lantern(): Carver {
  const a = new Carver(1518, 0);
  a.lathe([[0.1, 0], [0.115, 0.012], [0.11, 0.04], [0.08, 0.055], [0.08, 0.06]], [0, 0, 0], BRASS, 20, { smooth: 45 });
  a.lathe([[0.07, 0.06], [0.094, 0.11], [0.096, 0.16], [0.07, 0.25]], [0, 0, 0], 0xffc873, 20, { glow: true, smooth: 60 });
  a.lathe([[0.078, 0.245], [0.115, 0.255], [0.11, 0.275], [0.06, 0.32], [0.045, 0.33], [0.045, 0.355], [0.06, 0.362], [0.04, 0.385], [0, 0.39]], [0, 0, 0], BRASS, 20, { smooth: 45 });
  for (const up of [0.11, 0.2]) a.ring(0.1, 0.005, [0, 0, up], IRON, 20, 5);
  for (let i = 0; i < 4; i += 1) a.tube([[Math.cos(i * 1.571) * 0.1, Math.sin(i * 1.571) * 0.1, 0.03], [Math.cos(i * 1.571) * 0.108, Math.sin(i * 1.571) * 0.108, 0.15], [Math.cos(i * 1.571) * 0.1, Math.sin(i * 1.571) * 0.1, 0.26]], 0.006, IRON, 6);
  a.ring(0.05, 0.007, [0, 0, 0.42], IRON, 16, 6, [Math.PI / 2, 0, 0]);
  return a;
}

export const SHIP_MODELS = { ish_deck: deck, ish_hull: hull, ish_rigging: rigging, ish_wheel: wheel, ish_lantern: lantern };
