import * as THREE from "three";
import { Carver, type Finish } from "./carver.ts";
import { advanceOf, widthOfText } from "./lettering.ts";
import { paper } from "./paper.ts";
import { framed, screw } from "./pieces/fittings.ts";
import { blend, LACQUER_CODE, type Vec } from "./sculptor.ts";
import { BEACON, BOOTH, FINE, middleOfHole, PHONE, RACK, RACK_LABEL, SCREEN } from "./vakhterPlan.ts";
import { along, any, BRASS, CREAM, LIT, OAK, plank, SIDES, turned, UP, WALNUT, WHITE } from "./shopJoinery.ts";

const MAHOGANY = 0x84492c;
const DARK = 0x4d2a1c;
const ENAMEL = 0x1f3a68;
const BOTTLE_GREEN = 0x1d6b49;
const BAKELITE = 0x1d1b1e;
const INK = 0x2c3a5c;
const GLAZED: Finish = { code: LACQUER_CODE, smooth: 60 };
const GOLD = 0xb0701a;
const SIGN = "BAXTEP";
const YO = 4;

function panels(a: Carver, width: number, count: number): void {
  along(count, width, (x) => framed(a, width / count - 0.006, 0.765, [x, 0, 0.5625], MAHOGANY, [0, 0, 0]));
}

function worn(a: Carver, [x, y]: readonly [number, number], reach: readonly [number, number], share: number): void {
  const outline = Array.from({ length: 22 }, (_, i): [number, number] => {
    const turn = (i / 22) * Math.PI * 2;
    const ragged = 1 + 0.12 * Math.sin(turn * 3 + x * 9) + 0.07 * Math.sin(turn * 7);
    return [Math.cos(turn) * reach[0] * ragged, Math.sin(turn) * reach[1] * ragged];
  });
  a.plate(outline, 0.0007, [x, y, BOOTH.top - 0.0002], blend(OAK, 0xd9ae74, share));
}

function counterTop(a: Carver): void {
  const { width, top } = BOOTH;
  const long = width + 0.1;
  for (const [i, y] of [-0.889, -0.739, -0.589].entries()) plank(a, [long - 0.16, 0.148, 0.055], [0, y, top - 0.0275], blend(OAK, MAHOGANY, [0.42, 0.28, 0.5][i]!));
  for (const side of SIDES) {
    a.box([0.08, 0.448, 0.055], [side * (long / 2 - 0.04), -0.739, top - 0.0275], blend(OAK, MAHOGANY, 0.62), 0.008);
    for (const y of [-0.89, -0.74, -0.59]) screw(a, [side * (long / 2 - 0.04), y, top - 0.0008], [0, 0, 0], GOLD);
  }
  a.tube([[-long / 2, -0.965, top - 0.02], [long / 2, -0.965, top - 0.02]], 0.0125, GOLD, 12, GLAZED);
  for (const side of SIDES) a.ball(0.018, [side * (long / 2 + 0.004), -0.965, top - 0.02], GOLD, 2, GLAZED);
  a.box([width + 0.03, 0.36, 0.03], [0, -0.76, top - 0.07], DARK, 0.01);
  a.box([width - 0.01, 0.3, 0.022], [0, -0.76, top - 0.095], MAHOGANY, 0.009);
  worn(a, [0.02, -0.9], [0.4, 0.035], 0.15);
  for (const [x, y, share] of [[0.615, -0.8, 0.34], [0.57, -0.76, 0.2]] as const) a.ring(0.036, 0.0009, [x, y, top + 0.0004], blend(OAK, 0x3a2010, share), 26, 4);
}

