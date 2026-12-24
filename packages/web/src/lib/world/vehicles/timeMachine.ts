import type { Carver } from "../carver.ts";
import { CHROME_CODE, LACQUER_CODE, mix, type Vec } from "../sculptor.ts";
import { CHROME, DARK, follow, spot } from "./bodyPlan.ts";
import type { Coachwork } from "./coachwork.ts";
import { SIDES } from "./trim.ts";

const UP = Math.PI / 2;
const TAU = Math.PI * 2;
const CYAN = 0x4df4ff;
const GUNMETAL = 0x6f7986;
const COPPER = 0xc9793c;
const LIT = { glow: true } as const;
const POLISHED = { code: CHROME_CODE } as const;
const GLOSSY = { code: LACQUER_CODE } as const;

const VENT = { ahead: -1.72, side: 0.46, up: 1.06, lean: 0.42, width: 0.44, depth: 0.5, height: 0.32, wall: 0.026, fins: 6 } as const;
const FENDERS = [[1.98, 1.66], [0.84, 0.74], [-0.46, -0.77], [-1.58, -2]] as const;
const BAND = { up: 0.5, out: 0.03, radius: 0.017 } as const;

function carveVent(a: Carver): void {
  const { ahead, side, up, lean, width, depth, height, wall, fins } = VENT;
  a.at(spot(ahead, side, up), [lean, 0, 0], () => {
    for (const s of SIDES) {
      a.box([width, depth, wall], [0, 0, (s * (height - wall)) / 2], GUNMETAL, 0.008, POLISHED);
      a.box([wall, depth, height], [(s * (width - wall)) / 2, 0, 0], GUNMETAL, 0.008, POLISHED);
    }
    a.box([width - wall, 0.02, height - wall], [0, -depth * 0.02, 0], 0x2f9cc0, 0, LIT);
    a.box([width - wall, 0.03, height - wall], [0, -depth / 2 + 0.015, 0], DARK.color);
    a.closeUp(() => {
      for (const s of SIDES) {
        a.box([width + 0.03, 0.035, 0.03], [0, depth / 2, (s * height) / 2], CHROME.color, 0.01, POLISHED);
        a.box([0.03, 0.035, height + 0.03], [(s * width) / 2, depth / 2, 0], CHROME.color, 0.01, POLISHED);
        a.cylinder(0.05, 0.03, [width / 2 + 0.035, s * 0.1 - 0.05, 0], DARK.color, 0.006, 14, { turn: [UP, 0, 0] });
      }
      for (let i = 0; i < fins; i += 1) a.box([0.014, depth * 0.36, height - wall * 2], [((i + 0.5) / fins - 0.5) * (width - wall * 2), depth * 0.23, 0], 0x7b8592, 0.004, { ...GLOSSY, turn: [0, 0, 0.2] });
      for (const y of [-0.16, -0.08, 0, 0.08, 0.16]) a.box([width * 0.86, 0.022, 0.026], [0, y, height / 2 + 0.01], 0x98a2ae, 0.006, POLISHED);
      for (const x of SIDES) for (const z of SIDES) a.cylinder(0.011, 0.012, [x * (width / 2 - 0.004), depth / 2 + 0.02, z * (height / 2 - 0.004)], DARK.color, 0.003, 6, { turn: [UP, 0, 0] });
      for (let i = 0; i < 7; i += 1) a.ring(0.036, 0.009, [width / 2 + 0.035, -0.125 + i * 0.025, 0], COPPER, 12, 5, [UP, 0, 0]);
    });
    a.cylinder(0.034, 0.2, [width / 2 + 0.035, -0.05, 0], COPPER, 0, 8, { turn: [UP, 0, 0] });
  });
}

