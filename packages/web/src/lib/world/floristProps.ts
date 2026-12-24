import { Carver } from "./carver.ts";
import { bucket } from "./florist/bucket.ts";
import { BUCKET_PROPS } from "./florist/buckets.ts";
import { type Bloom, BLUSH, bunch, button, BUTTER, cloud, CORAL, daisy, eucalyptus, IVORY, LILAC, ranunculus, rose, spire, tulip, WINE } from "./florist/flowers.ts";
import { frond, monstera, orchid, pot, rosette, trailing } from "./florist/houseplants.ts";
import { botanicalPrint } from "./florist/print.ts";
import { paper } from "./paper.ts";
import { counter, COUNTER_TOP as TOP } from "./pieces/counters.ts";
import { blend, type Vec } from "./sculptor.ts";
import { along, BRASS, CREAM, IRON, OAK, plank, priceTag, SIDES, STEEL, TAU, UP, WALNUT, WHITE } from "./shopJoinery.ts";

const KRAFT = 0xc39a68;
const TISSUE = 0xf3ead9;
const WATER = 0x5f8288;
const BOARDS = [0xb98f62, 0xc49b6e, 0xae8557, 0xbd9465] as const;
const FRESH_LEAF = 0x86ab55;

const PINK: readonly Bloom[] = [ranunculus(CORAL), rose(BLUSH, true), ranunculus(IVORY), cloud(IVORY), ranunculus(BLUSH), rose(CORAL, true), daisy(WHITE), ranunculus(BUTTER), cloud(IVORY), rose(BLUSH, true), button(BUTTER), ranunculus(CORAL), daisy(WHITE), rose(IVORY, true), button(BUTTER)];

function wrap(a: Carver, tone: number, turn: number, height: number, flare: number, lap: number): void {
  const columns = 26;
  const levels = [[-0.11, 0.062], [-0.06, 0.046], [-0.005, 0.03], [0.02, 0.033], [0.1, 0.066], [0.2, 0.102], [1, 0.128]] as const;
  const rows = levels.map(([z, radius], row) =>
    Array.from({ length: columns + 1 }, (_, i): Vec => {
      const angle = turn + (i / columns) * (TAU + lap);
      const isRim = row === levels.length - 1;
      const corner = Math.abs(Math.sin(angle * 1.5 + 0.7)) ** 2.2;
      const pleat = row === 2 || row === 3 ? 0.0035 * (i % 2) : 0.002 * Math.sin(i * 1.9) * (row / 6);
      const reach = (isRim ? radius + flare * (0.6 + corner) : radius) + pleat + (0.007 * i) / columns;
      return [Math.cos(angle) * reach, Math.sin(angle) * reach, isRim ? height + 0.075 * corner : row === 0 ? z - 0.02 * Math.sin(angle * 2) : z];
    }),
  );
  paper(a, rows, (row) => ({ color: blend(tone, row > 4 ? 0xffffff : 0x6d4f2c, row > 4 ? 0.1 : row === 2 ? 0.16 : 0.02) }), 85);
}

function handTied(a: Carver): void {
  bunch(a, { blooms: PINK, from: [0, 0, -0.17], spread: 0.105, height: 0.47, dome: 0.075, lean: 0.75, foot: 0.03 });
  for (const [turn, high] of [[0.3, 0.4], [1.9, 0.37], [3.3, 0.41], [4.7, 0.36]] as const) {
    eucalyptus(a, [[0, 0, 0.02], [Math.cos(turn) * 0.05, Math.sin(turn) * 0.05, 0.2], [Math.cos(turn) * 0.17, Math.sin(turn) * 0.17, high]]);
  }
  wrap(a, TISSUE, 1.1, 0.29, 0.034, 0.5);
  wrap(a, KRAFT, 0, 0.225, 0.03, 0.9);
  for (const z of [0.002, 0.009, 0.016]) a.ring(0.036, 0.0032, [0, 0, z], 0xe9dcc0, 16, 5);
  for (const side of SIDES) {
    a.tube([[0, -0.037, 0.009], [side * 0.03, -0.056, 0.03], [side * 0.052, -0.056, 0.014], [side * 0.03, -0.05, -0.004], [0, -0.04, 0.009]], 0.003, 0xe9dcc0, 5);
    a.tube([[0, -0.04, 0.008], [side * 0.014, -0.056, -0.03], [side * 0.028, -0.064, -0.075]], 0.0028, 0xe9dcc0, 5);
  }
}