function sign(a: Carver): void {
  a.at([0, -0.783, 0.6], [0, 0, 0], () => {
    a.box([0.98, 0.016, 0.236], [0, 0, 0], GOLD, 0.006, GLAZED);
    a.box([0.95, 0.018, 0.206], [0, -0.003, 0], ENAMEL, 0.005, GLAZED);
    for (const side of SIDES) {
      a.box([0.9, 0.003, 0.004], [0, -0.0125, side * 0.086], CREAM, 0, GLAZED);
      a.box([0.004, 0.003, 0.176], [side * 0.45, -0.0125, 0], CREAM, 0, GLAZED);
      for (const end of SIDES) screw(a, [side * 0.464, -0.011, end * 0.093], [UP, 0, 0], GOLD);
    }
    const size = 0.112;
    a.write(SIGN, size, [0, -0.0125, -0.006], CREAM, [0, 0, 0], 0.0078, GLAZED);
    const from = [...SIGN].slice(0, YO).reduce((sum, letter) => sum + advanceOf(letter), 0) - widthOfText(SIGN) / 2;
    for (const dot of [0.12, 0.4]) a.ball(0.0085, [(from + dot) * size, -0.0135, size * 0.5 + 0.014], CREAM, 2, GLAZED);
  });
}

function globeLamp(a: Carver, x: number, y: number): void {
  const { top } = BOOTH;
  a.at([x, y, top], [0, 0, 0], () => {
    turned(a, [[0.042, 0], [0.042, 0.012], [0.03, 0.02], [0.02, 0.034], [0.024, 0.05], [0.0155, 0.066], [0.013, 0.2], [0.0145, 0.3], [0.022, 0.318], [0.015, 0.334], [0.02, 0.35], [0.046, 0.372], [0.05, 0.384], [0.04, 0.39], [0, 0.39]], [0, 0, 0], GOLD, 24, GLAZED);
    turned(a, Array.from({ length: 17 }, (_, i) => [Math.sin((i / 16) * Math.PI) * 0.07, 0.45 - Math.cos((i / 16) * Math.PI) * 0.07] as const), [0, 0, 0], 0xffe3b4, 30, LIT);
    turned(a, [[0.022, 0.514], [0.02, 0.522], [0.008, 0.53], [0.01, 0.54], [0, 0.55]], [0, 0, 0], GOLD, 16, GLAZED);
  });
}

function wainscot(a: Carver): void {
  const { width, depth, rail } = BOOTH;
  const y = depth / 2 - 0.04;
  a.box([width - 0.1, 0.045, rail], [0, y, rail / 2], DARK, 0.004);
  along(26, width - 0.16, (x, i) => a.box([(width - 0.16) / 26 - 0.003, 0.018, 0.94], [x, y - 0.028, 1.0], blend(MAHOGANY, i % 3 ? OAK : DARK, 0.1 + (i % 4) * 0.035), 0.005));
  a.box([width - 0.1, 0.05, 0.045], [0, y - 0.03, rail - 0.055], MAHOGANY, 0.012);
  a.box([width + 0.01, 0.12, 0.034], [0, y - 0.01, rail + 0.01], blend(MAHOGANY, DARK, 0.3), 0.01);
}

const KEY_BOARD: Vec = [-0.62, BOOTH.depth / 2 - 0.082, 1.27];

function hooks(place: (x: number, z: number, i: number) => void): void {
  for (let row = 0; row < 2; row += 1) along(8, 0.58, (x, i) => place(x, 0.105 - row * 0.145, i * 5 + row * 3));
}

function keyBoard(a: Carver): void {
  a.at(KEY_BOARD, [0, 0, 0], () => {
    a.box([0.66, 0.018, 0.33], [0, 0.004, 0], blend(OAK, WALNUT, 0.35), 0.006);
    a.box([0.61, 0.012, 0.28], [0, -0.004, 0], 0x2d5a48, 0.004);
    hooks((x, z) => a.tube([[x, -0.008, z + 0.006], [x, -0.024, z + 0.004], [x, -0.03, z - 0.004], [x, -0.027, z + 0.012]], 0.0022, GOLD, 6, GLAZED));
  });
}

