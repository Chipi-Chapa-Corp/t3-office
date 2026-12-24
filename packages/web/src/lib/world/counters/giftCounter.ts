import { Carver } from "../carver.ts";
import { paper } from "../paper.ts";
import { blend, type Vec } from "../sculptor.ts";
import { counter, COUNTER_TOP as TOP } from "../pieces/counters.ts";
import { till } from "../pieces/till.ts";
import { CREAM, IRON, OAK, SIDES, STEEL, TAU, UP, WALNUT, WHITE } from "../shopJoinery.ts";
import { bear } from "../toys.ts";

const [CARD, CARD_INSIDE, NIGHT, STAR, RIBBON, TEAL, MUSTARD] = [0xe9dcc2, 0xc9b691, 0x2f5a78, 0xf3cf6d, 0xd4443f, 0x3f8a86, 0xd9a441];
const PRESENT: Vec = [-0.4, 0.02, TOP];
const BOX = { wide: 0.21, deep: 0.17, high: 0.12 } as const;

const striped = (_: number, column: number) => ({ color: column % 3 === 2 ? STAR : NIGHT });

function wrappingPaper(a: Carver): void {
  const across = Array.from({ length: 19 }, (_, i) => (i / 18 - 0.5) * 0.46);
  const { deep, high } = BOX;
  const profile: readonly (readonly [y: number, z: number])[] = [[-0.215, 0.034], [-0.205, 0.012], [-0.18, 0.003], [-0.1, 0.002], [deep / 2, 0.002], [deep / 2 + 0.008, 0.006], [deep / 2 + 0.01, high * 0.55], [deep / 2 + 0.014, high], [deep / 2 + 0.032, high + 0.04], [deep / 2 + 0.066, high + 0.062]];
  paper(a, profile.map(([y, z], row) => across.map((x): Vec => [x, y, z + (row > 6 ? Math.abs(x) * 0.06 : 0) + (row === 0 ? Math.sin(x * 14) * 0.008 : 0)])), striped, 60);
}

function openBox(a: Carver): void {
  const { wide, deep, high } = BOX;
  a.box([wide, deep, 0.004], [0, 0, 0.006], CARD_INSIDE);
  for (const side of SIDES) {
    a.box([0.004, deep, high], [side * (wide / 2 - 0.002), 0, high / 2 + 0.004], CARD, 0.001);
    a.box([wide, 0.004, high], [0, side * (deep / 2 - 0.002), high / 2 + 0.004], CARD, 0.001);
  }
  bear(a, [0, 0.012, 0.02], 0.16, 0.15, 0xb98a5a, TEAL);
  a.at([-0.335, 0.03, 0.014], [0, 0, 0.22], () => {
    a.box([wide + 0.012, deep + 0.012, 0.004], [0, 0, 0.012], CARD, 0.001);
    for (const side of SIDES) {
      a.box([0.004, deep + 0.012, 0.028], [side * (wide / 2 + 0.004), 0, 0], CARD, 0.001);
      a.box([wide + 0.012, 0.004, 0.028], [0, side * (deep / 2 + 0.004), 0], CARD, 0.001);
    }
  });
}

function spools(a: Carver, at: Vec): void {
  a.at(at, [0, 0, 0], () => {
    for (const side of SIDES) a.plate([[-0.05, 0], [0.05, 0], [0.018, 0.1], [0, 0.112], [-0.018, 0.1]], 0.012, [side * 0.15 - 0.006, 0, 0], OAK, 0.003, { turn: [UP, 0, UP] });
    a.tube([[-0.165, 0, 0.09], [0.165, 0, 0.09]], 0.0055, WALNUT, 8);
    for (const [i, color] of [RIBBON, MUSTARD, TEAL, 0xe9b9b4].entries()) a.at([-0.105 + i * 0.07, 0, 0.09], [0, UP, 0], () => {
      const wound = 0.034 + ((i * 5) % 4) * 0.005;
      for (const side of SIDES) a.cylinder(0.055, 0.0035, [0, 0, side * 0.024 - 0.00175], CREAM, 0.001, 24);
      a.cylinder(wound, 0.044, [0, 0, -0.022], color, 0, 22);
      a.cylinder(wound * 0.8, 0.0445, [0, 0, -0.02225], blend(color, IRON, 0.2), 0, 18);
    });
  });
}

