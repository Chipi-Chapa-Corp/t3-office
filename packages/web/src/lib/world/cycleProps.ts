import { drawCrank, drawFork, drawFrame, drawPedal, drawWheel, PEDALS_AT, WHEELS_AT } from "../things/kinds/bicycle.ts";
import { rolled } from "./bakery/breads.ts";
import { Carver } from "./carver.ts";
import { paper } from "./paper.ts";
import { blend, type Vec } from "./sculptor.ts";
import { BRASS, CREAM, IRON, OAK, plank, priceTag, SIDES, STEEL, TAU, UP, WALNUT, WHITE } from "./shopJoinery.ts";

const [PEGBOARD, HOLE, SHADOW, RED, BLUE, YELLOW, RUBBER, STAND] = [0xd2b98b, 0x8f7650, 0x4f6b70, 0xb83c38, 0x3f7f8c, 0xd9a441, 0x2c2d33, 0xa8372f];
export const ON_THE_STAND = 0.55;
const LENGTHWAYS: Vec = [0, 0, UP];

function onTheWall(a: Carver, x: number, z: number, draw: () => void, turn = 0): void {
  a.at([x, 0.128, z], [0, turn, 0], () => a.good("tool", draw, [0, turn, 0]));
}

const flat = (a: Carver, outline: readonly (readonly [number, number])[], thick: number, color: number, bevel = 0.0015): void => a.at([0, thick / 2, 0], [UP, 0, 0], () => a.plate(outline, thick, [0, 0, 0], color, bevel));

function spanner(a: Carver, long: number, wide: number): void {
  const jaw = (up: number): (readonly [number, number])[] => [[-wide * 0.3, 0], [-wide, wide * 0.6], [-wide * 1.02, wide * 1.7], [-wide * 0.55, wide * 2.2], [-wide * 0.42, wide * 1.2], [wide * 0.42, wide * 1.2], [wide * 0.55, wide * 2.2], [wide * 1.02, wide * 1.7], [wide, wide * 0.6], [wide * 0.3, 0]].map(([x, z]) => [x!, up + z!] as const);
  flat(a, jaw(long / 2 - wide * 2.2), 0.009, STEEL);
  a.box([wide * 0.75, 0.007, long - wide * 3], [0, 0, 0], STEEL, 0.002);
  a.ring(wide * 0.72, wide * 0.3, [0, 0, -long / 2 + wide], STEEL, 14, 6, [UP, 0, 0]);
}

function driver(a: Carver, handle: number): void {
  a.lathe([[0.006, 0], [0.014, 0.004], [0.0155, 0.03], [0.012, 0.07], [0.0145, 0.092], [0.006, 0.1]], [0, 0, -0.1], handle, 8, { smooth: 40 });
  a.tube([[0, 0, 0], [0, 0, 0.105]], 0.0042, STEEL, 7);
  a.box([0.011, 0.003, 0.012], [0, 0, 0.11], STEEL);
}

function hammer(a: Carver): void {
  a.tube([[0, 0, -0.13], [0, 0, -0.03], [0, 0, 0.09]], 0.0095, 0xc9995e, 8);
  a.tube([[0, 0, -0.13], [0, 0, -0.05]], 0.0125, RED, 8);
  a.cylinder(0.016, 0.075, [-0.045, 0, 0.1], STEEL, 0.004, 12, { turn: [0, UP, 0] });
  a.box([0.045, 0.02, 0.022], [0.045, 0, 0.1], STEEL, 0.006, { taper: 0.7 });
}

function pliers(a: Carver): void {
  for (const side of SIDES) {
    a.tube([[side * 0.032, 0, -0.105], [side * 0.026, 0, -0.045], [side * 0.004, 0, 0.012]], 0.0075, BLUE, 7);
    a.tube([[side * -0.004, 0, 0.008], [side * 0.009, 0, 0.032], [side * 0.004, 0, 0.075]], 0.0062, STEEL, 6);
  }
  a.cylinder(0.011, 0.014, [0, 0.007, 0.008], STEEL, 0.003, 10, { turn: [UP, 0, 0] });
}

