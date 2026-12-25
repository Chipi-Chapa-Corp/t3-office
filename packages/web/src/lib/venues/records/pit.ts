import { Carver, type Finish } from "../../world/carver.ts";
import { blend } from "../../world/sculptor.ts";
import { BRASS, IRON, LIT, OAK, PAINTED, SIDES, STEEL, TAU, UP, WALNUT, WHITE } from "../../world/shopJoinery.ts";
import type { Recipes } from "../venue.ts";
import { CONSOLE, DECKS, PIT, PIT_SEAT, ROOM } from "./sizes.ts";

const RUG = 0xefe2c8;
const ARC = 3;

type Span = readonly [from: number, to: number];

function wedge(a: Carver, [r0, r1]: Span, [from, to]: Span, z: number, height: number, color: number, bevel: number, finish: Finish = {}): void {
  const arc = (radius: number): [number, number][] => Array.from({ length: ARC + 1 }, (_, i) => from + ((to - from) * i) / ARC).map((turn) => [Math.cos(turn) * radius, -Math.sin(turn) * radius]);
  a.plate([...arc(r1), ...arc(r0).reverse()], height, [0, 0, z], color, bevel, finish);
}

function drawRim(a: Carver, half: number): void {
  wedge(a, [PIT.wall, PIT.rim], [-half, half], -0.05, 0.075, OAK, 0.012);
  wedge(a, [PIT.wall, PIT.wall + 0.05], [-half, half], -PIT.depth, PIT.depth - 0.05, WALNUT, 0);
}

function tubeLight(a: Carver, radius: number, thickness: number, up: number, color: number): void {
  a.tube(Array.from({ length: 28 }, (_, i) => [Math.cos((i / 28) * TAU) * radius, Math.sin((i / 28) * TAU) * radius, up]), thickness, color, 5, { isClosed: true, glow: true });
}

