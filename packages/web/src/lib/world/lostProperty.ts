import type { Carver } from "./carver.ts";
import { curved, ticket } from "./pieces/fittings.ts";
import { blend, type Vec } from "./sculptor.ts";
import { BRASS, CREAM, SIDES, TAU, UP, WALNUT, WHITE } from "./shopJoinery.ts";
import { bear } from "./toys.ts";
import { suitcase } from "./upholstery.ts";

const [TAG, STRING, RUBBER, GUM, GLASS, SKY, NAVY, ROSE, BAND] = [0xe9d9b4, 0xb89a6a, 0x3f6b4a, 0xe28a86, 0xcfe4e6, 0x8fc3dc, 0x2c3f5e, 0xd99a94, 0x3a2c26];
const SINCE = ["1988", "1974", "1962", "LAST WEEK"] as const;

function tag(a: Carver, from: Vec, hangs: number, room: string): void {
  a.closeUp(() => {
    const low = from[2] - hangs;
    a.tube([from, [from[0] + 0.006, from[1] - 0.012, low + 0.02]], 0.0012, STRING, 4);
    a.box([0.036, 0.002, 0.052], [from[0] + 0.006, from[1] - 0.014, low - 0.006], TAG, 0.0008, { turn: [0, 0.14, 0] });
    a.print(room, 0.022, [from[0] + 0.006, from[1] - 0.0156, low - 0.012], BAND, [0, 0.14, 0], 0.0013);
  });
}

function see(a: Carver, outline: readonly (readonly [out: number, up: number])[], color: number): void {
  a.sheet(outline.map(([out, up]) => Array.from({ length: 21 }, (_, i): Vec => [Math.cos((i / 20) * TAU) * out, -Math.sin((i / 20) * TAU) * out, up])), null, () => ({ color }), 80);
}

export function feltHat(a: Carver, at: Vec, turn: number, felt: number): void {
  a.at(at, [0, 0, turn], () => a.good("hat", () => {
    a.lathe([[0.07, 0.006], [0.125, 0.001], [0.142, 0.007], [0.144, 0.012], [0.128, 0.008], [0.083, 0.011], [0.08, 0.05], [0.074, 0.088], [0.053, 0.104], [0.02, 0.09], [0, 0.088]], [0, 0, 0], felt, 28, { stretch: [0.88, 1.14, 1], smooth: 60 });
    a.lathe([[0.0838, 0.012], [0.0822, 0.036]], [0, 0, 0], BAND, 28, { stretch: [0.88, 1.14, 1], isOpen: true, smooth: 60 });
    a.box([0.008, 0.036, 0.022], [0.0735, 0.01, 0.024], BAND, 0.003);
  }));
}

function hatBox(a: Carver, at: Vec): void {
  a.at(at, [0, 0, 0.3], () => a.good("box", () => {
    a.cylinder(0.145, 0.15, [0, 0, 0], CREAM, 0.004, 28);
    a.closeUp(() => {
      for (let i = 0; i < 14; i += 1) a.at([0, 0, 0], [0, 0, (i / 14) * TAU], () => a.box([0.018, 0.0016, 0.13], [0, -0.1445, 0.068], ROSE));
    });
    a.cylinder(0.15, 0.036, [0, 0, 0.138], ROSE, 0.005, 28);
    a.box([0.022, 0.302, 0.0024], [0, 0, 0.1748], NAVY, 0.001);
    for (const side of SIDES) {
      a.box([0.022, 0.0025, 0.176], [0, side * 0.1512, 0.0876], NAVY, 0.001);
      a.lathe([[0.004, 0], [0.018, 0.018], [0.016, 0.045], [0, 0.052]], [0, 0, 0.18], NAVY, 10, { turn: [0, side * 1.15, 0.4], stretch: [1, 0.5, 1], smooth: 70 });
    }
  }));
}

