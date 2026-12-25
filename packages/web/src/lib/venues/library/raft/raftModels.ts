import { Carver } from "../../../world/carver.ts";
import { blend, type Vec } from "../../../world/sculptor.ts";
import { embers, flames } from "../fire.ts";
import { RAFT, WIGWAM } from "./plan.ts";

const WOOD = { log: 0x7a5a3c, pale: 0xa88458, bark: 0x4f3a28, plank: 0x94744f } as const;
const SACKING = 0xb99c6c;
const ROPE = 0xb7a070;
const IRON = 0x36383c;
const CLOTH = 0xb8a27c;
const PLAID = [0x7e3b34, 0x3e5a66, 0xc2a15c] as const;
const TAU = Math.PI * 2;

function logs(): Carver {
  const a = new Carver(1601, 0.2);
  const count = 11;
  const pitch = (RAFT.half * 2) / count;
  const sides = 11;
  for (let i = 0; i < count; i += 1) {
    const x = -RAFT.half + (i + 0.5) * pitch;
    const [fore, aft] = [RAFT.long + 0.1 + a.random() * 0.3, RAFT.long + 0.1 + a.random() * 0.3];
    const thick = pitch * (0.485 + a.random() * 0.025);
    const color = blend(WOOD.log, WOOD.pale, a.random() * 0.5);
    const lean = (a.random() - 0.5) * 0.03;
    const rows = [[aft, 0.97], [aft - 0.03, 1], [aft * 0.4, 1.02], [-fore * 0.3, 0.99], [-fore + 0.03, 1.01], [-fore, 0.96]] as const;
    a.sheet(rows.map(([y, swell]): Vec[] => Array.from({ length: sides + 1 }, (_, k): Vec => {
      const angle = (k / sides) * TAU;
      return [x + lean * Math.sin(y) + Math.cos(angle) * thick * swell, y, -thick + Math.sin(angle) * thick * swell];
    })), [x, 0, -thick], (_, column) => ({ color: blend(color, WOOD.bark, ((column * 5 + i * 3) % 7) * 0.035) }), 50);
    for (const [y, turn] of [[-fore, Math.PI / 2], [aft, -Math.PI / 2]] as const) {
      for (const [ring, share] of [0.97, 0.78, 0.6, 0.4, 0.2].entries()) a.cylinder(thick * share, 0.004, [x, y - Math.sign(turn) * ring * 0.002, -thick], ring % 2 ? blend(WOOD.pale, WOOD.log, 0.45) : blend(WOOD.pale, 0xf0d9a8, 0.3), 0, 14, { turn: [turn, 0, 0] });
    }
    for (let knot = 0; knot < 1; knot += 1) a.ball(0.03 + a.random() * 0.012, [x + (a.random() - 0.5) * 0.08, (a.random() - 0.5) * RAFT.long * 1.6, -0.012], WOOD.bark, 1, { stretch: [1, 1.5, 0.5], smooth: 80 });
  }
  for (const y of [-2.5, 0.2, 2.5]) {
    a.tube([[-RAFT.half - 0.12, y, 0.035], [0, y + 0.015, 0.045], [RAFT.half + 0.12, y - 0.01, 0.035]], 0.052, WOOD.bark, 10);
    for (let i = 0; i < count; i += 1) {
      const x = -RAFT.half + (i + 0.5) * pitch;
      for (const [turn, aside] of [[0.5, -0.012], [-0.5, 0.012]] as const) a.tube([[x - 0.06, y - 0.09 + aside, -0.03], [x - 0.02 + turn * 0.03, y - 0.055, 0.075], [x + turn * 0.06, y, 0.106], [x + 0.02 + turn * 0.09, y + 0.055, 0.075], [x + 0.06, y + 0.09 + aside, -0.03]], 0.0095, i % 2 ? ROPE : blend(ROPE, WOOD.bark, 0.2), 5);
    }
  }
  for (let i = 0; i < 8; i += 1) {
    const [x, long] = [-RAFT.half + 0.35 + i * 0.33, 2.2 + a.random() * 0.2];
    a.box([0.3, long, 0.045], [x, -1.45, 0.05], blend(WOOD.plank, WOOD.pale, a.random()), 0.008);
    for (const y of [-0.9, 0.9]) for (const side of [-1, 1]) a.cylinder(0.008, 0.004, [x + side * 0.09, -1.45 + y, 0.072], IRON, 0, 6);
  }
  return a;
}

