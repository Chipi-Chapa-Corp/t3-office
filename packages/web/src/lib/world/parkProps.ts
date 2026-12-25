import { Carver } from "./carver.ts";
import { PAINT } from "./paints.ts";
import { blend, type Vec } from "./sculptor.ts";
import { litterBin as slattedBin, parasol as canvasParasol } from "./pieces/pavement.ts";
import { cushion } from "./pieces/seats.ts";

const { cream, navy, ink, oak, walnut, red, warm, lemon, leaf, lime, amber, orange, white, stone, brick } = PAINT;
const TAU = Math.PI * 2;
const SIDES = [-1, 1] as const;
const RIBS = 8;
const BEE_BLACK = 0x2a1d14;
const HONEY = 0x6b3f12;

function parasol(): Carver {
  const a = new Carver(71, 0.9);
  a.closeUp(() => canvasParasol(a), () => {
    a.cylinder(0.26, 0.07, [0, 0, 0], ink, 0.02, 12);
    a.cylinder(0.028, 2.62, [0, 0, 0], oak, 0, 8);
    a.ball(0.05, [0, 0, 2.68], navy, 1);
    const rib = (i: number, r: number, z: number): Vec => [Math.cos((i / RIBS) * TAU) * r, Math.sin((i / RIBS) * TAU) * r, z];
    const slope = [[0.03, 2.62], [0.72, 2.47], [1.42, 2.2], [1.44, 2.05]] as const;
    for (let i = 0; i < RIBS; i += 1) {
      for (let k = 1; k < slope.length; k += 1) {
        const [[r0, z0], [r1, z1]] = [slope[k - 1]!, slope[k]!];
        a.skin([rib(i, r0, z0), rib(i, r1, z1)], [rib(i + 1, r0, z0), rib(i + 1, r1, z1)], [0, 0, 1.2], white, { paint: true });
      }
      a.tube([rib(i, 0.03, 2.3), rib(i, 0.72, 2.45)], 0.012, oak, 4);
      a.ball(0.05, rib(i, 1.4, 2), warm, 1, { glow: true });
    }
  });
  return a;
}

function picnicBlanket(): Carver {
  const a = new Carver(72, 0.4);
  const [columns, rows, cell] = [7, 6, 0.3];
  a.box([columns * cell, rows * cell, 0.03], [0, 0, 0.025], cream);
  for (let i = 0; i < columns; i += 1) {
    for (let j = 0; j < rows; j += 1) a.quad(cell, cell, [(i - (columns - 1) / 2) * cell, (j - (rows - 1) / 2) * cell, 0.041], i % 2 && j % 2 ? red : i % 2 || j % 2 ? 0xeda8a0 : cream, { turn: [-Math.PI / 2, 0, 0] });
  }
  a.good("basket", () => {
    a.box([0.46, 0.3, 0.17], [0, 0.1, 0.125], 0xc68a4c, 0.03, { foot: walnut });
    a.box([0.24, 0.32, 0.025], [0.12, 0.1, 0.22], oak, 0.01);
    a.ring(0.13, 0.014, [0, 0.1, 0.2], walnut, 10, 4, [Math.PI / 2, 0, 0], Math.PI);
  });
  a.good("book", () => {
    a.box([0.27, 0.2, 0.035], [-0.5, -0.2, 0.06], navy, 0.006, { turn: [0, 0, 0.4] });
    a.box([0.25, 0.18, 0.02], [-0.5, -0.2, 0.085], white, 0, { turn: [0, 0, 0.4] });
  }, [0, 0, 0.4]);
  a.good("plate", () => a.cylinder(0.13, 0.015, [0.1, -0.35, 0.04], white, 0, 12));
  for (const [x, y, color] of [[0.05, -0.33, red], [0.15, -0.32, lemon], [0.1, -0.42, leaf]] as const) a.good("fruit", () => a.ball(0.045, [x, y, 0.095], color, 1));
  for (const [x, y] of [[0.42, -0.1], [0.55, 0.14]] as const) a.good("mug", () => a.cylinder(0.035, 0.09, [x, y, 0.04], amber, 0, 8));
  return a;
}

function hammock(): Carver {
  const a = new Carver(73, 0.6);
  a.box([2.7, 0.09, 0.08], [0, 0, 0.05], oak, 0.02);
  for (const s of SIDES) {
    a.box([0.09, 1.1, 0.08], [s * 1.1, 0, 0.05], oak, 0.02);
    a.box([0.09, 0.09, 1.35], [s * 1.52, 0, 0.66], oak, 0.02, { turn: [0, s * 0.33, 0] });
  }
  return a;
}

