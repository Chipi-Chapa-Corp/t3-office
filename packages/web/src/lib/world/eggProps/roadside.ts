import { Carver } from "../carver.ts";
import { blend, type Vec } from "../sculptor.ts";
import { BRASS, SIDES, TAU, UP, WHITE } from "../shopJoinery.ts";
import { inscribe } from "./joinery.ts";

const [HIDE, EDGE, STRAP] = [0x9a6a3f, 0x5b3720, 0x4a2c1a] as const;
const COCOA = [0x4a2a1a, 0x6b4028, 0x3a2016, 0xe9dcc2] as const;
const [CARD, SATIN] = [0xf7f2e8, 0xd0313c] as const;

function suitcase(a: Carver): void {
  a.box([0.66, 0.44, 0.105], [0, 0, 0.066], HIDE, 0.026);
  a.box([0.66, 0.44, 0.085], [0, 0, 0.166], blend(HIDE, 0xffffff, 0.07), 0.026);
  a.box([0.652, 0.432, 0.012], [0, 0, 0.12], EDGE);
  a.mirrored(() => {
    for (const y of SIDES) a.box([0.09, 0.09, 0.208], [0.292, y * 0.182, 0.112], EDGE, 0.028);
    a.box([0.042, 0.452, 0.206], [0.17, 0, 0.112], STRAP);
    a.box([0.056, 0.014, 0.05], [0.17, -0.228, 0.12], BRASS);
    a.box([0.036, 0.016, 0.052], [0.1, -0.222, 0.118], BRASS);
    a.box([0.03, 0.02, 0.03], [0.065, -0.226, 0.078], BRASS);
  });
  a.tube([[-0.065, -0.23, 0.078], [-0.062, -0.262, 0.074], [0, -0.272, 0.072], [0.062, -0.262, 0.074], [0.065, -0.23, 0.078]], 0.012, STRAP, 6);
}

function chocolates(a: Carver): void {
  a.at([-0.03, 0.02, 0.209], [0, 0, 0.16], () => {
    const [w, d, h] = [0.3, 0.2, 0.042];
    a.box([w, d, 0.008], [0, 0, 0.004], CARD);
    for (const side of SIDES) {
      a.box([w, 0.006, h], [0, side * (d / 2 - 0.003), h / 2], CARD);
      a.box([0.006, d - 0.012, h], [side * (w / 2 - 0.003), 0, h / 2], CARD);
    }
    for (let row = 0; row < 3; row += 1) for (let column = 0; column < 4; column += 1) {
      if (row === 0 && column === 2) continue;
      const at: Vec = [(column - 1.5) * 0.066, (row - 1) * 0.057, 0.008];
      const color = COCOA[(row * 2 + column * 3) % COCOA.length]!;
      if ((row + column) % 2) a.box([0.038, 0.038, 0.024], [at[0], at[1], at[2] + 0.012], color, 0, { taper: 0.78 });
      else a.lathe([[0.021, 0], [0.017, 0.018], [0.0001, 0.027]], at, color, 7, { isOpen: true, smooth: 100 });
    }
    a.at([0, d / 2 + 0.004, h], [-0.42, 0, 0], () => {
      a.box([w + 0.008, 0.028, d + 0.008], [0, 0.016, d / 2 + 0.004], CARD, 0.004);
      a.quad(0.03, d + 0.008, [0, 0.032, d / 2 + 0.004], SATIN, { turn: [0, 0, Math.PI] });
      a.quad(w + 0.008, 0.03, [0, 0.0325, d / 2 + 0.004], SATIN, { turn: [0, 0, Math.PI] });
      for (const side of SIDES) a.tube([[0, 0.036, d / 2 + 0.004], [side * 0.03, 0.05, d / 2 + 0.03], [side * 0.052, 0.045, d / 2 + 0.006], [0, 0.036, d / 2 + 0.004]], 0.007, SATIN, 4);
    });
  });
}

function feather(a: Carver): void {
  a.at([0.215, -0.14, 0.214], [0, 0, 0.9], () => {
    const steps = 7;
    const rib = (t: number): Vec => [t * 0.21, Math.sin(t * 2.4) * 0.016, 0.004 + Math.sin(t * 3) * 0.014];
    const vane = (side: number) => Array.from({ length: steps + 1 }, (_, i): Vec => {
      const t = i / steps;
      const [x, y, z] = rib(t);
      const wide = i < 2 ? 0.001 : Math.sin(Math.min(1, (t - 0.14) * 1.12) * Math.PI) ** 0.6 * 0.026 * (i % 3 === 1 && side > 0 ? 0.72 : 1);
      return [x - Math.abs(wide) * 0.35, y + side * wide, z + wide * 0.35];
    });
    const middle = Array.from({ length: steps + 1 }, (_, i) => rib(i / steps));
    a.sheet([vane(-1), middle, vane(1)], [0.1, 0, -1], () => ({ color: WHITE }), 80);
  });
}