function paperRoll(a: Carver, x: number, y: number): void {
  a.at([x, y, TOP], [0, 0, 0], () => {
    for (const side of SIDES) {
      a.tube([[side * 0.255, 0.09, 0.008], [side * 0.255, 0, 0.13], [side * 0.255, -0.1, 0.008], [side * 0.255, 0.09, 0.008]], 0.009, IRON, 8);
      a.ball(0.017, [side * 0.268, 0, 0.128], BRASS, 2);
    }
    a.at([0, 0, 0.125], [0, UP, 0], () => {
      a.cylinder(0.075, 0.46, [0, 0, -0.23], KRAFT, 0.002, 26);
      for (const side of SIDES) {
        for (const [i, radius] of [0.066, 0.055, 0.044, 0.033].entries()) a.cylinder(radius, 0.002, [0, 0, side * 0.231 - 0.001], i % 2 ? 0xb98f5d : 0xa27a4b, 0, 22);
        a.cylinder(0.019, 0.004, [0, 0, side * 0.232 - 0.002], WALNUT, 0, 14);
      }
    });
    const path = [[-0.066, 0.158], [-0.082, 0.12], [-0.1, 0.06], [-0.125, 0.018], [-0.16, 0.004], [-0.235, 0.004], [-0.262, 0.012], [-0.276, 0.03], [-0.268, 0.047], [-0.25, 0.05]] as const;
    paper(a, path.toReversed().map(([out, up]) => [-0.225, -0.075, 0.075, 0.225].map((side): Vec => [side, out, up])), (row) => ({ color: blend(KRAFT, 0xffffff, row < 4 ? 0.12 : 0.03) }));
    a.box([0.5, 0.012, 0.022], [0, -0.098, 0.082], STEEL, 0.003, { turn: [0.5, 0, 0] });
    for (let i = 0; i < 24; i += 1) a.box([0.012, 0.004, 0.008], [-0.23 + i * 0.02, -0.107, 0.07], 0xdfe4e6, 0, { turn: [0.5, 0.78, 0] });
  });
}

function cuttingMat(a: Carver, x: number, y: number): void {
  a.at([x, y, TOP], [0, 0, 0.09], () => {
    a.box([0.5, 0.34, 0.005], [0, 0, 0.0025], 0x2f6656, 0.002);
    for (let i = -4; i <= 4; i += 1) a.box([0.0024, 0.29, 0.002], [i * 0.052, 0, 0.0055], i ? 0x5f9180 : 0xc9d8b2);
    for (let i = -2; i <= 2; i += 1) a.box([0.45, 0.0024, 0.002], [0, i * 0.052, 0.0055], i ? 0x5f9180 : 0xc9d8b2);
  });
}

function secateurs(a: Carver, x: number, y: number, turn: number): void {
  a.at([x, y, TOP + 0.018], [0, 0, turn], () => a.good("tool", () => {
    for (const side of SIDES) {
      a.tube([[0, 0, 0], [0.03, side * 0.014, 0], [0.08, side * 0.03, 0], [0.145, side * 0.023, 0]], 0.0095, 0xc2382f, 8);
      a.ball(0.0098, [0.146, side * 0.0228, 0], 0x9c2a24, 2);
    }
    a.plate([[0.012, -0.01], [0.004, 0.014], [-0.03, 0.019], [-0.074, 0.003], [-0.034, -0.006]], 0.004, [0, 0, 0.001], 0xd5dade, 0.001);
    a.tube([[0.01, -0.012, -0.002], [-0.02, -0.02, -0.002], [-0.052, -0.013, -0.002], [-0.07, 0, -0.002]], 0.005, STEEL, 6);
    a.cylinder(0.0085, 0.014, [0, 0, -0.005], 0x8d969c, 0.002, 12);
    a.tube([[0.045, -0.014, 0.002], [0.052, 0.001, 0.004], [0.045, 0.014, 0.002]], 0.0028, STEEL, 5);
  }));
}