function wigwam(): Carver {
  const a = new Carver(1602, 0.3);
  const { half, deep, tall } = WIGWAM;
  for (const side of [-1, 1]) {
    for (const y of [-deep, deep]) a.tube([[side * half, y, 0], [-side * 0.12, y, tall + 0.18]], 0.035, WOOD.bark, 6);
    const rows = Array.from({ length: 6 }, (_, i): Vec[] => {
      const up = i / 5;
      return Array.from({ length: 6 }, (__, j): Vec => [side * (half * (1 - up) + 0.03 - 0.09 * Math.sin(up * Math.PI) * Math.sin((j / 5) * Math.PI)), -deep - 0.1 + (j / 5) * (deep * 2 + 0.2), 0.05 + up * tall]);
    });
    const patches = new Map([[6, 0x7a8a66], [13, 0xa2644a], [17, 0x8d9aa0]]);
    a.sheet(rows, [0, 0, 0.3], (row, column) => ({ color: patches.get(row * 5 + column) ?? blend(CLOTH, WOOD.bark, ((row * 3 + column * 2) % 5) * 0.03) }), 60);
    for (const cell of patches.keys()) {
      const [row, column] = [Math.floor(cell / 5), cell % 5];
      const corners = [rows[row]![column]!, rows[row]![column + 1]!, rows[row + 1]![column + 1]!, rows[row + 1]![column]!];
      corners.forEach((from, k) => {
        const to = corners[(k + 1) % 4]!;
        for (const share of [0.1, 0.32, 0.54, 0.76]) a.tube([share, share + 0.12].map((at): Vec => [from[0] + (to[0] - from[0]) * at + side * 0.008, from[1] + (to[1] - from[1]) * at, from[2] + (to[2] - from[2]) * at + 0.006]), 0.004, 0xf0e4c4, 3);
      });
    }
    a.sheet(rows, [side * 40, 0, 0.3], () => ({ color: 0x6d5f49 }), 60);
  }
  a.tube([[0, -deep - 0.15, tall + 0.04], [0, deep + 0.15, tall + 0.04]], 0.035, WOOD.bark, 6);
  a.box([half * 1.5, deep * 1.8, 0.09], [0, 0, 0.09], 0xc9b274, 0.03);
  a.box([half * 1.2, 0.5, 0.05], [0.05, 0.3, 0.16], PLAID[0], 0.02);
  a.tube([[half + 0.15, -deep - 0.25, 0], [half + 0.13, -deep - 0.25, 1.75], [half - 0.12, -deep - 0.25, 1.95]], 0.028, WOOD.bark, 6);
  return a;
}

function hearth(): Carver {
  const a = new Carver(1603, 0.15);
  a.box([0.78, 0.78, 0.05], [0, 0, 0.045], WOOD.plank, 0.012);
  a.lathe([[0.36, 0.06], [0.37, 0.12], [0.31, 0.15], [0, 0.13]], [0, 0, 0], 0x7d5f4a, 22, { smooth: 60 });
  for (let i = 0; i < 12; i += 1) a.ball(0.082 + a.random() * 0.02, [Math.cos((i / 12) * TAU) * 0.31, Math.sin((i / 12) * TAU) * 0.31, 0.17], blend(0x6d6a66, 0x9a9184, a.random()), 2, { rough: 0.16, smooth: 60, stretch: [1, 1.15, 0.8] });
  for (let i = 0; i < 5; i += 1) {
    const angle = i * 1.26 + 0.3;
    a.tube([[Math.cos(angle) * 0.24, Math.sin(angle) * 0.24, 0.17], [Math.cos(angle) * 0.1, Math.sin(angle) * 0.1, 0.25], [-Math.cos(angle) * 0.02, -Math.sin(angle) * 0.02, 0.33]], 0.031, i % 2 ? WOOD.bark : 0x2a211c, 8);
  }
  embers(a, Array.from({ length: 11 }, (_, i): Vec => [Math.cos(i * 2.4) * 0.04 * Math.sqrt(i), Math.sin(i * 2.4) * 0.04 * Math.sqrt(i), 0.18]), 0.035);
  a.at([0, 0, 0.19], [0, 0, 0], () => flames(a, [[0, 0, 0.36, 0.075], [0.08, 0.05, 0.25, 0.055], [-0.08, 0.03, 0.28, 0.055], [0.01, -0.09, 0.22, 0.05], [-0.04, 0.1, 0.19, 0.045]]));
  for (const side of [-1, 1]) {
    a.tube([[side * 0.45, 0, 0], [side * 0.43, 0.01, 0.5], [side * 0.42, 0, 0.95]], 0.021, WOOD.bark, 9);
    for (const fork of [-1, 1]) a.tube([[side * 0.42, 0, 0.92], [side * 0.42, fork * 0.035, 0.99], [side * 0.42, fork * 0.045, 1.05]], 0.014, WOOD.bark, 7);
  }
  a.tube([[-0.52, 0, 0.985], [0, 0.008, 0.975], [0.52, 0, 0.985]], 0.017, WOOD.log, 9);
  a.lathe([[0.03, 0], [0.09, 0.012], [0.125, 0.05], [0.135, 0.11], [0.122, 0.17], [0.13, 0.182], [0.134, 0.19], [0.124, 0.19], [0.112, 0.165], [0.1, 0.15]], [0, 0, 0.58], IRON, 28, { isOpen: true, smooth: 50 });
  a.cylinder(0.108, 0.004, [0, 0, 0.735], 0x8a4a26, 0, 24);
  for (const [x, y, color] of [[0.04, 0.03, 0xd9a24a], [-0.05, 0.01, 0xb8552f], [0.01, -0.055, 0xd9a24a], [-0.02, 0.06, 0x6f8a45]] as const) a.ball(0.016, [x, y, 0.739], color, 1, { smooth: 80, stretch: [1.3, 1, 0.5] });
  a.tube([[-0.128, 0, 0.755], [-0.11, 0, 0.87], [0, 0, 0.94], [0.11, 0, 0.87], [0.128, 0, 0.755]], 0.006, IRON, 6);
  a.tube([[0, 0, 0.935], [0.012, 0, 0.955], [0, 0, 0.995], [-0.012, 0, 0.975]], 0.005, IRON, 6);
  for (let i = 0; i < 3; i += 1) a.tube([[Math.cos(i * 2.1) * 0.08, Math.sin(i * 2.1) * 0.08, 0.6], [Math.cos(i * 2.1) * 0.095, Math.sin(i * 2.1) * 0.095, 0.555]], 0.011, IRON, 6);
  return a;
}