function keys(a: Carver): void {
  a.at(KEY_BOARD, [0, 0, 0], () => hooks((x, z, i) => {
    if (i % 7 === 2) return;
    const [metal, tag, lean] = [any(a, [GOLD, 0xb9bec4, BRASS]), any(a, [0xb5483a, CREAM, 0x3b6ea5, 0xd9a441]), (a.random() - 0.5) * 0.24];
    a.at([x, -0.0255, z - 0.002], [0, lean, 0], () => a.good("key", () => {
      a.ring(0.0105, 0.002, [0, 0, -0.0085], metal, 14, 5, [UP, 0, 0]);
      a.tube([[0, 0, -0.019], [0, 0, -0.056]], 0.0024, metal, 6, GLAZED);
      for (const [up, out] of [[-0.047, 0.0085], [-0.054, 0.0105]] as const) a.box([out, 0.003, 0.0042], [out / 2, 0, up], metal, 0, GLAZED);
      a.tube([[0, -0.002, -0.017], [-0.006, -0.005, -0.03], [-0.008, -0.005, -0.042]], 0.001, CREAM, 4);
      a.cylinder(0.0115, 0.003, [-0.009, -0.0038, -0.053], tag, 0, 14, { turn: [UP, 0, 0] });
    }));
  }));
}

function noticeBoard(a: Carver): void {
  a.at([0.66, BOOTH.depth / 2 - 0.082, 1.27], [0, 0, 0], () => {
    a.box([0.62, 0.018, 0.33], [0, 0.004, 0], blend(OAK, WALNUT, 0.35), 0.006);
    a.box([0.57, 0.012, 0.28], [0, -0.004, 0], 0xc59a66, 0.003);
    const sheets = [[-0.19, 0.02, 0.13, 0.18, 0.05, CREAM], [-0.03, -0.015, 0.15, 0.2, -0.035, WHITE], [0.115, 0.045, 0.1, 0.13, 0.08, 0xf3e08f], [0.215, -0.03, 0.095, 0.12, -0.06, 0xcfe0ea]] as const;
    for (const [x, z, w, h, lean, color] of sheets) {
      a.at([x, -0.011, z], [0, lean, 0], () => {
        const bent = (down: number) => -(down ** 3) * 0.014;
        const rows = [0, 0.25, 0.5, 0.65, 0.8, 0.9, 1].map((down) => [-0.5, 0, 0.5].map((side): Vec => [side * w, bent(down), h / 2 - down * h]));
        paper(a, rows, () => ({ color }));
        a.box([w * 0.62, 0.001, 0.008], [0, bent(0.16) - 0.0036, h * 0.34], blend(INK, 0xb5483a, w > 0.14 ? 1 : 0));
        for (let line = 0; line < 5; line += 1) a.box([w * (0.5 + ((line * 7) % 4) * 0.08), 0.001, 0.0028], [-w * 0.06, bent(0.3 + line * 0.105) - 0.0036, h * (0.2 - line * 0.105)], 0x6b7080);
        a.ball(0.0062, [0, -0.006, h * 0.45], any(a, [0xc8443c, 0x2f6f9f, 0xe0b04a]), 2, GLAZED);
      });
    }
  });
}