function chainWhip(a: Carver): void {
  a.box([0.016, 0.006, 0.2], [0, 0, -0.03], STEEL, 0.002);
  for (let i = 0; i < 9; i += 1) {
    const turn = -0.4 + i * 0.36;
    a.box([0.017, 0.008, 0.0085], [0.036 - Math.cos(turn) * 0.036, 0, 0.07 + Math.sin(turn) * 0.036], i % 2 ? 0x6f767c : 0x8f979d, 0.0015, { turn: [0, turn - UP, 0] });
  }
}

const TOOLS: readonly (readonly [x: number, z: number, draw: (a: Carver) => void, turn?: number])[] = [
  [-0.55, 1.22, (a) => spanner(a, 0.24, 0.0165)],
  [-0.485, 1.21, (a) => spanner(a, 0.21, 0.014)],
  [-0.43, 1.2, (a) => spanner(a, 0.18, 0.012)],
  [-0.33, 1.2, hammer],
  [-0.2, 1.2, pliers],
  [-0.1, 1.2, (a) => driver(a, YELLOW), Math.PI],
  [-0.04, 1.2, (a) => driver(a, RED), Math.PI],
  [0.02, 1.2, (a) => driver(a, BLUE), Math.PI],
  [0.13, 1.2, chainWhip],
];

function pump(a: Carver, at: Vec, turn: number): void {
  a.at(at, [0, 0, turn], () => {
    a.box([0.2, 0.05, 0.016], [0, 0, 0.008], IRON, 0.006);
    a.lathe([[0.024, 0.016], [0.024, 0.03], [0.018, 0.034], [0.018, 0.46], [0.022, 0.464], [0.022, 0.484], [0.008, 0.49]], [0, 0, 0], RED, 16, { smooth: 40 });
    a.tube([[0, 0, 0.485], [0, 0, 0.6]], 0.005, STEEL, 7);
    a.lathe([[0.01, -0.095], [0.0145, -0.08], [0.012, -0.03], [0.012, 0.03], [0.0145, 0.08], [0.01, 0.095]], [0, 0, 0.605], 0xb98550, 10, { turn: [0, UP, 0], smooth: 60 });
    a.lathe([[0.03, 0], [0.031, 0.012], [0.028, 0.016], [0, 0.017]], [0, -0.024, 0.08], CREAM, 18, { turn: [UP, 0, 0], smooth: 40 });
    a.ring(0.03, 0.003, [0, -0.034, 0.08], BRASS, 18, 5, [UP, 0, 0]);
    a.box([0.0025, 0.002, 0.02], [0.004, -0.0425, 0.088], RED, 0, { turn: [0, 0.6, 0] });
    a.tube([[0.02, 0, 0.05], [0.09, -0.03, 0.045], [0.12, -0.05, 0.16], [0.07, -0.03, 0.33], [0.024, -0.01, 0.38]], 0.0055, RUBBER, 7);
  });
}

function tyreOnTheFloor(a: Carver, at: Vec, turn: Vec): void {
  a.at(at, turn, () => {
    a.ring(0.31, 0.02, [0, 0, 0], RUBBER, 34, 8);
    a.ring(0.31, 0.0165, [0, 0, 0.0065], 0xc9a26a, 34, 6);
    for (let i = 0; i < 34; i += 1) a.box([0.012, 0.03, 0.006], [Math.cos((i / 34) * TAU) * 0.3285, Math.sin((i / 34) * TAU) * 0.3285, 0], 0x1d1e22, 0, { turn: [0, 0, (i / 34) * TAU] });
  });
}