function hammockSling(): Carver {
  const a = new Carver(86, 0.6);
  for (const s of SIDES) {
    for (const y of [-0.34, -0.12, 0.12, 0.34]) a.tube([[s * 1.72, 0, 1.24], [s * 1.18, y, 0.94]], 0.01, cream, 4);
    a.tube([[s * 1.18, -0.42, 0.95], [s * 1.18, 0.42, 0.95]], 0.022, walnut, 5);
  }
  const sag = Array.from({ length: 13 }, (_, i) => -1.18 + (i / 12) * 2.36);
  const stripes = [brick, cream, navy, cream, brick, cream] as const;
  stripes.forEach((color, k) => {
    const edge = (y: number) => sag.map((x): Vec => [x, y, 0.94 - 0.46 * (1 - (x / 1.18) ** 2) + 0.35 * y * y]);
    a.skin(edge(-0.42 + k * 0.14), edge(-0.28 + k * 0.14), [0, 0, -3], color);
  });
  cushion(a, [0.34, 0.5, 0.11], [-0.86, 0, 0.79], amber, [0, 0.55, 0]);
  return a;
}

function litterBin(): Carver {
  const a = new Carver(74, 0.4);
  a.closeUp(() => slattedBin(a), () => {
    a.cylinder(0.19, 0.78, [0, 0, 0.04], ink, 0, 12);
    a.mirrored(() => {
      for (let i = -3; i <= 3; i += 1) {
        const turn = (i / 14) * TAU;
        a.box([0.03, 0.075, 0.68], [Math.cos(turn) * 0.215, Math.sin(turn) * 0.215, 0.42], oak, 0.006, { turn: [0, 0, turn] });
      }
      a.ring(0.215, 0.022, [0, 0, 0.82], navy, 16, 5);
      a.ring(0.215, 0.016, [0, 0, 0.09], navy, 16, 4);
    });
  });
  return a;
}

function vegetableBed(): Carver {
  const a = new Carver(75, 0.5);
  for (const s of SIDES) {
    a.box([2.3, 0.06, 0.38], [0, s * 0.45, 0.19], oak, 0.012, { foot: walnut });
    a.box([0.06, 0.84, 0.38], [s * 1.12, 0, 0.19], oak, 0.012, { foot: walnut });
    for (const y of [-0.41, 0.41]) a.box([0.08, 0.08, 0.46], [s * 1.08, y, 0.23], walnut, 0.01);
  }
  a.box([2.2, 0.86, 0.1], [0, 0, 0.29], 0x5b4031);
  for (let i = 0; i < 4; i += 1) {
    for (const y of [-0.22, 0.2]) {
      const x = -0.92 + i * 0.27;
      a.good("lettuce", () => {
        for (let k = 0; k < 6; k += 1) a.ball(0.075, [x + Math.cos(k * 1.05) * 0.06, y + Math.sin(k * 1.05) * 0.06, 0.38 + (k % 2) * 0.03], k % 2 ? lime : leaf, 1, { rough: 0.3 });
      });
    }
  }
  for (let i = 0; i < 3; i += 1) {
    const x = 0.32 + i * 0.3;
    for (const y of [-0.2, 0.2]) {
      a.tube([[x, y, 0.32], [x, y * 0.55, 1.12]], 0.012, walnut, 4);
      for (let k = 0; k < 4; k += 1) a.leaf(0.24, 0.13, [x, y * (1 - k * 0.11), 0.42 + k * 0.17], [0.3, 0, k * 2.2 + i], leaf, 0x3f7a3a, 0.2);
    }
  }
  a.box([0.14, 0.02, 0.1], [-0.3, -0.36, 0.47], stone);
  a.box([0.02, 0.02, 0.18], [-0.3, -0.35, 0.36], walnut);
  return a;
}