function boot(a: Carver, at: Vec, turn: number): void {
  const LAST = [[0.058, 0.014, 0.05], [0.048, 0.04, 0.1], [0, 0.049, 0.115], [-0.05, 0.047, 0.094], [-0.1, 0.052, 0.076], [-0.142, 0.043, 0.057], [-0.162, 0.014, 0.032]] as const;
  const shell = (wider: number, height: (high: number) => number, from: number): Vec[][] =>
    LAST.map(([y, wide, high]) => Array.from({ length: 13 }, (_, i): Vec => {
      const round = (i / 12) * TAU;
      return [Math.cos(round) * wide * wider, y * wider, from + height(high) * (0.5 + 0.5 * Math.sin(round))];
    }));
  a.at(at, [0, 0, turn], () => a.good("boot", () => {
    a.sheet(shell(0.97, (high) => high, 0.008), [0, -0.05, 0.05], () => ({ color: RUBBER }), 80);
    a.sheet(shell(1.06, () => 0.02, 0), [0, -0.05, 0.01], () => ({ color: BAND }), 40);
    a.lathe([[0.046, 0.07], [0.044, 0.11], [0.052, 0.19], [0.057, 0.25]], [0, 0.012, 0], RUBBER, 18, { stretch: [0.94, 1.06, 1], isOpen: true, smooth: 80 });
    a.lathe([[0.057, 0.243], [0.061, 0.247], [0.061, 0.258], [0.055, 0.26], [0.05, 0.19], [0, 0.185]], [0, 0.012, 0], blend(RUBBER, BAND, 0.35), 18, { stretch: [0.94, 1.06, 1], isOpen: true, smooth: 50 });
    a.box([0.012, 0.004, 0.05], [0, 0.066, 0.225], blend(RUBBER, WHITE, 0.25), 0.002);
  }));
}

function umbrella(a: Carver, at: Vec, turn: Vec): void {
  a.at(at, [0, 0, 0], () => a.good("umbrella", () => a.at([0, 0, 0], turn, () => {
    a.lathe([[0.004, -0.36], [0.012, -0.34], [0.03, -0.02], [0.034, 0.1], [0.027, 0.14], [0.014, 0.16]], [0, 0, 0], NAVY, 16, { smooth: 30, foot: blend(NAVY, WHITE, 0.12) });
    for (let i = 0; i < 8; i += 1) a.tube([[Math.cos((i / 8) * TAU) * 0.034, Math.sin((i / 8) * TAU) * 0.034, 0.1], [Math.cos((i / 8) * TAU) * 0.031, Math.sin((i / 8) * TAU) * 0.031, 0.158]], 0.0016, 0xb4bac0, 4);
    a.lathe([[0.0345, 0.02], [0.0365, 0.024], [0.0365, 0.036], [0.0345, 0.04]], [0, 0, 0], ROSE, 16, { isOpen: true });
    a.tube([[0, 0, -0.4], [0, 0, 0.24]], 0.0045, 0xb4bac0, 7);
    a.tube(curved([[0, 0, 0.22], [0, 0, 0.32], [0.022, 0, 0.365], [0.056, 0, 0.355], [0.066, 0, 0.315]], 4), 0.0095, WALNUT, 9);
    a.ball(0.011, [0.066, 0, 0.312], BRASS, 1);
  })));
}

function snowGlobe(a: Carver, at: Vec): void {
  a.at(at, [0, 0, 0.1], () => a.good("snow_globe", () => {
    a.lathe([[0, 0], [0.07, 0], [0.074, 0.008], [0.07, 0.022], [0.06, 0.03], [0.058, 0.044], [0, 0.044]], [0, 0, 0], WALNUT, 24, { smooth: 40 });
    a.box([0.066, 0.003, 0.016], [0, -0.0715, 0.0135], BRASS, 0.001);
    see(a, Array.from({ length: 9 }, (_, i) => {
      const round = -0.95 + (i / 8) * (UP + 0.95);
      return [Math.cos(round) * 0.074, 0.104 + Math.sin(round) * 0.074] as const;
    }), SKY);
    a.ring(0.058, 0.0035, [0, 0, 0.045], BRASS, 24, 5);
    a.lathe([[0, 0.078], [0.03, 0.076], [0.055, 0.066], [0.06, 0.05]].toReversed().map(([out, up]) => [out!, up!] as const), [0, 0, 0], WHITE, 20, { smooth: 80, isOpen: true });
    a.box([0.042, 0.03, 0.03], [-0.006, 0, 0.088], 0xc8574a, 0.001);
    a.box([0.031, 0.036, 0.031], [-0.006, 0, 0.101], WHITE, 0.002, { turn: [0, Math.PI / 4, 0] });
    for (const x of [-0.017, 0.004]) a.box([0.008, 0.002, 0.01], [x, -0.0157, 0.09], 0xffe08a, 0, { glow: true });
    a.lathe([[0.014, 0], [0, 0.034]], [0.032, 0.004, 0.074], 0x3f7f52, 9);
    a.closeUp(() => {
      for (let i = 0; i < 16; i += 1) a.ball(0.0019, [Math.cos(i * 2.4) * 0.05 * Math.sqrt(a.random()), Math.sin(i * 2.4) * 0.05 * a.random(), 0.098 + a.random() * 0.055], WHITE, 1);
    });
  }));
}