function rag(a: Carver, at: Vec, turn: number): void {
  a.at(at, [0, 0, turn], () => {
    const rows = Array.from({ length: 8 }, (_, row) => Array.from({ length: 8 }, (__, i): Vec => {
      const [x, y] = [(i / 7 - 0.5) * 0.2, (row / 7 - 0.5) * 0.17];
      return [x + Math.sin(row * 1.7) * 0.008, y + Math.sin(i * 1.3) * 0.009, 0.007 + Math.abs(Math.sin(i * 0.9 + row * 0.7)) * 0.017];
    }));
    paper(a, rows, (row, column) => ({ color: (row + 1) % 3 === 0 || (column + 1) % 3 === 0 ? 0xe9e2d2 : RED }), 80);
  });
}

function patchKit(a: Carver, at: Vec): void {
  a.at(at, [0, 0, -0.3], () => {
    a.box([0.1, 0.06, 0.018], [0, 0, 0.009], 0x4d8a5a, 0.005);
    a.at([0, 0.044, 0.045], [1.25, 0, 0], () => {
      a.box([0.1, 0.06, 0.008], [0, 0, 0], 0x4d8a5a, 0.003);
      a.write("PATCH", 0.014, [0, 0, 0.006], CREAM, [-UP, 0, 0], 0.0012);
    });
    for (const [x, y] of [[-0.028, 0.01], [0.002, -0.012], [0.028, 0.008]] as const) a.cylinder(0.0115, 0.004, [x, y, 0.0165], 0xd98a50, 0.001, 14);
    a.tube([[0.085, -0.02, 0.008], [0.13, -0.035, 0.008]], 0.0075, YELLOW, 8);
    a.tube([[0.13, -0.035, 0.008], [0.142, -0.039, 0.008]], 0.004, WHITE, 6);
  });
}

function drawers(a: Carver, x: number): void {
  a.box([0.56, 0.34, 0.6], [x, 0.01, 0.42], 0x35555f, 0.008);
  for (let row = 0; row < 3; row += 1) for (const side of SIDES) {
    const [cx, cz] = [x + side * 0.134, 0.23 + row * 0.19];
    a.box([0.25, 0.014, 0.172], [cx, -0.165, cz], blend(0x35555f, WHITE, 0.09), 0.005);
    a.box([0.09, 0.004, 0.03], [cx, -0.174, cz + 0.035], CREAM, 0.001);
    a.write(["CHAIN", "BELL", "BRAKE", "TUBE", "NUTS", "LAMP"][row * 2 + (side > 0 ? 1 : 0)]!, 0.015, [cx, -0.1775, cz + 0.035], 0x4a4038, [0, 0, 0], 0.0012);
    a.tube([[cx - 0.036, -0.17, cz - 0.02], [cx - 0.034, -0.19, cz - 0.024], [cx + 0.034, -0.19, cz - 0.024], [cx + 0.036, -0.17, cz - 0.02]], 0.0045, BRASS, 6);
  }
}