function oar(): Carver {
  const a = new Carver(1604, 0);
  a.tube([[0, 1.15, 0.42], [0, 0, 0], [0, -2.9, -0.98]], 0.045, WOOD.pale, 8);
  a.at([0, -2.7, -0.92], [0.33, 0, 0], () => a.box([0.34, 1.1, 0.04], [0, 0, 0], WOOD.pale, 0.015));
  a.ring(0.06, 0.02, [0, 0, 0], ROPE, 10, 5, [Math.PI / 2, 0, 0]);
  return a;
}

function post(): Carver {
  const a = new Carver(1605, 0.1);
  a.cylinder(0.06, 0.74, [0, 0, 0], WOOD.bark, 0.01, 8);
  for (const side of [-1, 1]) a.tube([[0, 0, 0.68], [side * 0.1, 0, 0.84]], 0.03, WOOD.bark, 6);
  return a;
}

function rod(): Carver {
  const a = new Carver(1606, 0);
  a.tube([[0, -0.9, -0.42], [0, 0.4, 0.2], [0, 1.6, 0.72], [0, 2.5, 0.98]], 0.02, WOOD.pale, 6);
  a.tube([[0, 2.5, 0.98], [0.5, 2.6, 0.2], [1, 2.65, -0.79]], 0.005, 0xe8e2d0, 3);
  return a;
}

function floats(): Carver {
  const a = new Carver(1607, 0);
  a.lathe([[0, -0.08], [0.05, 0], [0, 0.09]], [0, 0, 0], 0xd8452f, 10, { smooth: 60 });
  a.tube([[0, 0, 0.06], [0, 0, 0.17]], 0.007, 0xfff2d8, 4, { glow: true });
  return a;
}

function blanket(): Carver {
  const a = new Carver(1608, 0.1);
  const [wide, deep] = [1.95, 0.8] as const;
  const [columns, rows] = [26, 10] as const;
  const lie = Array.from({ length: rows + 1 }, (_, row): Vec[] => Array.from({ length: columns + 1 }, (__, i): Vec => {
    const [u, v] = [i / columns, row / rows];
    const fold = 0.012 * Math.sin(u * 17 + v * 3) * Math.sin(v * Math.PI) + 0.008 * Math.sin(u * 7 - v * 9);
    const isRim = row === 0 || row === rows || i === 0 || i === columns;
    return [(u - 0.5) * wide + 0.02 * Math.sin(v * 7), (v - 0.5) * deep + 0.015 * Math.sin(u * 9), isRim ? 0.085 : 0.118 + fold];
  }));
  a.sheet(lie, [0, 0, -40], (row, i) => ({ color: i % 6 === 2 ? PLAID[2] : i % 6 === 5 ? PLAID[0] : row === 2 || row === 7 ? blend(PLAID[1], PLAID[2], 0.45) : PLAID[1] }), 60);
  for (let i = 0; i < 26; i += 1) for (const side of [-1, 1]) a.tube([[side * wide * 0.5, (i / 25 - 0.5) * deep * 0.96, 0.088], [side * (wide * 0.5 + 0.055), (i / 25 - 0.5) * deep * 0.98 + (a.random() - 0.5) * 0.02, 0.075]], 0.004, PLAID[2], 3);
  a.ball(0.2, [0.76, 0, 0.18], 0xd9c9a0, 3, { stretch: [0.72, 1.55, 0.42], smooth: 80 });
  for (const side of [-1, 1]) a.tube([[0.76, side * 0.3, 0.18], [0.77, side * 0.335, 0.19], [0.75, side * 0.36, 0.17]], 0.013, ROPE, 6);
  return a;
}