function letterRack(a: Carver): void {
  const { width, height, depth, board, foot, back, beside } = RACK;
  const [middle, front, tall] = [-back - depth / 2, -back - depth, height * 2];
  for (const side of SIDES) {
    const x = side * (beside + width);
    a.box([width * 2 + board, 0.012, tall + board], [x, -back, foot + tall / 2], DARK, 0.003);
    along(8, width * 2, (dx, i) => a.box([(width * 2) / 8 - 0.003, 0.01, tall], [x + dx, -back - 0.009, foot + tall / 2], blend(MAHOGANY, OAK, 0.16 + (i % 3) * 0.05), 0.003));
    for (let row = 0; row <= 2; row += 1) a.box([width * 2 + board, depth, board], [x, middle, foot + row * height], blend(OAK, MAHOGANY, 0.42 + row * 0.06), 0.004);
    for (let column = 0; column <= 2; column += 1) a.box([board, depth, tall], [side * (beside + column * width), middle, foot + tall / 2], blend(OAK, MAHOGANY, 0.5), 0.004);
    a.box([width * 2 + 0.07, depth + 0.05, 0.02], [x, middle - 0.012, foot + tall + 0.018], MAHOGANY, 0.008);
    a.box([width * 2 + 0.04, depth + 0.03, 0.014], [x, middle - 0.008, foot + tall + 0.033], DARK, 0.005);
    for (const end of SIDES) a.box([0.036, 0.05, 0.05], [x + end * (width - 0.03), front + 0.04, foot - 0.03], DARK, 0.01);
  }
  for (let place = 0; place < 8; place += 1) {
    const [x, y] = middleOfHole(place);
    const up = y - height / 2 + RACK_LABEL.height / 2 + board;
    a.box([RACK_LABEL.width + 0.012, 0.006, RACK_LABEL.height + 0.012], [x, front - 0.001, up], GOLD, 0.002, GLAZED);
    for (const side of SIDES) screw(a, [x + side * (RACK_LABEL.width / 2 + 0.002), front - 0.004, up], [UP, 0, 0], GOLD);
  }
}

function booth(): Carver {
  const a = new Carver(881, 0.32 * FINE, [new THREE.Matrix4().makeScale(FINE, FINE, FINE)]);
  const { width, depth, top, desk, rail, floor } = BOOTH;
  a.box([width + 0.14, depth + 0.14, floor - 0.004], [0, 0, floor / 2 - 0.002], 0x39434f, 0.006);
  a.box([width + 0.06, depth + 0.06, 0.006], [0, 0, floor - 0.003], 0x7a2f33);
  for (const side of SIDES) a.box([width + 0.14, 0.016, floor + 0.002], [0, side * (depth / 2 + 0.062), floor / 2], GOLD, 0.005, GLAZED);
  a.box([width - 0.04, 0.06, 0.9], [0, -0.725, 0.49], DARK, 0.004);
  a.at([0, -0.752, 0], [0, 0, 0], () => panels(a, width - 0.04, 4));
  a.box([width - 0.01, 0.026, 0.13], [0, -0.763, 0.105], GOLD, 0.005, GLAZED);
  along(9, width - 0.12, (x) => screw(a, [x, -0.7758, 0.148], [UP, 0, 0], GOLD));
  a.box([width - 0.02, 0.036, 0.024], [0, -0.768, 0.182], DARK, 0.008);
  for (const side of SIDES) {
    a.box([0.05, 1.42, 0.96], [side * (width / 2 - 0.045), 0.04, 0.52], DARK, 0.004);
    a.at([side * (width / 2 - 0.022), 0.05, 0], [0, 0, side * UP], () => panels(a, 1.36, 3));
    a.at([side * (width / 2 - 0.045), 0.1, top - 0.0275], [0, 0, UP], () => plank(a, [1.27, 0.15, 0.05], [-0.015, 0, 0], blend(OAK, MAHOGANY, 0.2)));
    globeLamp(a, side * (width / 2 - 0.045), -0.62);
    a.box([0.066, 0.066, rail - 0.02], [side * (width / 2 - 0.045), depth / 2 - 0.045, rail / 2], MAHOGANY, 0.008);
    a.box([0.09, 0.09, 0.03], [side * (width / 2 - 0.045), depth / 2 - 0.045, rail + 0.005], DARK, 0.009);
  }
  counterTop(a);
  sign(a);
  plank(a, [width - 0.16, 0.5, 0.036], [0, -0.45, desk - 0.018], blend(OAK, MAHOGANY, 0.42));
  a.box([width - 0.16, 0.022, 0.09], [0, -0.215, desk - 0.075], MAHOGANY, 0.006);
  wainscot(a);
  keyBoard(a);
  noticeBoard(a);
  letterRack(a);
  a.box([0.52, 0.3, 0.005], [0.02, -0.37, desk + 0.0025], 0x2f5a48, 0.002);
  for (const lay of [telephone, monitor, microphone, inkPad]) lay(a);
  turned(a, [[0.034, 0], [0.034, 0.012], [0.016, 0.03], [0.013, 0.05], [0.013, 0.2], [0.03, 0.222], [0.066, 0.236], [0.07, 0.25], [0.07, 0.268], [0, 0.268]], [BEACON.x, BEACON.y, rail + 0.02], GOLD, 24, GLAZED);
  return a;
}

