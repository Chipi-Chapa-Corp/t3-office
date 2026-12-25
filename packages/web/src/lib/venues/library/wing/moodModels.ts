import { Carver } from "../../../world/carver.ts";
import { blend, type Vec } from "../../../world/sculptor.ts";
import { APOTHEM, SHELF, SHELF_AT } from "./plan.ts";
import { BRASS, hexagon, PAPER, WOOD } from "./wingModels.ts";

const TAU = Math.PI * 2;
const FACING = { turn: [Math.PI / 2, 0, 0] } as const;
export const CORNER = (APOTHEM - 0.55) / Math.cos(Math.PI / 6);

export function clockHeight(corner: number): number {
  return 1.7 + (corner % 3) * 0.17;
}

function eachCorner(a: Carver, draw: (corner: number) => void): void {
  hexagon(APOTHEM - 0.55).forEach(([x, y], i) => a.at([x, y, 0], [0, 0, Math.atan2(y, x)], () => draw(i)));
}

function water(): Carver {
  const a = new Carver(1421, 0);
  a.plate(hexagon(APOTHEM - SHELF.depth * 0.2), 0.03, [0, 0, 0], 0x2c6f86, 0, { glass: true });
  return a;
}

function stars(): Carver {
  const a = new Carver(1422, 0);
  for (let i = 0; i < 90; i += 1) {
    const angle = a.random() * TAU;
    const far = 0.35 + Math.sqrt(a.random()) * (APOTHEM - 0.6);
    const size = 0.014 + a.random() ** 4 * 0.045;
    a.quad(size, size, [Math.cos(angle) * far, Math.sin(angle) * far, -a.random() * 0.5], blend(0xfff3d6, 0xbfd6ff, a.random()), { glow: true, turn: [Math.PI / 2, 0, angle] });
  }
  a.at([1.5, 0.9, -0.42], [0, 0, 0], () => {
    a.lathe([[0, -0.17], [0.12, -0.12], [0.17, 0], [0.12, 0.12], [0, 0.17]], [0, 0, 0], 0xfff0c9, 14, { glow: true });
  });
  return a;
}

function drifts(): Carver {
  const a = new Carver(1423, 0.5);
  const snow = 0xeaf2f8;
  eachCorner(a, (corner) => {
    a.ball(0.62, [0.1, 0, 0], snow, 3, { stretch: [0.9, 1.5, 0.42], rough: 0.12, smooth: 80 });
    a.ball(0.34, [-0.42, corner % 2 ? 0.4 : -0.35, 0], snow, 2, { stretch: [1, 1.3, 0.32], rough: 0.1, smooth: 80 });
  });
  for (let i = 0; i < 15; i += 1) {
    const angle = a.random() * TAU;
    const far = 0.9 + a.random() * 1.7;
    a.ball(0.12 + a.random() * 0.2, [Math.cos(angle) * far, Math.sin(angle) * far, 0], snow, 2, { stretch: [1, 1, 0.07], smooth: 80 });
  }
  return a;
}

function candles(): Carver {
  const a = new Carver(1424, 0.1);
  eachCorner(a, () => {
    for (let i = 0; i < 5; i += 1) {
      const angle = a.random() * TAU;
      const far = 0.08 + a.random() * 0.24;
      const tall = 0.07 + a.random() * 0.26;
      const at: Vec = [Math.cos(angle) * far, Math.sin(angle) * far * 1.6, 0];
      a.lathe([[0.045, 0], [0.034, 0.012], [0.028, 0.03], [0.026, tall]], at, PAPER, 8, { smooth: 50 });
      a.lathe([[0, 0], [0.011, 0.018], [0.007, 0.038], [0, 0.062]], [at[0], at[1], tall + 0.008], 0xffc45e, 5, { glow: true });
    }
  });
  return a;
}

function growth(): Carver {
  const a = new Carver(1425, 0.4);
  const leaves = [0x3f7d3d, 0x5a9a48, 0x2f6a43];
  for (const s of [-1, 1]) {
    for (let vine = 0; vine < 3; vine += 1) {
      const x = s * SHELF_AT + (vine / 2 - 0.5) * SHELF.width;
      const long = 0.7 + a.random() * 1.5;
      const spots = Array.from({ length: 9 }, (_, i): Vec => [x + Math.sin(i * 1.3 + vine) * 0.06, -SHELF.depth - 0.03 - Math.sin(i * 0.9) * 0.015, SHELF.foot + SHELF.rows * SHELF.pitch - (i / 8) * long]);
      a.tube(spots, 0.007, 0x4b6b35, 4);
      spots.slice(1).forEach((spot, i) => {
        a.leaf(0.14, 0.095, spot, [-1.9, 0, (i % 2 ? 1 : -1) * (0.7 + a.random() * 0.5)], leaves[(i + vine) % 3]!, leaves[(i + 1) % 3]!, 0.02);
      });
    }
  }
  return a;
}

