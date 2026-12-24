import { Carver } from "./carver.ts";
import { SCREEN } from "./cinemaHall.ts";
import { blend } from "./sculptor.ts";
import { along, any, BRASS, CREAM, disc, IRON, LIT, SIDES, STEEL, turned, UP, WALNUT } from "./shopJoinery.ts";
import { counter } from "./pieces/counters.ts";
import { till } from "./pieces/till.ts";

const VELVET = 0x9c2f38;
const DARK_VELVET = 0x74242e;
const SEATS = 4;
const SEAT_WIDTH = 0.55;
const TOP = SCREEN.foot + SCREEN.height;

function curtain(a: Carver, from: number, to: number, y: number): void {
  const folds = Math.round(Math.abs(to - from) / 0.13);
  for (let i = 0; i < folds; i += 1) {
    const x = from + ((to - from) * (i + 0.5)) / folds;
    turned(a, [[0.075, 0], [0.075, TOP + 0.16]], [x, y - (i % 2) * 0.035, 0.02], i % 2 ? VELVET : DARK_VELVET, 8);
  }
}

export const CINEMA_PROPS = {
  cinema_screen: () => {
    const a = new Carver(720, 0.1);
    const half = SCREEN.width / 2;
    a.box([SCREEN.width + 0.24, 0.1, SCREEN.height + 0.24], [0, -0.1, SCREEN.foot + SCREEN.height / 2], IRON, 0.01);
    a.box([SCREEN.width + 0.5, 0.36, 0.4], [0, -0.18, 0.2], WALNUT, 0.015);
    along(9, SCREEN.width, (x) => a.ball(0.035, [x, -0.37, 0.4], 0xffdca0, 1, LIT));
    for (const side of SIDES) curtain(a, side * (half + 0.06), side * (half + 1.1), -0.18);
    a.box([SCREEN.width + 2.5, 0.34, 0.16], [0, -0.18, TOP + 0.17], DARK_VELVET, 0.02);
    along(24, SCREEN.width + 2.4, (x) => disc(a, 0.12, 0.03, [x, -0.34, TOP + 0.09], VELVET, 12, 0, { turn: [UP, 0, 0] }));
    return a;
  },
  cinema_seats: () => {
    const a = new Carver(721, 0.35);
    along(SEATS, SEATS * SEAT_WIDTH, (x) => {
      a.box([0.46, 0.48, 0.13], [x, -0.05, 0.4], VELVET, 0.045);
      a.box([0.46, 0.12, 0.62], [x, 0.24, 0.72], VELVET, 0.05, { turn: [-0.14, 0, 0] });
      a.box([0.2, 0.015, 0.09], [x, 0.345, 0.86], BRASS, 0, { turn: [-0.14, 0, 0] });
    });
    for (let i = 0; i <= SEATS; i += 1) {
      const x = (i - SEATS / 2) * SEAT_WIDTH;
      a.box([0.05, 0.46, 0.5], [x, 0.02, 0.29], IRON, 0.01);
      a.box([0.075, 0.44, 0.045], [x, -0.04, 0.575], WALNUT, 0.015);
      a.cylinder(0.035, 0.01, [x, -0.2, 0.597], IRON, 0, 10);
    }
    return a;
  },
  poster_wall: () => {
    const a = new Carver(311, 0);
    for (const s of SIDES) {
      a.box([0.58, 0.05, 0.94], [s * 0.32, 0.12, 1.5], BRASS, 0.012);
      a.quad(0.58, 0.94, [s * 0.32, 0.146, 1.5], DARK_VELVET, { turn: [0, 0, Math.PI] });
      a.at([s * 0.32, 0.085, 1.5], [0, 0, 0], () => {
        const [sky, sun, hill] = s < 0 ? [0x2f4468, 0xf0c04c, 0x7a3a4a] : [0xc8593c, 0xf3e4c4, 0x2f3340];
        a.box([0.5, 0.02, 0.86], [0, 0, 0], sky);
        a.cylinder(0.15, 0.03, [0, 0, 0.1], sun, 0, 16, { turn: [UP, 0, 0] });
        a.box([0.5, 0.03, 0.24], [0, -0.004, -0.31], hill);
        for (const [x, h] of [[-0.16, 0.22], [0.02, 0.36], [0.17, 0.18]] as const) a.box([0.1, 0.035, h], [x, -0.006, -0.3 + h / 2], blend(hill, 0, 0.4));
        a.box([0.4, 0.04, 0.05], [0, -0.006, 0.34], sun);
      });
      a.ball(0.035, [s * 0.32, -0.02, 2.06], 0xffdca0, 1, LIT);
    }
    a.box([1.3, 0.05, 0.75], [0, 0.15, 0.375], WALNUT);
    return a;
  },
  snack_counter: () => {
    const a = new Carver(722, 0.35);
    counter(a, 1.7);
    till(a, 0.55);
    a.box([0.2, 0.24, 0.42], [0.18, 0.08, 1.2], 0xb83c38, 0.02);
    a.box([0.16, 0.02, 0.1], [0.18, -0.045, 1.33], CREAM, 0, LIT);
    for (const x of [0.13, 0.23]) turned(a, [[0.012, 0], [0.012, 0.05]], [x, -0.06, 1.2], STEEL, 6);
    a.box([0.2, 0.14, 0.015], [0.18, -0.1, 1], STEEL);
    for (const [i, x] of [-0.02, 0.32].entries()) for (let k = 0; k < 3 - i; k += 1) a.good("paper_cup", () => turned(a, [[0.03, 0], [0.04, 0.1]], [x, 0.12, 0.99 + k * 0.03], i ? 0x3f7f8c : 0xf0c04c, 9));
    return a;
  },
  projector: () => {
    const a = new Carver(723, 0);
    turned(a, [[0.02, 0], [0.02, 0.32]], [0, 0, -0.32], IRON, 7);
    a.box([0.2, 0.4, 0.22], [0, 0, -0.42], 0x3a4048, 0.02);
    a.box([0.204, 0.3, 0.02], [0, 0, -0.42], BRASS);
    a.cylinder(0.045, 0.1, [0, 0.2, -0.42], IRON, 0.008, 12, { turn: [-UP, 0, 0] });
    disc(a, 0.036, 0.004, [0, 0.299, -0.42], 0xfff0c8, 12, 0, { turn: [-UP, 0, 0], glow: true });
    for (const y of [-0.17, 0.13]) {
      a.cylinder(0.13, 0.025, [0.09, y, -0.24], STEEL, 0, 16, { turn: [0, UP, 0] });
      a.cylinder(0.035, 0.04, [0.085, y, -0.24], IRON, 0, 9, { turn: [0, UP, 0] });
    }
    return a;
  },
  popcorn: () => {
    const a = new Carver(312, 0.3);
    a.box([0.8, 0.4, 0.8], [0, 0, 0.4], 0xb83c38, 0.02);
    for (const s of SIDES) a.box([0.04, 0.42, 0.8], [s * 0.2, 0, 0.42], CREAM);
    for (const x of SIDES) for (const y of SIDES) a.box([0.04, 0.04, 0.8], [x * 0.36, y * 0.17, 1.2], BRASS);
    a.box([0.74, 0.36, 0.02], [0, 0, 0.83], CREAM);
    for (let i = 0; i < 46; i += 1) {
      const [x, y] = [(a.random() - 0.5) * 0.64, (a.random() - 0.5) * 0.28];
      a.ball(0.045, [x, y, 0.86 + a.random() * 0.3 * (1 - Math.abs(x) * 1.8)], any(a, [0xf6e6b8, 0xf0d488]), 1);
    }
    a.lathe([[0.1, 0], [0.13, 0.08], [0.13, 0.14]], [0, 0, 1.36], STEEL, 12);
    a.box([0.86, 0.46, 0.12], [0, 0, 1.66], 0xb83c38, 0.03);
    a.box([0.6, 0.04, 0.03], [0, -0.1, 1.58], 0xfff0c8, 0, LIT);
    return a;
  },
  rope: () => {
    const a = new Carver(313, 0);
    for (const x of [-0.6, 0, 0.6]) {
      a.cylinder(0.12, 0.03, [x, 0, 0], BRASS, 0, 12);
      a.cylinder(0.02, 0.86, [x, 0, 0.03], BRASS, 0, 7);
      a.ball(0.04, [x, 0, 0.92], BRASS, 1);
    }
    a.tube([[0, 0, 0.82], [0.15, 0, 0.66], [0.3, 0, 0.6], [0.45, 0, 0.66], [0.6, 0, 0.82]], 0.025, 0x9c2f38, 6);
    return a;
  },
} satisfies Readonly<Record<string, () => Carver>>;