function logbook(a: Carver): void {
  a.at([-0.02, -0.7, BOOTH.top], [0, 0, 0.045], () => a.good("notebook", () => {
    a.box([0.47, 0.3, 0.006], [0, 0, 0.003], 0x5b2a26, 0.003);
    a.box([0.022, 0.3, 0.01], [0, 0, 0.005], 0x43201d, 0.004);
    for (const side of SIDES) for (const end of SIDES) a.box([0.026, 0.026, 0.0075], [side * 0.222, end * 0.137, 0.0038], GOLD, 0.002, GLAZED);
    const arch = (t: number) => 0.007 + 0.017 * Math.sin(Math.min(1, t * 1.35 + 0.06) * Math.PI * 0.82) * (1 - t * 0.55);
    const spread = Array.from({ length: 11 }, (_, i) => i / 10);
    for (const side of SIDES) {
      const page = (y: number, drop: number) => spread.map((t): Vec => [side * t * 0.223, y, Math.max(0.0062, arch(t) - drop)]);
      const block = [page(-0.14, 0.03), page(-0.14, 0), page(0.14, 0), page(0.14, 0.03)];
      a.sheet(side > 0 ? block : block.map((row) => row.toReversed()), [side * 0.11, 0, -0.1], (row) => ({ color: row === 1 ? 0xe3d6b8 : 0xc4b48e }), 30);
      a.box([0.003, 0.276, 0.006], [side * 0.2225, 0, 0.0092], 0xd9cba9);
      for (let line = 0; line < 11; line += 1) {
        const y = 0.105 - line * 0.0215;
        const run = (from: number, to: number, lift: number) => Array.from({ length: 6 }, (_, i): Vec => {
          const t = from + ((to - from) * i) / 5;
          return [side * t * 0.223, y - lift, arch(t) + 0.0008];
        });
        a.tube(run(0.1, 0.95, 0.006), 0.0006, 0xb8c4d2, 3);
        if (side > 0 && line > 5) continue;
        for (const [from, to] of [[0.13, 0.26], [0.31, 0.5 + ((line * 5) % 4) * 0.06], [0.78, 0.92]] as const) {
          const scrawl = run(from, to, 0).flatMap(([x, , z], i, all): Vec[] => (i === all.length - 1 ? [] : [0, 1, 2].map((k): Vec => [x + ((all[i + 1]![0] - x) * k) / 3, y + ((i * 3 + k + line) % 2 ? 0.0032 : -0.003), z + 0.0004])));
          a.tube(scrawl, 0.0009, INK, 3);
        }
      }
    }
    a.tube([[0.004, 0.14, 0.012], [0.006, 0.0, 0.0145], [0.012, -0.13, 0.012], [0.02, -0.165, 0.002], [0.026, -0.2, 0.0012]], 0.0018, 0xb8323a, 4);
  }));
  a.at([0.15, -0.735, BOOTH.top + 0.031], [0, 0.08, 1.12], () => a.good("pencil_cup", () => {
    a.tube([[-0.062, 0, 0], [0.018, 0, 0]], 0.0052, BAKELITE, 12, GLAZED);
    a.tube([[0.018, 0, 0], [0.05, 0, 0]], 0.0045, BAKELITE, 12, GLAZED);
    a.tube([[0.016, 0, 0], [0.021, 0, 0]], 0.0058, GOLD, 12, GLAZED);
    a.tube([[-0.052, 0, 0.0055], [-0.02, 0, 0.0062]], 0.0012, GOLD, 5, GLAZED);
    a.plate([[0.05, -0.003], [0.062, -0.0022], [0.071, 0], [0.062, 0.0022], [0.05, 0.003]], 0.001, [0, 0, 0], GOLD, 0, GLAZED);
  }));
}