export function forrestGumpCase(): Carver {
  const a = new Carver(888, 0);
  suitcase(a);
  chocolates(a);
  feather(a);
  return a;
}

function sandwich(a: Carver): void {
  const outline = (grow: number, bite: number, z: number): Vec[] => {
    const [w, d] = [0.078 + grow, 0.066 + grow];
    const gnawed = [[w, d * 0.1], [w * 0.72, -d * 0.02], [w * 0.62, d * 0.3], [w * 0.36, d * 0.34], [w * 0.3, d * 0.72], [w * 0.05, d * 0.76]] as const;
    const points = [[-w, -d + 0.012], [-w + 0.012, -d], [w - 0.012, -d], [w, -d + 0.012], ...gnawed.map(([x, y]) => [x + bite, y + bite] as const), [-0.004, d], [-w + 0.012, d], [-w, d - 0.012]] as const;
    return [...points, points[0]!].map(([x, y]): Vec => [x, y, z]);
  };
  const [bread, crust, leaf, ham, cheese] = [0xe9cb96, 0xcf9f5c, 0x5fa53e, 0xe58f86, 0xf3c13f] as const;
  const rows = [
    [outline(-0.004, 0, 0), crust],
    [outline(0, 0, 0.018), leaf],
    [outline(0.007, 0.005, 0.022), ham],
    [outline(0.01, 0.007, 0.034), leaf],
    [outline(0.004, 0.003, 0.04), cheese],
    [outline(0, 0, 0.046), crust],
    [outline(0, 0, 0.061), crust],
    [outline(-0.007, 0.002, 0.068), bread],
  ] as const;
  a.at([-0.05, -0.02, 0.009], [0, 0, 0.35], () => {
    a.sheet(rows.map(([points]) => points), [0, 0, 0.03], (row) => ({ color: rows[row]![1] }), 30);
    const top = rows.at(-1)![0];
    a.sheet([top, top.map((): Vec => [-0.012, -0.012, 0.0685])], [0, 0, 0], () => ({ color: bread }), 60);
  });
}

function paperCup(a: Carver, x: number, y: number): void {
  a.at([x, y, 0.004], [0, 0, -0.5], () => {
    a.lathe([[0.028, 0], [0.038, 0.1]], [0, 0, 0], WHITE, 12, { isOpen: true });
    a.lathe([[0.0325, 0.03], [0.0375, 0.076]], [0, 0, 0], 0xa9794c, 12, { isOpen: true });
    a.lathe([[0.041, 0.098], [0.041, 0.106], [0.036, 0.11], [0.034, 0.12], [0.028, 0.12], [0.026, 0.115], [0.0001, 0.115]], [0, 0, 0], 0x2f3138, 12, { isOpen: true });
    a.quad(0.012, 0.005, [0, -0.02, 0.1155], 0x0c0d10, { turn: [-UP, 0, 0] });
  });
}

function lunchBag(a: Carver): void {
  const [w, d] = [0.062, 0.04];
  const rows = [[0, 1, 1], [0.075, 1.05, 1.02], [0.15, 1.0, 1.0], [0.196, 1.08, 0.14]] as const;
  a.at([0.075, 0.1, 0], [0, 0, -0.3], () => {
    const outline = [[-1, -1], [0, -1.12], [1, -1], [1.02, 0], [1, 1], [0, 0.9], [-1, 1], [-0.96, 0], [-1, -1]] as const;
    a.sheet(rows.map(([z, wide, deep], i) => outline.map(([x, y], k): Vec => [x * w * wide + (i % 2 ? 0.004 : -0.003) * (k % 2 ? 1 : 0), y * d * deep, z + (i === rows.length - 1 && k % 2 ? 0.01 : 0)])), [0, 0, 0.08], () => ({ color: 0xbd9463 }), 20);
  });
}