function clocks(): Carver {
  const a = new Carver(1426, 0.1);
  eachCorner(a, (corner) => {
    a.at([0.04, 0, 0], [0, 0, -Math.PI / 2], () => {
      const tall = clockHeight(corner);
      a.box([0.36, 0.22, tall], [0, 0, tall / 2], corner % 2 ? WOOD.walnut : WOOD.oak, 0.016);
      a.box([0.44, 0.28, 0.12], [0, 0, 0.06], WOOD.dark, 0.012);
      a.box([0.44, 0.28, 0.06], [0, 0, tall], WOOD.dark, 0.012);
      a.cylinder(0.145, 0.014, [0, -0.108, tall - 0.24], BRASS, 0, 16, FACING);
      a.cylinder(0.128, 0.008, [0, -0.122, tall - 0.24], PAPER, 0, 16, FACING);
      for (let i = 0; i < 12; i += 1) {
        const angle = (i / 12) * TAU;
        a.quad(0.008, i % 3 ? 0.012 : 0.026, [Math.sin(angle) * 0.108, -0.132, tall - 0.24 + Math.cos(angle) * 0.108], WOOD.dark, { turn: [0, angle, 0] });
      }
      const hour = corner * 1.9 + 0.7;
      a.box([0.01, 0.003, 0.07], [Math.sin(hour) * 0.03, -0.135, tall - 0.24 + Math.cos(hour) * 0.03], WOOD.dark, 0, { turn: [0, hour, 0] });
      a.box([0.007, 0.003, 0.1], [Math.sin(hour * 3) * 0.045, -0.138, tall - 0.24 + Math.cos(hour * 3) * 0.045], WOOD.dark, 0, { turn: [0, hour * 3, 0] });
      a.box([0.17, 0.006, 0.8], [0, -0.111, tall - 0.95], 0x1d1613);
    });
  });
  return a;
}

function pendulum(): Carver {
  const a = new Carver(1427, 0);
  a.box([0.01, 0.006, 0.52], [0, 0, -0.26], BRASS);
  a.cylinder(0.055, 0.01, [0, 0.005, -0.55], BRASS, 0.003, 18, FACING);
  return a;
}

function stacks(): Carver {
  const a = new Carver(1428, 0.3);
  eachCorner(a, () => {
    for (let pile = 0; pile < 2; pile += 1) {
      const [x, y] = [-0.12 + a.random() * 0.5, (pile - 0.5) * 0.46];
      let up = 0;
      for (let i = 0; i < 4 + Math.floor(a.random() * 5); i += 1) {
        const thick = 0.03 + a.random() * 0.035;
        const turn: Vec = [0, 0, a.random() * TAU];
        a.at([x, y, up + thick / 2], turn, () => {
          a.box([0.2, 0.27, thick - 0.001], [0, 0, 0], blend(0xffffff, 0x7a6a58, a.random() * 0.7), 0, { paint: true });
          a.quad(0.184, thick - 0.012, [0, -0.1355, 0], PAPER);
          a.quad(0.254, thick - 0.012, [0.1005, 0, 0], PAPER, { turn: [0, 0, Math.PI / 2] });
        });
        up += thick;
      }
    }
  });
  return a;
}

function dust(): Carver {
  const a = new Carver(1429, 0.2);
  const web = 0xc9c4ba;
  eachCorner(a, (corner) => {
    a.at([0.28, 0, 2.6], [0, 0, 0], () => {
      for (let ray = 0; ray < 6; ray += 1) {
        const angle = (ray / 5 - 0.5) * 2.2;
        a.tube([[0, 0, 0], [-0.5, Math.sin(angle) * 0.75, -0.55 * Math.cos(angle)]], 0.003, web, 3);
      }
      for (const share of [0.35, 0.6, 0.85]) {
        a.tube(Array.from({ length: 6 }, (_, ray): Vec => {
          const angle = (ray / 5 - 0.5) * 2.2;
          return [-0.5 * share, Math.sin(angle) * 0.75 * share, -0.55 * Math.cos(angle) * share - (ray % 2) * 0.02];
        }), 0.0025, web, 3);
      }
    });
    if (corner % 2) return;
    a.ball(0.42, [0, 0, 0.42], 0xd8d0c0, 2, { stretch: [0.9, 1.1, 1.05], rough: 0.16, smooth: 70 });
    a.ball(0.52, [0, 0, 0.1], 0xcfc6b4, 2, { stretch: [1, 1.15, 0.5], rough: 0.2, smooth: 70 });
  });
  return a;
}


export const MOOD_MODELS = {
  wing_water: water,
  wing_stars: stars,
  wing_drifts: drifts,
  wing_candles: candles,
  wing_growth: growth,
  wing_clocks: clocks,
  wing_pendulum: pendulum,
  wing_stacks: stacks,
  wing_dust: dust,
} as const;