function bell(a: Carver): void {
  a.at([0.36, -0.83, BOOTH.top], [0, 0, 0], () => a.good("bell", () => {
    turned(a, [[0.046, 0], [0.046, 0.006], [0.042, 0.011], [0, 0.011]], [0, 0, 0], BAKELITE, 26, GLAZED);
    turned(a, [[0.04, 0.012], [0.041, 0.015], [0.039, 0.024], [0.033, 0.034], [0.022, 0.042], [0.009, 0.046], [0, 0.0465]], [0, 0, 0], GOLD, 26, GLAZED);
    turned(a, [[0.0035, 0.045], [0.0035, 0.053], [0.0085, 0.054], [0.0085, 0.057], [0, 0.059]], [0, 0, 0], GOLD, 14, GLAZED);
  }));
}

function mug(a: Carver): void {
  a.at([0.61, -0.72, BOOTH.top], [0, 0, -0.5], () => a.good("mug", () => {
    const glaze = 0xf3ead8;
    turned(a, [[0.029, 0], [0.033, 0.003], [0.036, 0.014], [0.0375, 0.05], [0.0375, 0.09], [0.0365, 0.0925], [0.0345, 0.0915], [0.034, 0.08]], [0, 0, 0], glaze, 28, GLAZED);
    turned(a, [[0.0345, 0.078], [0, 0.0782]], [0, 0, 0], 0x7a3d18, 28, GLAZED);
    for (const [z, wide, color] of [[0.058, 0.0078, 0xb5392f], [0.071, 0.0024, ENAMEL]] as const) turned(a, [[0.0372, z - wide / 2], [0.0392, z - wide / 2], [0.0392, z + wide / 2], [0.0372, z + wide / 2]], [0, 0, 0], color, 28, GLAZED);
    a.tube([[0.035, 0, 0.076], [0.05, 0, 0.078], [0.061, 0, 0.068], [0.063, 0, 0.05], [0.056, 0, 0.031], [0.044, 0, 0.022], [0.034, 0, 0.022]], 0.0052, glaze, 9, GLAZED);
    a.tube([[0.01, 0.012, 0.079], [0.022, 0.026, 0.1]], 0.0021, 0xc4c9ce, 6, GLAZED);
  }));
}

function bankersLamp(a: Carver): void {
  a.at([0.9, -0.76, BOOTH.top], [0, 0, 0.16], () => a.good("lamp", () => {
    turned(a, [[0.074, 0], [0.074, 0.008], [0.066, 0.015], [0.03, 0.021], [0.019, 0.032], [0.012, 0.045], [0.0095, 0.09], [0.0125, 0.1], [0.0085, 0.11], [0.0085, 0.235], [0.013, 0.245], [0.008, 0.256], [0.008, 0.292], [0.013, 0.3], [0, 0.312]], [0, 0, 0], GOLD, 26, GLAZED);
    const [reach, bent] = [0.118, 9];
    const shell = (radius: number, end: number) => Array.from({ length: bent + 1 }, (_, i): Vec => {
      const turn = -0.16 + (i / bent) * (Math.PI * 0.9 + 0.02);
      return [end, -Math.cos(turn) * radius, 0.228 + Math.sin(turn) * radius * 0.82];
    });
    const outer = [-reach, -reach * 0.94, reach * 0.94, reach].map((end, i) => shell(i % 3 ? 0.066 : 0.057, end));
    a.sheet(outer, [0, 0, 0.2], () => ({ color: BOTTLE_GREEN, code: LACQUER_CODE }), 70);
    const inner = [reach * 0.985, -reach * 0.985].map((end) => shell(0.0555, end));
    a.sheet(inner, null, () => ({ color: 0xfff0cf }), 70);
    for (const side of SIDES) {
      const cap = shell(0.057, side * reach).map(([, y, z]): [number, number] => [y, z]);
      a.at([side * reach, 0, 0], [0, 0, 0], () => a.sheet([cap.map(([y, z]): Vec => [0, y, z]), cap.map((): Vec => [side * 0.004, 0, 0.226])], [-side * 0.05, 0, 0.24], () => ({ color: BOTTLE_GREEN, code: LACQUER_CODE }), 20));
    }
    a.tube([[-0.07, -0.004, 0.232], [0.07, -0.004, 0.232]], 0.0125, 0xffe6ae, 12, LIT);
    a.tube([[0.032, -0.012, 0.222], [0.033, -0.013, 0.16]], 0.0011, GOLD, 4, GLAZED);
    a.ball(0.0052, [0.033, -0.013, 0.156], GOLD, 2, GLAZED);
  }));
}