export function sadKeanuSnack(): Carver {
  const a = new Carver(889, 0);
  const wrap = Array.from({ length: 6 }, (_, row) =>
    Array.from({ length: 7 }, (__, column): Vec => {
      const [u, v] = [column / 6 - 0.5, row / 5 - 0.5];
      const edge = Math.max(Math.abs(u), Math.abs(v)) * 2;
      return [u * 0.33 + (a.random() - 0.5) * 0.012 - 0.03, v * 0.25 + (a.random() - 0.5) * 0.012 - 0.02, edge > 0.95 ? 0.006 + a.random() * 0.024 : 0.005 + a.random() * 0.003];
    }),
  );
  a.sheet(wrap, [0, 0, -1], () => ({ color: 0xece3cf }), 25);
  sandwich(a);
  paperCup(a, 0.155, -0.02);
  lunchBag(a);
  for (let i = 0; i < 4; i += 1) {
    const angle = a.random() * TAU;
    a.box([0.007, 0.006, 0.005], [0.05 + Math.cos(angle) * 0.04, 0.02 + Math.sin(angle) * 0.03, 0.011], 0xd9ab68);
  }
  return a;
}

export function changeMyMindDesk(): Carver {
  const a = new Carver(890, 0);
  const [top, leg, pole] = [0.74, 0x8b939d, 0x6d757f] as const;
  a.box([1.4, 0.7, 0.035], [0, 0, top], 0xe9e7e0, 0.012);
  a.mirrored(() => {
    a.tube([[0.6, -0.28, 0.01], [0.55, -0.27, 0.4], [0.5, -0.26, top - 0.04]], 0.015, leg, 5);
    a.tube([[0.6, 0.28, 0.01], [0.55, 0.27, 0.4], [0.5, 0.26, top - 0.04]], 0.015, leg, 5);
    a.tube([[0.578, -0.275, 0.18], [0.578, 0.275, 0.18]], 0.01, pole, 4);
    a.tube([[0.555, 0, 0.36], [0.2, 0, top - 0.045]], 0.009, pole, 4);
    a.tube([[0.555, -0.27, 0.36], [0.555, 0.27, 0.36]], 0.01, pole, 4);
    for (const y of SIDES) a.cylinder(0.021, 0.022, [0.602, y * 0.28, 0], 0x23272e, 0, 6);
    a.box([0.05, 0.07, 0.02], [0.52, -0.352, top + 0.012], 0x23272e, 0.004);
  });
  a.at([0, -0.375, 0], [0.05, 0, 0], () => {
    a.box([1.3, 0.016, 0.6], [0, 0, 0.44], WHITE, 0.004);
    inscribe(a, "TABS BEAT SPACES", 0.078, [0, -0.012, 0.66], { color: 0x15171c }, 0.0145);
    inscribe(a, "CHANGE", 0.142, [-0.2, -0.012, 0.497], { color: 0x15171c }, 0.027);
    inscribe(a, "MY", 0.142, [0.385, -0.012, 0.497], { color: 0x15171c }, 0.027);
    inscribe(a, "MIND", 0.165, [0, -0.012, 0.29], { color: 0x15171c }, 0.032);
  });
  const deck = top + 0.0175;
  a.lathe([[0.034, 0], [0.04, 0.006], [0.041, 0.095], [0.036, 0.095], [0.035, 0.078]], [0.36, -0.1, deck], 0xf3f1ea, 12, { isOpen: true, smooth: 100 });
  a.lathe([[0.0352, 0.081], [0.0001, 0.0815]], [0.36, -0.1, deck], 0x3b2215, 12, { isOpen: true, smooth: 90 });
  a.tube([[0.398, -0.1, deck + 0.078], [0.428, -0.1, deck + 0.07], [0.43, -0.1, deck + 0.035], [0.4, -0.1, deck + 0.022]], 0.007, 0xf3f1ea, 6);
  for (const [i, turn] of [0.1, -0.06, 0.22].entries()) a.box([0.21, 0.297, 0.006], [-0.3, 0.03, deck + 0.003 + i * 0.006], i === 2 ? WHITE : 0xdedbd2, 0, { turn: [0, 0, turn] });
  a.at([-0.3, 0.03, deck + 0.0185], [-UP, 0, 0.22], () => {
    for (let i = 0; i < 6; i += 1) a.quad(i === 5 ? 0.08 : 0.15 - (i % 2) * 0.02, 0.007, [i === 5 ? -0.035 : 0, 0, 0.1 - i * 0.032], 0x7e8592);
  });
  a.at([-0.13, -0.02, deck + 0.006], [0, 0, 0.7], () => {
    a.tube([[-0.07, 0, 0], [0.055, 0, 0]], 0.0055, 0x2456a6, 6);
    a.tube([[0.055, 0, 0], [0.074, 0, 0]], 0.0035, BRASS, 5);
  });
  a.at([0.1, 0.12, deck], [0, 0, -0.3], () => {
    a.box([0.2, 0.14, 0.022], [0, 0, 0.011], 0x8c2f2a, 0.004);
    a.box([0.185, 0.146, 0.014], [0.006, 0, 0.011], 0xf0e8d6);
  });
  return a;
}