function twine(a: Carver, x: number, y: number): void {
  a.good("yarn", () => {
    a.ball(0.052, [x, y, TOP + 0.05], 0xcdb084, 3, { foot: 0xa98a5e });
    a.at([x, y, TOP + 0.05], [0, 0, 0], () => {
      for (let i = 0; i < 13; i += 1) a.ring(0.0515 * Math.cos((i % 3) * 0.24), 0.0026, [0, 0, 0], i % 2 ? 0xdcc39a : 0xbd9d6d, 18, 4, [0.5 + i * 0.47, i * 1.1, i * 0.7]);
    });
  });
  a.tube([[x - 0.045, y - 0.02, TOP + 0.02], [x - 0.09, y - 0.045, TOP + 0.003], [x - 0.13, y - 0.02, TOP + 0.003], [x - 0.16, y - 0.05, TOP + 0.003], [x - 0.2, y - 0.045, TOP + 0.003]], 0.0026, 0xdcc39a, 5);
}

function ribbons(a: Carver, x: number, y: number): void {
  a.box([0.09, 0.3, 0.022], [x, y, TOP + 0.011], WALNUT, 0.006);
  for (const side of SIDES) a.box([0.02, 0.018, 0.1], [x, y + side * 0.132, TOP + 0.07], WALNUT, 0.004);
  a.at([x, y, TOP + 0.092], [UP, 0, 0], () => {
    a.cylinder(0.007, 0.286, [0, 0, -0.143], OAK, 0, 10);
    for (const [i, color] of [WINE, BLUSH, 0x6f8f7a, BUTTER].entries()) {
      const z = -0.108 + i * 0.056;
      for (const rim of [0, 0.041]) a.cylinder(0.044, 0.004, [0, 0, z + rim], CREAM, 0.001, 20);
      a.cylinder(0.034 + (i % 2) * 0.005, 0.038, [0, 0, z + 0.004], color, 0, 20);
    }
  });
  const loose = [[0.034, 0.1], [0.046, 0.06], [0.05, 0.02], [0.072, 0.004], [0.12, 0.004], [0.16, 0.012], [0.176, 0.034], [0.158, 0.044], [0.148, 0.028]] as const;
  paper(a, loose.map(([out, up]) => [0.017, -0.017].map((side): Vec => [x - out, y - 0.03 + side + out * 0.25, TOP + up])), () => ({ color: BLUSH }));
}

function litter(a: Carver, x: number, y: number): void {
  for (const [dx, dy, turn, long] of [[-0.16, -0.08, 0.5, 0.07], [-0.1, -0.11, 1.1, 0.055], [-0.02, -0.12, 0.2, 0.045], [0.18, -0.06, 2.1, 0.06], [0.2, 0.06, 0.9, 0.05]] as const) {
    a.tube([[x + dx, y + dy, TOP + 0.01], [x + dx + Math.cos(turn) * long, y + dy + Math.sin(turn) * long, TOP + 0.01]], 0.0036, 0x7f9c55, 6);
    a.ball(0.0038, [x + dx, y + dy, TOP + 0.01], 0xcfd9a4, 1);
  }
  for (const [dx, dy, turn] of [[-0.21, 0.02, 0.3], [0.1, -0.1, 2], [0.235, -0.015, 4], [-0.06, -0.17, 5.2], [0.32, -0.2, 1.2]] as const) a.leaf(0.075, 0.034, [x + dx, y + dy, TOP + 0.022], [0.12, 0, turn], 0x86ab55, 0x5b8440, 0);
}

function cardReader(a: Carver, x: number, y: number): void {
  a.at([x, y, TOP], [0, 0, 0.25], () => {
    a.box([0.085, 0.1, 0.014], [0, 0.012, 0.007], IRON, 0.005);
    a.at([0, 0, 0.062], [-0.95, 0, 0], () => {
      a.box([0.082, 0.024, 0.16], [0, 0, 0], 0x33393d, 0.009);
      a.box([0.064, 0.004, 0.05], [0, -0.0125, 0.042], 0xbfe0d8, 0, { glow: true });
      for (let row = 0; row < 4; row += 1) for (const column of [-1, 0, 1]) a.box([0.016, 0.006, 0.0115], [column * 0.021, -0.013, 0.004 - row * 0.0165], row === 3 && column ? (column < 0 ? 0xc8473c : 0x5fa35a) : 0xd7d4cb, 0.002);
      a.box([0.058, 0.03, 0.004], [0, 0.002, -0.082], 0x15181a);
    });
    a.tube([[0.02, 0.06, 0.006], [0.05, 0.12, 0.005], [0.02, 0.19, 0.005], [0.05, 0.27, 0.005], [0.05, 0.31, -0.01], [0.05, 0.312, -0.2]], 0.0036, 0x1b1e20, 6);
  });
}