function deckChair(): Carver {
  const a = new Carver(76, 0.5);
  for (const s of SIDES) {
    a.tube([[s * 0.33, -0.5, 0.06], [s * 0.33, 0.62, 1.02]], 0.026, oak, 6);
    a.tube([[s * 0.3, 0.46, 0.04], [s * 0.3, -0.42, 0.44]], 0.024, oak, 6);
    a.tube([[s * 0.36, 0.42, 0.04], [s * 0.36, 0.3, 0.72]], 0.018, walnut, 5);
  }
  for (const [y, z] of [[-0.42, 0.44], [0.62, 1.02], [0.46, 0.05], [-0.5, 0.07]] as const) a.tube([[-0.35, y, z], [0.35, y, z]], 0.024, oak, 6);
  const sling = [[-0.42, 0.45], [-0.26, 0.33], [-0.05, 0.28], [0.18, 0.38], [0.4, 0.66], [0.62, 1.03]] as const;
  for (let k = 0; k < 6; k += 1) {
    const edge = (x: number) => sling.map(([y, z]): Vec => [x, y, z]);
    a.skin(edge(-0.28 + k * 0.0934), edge(-0.28 + (k + 1) * 0.0934), [0, 0.8, -1], white, { paint: k % 2 === 0 });
  }
  return a;
}

function bookBox(): Carver {
  const a = new Carver(77, 0.4);
  a.box([0.1, 0.1, 0.96], [0, 0, 0.48], walnut, 0.01);
  a.box([0.62, 0.4, 0.04], [0, 0, 0.96], oak, 0.01);
  a.box([0.6, 0.03, 0.56], [0, 0.17, 1.26], navy);
  for (const s of SIDES) {
    a.box([0.03, 0.36, 0.56], [s * 0.29, 0, 1.26], navy, 0.006);
    a.box([0.72, 0.29, 0.035], [0, s * 0.13, 1.63], brick, 0.006, { turn: [-s * 0.55, 0, 0] });
  }
  a.box([0.56, 0.32, 0.02], [0, 0, 1.25], oak);
  const spines = [red, cream, navy, amber, leaf, brick, white, orange, 0x5f7f86] as const;
  for (const [i, color] of spines.entries()) {
    const h = 0.17 + ((i * 7) % 5) * 0.012;
    a.good("book", () => a.box([0.046, 0.2, h], [-0.23 + i * 0.056, 0.02, 0.98 + h / 2], color, 0.004, { turn: [0, i === 8 ? 0.16 : 0, 0] }));
  }
  return a;
}

function birdBath(): Carver {
  const a = new Carver(78, 0.5);
  a.lathe([[0.3, 0], [0.3, 0.06], [0.2, 0.12], [0.1, 0.22], [0.085, 0.55], [0.13, 0.68], [0.42, 0.78], [0.47, 0.86], [0.43, 0.87], [0.36, 0.82], [0, 0.8]], [0, 0, 0], stone, 18, { smooth: 50 });
  return a;
}

function birdBathWater(): Carver {
  const a = new Carver(1032, 0);
  a.cylinder(0.4, 0.01, [0, 0, -0.005], 0x7cc6dd, 0, 18);
  return a;
}

function birdHouse(): Carver {
  const a = new Carver(79, 0.4);
  a.cylinder(0.045, 2.1, [0, 0, 0], walnut, 0, 7);
  a.box([0.26, 0.26, 0.34], [0, 0, 2.24], white, 0.012, { paint: true });
  for (const s of SIDES) a.box([0.2, 0.36, 0.025], [s * 0.085, 0, 2.47], walnut, 0.005, { turn: [0, s * 0.72, 0] });
  a.cylinder(0.045, 0.012, [0, -0.128, 2.28], ink, 0, 10, { turn: [Math.PI / 2, 0, 0] });
  a.tube([[0, -0.12, 2.17], [0, -0.22, 2.17]], 0.012, oak, 5);
  a.box([0.3, 0.16, 0.02], [0, -0.21, 2.1], walnut, 0.004);
  return a;
}

function birdHouseSeeds(): Carver {
  const a = new Carver(1033, 0.1);
  for (let i = 0; i < 16; i += 1) a.ball(0.011, [Math.cos(i * 2.4) * 0.018 * Math.sqrt(i), Math.sin(i * 2.4) * 0.012 * Math.sqrt(i), (i % 3) * 0.004], [warm, oak, ink][i % 3]!, 1, { stretch: [1, 0.7, 0.6] });
  return a;
}