function looseRibbon(a: Carver): void {
  const path: readonly Vec[] = [[-0.105, 0.198, 0.124], [-0.105, 0.17, 0.1], [-0.11, 0.142, 0.05], [-0.125, 0.12, 0.008], [-0.15, 0.08, 0.012], [-0.135, 0.03, 0.006], [-0.17, -0.03, 0.014], [-0.15, -0.08, 0.004], [-0.105, -0.13, 0.012], [-0.03, -0.155, 0.02], [0.035, -0.14, 0.006], [0.09, -0.16, 0.022], [0.075, -0.185, 0.03]];
  paper(a, path.map(([x, y, z], i): Vec[] => {
    const lean = i < 4 ? 0 : 0.008 * Math.sin(i * 1.3);
    return [[x - 0.01, y - lean, z], [x + 0.01, y + lean, z + Math.abs(lean) * 0.6]];
  }), () => ({ color: RIBBON }), 85);
}

function scissors(a: Carver, at: Vec, turn: number): void {
  a.at(at, [0, 0, turn], () => a.good("tool", () => {
    for (const side of SIDES) a.at([0, 0, side * 0.0022], [0, 0, side * 0.24], () => {
      a.plate([[-0.0065, -0.012], [0.0065, -0.012], [0.006, 0.05], [side * 0.004, 0.115], [-0.006, 0.05]], 0.0026, [0, 0, 0.004], STEEL, 0.0006);
      a.tube([[0, -0.01, 0.0055], [side * -0.006, -0.036, 0.0055]], 0.0042, IRON, 7);
      a.ring(0.0185, 0.0046, [side * -0.012, -0.06, 0.0055], IRON, 16, 6);
    });
    a.cylinder(0.0045, 0.0105, [0, 0, 0.0005], STEEL, 0.001, 10);
  }));
}

function tape(a: Carver, at: Vec, turn: number): void {
  a.at(at, [0, 0, turn], () => {
    a.box([0.045, 0.13, 0.018], [0, 0, 0.009], MUSTARD, 0.006);
    for (const side of SIDES) a.plate([[-0.05, 0.012], [0.03, 0.012], [0.012, 0.06], [-0.018, 0.072], [-0.044, 0.05]], 0.004, [side * 0.02 - 0.002, 0, 0], MUSTARD, 0.001, { turn: [UP, 0, UP] });
    a.ring(0.026, 0.009, [0, -0.014, 0.048], 0xe6dcb8, 22, 8, [0, UP, 0]);
    a.box([0.032, 0.004, 0.016], [0, 0.06, 0.024], STEEL, 0.001);
    a.tube([[0, 0.0, 0.066], [0, 0.034, 0.05], [0, 0.06, 0.033]], 0.0016, 0xf1ead0, 4);
  });
}

function giftTag(a: Carver, at: Vec, turn: number): void {
  a.at(at, [0, 0, turn], () => {
    a.plate([[-0.058, -0.024], [0.03, -0.024], [0.05, -0.01], [0.05, 0.01], [0.03, 0.024], [-0.058, 0.024]], 0.003, [0, 0, 0], WHITE);
    a.write("FOR YOU", 0.013, [-0.012, 0, 0.0032], NIGHT, [-UP, 0, 0], 0.0011);
    a.ring(0.004, 0.0012, [0.04, 0, 0.0035], RIBBON, 9, 4);
    a.tube(Array.from({ length: 10 }, (_, i): Vec => [0.04 + i * 0.006, Math.sin((i / 9) * TAU * 0.7) * 0.014, 0.004]), 0.0013, RIBBON, 4);
  });
}

export function giftCounter(): Carver {
  const a = new Carver(336, 0.3);
  counter(a, 1.7);
  till(a, 0.45);
  a.at(PRESENT, [0, 0, 0.1], () => {
    wrappingPaper(a);
    openBox(a);
  });
  a.at([-0.02, 0, TOP], [0, 0, 0], () => looseRibbon(a));
  spools(a, [-0.02, 0.2, TOP]);
  scissors(a, [-0.02, -0.03, TOP], -0.7);
  tape(a, [0.17, -0.06, TOP], 0.35);
  giftTag(a, [-0.05, -0.215, TOP], 0.12);
  return a;
}