export const PIT_MODELS = {
  pit: () => {
    const a = new Carver(1311, 0.3);
    a.cylinder(PIT.wall + 0.03, 0.04, [0, 0, -PIT.depth - 0.04], 0x7b5a45, 0, 40);
    a.cylinder(PIT.bench - 0.04, 0.012, [0, 0, -PIT.depth], RUG, 0.004, 40);
    for (const [radius, tone] of [[1.46, 0xc4613f], [1.28, RUG], [0.95, 0x2f7a78], [0.86, RUG]] as const) a.cylinder(radius, 0.004, [0, 0, -PIT.depth + 0.012 + (1.6 - radius) * 0.006], tone, 0, 36);
    const step: Span = [PIT.opensAt - PIT.gap, PIT.opensAt + PIT.gap];
    a.at([0, 0, 0], [0, 0, -PIT.opensAt], () => drawRim(a, PIT.gap));
    wedge(a, [PIT.bench + 0.36, PIT.wall], step, -PIT.depth, PIT.depth * 0.66, OAK, 0.012);
    wedge(a, [PIT.bench, PIT.bench + 0.38], step, -PIT.depth, PIT.depth * 0.33, OAK, 0.012);
    for (const side of SIDES) a.at([-Math.cos(PIT.gap) * (PIT.wall - 0.1), side * Math.sin(PIT.gap) * (PIT.wall - 0.1), 0], [0, 0, 0], () => a.tube([[0, 0, -0.4], [0, 0, 0.72], [0.12, side * 0.02, 0.8], [0.72, side * 0.02, 0.36], [0.76, side * 0.02, -0.78]], 0.02, BRASS, 7, { smooth: 60 }));
    return a;
  },
  pit_seat: () => {
    const a = new Carver(1318, 0.3);
    const [half, seam] = [PIT_SEAT / 2, PIT_SEAT / 2 - 0.006];
    drawRim(a, half);
    wedge(a, [PIT.bench + 0.05, PIT.wall], [-half, half], -PIT.depth, 0.26, WALNUT, 0);
    wedge(a, [PIT.bench, PIT.wall - 0.2], [-seam, seam], -PIT.depth + 0.24, 0.18, WHITE, 0.05, PAINTED);
    wedge(a, [PIT.wall - 0.24, PIT.wall - 0.02], [-seam, seam], -PIT.depth + 0.36, 0.5, WHITE, 0.06, PAINTED);
    return a;
  },
  cushion: () => {
    const a = new Carver(1312, 0);
    a.good("cushion", () => {
      a.box([0.4, 0.15, 0.4], [0, 0, 0], 0xffffff, 0.07, { smooth: 80, paint: true });
      a.ball(0.016, [0, -0.078, 0], 0xefe2c8, 1);
    });
    return a;
  },
  console: () => {
    const a = new Carver(1313, 0.25);
    const { w, d, h } = CONSOLE;
    a.box([w, d, 0.5], [0, 0, h - 0.27], WALNUT, 0.03);
    a.box([w + 0.06, d + 0.06, 0.05], [0, 0, h], OAK, 0.015);
    for (let i = 0; i < 16; i += 1) a.box([0.058, 0.03, 0.4], [-0.78 + i * 0.104, -d / 2 - 0.01, h - 0.27], blend(OAK, 0xd6a76d, a.random()), 0.006);
    for (const x of SIDES) for (const y of SIDES) a.cylinder(0.024, 0.36, [x * (w / 2 - 0.14), y * (d / 2 - 0.1), 0], BRASS, 0, 8);
    for (const [x, , z] of DECKS) {
      a.box([0.52, 0.44, 0.055], [x, -z, h + 0.055], 0x2a2d35, 0.014);
      a.cylinder(0.168, 0.014, [x - 0.03, -z, h + 0.082], STEEL, 0.004, 28);
      a.cylinder(0.156, 0.003, [x - 0.03, -z, h + 0.096], 0x2f7a78, 0, 28);
      a.ring(0.11, 0.004, [x - 0.03, -z, h + 0.098], RUG, 28, 3);
      a.cylinder(0.026, 0.05, [x + 0.2, -z + 0.14, h + 0.08], STEEL, 0.004, 12);
      a.box([0.03, 0.012, 0.09], [x + 0.21, -z - 0.13, h + 0.09], BRASS, 0.003, { turn: [UP, 0, 0] });
    }
    a.box([0.3, 0.4, 0.07], [0, 0, h + 0.06], 0x343843, 0.012);
    for (let i = 0; i < 6; i += 1) a.cylinder(0.014, 0.022, [-0.09 + (i % 3) * 0.09, 0.05 + Math.floor(i / 3) * 0.07, h + 0.095], i % 2 ? BRASS : 0xefe5d2, 0.003, 9);
    a.box([0.2, 0.012, 0.008], [0, -0.11, h + 0.098], 0x16181e);
    for (const side of SIDES) for (let i = 0; i < 5; i += 1) a.box([0.012, 0.02, 0.006], [side * 0.1, -0.05 + i * 0.026, h + 0.098], i > 3 ? 0xff5a4a : i > 2 ? 0xffc24a : 0x6fe08a, 0, LIT);
    return a;
  },
  fader: () => {
    const a = new Carver(1317, 0);
    a.box([0.026, 0.05, 0.02], [0, 0, 0], 0xefe5d2, 0.004);
    return a;
  },
  halo: () => {
    const a = new Carver(1316, 0);
    a.ring(1.5, 0.045, [0, 0, 0], BRASS, 32, 5);
    tubeLight(a, 1.5, 0.03, -0.035, 0xffdf9e);
    a.ring(0.92, 0.03, [0, 0, 0.34], BRASS, 26, 5);
    tubeLight(a, 0.92, 0.02, 0.312, 0xff9a6a);
    for (let i = 0; i < 4; i += 1) {
      const [x, y] = [Math.cos((i / 4) * TAU + 0.4), Math.sin((i / 4) * TAU + 0.4)];
      a.tube([[x * 1.5, y * 1.5, 0.03], [x * 0.92, y * 0.92, 0.36], [0, 0, 1.2]], 0.008, IRON, 5);
    }
    a.tube([[0, 0, 1.19], [0, 0, ROOM.height - PIT.lamp]], 0.012, IRON, 5);
    return a;
  },
  arm: () => {
    const a = new Carver(1314, 0);
    a.tube([[0, 0.05, 0], [0, 0, 0.004], [-0.004, -0.2, 0], [-0.03, -0.25, -0.012]], 0.005, STEEL, 6, { smooth: 60 });
    a.cylinder(0.014, 0.035, [0, 0.04, -0.015], IRON, 0.003, 10, { turn: [UP, 0, 0] });
    a.box([0.018, 0.034, 0.014], [-0.034, -0.262, -0.018], IRON, 0.003);
    return a;
  },
  disc: () => {
    const a = new Carver(1315, 0);
    a.cylinder(0.15, 0.004, [0, 0, 0], 0x17181d, 0.001, 36);
    for (const radius of [0.13, 0.085]) a.ring(radius, 0.0014, [0, 0, 0.0042], 0x3a3d47, 28, 3);
    a.cylinder(0.05, 0.001, [0, 0, 0.004], 0xffffff, 0, 22, { paint: true });
    a.box([0.05, 0.012, 0.0006], [0, 0.026, 0.0052], 0xfff3d6);
    a.cylinder(0.005, 0.012, [0, 0, 0.004], STEEL, 0, 8);
    return a;
  },
} satisfies Recipes;