function beeHive(): Carver {
  const a = new Carver(80, 0.5);
  for (const x of [-0.2, 0.2]) for (const y of [-0.18, 0.18]) a.box([0.05, 0.05, 0.24], [x, y, 0.12], walnut);
  a.box([0.6, 0.62, 0.06], [0, -0.05, 0.26], walnut, 0.01);
  for (const [k, h] of [0.3, 0.24, 0.24].entries()) {
    const z = 0.29 + [0, 0.3, 0.54][k]!;
    a.box([0.52, 0.5, h - 0.012], [0, 0, z + h / 2], white, 0.012, { paint: true });
    for (const s of SIDES) a.box([0.02, 0.14, 0.035], [s * 0.265, 0, z + h * 0.62], oak);
  }
  a.box([0.34, 0.03, 0.045], [0, -0.25, 0.33], ink);
  a.box([0.46, 0.44, 0.004], [0, 0, 1.066], HONEY);
  for (let i = 0; i < 6; i += 1) a.box([0.026, 0.44, 0.008], [(i - 2.5) * 0.076, 0, 1.068], i % 2 ? oak : amber);
  a.good("brick", () => a.box([0.2, 0.12, 0.09], [0.16, 0.42, 0.045], brick, 0.012, { turn: [0, 0, 0.3] }), [0, 0, 0.3]);
  return a;
}

function beeHiveLid(): Carver {
  const a = new Carver(1034, 0.5);
  a.box([0.6, 0.58, 0.07], [0, 0, 0], stone, 0.012);
  return a;
}

function bees(): Carver {
  const a = new Carver(1035, 0);
  for (let i = 0; i < 9; i += 1) {
    const angle = i * 2.4;
    const out = 0.05 + i * 0.016;
    a.at([Math.cos(angle) * out, Math.sin(angle) * out, ((i * 5) % 9) * 0.024 - 0.1], [0, 0, angle + Math.PI], () => {
      a.ball(0.0115, [0, 0.008, 0], amber, 1, { stretch: [1, 1.5, 1] });
      for (const y of [0.002, 0.014]) a.cylinder(0.0118, 0.004, [0, y + 0.002, 0], BEE_BLACK, 0, 7, { turn: [Math.PI / 2, 0, 0] });
      a.ball(0.0085, [0, -0.013, 0.001], BEE_BLACK, 1);
      for (const s of SIDES) a.leaf(0.024, 0.012, [s * 0.004, 0, 0.011], [0.35, s * 0.3, s * -1.1], white, white, 0);
    });
  }
  return a;
}

function compostBin(): Carver {
  const a = new Carver(81, 0.5);
  a.mirrored(() => {
    for (const y of [-0.45, 0.45]) a.box([0.08, 0.08, 0.86], [0.5, y, 0.43], walnut, 0.01);
    for (let i = 0; i < 5; i += 1) a.box([0.03, 0.92, 0.12], [0.52, 0, 0.12 + i * 0.16], oak, 0.008);
  });
  for (let i = 0; i < 5; i += 1) {
    const z = 0.12 + i * 0.16;
    a.box([1.06, 0.03, 0.12], [0, 0.47, z], oak, 0.008);
    if (i < 4) a.box([1.06, 0.03, 0.12], [0, -0.47, z], oak, 0.008);
  }
  return a;
}

function compostHeap(): Carver {
  const a = new Carver(1036, 0.5);
  a.ball(0.45, [0, 0, 0], 0x5b4031, 2, { stretch: [1, 0.96, 0.76], rough: 0.12 });
  for (let i = 0; i < 9; i += 1) a.leaf(0.2, 0.1, [Math.cos(i * 2.4) * 0.25, Math.sin(i * 2.4) * 0.22, 0.3], [0.2, 0, i * 1.7], [leaf, amber, brick][i % 3]!, 0x6b7f3a, 0);
  return a;
}

function toolRack(): Carver {
  const a = new Carver(82, 0.5);
  for (const s of SIDES) a.box([0.08, 0.08, 1.5], [s * 0.7, 0, 0.75], walnut, 0.01);
  for (const z of [0.5, 1.32]) a.box([1.56, 0.05, 0.1], [0, 0, z], oak, 0.01);
  const handle = (x: number, top: number) => a.tube([[x, -0.24, 0.12], [x, -0.05, top]], 0.018, oak, 6);
  a.good("spade", () => {
    handle(-0.48, 1.5);
    a.box([0.2, 0.025, 0.3], [-0.48, -0.25, 0.17], 0x8d9299, 0.01, { turn: [-0.13, 0, 0] });
  });
  a.good("rake", () => {
    handle(-0.1, 1.62);
    a.box([0.38, 0.03, 0.03], [-0.1, -0.25, 0.1], navy);
    for (let i = 0; i < 7; i += 1) a.box([0.014, 0.02, 0.09], [-0.26 + i * 0.053, -0.26, 0.05], navy);
  });
  a.good("fork", () => {
    handle(0.24, 1.42);
    for (let i = 0; i < 4; i += 1) a.box([0.016, 0.02, 0.26], [0.15 + i * 0.06, -0.25, 0.14], 0x8d9299);
  });
  a.good("hose", () => {
    a.ring(0.17, 0.022, [0.55, -0.05, 1.18], 0x4d8a5f, 14, 5, [Math.PI / 2, 0, 0]);
    a.ring(0.14, 0.022, [0.55, -0.08, 1.16], 0x4d8a5f, 14, 5, [Math.PI / 2, 0, 0]);
  });
  return a;
}