function budVases(a: Carver, x: number, y: number): void {
  for (const [dx, dy, tone, bloom, high] of [[0, 0, 0x7d9c94, ranunculus(WINE), 0.25], [0.095, 0.03, 0xb98f8a, spire(LILAC, 0.1), 0.2], [0.05, -0.075, 0xd2b27a, daisy(WHITE), 0.17]] as const) {
    a.at([x + dx, y + dy, TOP], [0, 0, 0], () => a.good("posy", () => {
      a.lathe([[0.026, 0], [0.034, 0.006], [0.037, 0.03], [0.03, 0.062], [0.013, 0.082], [0.012, 0.102], [0.017, 0.112], [0.012, 0.11]], [0, 0, 0], tone, 18, { smooth: 70, foot: blend(tone, 0x2a2f30, 0.35) });
      bunch(a, { blooms: [bloom], from: [0, 0, 0.09], spread: 0.03, height: high - 0.09, dome: 0, lean: 0.5, foot: 0 });
    }));
  }
}

function steps(a: Carver): void {
  for (const side of [-1, 0, 1]) {
    a.box([0.035, 0.05, 0.98], [side * 0.6, 0.19, 0.49], WALNUT, 0.006);
    a.box([0.032, 0.62, 0.04], [side * 0.6, -0.08, 0.6], WALNUT, 0.006, { turn: [0.86, 0, 0] });
    for (const [y, z] of [[-0.27, 0.12], [-0.05, 0.42]] as const) a.box([0.035, 0.05, z * 2], [side * 0.6, y, z], WALNUT, 0.006);
  }
  for (const [row, z] of [0.26, 0.6, 0.98].entries()) {
    for (const [i, y] of [-0.0755, 0.0755].entries()) plank(a, [1.3, 0.146, 0.028], [0, -0.2 + row * 0.17 + y, z - 0.014], BOARDS[(row + i) % BOARDS.length]!);
    a.box([1.26, 0.016, 0.05], [0, -0.335 + row * 0.17, z - 0.05], WALNUT, 0.004);
  }
}

function plantStand(a: Carver, x: number, height: number): void {
  for (const sx of SIDES) for (const sy of SIDES) a.tube([[x + sx * 0.145, sy * 0.145, 0], [x + sx * 0.115, sy * 0.115, height - 0.02]], 0.0125, WALNUT, 8);
  a.cylinder(0.165, 0.026, [x, 0, height - 0.026], BOARDS[1], 0.007, 24);
  a.ring(0.128, 0.007, [x, 0, height * 0.4], WALNUT, 20, 6);
}