function teethInAGlass(a: Carver, at: Vec): void {
  a.at(at, [0, 0, -0.25], () => a.good("teeth", () => {
    see(a, [[0.034, 0.008], [0.041, 0.115]], GLASS);
    a.lathe([[0, 0], [0.033, 0], [0.036, 0.004], [0.036, 0.011], [0, 0.011]], [0, 0, 0], blend(GLASS, WHITE, 0.4), 20, { smooth: 40 });
    a.ring(0.041, 0.0017, [0, 0, 0.115], WHITE, 22, 5);
    a.at([0, 0.002, 0.03], [0.1, 0.12, 0], () => {
      for (const [jaw, up] of [[-1, 0], [1, 0.028]] as const) {
        const arch = (i: number, out: number): Vec => [Math.cos(Math.PI + (i / 9) * Math.PI) * out, Math.sin(Math.PI + (i / 9) * Math.PI) * out * 1.05 + 0.008, up];
        a.tube(Array.from({ length: 10 }, (_, i) => arch(i, 0.0215)), 0.0058, GUM, 6);
        for (let i = 0; i < 9; i += 1) {
          const [x, y] = arch(i + 0.5, 0.0235);
          a.box([0.0066, 0.0045, 0.0105], [x, y, up - jaw * 0.0075], 0xfdf8ea, 0.0014, { turn: [0, 0, ((i + 0.5) / 9 - 0.5) * Math.PI] });
        }
      }
    });
  }));
}

function catPortrait(a: Carver, at: Vec): void {
  const [FUR, CLOTH, WALL] = [0xe0954a, 0x3f5f62, 0x9fb0a0];
  a.at(at, [0, 0, 0.14], () => a.good("picture", () => a.at([0, 0, 0], [-0.13, 0, 0], () => {
    a.box([0.23, 0.012, 0.29], [0, 0.004, 0.146], WALL, 0.001);
    for (const side of SIDES) {
      a.box([0.026, 0.024, 0.3], [side * 0.112, -0.004, 0.15], BRASS, 0.008);
      a.box([0.25, 0.024, 0.026], [0, -0.004, 0.15 + side * 0.137], BRASS, 0.008);
      for (const up of SIDES) a.ball(0.0155, [side * 0.112, -0.013, 0.15 + up * 0.137], BRASS, 1);
    }
    const flat = (radius: number, x: number, z: number, color: number, stretch: Vec, lift: number) => a.lathe([[radius, 0], [radius * 0.8, 0.002], [0, 0.003]], [x, -0.002 - lift, z], color, 16, { turn: [UP, 0, 0], stretch, isOpen: true, smooth: 80 });
    flat(0.07, 0, 0.06, CLOTH, [1.15, 0.72, 1], 0);
    flat(0.045, 0, 0.158, FUR, [1.12, 1, 1], 0.002);
    for (const side of SIDES) {
      a.box([0.03, 0.004, 0.03], [side * 0.029, -0.0045, 0.193], FUR, 0.001, { turn: [0, Math.PI / 4 + side * 0.2, 0] });
      flat(0.0095, side * 0.018, 0.165, 0xf0d25a, [1, 1.1, 1], 0.005);
      flat(0.0045, side * 0.018, 0.165, BAND, [0.6, 1.8, 1], 0.0075);
      a.closeUp(() => {
        for (const lean of [-0.1, 0.12]) a.ribbon([[side * 0.014, -0.0095, 0.147], [side * 0.05, -0.0095, 0.147 + lean * 0.05]], 0.0006, CREAM);
      });
    }
    flat(0.0165, 0, 0.143, CREAM, [1.2, 0.8, 1], 0.005);
    flat(0.0045, 0, 0.15, GUM, [1.2, 0.8, 1], 0.0075);
    a.box([0.05, 0.004, 0.022], [0, -0.008, 0.108], 0xc8473c, 0.002);
    a.box([0.07, 0.006, 0.015], [0, -0.0165, 0.013], CREAM, 0.001);
    a.closeUp(() => a.print("THE BOSS", 0.0095, [0, -0.0205, 0.013], BAND, [0, 0, 0], 0.0006));
  })));
}