function edge(): Carver {
  const a = new Carver(1609, 0.1);
  const rows = Array.from({ length: 11 }, (_, i): Vec[] => {
    const along = (i / 10) * 2 - 1;
    const full = Math.max(0.12, (1 - along ** 6) ** 0.5);
    return Array.from({ length: 19 }, (__, k): Vec => {
      const angle = (k / 18) * TAU;
      const crease = 1 + 0.035 * Math.sin(angle * 5 + i * 1.9) + 0.025 * Math.sin(angle * 3 - i * 2.7);
      const [y, up] = [Math.cos(angle), Math.sin(angle)].map((side) => Math.sign(side) * Math.abs(side) ** 0.72 * crease * full);
      return [along * 0.36, y! * 0.21, 0.1 + up! * (up! > 0 ? 0.075 - 0.02 * (1 - along ** 2) : 0.055)];
    });
  });
  a.sheet(rows, [0, 0, 0.1], (row, column) => ({ color: blend(SACKING, WOOD.bark, ((row * 3 + column * 5) % 6) * 0.018) }), 80);
  for (const s of [-1, 1]) {
    a.ring(0.032, 0.007, [s * 0.358, 0, 0.1], ROPE, 14, 6, [0, Math.PI / 2, 0]);
    for (const [y, up] of [[0.05, 0.03], [0, 0.055], [-0.05, 0.02]] as const) a.tube([[s * 0.356, 0, 0.1], [s * 0.385, y * 0.5, 0.1 + up * 0.5], [s * 0.42, y, 0.1 + up]], 0.013, SACKING, 6);
  }
  for (let i = 0; i < 9; i += 1) a.tube([[-0.28 + i * 0.07, -0.196, 0.118], [-0.262 + i * 0.07, -0.206, 0.104], [-0.244 + i * 0.07, -0.196, 0.09]], 0.004, ROPE, 5);
  a.write("CORN", 0.1, [0, 0.02, 0.163], blend(PLAID[0], WOOD.bark, 0.4), [-Math.PI / 2, 0, 0], 0.012);
  return a;
}

function fish(): Carver {
  const a = new Carver(1610, 0);
  const silver = 0xffffff;
  a.ball(0.15, [0, 0, 0], silver, 3, { stretch: [0.42, 1.75, 0.82], smooth: 80, paint: true });
  a.mirrored(() => {
    a.ball(0.018, [0.05, -0.2, 0.03], 0x1c1a18, 1);
    a.quad(0.09, 0.05, [0.08, -0.06, -0.03], silver, { paint: true, turn: [0.4, 0.3, 0.5] });
  });
  for (const x of [-0.004, 0.004]) a.at([x, 0.24, 0], [0, 0, x > 0 ? Math.PI / 2 : -Math.PI / 2], () => a.quad(0.16, 0.2, [0, 0, 0], silver, { paint: true }));
  return a;
}

function boot(): Carver {
  const a = new Carver(1611, 0);
  a.lathe([[0.07, 0], [0.075, 0.1], [0.085, 0.26], [0.08, 0.27], [0.065, 0.2]], [0, 0.04, 0.03], 0x4b3627, 12, { smooth: 50, isOpen: true });
  a.ball(0.075, [0, -0.07, 0.06], 0x4b3627, 2, { stretch: [0.95, 1.5, 0.75], smooth: 80 });
  a.box([0.13, 0.28, 0.025], [0, -0.05, 0.012], 0x2a211b, 0.01);
  return a;
}

function bottle(): Carver {
  const a = new Carver(1612, 0);
  a.lathe([[0.05, 0], [0.056, 0.02], [0.056, 0.17], [0.022, 0.23], [0.022, 0.29]], [0, 0, 0], 0x5f9a7a, 12, { smooth: 50 });
  a.cylinder(0.02, 0.04, [0, 0, 0.285], 0xb98c5a, 0.004, 8);
  a.box([0.07, 0.002, 0.12], [0, -0.057, 0.09], 0xf4e9cf);
  return a;
}

export const RAFT_MODELS = { raft_logs: logs, raft_wigwam: wigwam, raft_hearth: hearth, raft_oar: oar, raft_post: post, raft_rod: rod, raft_float: floats, raft_blanket: blanket, raft_edge: edge, raft_fish: fish, raft_boot: boot, raft_bottle: bottle };