function sink(a: Carver, x: number): void {
  const [w, top] = [0.6, 0.88];
  a.box([w, 0.4, 0.03], [x, -0.01, top - 0.245], 0xf3eee2, 0.008);
  for (const side of SIDES) {
    a.box([0.035, 0.42, 0.24], [x + side * (w / 2 - 0.0175), -0.01, top - 0.12], 0xf3eee2, 0.012);
    a.box([w, 0.035, 0.24], [x, -0.01 + side * 0.1925, top - 0.12], 0xf3eee2, 0.012);
    a.box([0.05, 0.36, 0.6], [x + side * (w / 2 - 0.045), 0, 0.31], WALNUT, 0.006);
  }
  a.box([w - 0.06, 0.36, 0.002], [x, -0.01, top - 0.09], WATER);
  for (const [dx, dy, size] of [[-0.1, -0.05, 0.05], [0.12, 0.03, 0.036], [0.02, 0.09, 0.028]] as const) a.leaf(size * 1.6, size, [x + dx, dy, top - 0.082], [0.06, 0, dx * 30], FRESH_LEAF, 0x5b8440, 0);
  a.tube([[x, 0.16, top], [x, 0.16, top + 0.2], [x, 0.13, top + 0.27], [x, 0.05, top + 0.28], [x, 0.012, top + 0.24], [x, 0.01, top + 0.2]], 0.0115, BRASS, 10);
  a.cylinder(0.019, 0.02, [x, 0.16, top], 0xdab868, 0.005, 14);
  for (const side of SIDES) {
    a.cylinder(0.013, 0.05, [x + side * 0.085, 0.16, top], BRASS, 0.004, 12);
    for (const turn of [0, UP]) a.box([0.052, 0.009, 0.009], [x + side * 0.085, 0.16, top + 0.055], 0xe0bd72, 0.004, { turn: [0, 0, turn + 0.4] });
    a.ball(0.0065, [x + side * 0.085, 0.16, top + 0.062], side < 0 ? 0xb8473c : 0x3f6f9c, 1);
  }
  a.tube([[x, 0.05, top - 0.26], [x, 0.05, 0.4], [x, 0.09, 0.34], [x, 0.13, 0.4], [x, 0.17, 0.42]], 0.017, 0xc9b27a, 9);
}

function dried(a: Carver, x: number, tones: readonly number[], fat: number): void {
  a.at([x, 0.02, 1.98], [Math.PI, 0, x * 9], () => a.good("bouquet", () => {
    for (let i = 0; i < 13; i += 1) {
      const [turn, share] = [i * 2.4, Math.sqrt((i + 0.4) / 13)];
      const out: Vec = [Math.cos(turn) * share * fat, Math.sin(turn) * share * fat, 0.27 - 0.05 * share + (i % 3) * 0.014];
      a.tube([[Math.cos(turn) * -0.012, Math.sin(turn) * -0.012, -0.03], [Math.cos(turn) * 0.006, Math.sin(turn) * 0.006, 0.05], out], 0.0024, 0x9c9a6a, 4);
      a.lathe([[0.003, 0], [0.012, 0.014], [0.0135, 0.034], [0.009, 0.062], [0, 0.076]], [out[0], out[1], out[2] - 0.01], tones[i % tones.length]!, 8, { smooth: 70, foot: 0x8a865c });
    }
    for (const z of [0.036, 0.043]) a.ring(0.0165, 0.003, [0, 0, z], 0xcdb084, 12, 5);
  }));
  a.tube([[x, 0.02, 1.95], [x, 0.012, 2.0], [x, 0.03, 2.02]], 0.0025, 0xcdb084, 4);
}