export const CYCLE_PROPS = {
  window_bike: () => {
    const a = new Carver(340, 0.3);
    a.box([1.36, 0.5, 0.06], [0, 0, 0.03], 0x241b16);
    for (const [i, y] of [-0.198, -0.066, 0.066, 0.198].entries()) plank(a, [1.4, 0.129, 0.135], [0, y, 0.132], blend(OAK, i % 2 ? WHITE : WALNUT, 0.07));
    for (const side of SIDES) a.box([0.03, 0.55, 0.15], [side * 0.7, 0, 0.13], IRON, 0.006);
    priceTag(a, [-0.52, -0.22, 0.238], 0.12, "340");
    a.at([0.55, 0.15, 0.2], [0, 0, 0], () => {
      a.tube([[0, 0, 0], [0, 0, 0.28]], 0.01, IRON, 8);
      a.cylinder(0.055, 0.012, [0, 0, 0], IRON, 0.004, 18);
      a.at([0, 0, 0.27], [0, 0, -0.5], () => a.good("helmet", () => {
        a.ball(0.125, [0, 0, 0.03], 0xe9dfc8, 3, { stretch: [0.86, 1.08, 0.78] });
        a.lathe([[0.1, 0], [0.112, 0.004], [0.113, 0.018], [0.108, 0.022]], [0, 0, 0.002], RED, 28, { stretch: [0.94, 1.18, 1], smooth: 50 });
        for (const x of [-0.045, 0, 0.045]) a.tube(Array.from({ length: 7 }, (_, i): Vec => [x * (1 - Math.abs(i - 3) * 0.06), Math.cos((i / 6) * Math.PI) * 0.1, 0.04 + Math.sin((i / 6) * Math.PI) * 0.0875 - Math.abs(x) * 0.18]), 0.006, 0x5a4a40, 6);
        for (const side of SIDES) a.tube([[side * 0.095, -0.03, 0.01], [side * 0.075, -0.05, -0.07], [0, -0.055, -0.115]], 0.0035, 0x6a4a35, 5);
      }));
    });
    pump(a, [-0.6, 0.16, 0.2], 0.5);
    return a;
  },
  wheel_wall: () => {
    const a = new Carver(364, 0.2);
    a.box([1.3, 0.024, 1.16], [0, 0.168, 1.52], PEGBOARD, 0.004);
    for (const side of SIDES) {
      a.box([0.03, 0.036, 1.18], [side * 0.635, 0.16, 1.52], WALNUT, 0.005);
      a.box([1.3, 0.036, 0.03], [0, 0.16, 1.52 + side * 0.58], WALNUT, 0.005);
    }
    for (let row = 0; row < 10; row += 1) for (let i = 0; i < 12; i += 1) a.box([0.008, 0.003, 0.008], [-0.55 + i * 0.1, 0.1555, 1.06 + row * 0.103], HOLE);
    for (const [x, z, draw, turn = 0] of TOOLS) {
      a.box([0.02, 0.05, 0.006], [x, 0.14, z + 0.045], IRON);
      onTheWall(a, x, z, () => draw(a), turn);
    }
    a.at([0.34, 0.153, 1.2], [UP, 0, 0], () => a.plate([[-0.03, -0.11], [0.03, -0.11], [0.014, 0.05], [0.05, 0.08], [0.04, 0.11], [-0.06, 0.11], [-0.07, 0.075], [-0.014, 0.05]], 0.002, [0, 0, 0], SHADOW));
    for (const x of [-0.32, 0.32]) a.lathe([[0.02, 0], [0.02, 0.012], [0.009, 0.016], [0.009, 0.075]], [x, 0.155, 1.72], IRON, 10, { turn: [UP, 0, 0] });
    for (const [i, y] of [-0.128, 0, 0.128].entries()) plank(a, [1.3, 0.126, 0.05], [0, y, 0.865], blend(0xa97a4c, i % 2 ? WHITE : WALNUT, 0.08));
    drawers(a, -0.33);
    for (const x of [0.12, 0.6]) for (const y of [-0.13, 0.14]) a.box([0.05, 0.05, 0.84], [x, y, 0.42], WALNUT, 0.007);
    a.box([0.5, 0.3, 0.026], [0.36, 0, 0.2], WALNUT, 0.005);
    a.good("box", () => {
      a.box([0.34, 0.24, 0.2], [0.36, 0, 0.314], 0xc09a68, 0.004);
      a.box([0.342, 0.05, 0.202], [0.36, 0, 0.314], 0xdcc08c, 0.004);
      a.write("SPOKES", 0.034, [0.36, -0.123, 0.33], 0x6a4a2c, [0, 0, 0], 0.0022);
    });
    a.at([0.5, 0.04, 0.89], [0, 0, 0.5], () => a.good("oil_can", () => {
      a.lathe([[0.042, 0], [0.045, 0.004], [0.045, 0.012], [0.04, 0.016], [0.03, 0.06], [0.012, 0.09], [0.01, 0.1]], [0, 0, 0], RED, 18, { smooth: 50 });
      a.tube([[0, 0, 0.095], [0.012, 0, 0.14], [0.06, 0, 0.21]], 0.0042, BRASS, 7);
      a.tube([[-0.036, 0, 0.03], [-0.062, 0, 0.05], [-0.05, 0, 0.09], [-0.01, 0, 0.09]], 0.0045, RED, 6);
    }));
    rag(a, [0.22, -0.06, 0.89], 0.4);
    patchKit(a, [-0.12, -0.07, 0.89]);
    a.at([-0.42, -0.02, 0.89], [0, 0, 0], () => {
      a.box([0.09, 0.14, 0.03], [0, 0, 0.015], 0x3b5f7a, 0.006);
      a.box([0.075, 0.05, 0.075], [0, 0.035, 0.06], 0x3b5f7a, 0.01);
      a.box([0.075, 0.03, 0.06], [0, -0.04, 0.068], 0x3b5f7a, 0.008);
      for (const y of [0.007, -0.022]) a.box([0.08, 0.006, 0.026], [0, y, 0.09], STEEL, 0.002);
      a.tube([[0, -0.05, 0.05], [0, -0.13, 0.05]], 0.008, STEEL, 8);
      a.tube([[-0.05, -0.125, 0.05], [0.05, -0.125, 0.05]], 0.0045, STEEL, 6);
    });
    return a;
  },
  repair_stand: () => {
    const a = new Carver(732, 0.35);
    a.cylinder(0.64, 0.012, [0, 0, 0], 0x4a5158, 0.004, 44);
    a.ring(0.6, 0.004, [0, 0, 0.012], 0x6d757c, 44, 4);
    for (let i = 0; i < 3; i += 1) a.at([0, 0.16, 0], [0, 0, (i / 3) * TAU], () => {
      a.tube([[0, 0.02, 0.33], [0, 0.2, 0.2], [0, 0.42, 0.034]], 0.0135, STAND, 10);
      a.lathe([[0.02, 0], [0.022, 0.012], [0.014, 0.026]], [0, 0.424, 0.012], RUBBER, 12);
    });
    a.lathe([[0.03, 0], [0.032, 0.01], [0.032, 0.06], [0.022, 0.066]], [0, 0.16, 0.3], IRON, 14, { smooth: 40 });
    a.cylinder(0.021, 1.32, [0, 0.16, 0.12], STAND, 0.003, 14);
    a.cylinder(0.0165, 0.12, [0, 0.16, 1.43], STEEL, 0.004, 12);
    a.cylinder(0.02, 0.2, [0, 0.19, 1.42], STAND, 0.004, 12, { turn: [UP, 0, 0] });
    for (const side of SIDES) a.box([0.034, 0.055, 0.075], [side * 0.026, 0, 1.4], RUBBER, 0.008);
    a.tube([[-0.07, 0, 1.4], [0.07, 0, 1.4]], 0.008, STEEL, 8);
    a.tube([[0.066, -0.02, 1.43], [0.076, 0.0, 1.4], [0.066, 0.02, 1.35]], 0.006, YELLOW, 7);
    a.at([0, 0, ON_THE_STAND], LENGTHWAYS, () => {
      drawFrame(a);
      drawFork(a);
      a.at(WHEELS_AT.front, [0, 0, 0], () => drawWheel(a));
    });
    tyreOnTheFloor(a, [-0.16, -0.3, 0.036], [0, 0, 0]);
    patchKit(a, [-0.12, -0.34, 0.012]);
    for (const [x, y, turn] of [[0.2, -0.42, 0.5], [0.24, -0.38, 0.75]] as const) a.at([x, y, 0.018], [0, 0, turn], () => {
      rolled(a, [[-0.06, 0, 0], [-0.03, 0, 0.001], [0.03, 0, 0.001], [0.058, 0, 0.004], [0.066, 0, 0.011]], { radius: (share) => 0.0085 - share * 0.004, color: () => YELLOW, sides: 7 });
    });
    a.at([0.62, 0.3, 0], [0, 0, 0.35], () => {
      a.box([0.34, 0.26, 0.4], [0, 0, 0.27], 0x2f5f8f, 0.014);
      for (const [i, z] of [0.13, 0.26, 0.385].entries()) {
        a.box([0.316, 0.014, 0.112], [0, -0.134, z], blend(0x2f5f8f, WHITE, 0.08), 0.005);
        a.tube([[-0.1, -0.14, z + 0.026], [-0.096, -0.158, z + 0.024], [0.096, -0.158, z + 0.024], [0.1, -0.14, z + 0.026]], 0.005, STEEL, 6);
        if (i === 2) a.box([0.05, 0.003, 0.022], [0.11, -0.1425, z - 0.02], YELLOW, 0.001);
      }
      a.box([0.37, 0.29, 0.014], [0, 0, 0.477], IRON, 0.005);
      for (const side of SIDES) {
        a.box([0.37, 0.01, 0.034], [0, side * 0.14, 0.494], IRON, 0.003);
        a.box([0.01, 0.29, 0.034], [side * 0.18, 0, 0.494], IRON, 0.003);
      }
      a.tube([[0.18, -0.1, 0.45], [0.225, -0.1, 0.5], [0.225, 0.1, 0.5], [0.18, 0.1, 0.45]], 0.0085, STEEL, 8);
      a.at([-0.08, 0, 0.49], [-UP, 0, 0.4], () => a.good("tool", () => spanner(a, 0.2, 0.015), [-UP, 0, 0.4]));
      a.at([0.1, 0.03, 0.485], [0, 0, 0], () => a.good("oil_can", () => {
        a.lathe([[0.03, 0], [0.032, 0.006], [0.032, 0.085], [0.026, 0.096], [0.012, 0.102], [0.01, 0.118], [0.004, 0.124], [0.0025, 0.158]], [0, 0, 0], YELLOW, 16, { smooth: 45 });
        a.box([0.03, 0.004, 0.034], [0, -0.0315, 0.046], CREAM, 0.001);
      }));
      for (const x of SIDES) for (const y of SIDES) {
        a.cylinder(0.034, 0.022, [x * 0.13, y * 0.09 + 0.011, 0.036], RUBBER, 0.005, 16, { turn: [UP, 0, 0] });
        a.box([0.03, 0.034, 0.03], [x * 0.13, y * 0.09, 0.063], STEEL, 0.004);
      }
    });
    return a;
  },
} satisfies Record<string, () => Carver>;