function wheelbarrow(): Carver {
  const a = new Carver(83, 0.5);
  a.box([0.62, 0.86, 0.3], [0, -0.05, 0.5], 0x4d8a5f, 0.04, { taper: 1.22 });
  a.box([0.6, 0.86, 0.02], [0, -0.05, 0.66], 0x5b4031);
  for (const s of SIDES) {
    a.tube([[s * 0.1, -0.78, 0.2], [s * 0.22, -0.3, 0.33], [s * 0.3, 0.95, 0.58]], 0.022, oak, 6);
    a.tube([[s * 0.26, 0.3, 0.42], [s * 0.28, 0.36, 0]], 0.02, ink, 5);
  }
  a.ring(0.17, 0.04, [0, -0.78, 0.2], ink, 14, 6, [0, Math.PI / 2, 0]);
  a.cylinder(0.05, 0.22, [-0.11, -0.78, 0.2], oak, 0, 8, { turn: [0, Math.PI / 2, 0] });
  for (let i = 0; i < 5; i += 1) a.ball(0.09, [Math.cos(i * 2.1) * 0.17, -0.05 + Math.sin(i * 2.1) * 0.24, 0.7], i % 2 ? leaf : lime, 1, { rough: 0.3 });
  return a;
}

function sittingSteps(): Carver {
  const a = new Carver(84, 0.8);
  const [from, to, parts] = [0.55, Math.PI - 0.55, 9];
  a.mirrored(() => {
    for (let tier = 0; tier < 3; tier += 1) {
      const [r, h] = [1.9 + tier * 0.68, 0.38 * (tier + 1)];
      for (let i = 0; i < parts; i += 1) {
        const turn = from + ((i + 0.5) / parts) * (to - from);
        const chord = 2 * (r + 0.34) * Math.sin((to - from) / parts / 2) + 0.012;
        const [x, y] = [Math.cos(turn) * r, Math.sin(turn) * r];
        a.box([0.68, chord, h - 0.05], [x, y, (h - 0.05) / 2], stone, 0.015, { turn: [0, 0, turn] });
        a.box([0.62, chord - 0.05, 0.05], [x, y, h - 0.025], oak, 0.012, { turn: [0, 0, turn] });
      }
    }
  });
  return a;
}

function bouleRack(): Carver {
  const a = new Carver(85, 0.3);
  for (const x of [-0.42, 0.42]) for (const y of [-0.15, 0.15]) a.box([0.05, 0.05, 0.42], [x, y, 0.21], walnut);
  a.box([0.94, 0.38, 0.03], [0, 0, 0.42], oak, 0.008);
  for (const s of SIDES) {
    a.box([0.94, 0.025, 0.09], [0, s * 0.18, 0.46], navy, 0.006);
    a.box([0.025, 0.36, 0.09], [s * 0.46, 0, 0.46], navy, 0.006);
  }
  a.box([0.02, 0.34, 0.05], [0.14, 0, 0.455], navy);
  return a;
}

function duckFeed(): Carver {
  const a = new Carver(87, 0.4);
  a.box([0.09, 0.09, 1], [0, 0, 0.5], walnut, 0.01);
  a.box([0.46, 0.36, 0.03], [0, 0, 1.01], oak, 0.008);
  for (const x of [-0.2, 0.2]) for (const y of [-0.15, 0.15]) a.box([0.03, 0.03, 0.34], [x, y, 1.18], walnut);
  for (const s of SIDES) a.box([0.56, 0.27, 0.03], [0, s * 0.12, 1.41], leaf, 0.006, { turn: [-s * 0.5, 0, 0] });
  a.box([0.3, 0.02, 0.2], [0, -0.06, 0.8], cream, 0.008);
  a.ball(0.045, [0.01, -0.075, 0.78], lemon, 1, { stretch: [1.5, 0.3, 0.85] });
  a.ball(0.026, [-0.05, -0.075, 0.825], lemon, 1, { stretch: [1, 0.4, 1] });
  a.ball(0.012, [-0.083, -0.075, 0.822], orange, 1, { stretch: [1.4, 0.5, 0.6] });
  return a;
}