function alarmClock(a: Carver, at: Vec): void {
  a.at(at, [0, 0, -0.2], () => a.good("table_clock", () => {
    for (const side of SIDES) {
      a.tube([[side * 0.03, 0, 0.03], [side * 0.05, 0, 0.004]], 0.006, BRASS, 8);
      a.ball(0.0075, [side * 0.05, 0, 0.0075], BRASS, 1);
      a.at([side * 0.034, 0, 0.142], [0, side * 0.5, 0], () => a.lathe([[0, 0.022], [0.016, 0.019], [0.026, 0.008], [0.027, 0], [0, 0.004]].toReversed().map(([out, up]) => [out!, up!] as const), [0, 0, 0], BRASS, 16, { smooth: 60 }));
    }
    a.lathe([[0, -0.028], [0.05, -0.028], [0.061, -0.02], [0.063, 0.018], [0.059, 0.026], [0.054, 0.024], [0, 0.018]], [0, 0, 0.082], ROSE, 28, { turn: [UP, 0, 0], smooth: 45 });
    a.lathe([[0.0535, 0], [0, 0.0005]], [0, -0.0225, 0.082], CREAM, 24, { turn: [UP, 0, 0], isOpen: true });
    a.closeUp(() => {
      for (let i = 0; i < 12; i += 1) a.at([0, -0.0235, 0.082], [0, (i / 12) * TAU, 0], () => a.quad(i % 3 ? 0.002 : 0.0035, i % 3 ? 0.006 : 0.01, [0, 0, 0.045], BAND));
    });
    a.ribbon([[0, -0.0245, 0.082], [-0.014, -0.0245, 0.062]], 0.0022, BAND);
    a.ribbon([[0, -0.0255, 0.082], [0, -0.0255, 0.122]], 0.0015, BAND);
    a.tube([[-0.012, 0, 0.162], [-0.01, 0, 0.18], [0.01, 0, 0.18], [0.012, 0, 0.162]], 0.003, BRASS, 6);
  }));
}

export function lostProperty(a: Carver, z: number, row: number): void {
  a.closeUp(() => ticket(a, SINCE[row]!, [0, -0.169, z - 0.02], 0.03));
  if (row === 0) {
    suitcase(a, [0.52, 0.27, 0.17], [-0.3, 0, z], 0.03, 0x8a5a3a);
    suitcase(a, [0.44, 0.25, 0.14], [-0.31, 0.01, z + 0.176], -0.08, 0x3f5f62);
    boot(a, [0.2, 0.03, z], -0.25);
    tag(a, [0.196, -0.055, z + 0.235], 0.03, "9");
    suitcase(a, [0.24, 0.22, 0.2], [0.44, 0.02, z], 0.12, 0xb08a4a);
  } else if (row === 1) {
    hatBox(a, [-0.38, 0.01, z]);
    feltHat(a, [-0.375, 0, z + 0.178], 0.9, 0x5f6a4a);
    umbrella(a, [0.17, 0.03, z + 0.036], [0, UP, 0.12]);
    tag(a, [0.2, -0.005, z + 0.06], 0.055, "4");
  } else if (row === 2) {
    bear(a, [-0.36, 0.03, z], 0.2, 0.17, 0x9a7a5c, NAVY);
    tag(a, [-0.36, -0.1, z + 0.19], 0.06, "21");
    snowGlobe(a, [0.02, -0.03, z]);
    alarmClock(a, [0.38, 0, z]);
  } else {
    catPortrait(a, [-0.38, 0.04, z]);
    teethInAGlass(a, [-0.02, -0.04, z]);
    tag(a, [0.022, -0.075, z + 0.1], 0.055, "13");
    suitcase(a, [0.34, 0.2, 0.13], [0.36, 0.02, z], -0.1, 0x6d3a3c);
  }
}