function telephone(a: Carver): void {
  a.at([PHONE.x, PHONE.y, BOOTH.desk], [0, 0, 0.1], () => {
    const side = [[-0.075, 0], [0.078, 0], [0.076, 0.016], [0.034, 0.056], [0.03, 0.07], [-0.052, 0.07], [-0.07, 0.03]] as const;
    const slice = (x: number, share: number) => side.map(([y, z]): Vec => [x, -0.002 + (y + 0.002) * share, 0.004 + z * share]);
    const rows = [slice(-0.098, 0.9), slice(-0.092, 1), slice(0.092, 1), slice(0.098, 0.9)].map((row) => [...row, row[0]!].map(([x, y, z]): Vec => [x, -y, z]));
    a.sheet(rows, [0, 0, 0.03], () => ({ color: BAKELITE, code: LACQUER_CODE }), 25);
    for (const [row, x] of [[rows[0]!, -0.098], [rows[3]!, 0.098]] as const) a.sheet([row, row.map((): Vec => [x, 0, 0.034])], [0, 0, 0.034], () => ({ color: BAKELITE, code: LACQUER_CODE }), 20);
    for (const sx of SIDES) for (const sy of SIDES) a.cylinder(0.008, 0.005, [sx * 0.075, sy * 0.055, 0], 0x3a3536, 0, 10);
    a.at([0, -0.056, 0.042], [0.77, 0, 0], () => {
      turned(a, [[0.044, -0.004], [0.044, 0.002], [0.04, 0.0045], [0.018, 0.0045], [0.018, 0.0062], [0, 0.0062]], [0, 0, 0], GOLD, 30, GLAZED);
      a.cylinder(0.0165, 0.0008, [0, 0, 0.0062], CREAM, 0, 20);
      for (let i = 0; i < 10; i += 1) {
        const turn = 0.6 + i * 0.52;
        a.cylinder(0.0062, 0.0008, [Math.cos(turn) * 0.0305, Math.sin(turn) * 0.0305, 0.0041], CREAM, 0, 10);
        a.ring(0.0062, 0.0008, [Math.cos(turn) * 0.0305, Math.sin(turn) * 0.0305, 0.0049], BAKELITE, 10, 4);
      }
    });
    for (const s of SIDES) for (const y of [-0.012, 0.034]) a.tube([[s * 0.058, y, 0.066], [s * 0.058, y, 0.084], [s * 0.066, y, 0.1]], 0.0052, BAKELITE, 8, GLAZED);
    a.tube([[-0.09, 0.05, 0.014], [-0.14, 0.09, 0.006], [-0.2, 0.09, 0.005], [-0.24, 0.12, 0.005]], 0.0034, BAKELITE, 6);
  });
}