function duck(seed: number, body: number, head: number, breast: number): () => Carver {
  return () => {
    const a = new Carver(seed, 0.2);
    a.ball(0.13, [0, 0.03, 0.05], body, 2, { stretch: [0.85, 1.55, 0.72] });
    a.ball(0.09, [0, -0.13, 0.07], breast, 2, { stretch: [0.95, 0.9, 0.9] });
    a.ball(0.045, [0, 0.23, 0.1], body, 1, { stretch: [0.9, 1.5, 0.6], turn: [0.5, 0, 0] });
    for (const s of SIDES) a.ball(0.085, [s * 0.085, 0.05, 0.08], blend(body, ink, 0.25), 1, { stretch: [0.4, 1.5, 0.65] });
    a.cylinder(0.034, 0.12, [0, -0.17, 0.1], head, 0, 7);
    a.ball(0.058, [0, -0.19, 0.245], head, 2, { stretch: [0.9, 1.1, 0.95] });
    a.ball(0.03, [0, -0.262, 0.232], amber, 1, { stretch: [0.85, 1.4, 0.42] });
    for (const s of SIDES) a.ball(0.008, [s * 0.043, -0.222, 0.262], ink, 1);
    return a;
  };
}

function lantern(): Carver {
  const a = new Carver(90, 0.2);
  a.good("lantern", () => {
    a.tube([[-0.16, 0, 0], [-0.16, 0, 0.95], [-0.13, 0, 1.06], [-0.05, 0, 1.1], [0.01, 0, 1.05], [0, 0, 1]], 0.013, navy, 6);
    a.box([0.17, 0.17, 0.02], [0, 0, 0.7], navy, 0.006);
    a.box([0.11, 0.11, 0.16], [0, 0, 0.79], warm, 0, { glow: true });
    for (const x of SIDES) for (const y of SIDES) a.tube([[x * 0.075, y * 0.075, 0.7], [x * 0.075, y * 0.075, 0.88]], 0.007, navy, 4);
    a.lathe([[0.125, 0], [0.11, 0.02], [0.04, 0.08], [0, 0.085]], [0, 0, 0.87], navy, 8);
    a.ring(0.03, 0.007, [0, 0, 0.98], navy, 10, 4, [Math.PI / 2, 0, 0]);
  });
  return a;
}

function lightPole(): Carver {
  const a = new Carver(91, 0.2);
  a.cylinder(0.11, 0.05, [0, 0, 0], navy, 0.01, 10);
  a.cylinder(0.035, 2.86, [0, 0, 0.03], navy, 0, 8);
  a.ball(0.055, [0, 0, 2.92], amber, 1);
  return a;
}

function firefly(): Carver {
  const a = new Carver(92, 0);
  a.ball(0.045, [0, 0, 0], 0xe4ff8a, 1, { glow: true });
  return a;
}

export const PARK_PROPS = {
  parasol,
  picnic_blanket: picnicBlanket,
  hammock,
  hammock_sling: hammockSling,
  litter_bin: litterBin,
  vegetable_bed: vegetableBed,
  deck_chair: deckChair,
  book_box: bookBox,
  bird_bath: birdBath,
  "bird_bath#water": birdBathWater,
  bird_house: birdHouse,
  "bird_house#seeds": birdHouseSeeds,
  bee_hive: beeHive,
  "bee_hive#lid": beeHiveLid,
  "bee_hive#bees": bees,
  compost_bin: compostBin,
  "compost_bin#heap": compostHeap,
  tool_rack: toolRack,
  wheelbarrow,
  sitting_steps: sittingSteps,
  boule_rack: bouleRack,
  duck_feed: duckFeed,
  lantern,
  light_pole: lightPole,
  firefly,
  duck_drake: duck(88, 0xb9b4a9, 0x2c6b4a, 0x6e4632),
  duck_hen: duck(89, 0xa9845a, 0x9a754c, 0xb08c62),
} satisfies Record<string, () => Carver>;