export const FLORIST_PROPS = {
  ...BUCKET_PROPS,
  botanical_print: botanicalPrint,
  florist_wall: () => {
    const a = new Carver(902, 0.3);
    a.box([1.3, 0.03, 1.28], [0, 0.185, 1.5], 0xe9e2d0, 0.004);
    for (let i = 1; i < 10; i += 1) a.box([0.004, 0.004, 1.26], [-0.65 + i * 0.13, 0.17, 1.5], 0xc9bfa6);
    sink(a, -0.33);
    a.box([0.64, 0.38, 0.05], [0.32, 0, 0.855], BOARDS[1], 0.008);
    for (const side of SIDES) a.box([0.045, 0.36, 0.83], [0.32 + side * 0.285, 0, 0.415], WALNUT, 0.006);
    for (const z of [0.14, 0.46]) a.box([0.54, 0.34, 0.028], [0.32, 0, z], BOARDS[2], 0.005);
    for (const [x, z, n, r] of [[0.17, 0.154, 4, 0.085], [0.36, 0.154, 3, 0.08], [0.5, 0.154, 5, 0.062]] as const) for (let i = 0; i < n; i += 1) a.lathe([[r * 0.72, 0], [r * 0.9, 0.09], [r, 0.092], [r * 1.02, 0.124], [r * 0.93, 0.126], [r * 0.86, 0.09]], [x, 0, z + i * 0.034], [0xb8623f, 0xc27049, 0xae5a39][i % 3]!, 18, { isOpen: true, smooth: 46 });
    for (const [x, tone] of [[0.16, 0x9fbfb6], [0.3, 0xd2b27a], [0.45, 0xb98f8a]] as const) a.at([x, -0.02, 0.474], [0, 0, 0], () => a.good("vase", () => a.lathe([[0.04, 0], [0.055, 0.012], [0.062, 0.08], [0.045, 0.15], [0.026, 0.19], [0.03, 0.225], [0.036, 0.23], [0.029, 0.226], [0.022, 0.19]], [0, 0, 0], tone, 20, { smooth: 70, foot: blend(tone, 0x2a2f30, 0.3) })));
    a.box([1.26, 0.2, 0.026], [0, 0.07, 1.42], BOARDS[0], 0.006);
    for (const side of SIDES) a.tube([[side * 0.5, 0.17, 1.28], [side * 0.5, 0.05, 1.36], [side * 0.5, -0.01, 1.408]], 0.008, IRON, 7);
    along(7, 1.12, (x, i) => a.good("jar", () => {
      const [r, h] = [0.05 + (i % 3) * 0.008, 0.13 + ((i * 2) % 5) * 0.022];
      const tone = [0xb9d2cd, 0x9fc3c6, 0xcfdccb, 0xb9d2cd, 0xd8c9a4, 0x9fc3c6, 0xb9d2cd][i]!;
      a.lathe([[r * 0.9, 0], [r, 0.01], [r, h * 0.86], [r * 0.88, h * 0.93], [r * 0.9, h], [r * 0.82, h], [r * 0.8, h * 0.9]], [x, 0.07, 1.433], tone, 18, { smooth: 50, foot: blend(tone, 0x557f7c, 0.55) });
      if (i % 2 === 0) for (let k = 0; k < 4; k += 1) a.tube([[x, 0.07, 1.44], [x + (k - 1.5) * 0.02, 0.07 + (k % 2) * 0.02, 1.433 + h + 0.1 + k * 0.02]], 0.0035, 0x7f9c55, 5);
    }));
    a.tube([[-0.62, 0.05, 2.035], [0.62, 0.05, 2.035]], 0.0085, BRASS, 9);
    for (const x of [-0.6, 0, 0.6]) a.tube([[x, 0.17, 2.05], [x, 0.05, 2.05], [x, 0.05, 2.035]], 0.006, BRASS, 6);
    dried(a, -0.46, [0x9a86b8, 0x8672a8], 0.075);
    dried(a, -0.18, [0xc9828a, 0xb56a70, 0xd6a39a], 0.085);
    dried(a, 0.14, [0xd9c48a, 0xc9ad6a], 0.08);
    dried(a, 0.44, [0xe6ddc4, 0xd3c6a4], 0.09);
    a.at([0.33, 0.165, 1.16], [0, 0, 0], () => {
      a.box([0.2, 0.008, 0.25], [0, 0, 0], IVORY, 0.002);
      a.box([0.2, 0.012, 0.075], [0, -0.001, 0.086], 0x6f8f7a, 0.002);
      a.write("DEC", 0.036, [0, -0.009, 0.086], IVORY, [0, 0, 0], 0.0026);
      for (let day = 0; day < 28; day += 1) a.box([0.013, 0.003, 0.011], [-0.078 + (day % 7) * 0.026, -0.0055, 0.026 - Math.floor(day / 7) * 0.03], day < 23 ? 0xb9ae98 : day === 23 ? 0xc8473c : 0x4d4a44);
    });
    for (const [i, x] of [-0.5, -0.42, -0.34].entries()) a.good("tool", () => {
      a.tube([[x, 0.15, 1.3], [x, 0.15, 1.24]], 0.0075, [0xc2382f, 0x2f5d58, 0xe0b04a][i]!, 8);
      a.tube([[x, 0.15, 1.24], [x + 0.004, 0.15, 1.12 - i * 0.02]], 0.0045, STEEL, 6);
    });
    return a;
  },
  flower_steps: () => {
    const a = new Carver(351, 0.3);
    steps(a);
    return a;
  },
  window_plants: () => {
    const a = new Carver(334, 0.3);
    const [terracotta, stoneware, glazed, ochre] = [0xb8623f, 0xd9d0bf, 0x54707a, 0xc99a45] as const;
    const kinds = [
      [0.3, terracotta, 0.115, 0.17, () => trailing(a, 0.115, [0.2, 0.34, 0.12, 0.4, 0.26, 0.18, 0.36, 0.14, 0.3])],
      [0.54, stoneware, 0.13, 0.12, () => rosette(a, 0.15)],
      [0.22, glazed, 0.13, 0.21, () => monstera(a, 0.52)],
      [0.46, ochre, 0.1, 0.15, () => orchid(a, 0.36, 0xe7a9c6)],
    ] as const;
    along(4, 1.36, (x, i) => {
      const [stand, color, radius, height, grow] = kinds[i]!;
      plantStand(a, x, stand);
      a.at([x, 0, stand], [0, 0, 0], () => a.good("pot_plant", () => {
        pot(a, radius, height, color);
        a.at([0, 0, height * 0.88], [0, 0, 0], grow);
      }));
    });
    return a;
  },
  hanging_fern: () => {
    const a = new Carver(400, 0.25);
    a.cylinder(0.035, 0.012, [0, 0, -0.012], BRASS, 0.004, 16);
    a.ring(0.013, 0.004, [0, 0, -0.026], BRASS, 12, 5, [UP, 0, 0]);
    for (let i = 0; i < 3; i += 1) {
      const [x, y] = [Math.cos((i / 3) * TAU), Math.sin((i / 3) * TAU)];
      a.tube([[0, 0, -0.036], [x * 0.03, y * 0.03, -0.16], [x * 0.148, y * 0.148, -0.46], [x * 0.144, y * 0.144, -0.52], [x * 0.05, y * 0.05, -0.655], [0, 0, -0.69]], 0.0042, 0xe5d6b6, 5);
      for (const [out, z] of [[0.03, -0.16], [0.148, -0.46]] as const) a.ball(0.011, [x * out, y * out, z], 0xd3c098, 1);
    }
    a.ball(0.015, [0, 0, -0.69], 0xd3c098, 2);
    for (let i = 0; i < 7; i += 1) a.tube([[0, 0, -0.69], [Math.cos(i) * 0.012, Math.sin(i) * 0.012, -0.76], [Math.cos(i) * 0.02, Math.sin(i) * 0.02, -0.83 - (i % 3) * 0.012]], 0.0024, 0xe5d6b6, 4);
    a.at([0, 0, -0.655], [0, 0, 0], () => pot(a, 0.135, 0.15, 0xcfc4ae, 24));
    for (let i = 0; i < 15; i += 1) frond(a, 0.34 + (i % 4) * 0.05, [0, 0, -0.52], [1.05, 0.7, 0.35][i % 3]!, i * 2.4);
    return a;
  },
  florist_counter: () => {
    const a = new Carver(901, 0.3);
    counter(a, 1.9);
    paperRoll(a, -0.6, 0.12);
    cuttingMat(a, 0.02, -0.03);
    litter(a, 0.02, -0.03);
    a.at([-0.13, 0.02, TOP + 0.105], [0, 0, -0.42], () => a.at([0, 0, 0], [0, 1.36, 0], () => a.good("bouquet", () => handTied(a))));
    secateurs(a, 0.17, -0.2, 0.5);
    twine(a, -0.2, 0.2);
    ribbons(a, 0.52, 0.12);
    cardReader(a, -0.8, -0.18);
    a.at([0.78, 0.02, TOP], [0, 0, 0.3], () => {
      bucket(a, 0.115, 0.2);
      priceTag(a, [0, -0.125, 0.1], 0, "4.50");
      a.good("bouquet", () => bunch(a, { blooms: [tulip(CORAL), tulip(BUTTER, true), tulip(CORAL), tulip(BLUSH), tulip(CORAL, true), tulip(BUTTER), tulip(BLUSH), tulip(CORAL), tulip(BUTTER), tulip(BLUSH, true), tulip(CORAL)], from: [0, 0, 0.03], spread: 0.15, height: 0.45, dome: 0.1, lean: 0.55, foot: 0.055 }));
    });
    budVases(a, 0.42, -0.2);
    return a;
  },
} satisfies Readonly<Record<string, () => Carver>>;