function carveCanister(a: Carver, shell: Coachwork): void {
  const foot = spot(-1.52, 0, shell.deckAt(-1.52, 0) + 0.06);
  a.lathe([[0.17, 0], [0.17, 0.05], [0.13, 0.07], [0.13, 0.12]], foot, GUNMETAL, 18, { ...POLISHED, smooth: 30 });
  a.lathe([[0.115, 0.12], [0.125, 0.14], [0.125, 0.3], [0.105, 0.345], [0.06, 0.365], [0, 0.37]], foot, 0xf2efe6, 18, { ...GLOSSY, smooth: 40 });
  a.ring(0.127, 0.012, [foot[0], foot[1], foot[2] + 0.215], 0x23314e, 18, 5);
  a.box([0.14, 0.05, 0.03], [0, foot[1], foot[2] + 0.38], DARK.color, 0.012);
  a.closeUp(() => {
    a.at([0, foot[1] + 0.128, foot[2] + 0.26], [0, 0, Math.PI], () => a.write("FUSION", 0.032, [0, 0, 0], 0x23314e, [0, 0, 0], 0.003));
    for (let i = 0; i < 6; i += 1) a.box([0.02, 0.03, 0.05], [Math.sin((i / 6) * TAU) * 0.16, foot[1] + Math.cos((i / 6) * TAU) * 0.16, foot[2] + 0.075], CHROME.color, 0.006, { ...POLISHED, turn: [0, 0, (-i / 6) * TAU] });
  });
}

export function carveFluxBand(a: Carver, shell: Coachwork, from: number, to: number): void {
  const { up, out, radius } = BAND;
  const along = (reach: number) => [0, 0.5, 1].map((t) => shell.flank(mix(from, to, t), up, reach));
  a.tube(along(out), radius, CYAN, 6, LIT);
  a.closeUp(() => {
    a.tube(along(0.006), 0.03, DARK.color, 6);
    const count = Math.round((from - to) / 0.12);
    for (let i = 0; i <= count; i += 1) a.box([0.04, 0.02, 0.075], shell.flank(mix(from, to, i / count), up, out - 0.004), CHROME.color, 0.007, POLISHED);
  });
}

function carveLoom(a: Carver, shell: Coachwork): void {
  const over = (ahead: number, side: number, lift: number): Vec => spot(ahead, side, follow(shell.plan.deck, ahead) + lift);
  const lay = (i: number, color: number) => {
    const side = 0.845 - i * 0.024;
    a.tube([over(-0.5, side, 0.012), over(-0.9, side, 0.022), over(-1.3, side, 0.022), over(-1.52, side - 0.03, 0.05), over(-1.62, 0.7, 0.13 + i * 0.03)], 0.011, color, 6);
  };
  lay(1, 0xb7372c);
  a.closeUp(() => {
    lay(0, 0x23314e);
    lay(2, 0xd9a13a);
    for (const ahead of [-0.6, -0.85, -1.1, -1.35]) a.box([0.085, 0.024, 0.03], over(ahead, 0.82, 0.02), CHROME.color, 0.007, POLISHED);
    const helix = Array.from({ length: 73 }, (_, i): Vec => {
      const turn = (i / 8) * TAU;
      return [0.3 + Math.cos(turn) * 0.024, 1.5 + i * 0.0035, 0.92 + Math.sin(turn) * 0.024];
    });
    a.tube(helix, 0.006, COPPER, 4, POLISHED);
  });
  a.tube([spot(-1.48, 0.16, 0.99), spot(-1.58, 0.24, 1.1), spot(-1.6, 0.34, 1.1)], 0.022, 0x3b4352, 8);
  a.tube([spot(-1.92, 0.5, 0.88), spot(-2.08, 0.5, 0.9), spot(-2.16, 0.42, 0.84), spot(-2.15, 0.3, 0.8)], 0.02, 0x3b4352, 8);
}

export function fitTimeMachine(a: Carver, shell: Coachwork): void {
  a.mirrored(() => {
    carveVent(a);
    for (const [from, to] of FENDERS) carveFluxBand(a, shell, from, to);
    carveLoom(a, shell);
  });
  a.box([1.36, 0.34, 0.06], spot(-1.7, 0, 0.9), GUNMETAL, 0.016, POLISHED);
  carveCanister(a, shell);
}