const spinning = (draw: (a: Carver) => void) => () => {
  const a = new Carver(803, 0);
  a.at([0, 0, 0], LENGTHWAYS, () => draw(a));
  return a;
};

function cardInTheSpokes(a: Carver): void {
  a.at([-0.03, 0.03, 0.2], [0, 0, UP], () => {
    a.box([0.045, 0.003, 0.064], [0, 0, 0], 0xfaf6ea, 0.001);
    flat(a, [[0, -0.013], [0.011, 0.003], [0.0055, 0.011], [0, 0.0055], [-0.0055, 0.011], [-0.011, 0.003]], 0.006, RED, 0);
  });
  a.box([0.05, 0.012, 0.01], [-0.01, 0.055, 0.215], 0xd9b27a, 0.003);
}

export const CYCLE_PARTS = {
  "wheel_wall#wheel": spinning((a) => {
    a.at([0, 0, 0], [0, 0, 0], () => drawWheel(a));
    cardInTheSpokes(a);
  }),
  "repair_stand#wheel": spinning(drawWheel),
  "repair_stand#pedals": spinning((a) => {
    drawCrank(a);
    for (const side of SIDES) a.at([side * PEDALS_AT.out, 0, side * PEDALS_AT.up], [0, 0, 0], () => drawPedal(a));
  }),
} satisfies Record<string, () => Carver>;