function monitor(a: Carver): void {
  const { x, y, up, turn, width, height } = SCREEN;
  a.at([x, y, 0], [0, 0, turn], () => {
    a.cylinder(0.1, 0.014, [0, 0.05, BOOTH.desk], BAKELITE, 0.005, 26, GLAZED);
    a.tube([[0, 0.055, BOOTH.desk + 0.01], [0, 0.06, up - 0.08], [0, 0.04, up - 0.03]], 0.018, BAKELITE, 12, GLAZED);
    a.box([width + 0.05, 0.036, height + 0.056], [0, 0.018, up - 0.004], 0x2a2a30, 0.01, GLAZED);
    a.box([width * 0.62, 0.05, height * 0.6], [0, 0.05, up - 0.01], 0x232329, 0.018);
    for (const side of SIDES) {
      a.box([width + 0.03, 0.01, 0.012], [0, -0.003, up + side * (height / 2 + 0.006)], 0x3a3a42, 0.004, GLAZED);
      a.box([0.012, 0.01, height + 0.024], [side * (width / 2 + 0.006), -0.003, up], 0x3a3a42, 0.004, GLAZED);
    }
    a.ball(0.0036, [width / 2, -0.004, up - height / 2 - 0.02], 0x7ce08a, 1, LIT);
    along(5, 0.16, (dx) => a.box([0.02, 0.003, 0.0022], [dx, 0.045, up + height / 2 + 0.0235], 0x121215));
  });
}

function microphone(a: Carver): void {
  a.at([-0.3, -0.36, BOOTH.desk], [0, 0, 0.3], () => {
    turned(a, [[0.045, 0], [0.045, 0.008], [0.038, 0.016], [0.012, 0.02], [0.009, 0.034], [0, 0.034]], [0, 0, 0], BAKELITE, 24, GLAZED);
    a.ball(0.0052, [0, -0.028, 0.018], 0xff6a4a, 1, LIT);
    const stem = Array.from({ length: 13 }, (_, i): Vec => [0, 0.045 * Math.sin((i / 12) * 2.2), 0.03 + i * 0.022]);
    a.tube(stem, 0.0052, GOLD, 8, GLAZED);
    a.at(stem.at(-1)!, [-0.75, 0, 0], () => {
      turned(a, [[0.007, -0.004], [0.013, 0.004], [0.0165, 0.012]], [0, 0, 0], BAKELITE, 16, GLAZED);
      a.ball(0.019, [0, 0, 0.024], 0xb9bec4, 3, { ...GLAZED, stretch: [1, 1, 1.18] });
      for (const z of [0.014, 0.024, 0.034]) a.ring(0.0192 - Math.abs(z - 0.024) * 0.28, 0.0012, [0, 0, z], BAKELITE, 18, 4);
    });
  });
}

function inkPad(a: Carver): void {
  a.at([-0.4, -0.86, BOOTH.top], [0, 0, -0.2], () => {
    a.box([0.1, 0.066, 0.01], [0, 0, 0.005], 0x35383f, 0.003, GLAZED);
    a.box([0.084, 0.05, 0.003], [0, 0, 0.011], 0x3a2f7a, 0.001);
  });
}

function stamp(a: Carver): void {
  a.at([-0.29, -0.875, BOOTH.top], [0, 0, 0.3], () => a.good("tool", () => {
    a.box([0.046, 0.026, 0.012], [0, 0, 0.006], 0x3a2f7a, 0.001);
    a.box([0.048, 0.028, 0.012], [0, 0, 0.016], WALNUT, 0.003);
    turned(a, [[0.0085, 0.022], [0.0065, 0.036], [0.0075, 0.046], [0.0135, 0.058], [0.0135, 0.066], [0.007, 0.074], [0, 0.076]], [0, 0, 0], 0xa8432f, 16, GLAZED);
  }));
}

function desk(): Carver {
  const a = new Carver(882, 0.16);
  for (const lay of [logbook, bell, mug, bankersLamp, stamp, keys]) lay(a);
  return a;
}

export const VAKHTER_PROPS = { vakhter_booth: booth, vakhter_desk: desk };
