import { Carver } from "../../../world/carver.ts";
import { blend, type Vec } from "../../../world/sculptor.ts";
import { BRASS, disc, IRON, LIT, PAINTED, SIDES, TAU, turned, UP, WALNUT, WHITE } from "../../../world/shopJoinery.ts";
import type { Recipes } from "../../venue.ts";
import { FURNITURE } from "../furniture.ts";
import { dot, flatAt, grain, lyingAt, paper, print, radiusOf, type Sheet, stroke } from "../handwork.ts";
import { COPPER, GILT, GLAZED, INK, LABEL, PINE, POLISHED } from "../palette.ts";
import { slide } from "../slide.ts";
import { WARES } from "../wares.ts";
import { BOWL, HOME, LANDING, RAMP_WAY, RULER } from "./sizes.ts";

const CHALK = 0x7d86a0;
const MOONLIT = 0xa9c4ff;
const WAX = 0xf2e6cf;
const TICKING = 0xe9dcc0;
const [HIDE, BELLY, WOOL, MAPLE, CLOTH] = [0x3b3222, 0x8a7a4a, 0x5d6f9a, 0xd9b77e, 0xa8443c] as const;
const PATCHES = [0x5d6f9a, 0xc9a45c, 0x7f9a78, 0xa8443c, 0xe2d3b0] as const;
const COLUMNS = 48;
const QUARTER = COLUMNS / 4;
const SKIN = 0.18;
const BANDS = [[1.2, 0], [4.16, 1], [4.62, HOME.up - HOME.kettle], [4.95, 2.8], [5.12, 4.5], [4.98, 5.4], [4.78, 6.4], [2.4, 8.4], [1.4, 9.4], [1.4, 15.6]] as const;
const DOOR_ROWS = [2, 3] as const;
const WINDOW_ROWS = [3, 3] as const;
const ROOM = { halfWidth: 3, back: -2.85, front: 3.4, floor: 0, height: 2.81 } as const;
const FLOOR = HOME.up - HOME.kettle;
const LAMP = FLOOR + 4.1;
const insideAt = radiusOf(BANDS, -SKIN);

const straight = ([from, to]: readonly [Vec, Vec]): number => Math.hypot(to[0] - from[0], to[1] - from[1], to[2] - from[2]);
const onWall = (angle: number, away: number, up: number): Vec => [Math.sin(angle) * (insideAt(up) - away), -Math.cos(angle) * (insideAt(up) - away), up];
const wallAt = (angle: number, away: number): Sheet => ({
  spotOf: (across, up) => onWall(angle + across / insideAt(up), away, up),
  behind: onWall(angle, -30, 4),
});

function holeAt(row: number, column: number): boolean {
  const quarter = Math.floor(column / QUARTER);
  const [first, last] = quarter === 0 ? DOOR_ROWS : WINDOW_ROWS;
  return column % QUARTER < QUARTER / 3 && row >= first && row <= last;
}

const STAMPS: readonly ((a: Carver) => void)[] = [
  (a) => {
    a.quad(0.78, 0.98, [0, -0.0125, 0.03], 0x3f6f8c);
    a.at([0.16, -0.0135, 0.24], [UP, 0, 0], () => disc(a, 0.15, 0.002, [0, 0, 0], 0xf6d27a, 24));
    stroke(a, [[-0.39, -0.12], [-0.2, 0.02], [0, -0.08], [0.2, 0.04], [0.39, -0.06]], 0.09, 0x2f5a50, flatAt([0, -0.015, 0]));
    stroke(a, [[-0.39, -0.24], [-0.1, -0.16], [0.2, -0.26], [0.39, -0.18]], 0.13, 0x3f7a5c, flatAt([0, -0.0175, 0]));
    print(a, "1 SIP", 0.11, flatAt([0, -0.02, -0.36]), 0, LABEL);
  },
  (a) => {
    a.quad(0.78, 0.98, [0, -0.0125, 0.03], CLOTH);
    a.at([0, -0.0135, 0.06], [UP, 0, 0], () => disc(a, 0.2, 0.002, [0, 0, 0], COPPER, 24));
    stroke(a, [[0, 0.2], [0.02, 0.3], [0.14, 0.33], [0.24, 0.24]], 0.05, COPPER, flatAt([0, -0.015, 0]));
    print(a, "3 SIPS", 0.11, flatAt([0, -0.02, -0.34]), 0, LABEL);
  },
  (a) => {
    a.quad(0.78, 0.98, [0, -0.0125, 0.03], 0xe2c98c);
    for (let i = 0; i < 5; i += 1) a.at([Math.sin((i / 5) * TAU) * 0.11, -0.0135, 0.12 + Math.cos((i / 5) * TAU) * 0.11], [UP, 0, 0], () => disc(a, 0.075, 0.002, [0, 0, 0], 0xb0607e, 16));
    a.at([0, -0.0165, 0.12], [UP, 0, 0], () => disc(a, 0.055, 0.002, [0, 0, 0], 0xf6d27a, 16));
    stroke(a, [[0, 0], [0.03, -0.12], [0, -0.22]], 0.026, 0x4d8040, flatAt([0, -0.015, 0]));
    print(a, "7 DROPS", 0.095, flatAt([0, -0.02, -0.34]));
  },
];

function shell(a: Carver): void {
  const last = BANDS.length - 1;
  const wall = [...BANDS.map(([radius, z], band) => ({ radius, z, band })), ...BANDS.map(([radius, z], band) => ({ radius: radius - SKIN, z, band })).toReversed(), { radius: BANDS[0][0], z: BANDS[0][1], band: 0 }];
  const rows = wall.map(({ radius, z }) => Array.from({ length: COLUMNS + 1 }, (_, i): Vec => [Math.sin((i / COLUMNS) * TAU) * radius, -Math.cos((i / COLUMNS) * TAU) * radius, z]));
  const inner = blend(COPPER, 0xffc890, 0.25);
  a.sheet(rows, [0, 0, 5], (row, column) => {
    const isInner = row > last;
    if (row !== last && row < rows.length - 2 && holeAt(Math.min(wall[row]!.band, wall[row + 1]!.band), column)) return null;
    const beaten = ((Math.floor(column / 2) * 7 + row * 5) % 6) / 6;
    return { color: blend(isInner ? inner : COPPER, 0x7d3f2a, beaten * 0.2), code: GLAZED.code };
  }, 50);
}

function furnishWalls(a: Carver): void {
  const round = (from: number, to: number, up: number, away: number) => Array.from({ length: 41 }, (_, i): Vec => onWall(from + (i / 40) * (to - from), away, up));
  a.tube(round(TAU / 12 + 0.05, TAU - 0.05, FLOOR + 0.13, 0.05), 0.1, WALNUT, 6, GLAZED);
  a.tube(round(0, TAU, 5.05, 0.03), 0.055, WALNUT, 6, GLAZED);
  for (let i = 0; i < 8; i += 1) {
    const angle = TAU / 12 + ((i + 0.5) / 8) * (TAU - TAU / 12);
    if (Math.floor((angle / TAU) * COLUMNS) % QUARTER < QUARTER / 3 + 1) continue;
    const seam = Array.from({ length: 6 }, (_, k) => FLOOR + 0.4 + k * 0.52);
    stroke(a, seam.map((up) => [0, up] as const), 0.03, 0x8a4a30, wallAt(angle, 0.006));
    for (const up of seam) for (const side of SIDES) dot(a, 0.034, [side * 0.1, up], GILT, wallAt(angle, 0.012), POLISHED);
  }
  for (const quarter of [1, 2, 3]) {
    const middle = ((quarter + 1 / 6) / 4) * TAU;
    a.at(onWall(middle, 0.16, 2.72), [0, 0, middle], () => a.box([2.9, 0.34, 0.09], [0, 0, 0], WALNUT, 0.03, GLAZED));
    a.tube([-0.31, -0.16, 0, 0.16, 0.31].map((side) => onWall(middle + side, 0.2, 4.78)), 0.035, BRASS, 8, POLISHED);
    for (const side of SIDES) {
      const folds = Array.from({ length: 13 }, (_, i) => ({ along: side * (0.29 - (i / 12) * 0.12), deep: 0.2 + (i % 2) * 0.07 }));
      a.sheet([4.8, 4.2, 3.4, 2.9, 2.55].map((up, row) => folds.map(({ along: turn, deep }, i) => onWall(middle + turn * (1 - row * 0.012 * (i / 12)), deep * (1 + row * 0.08), up))), onWall(middle, -30, 3.6), (row, column) => ({ color: row === 3 ? LABEL : blend(CLOTH, INK, column % 2 ? 0.16 : 0) }), 40);
    }
  }
  STAMPS.forEach((draw, i) => {
    const angle = ((i + 1 + 0.66) / 4) * TAU;
    a.at(onWall(angle, 0.05, 3.75), [0, 0, angle + Math.PI], () => {
      const outline = [[0.5, 0.62], [0.5, -0.62], [-0.5, -0.62], [-0.5, 0.62]].flatMap(([x, y], corner, all) => {
        const [toX, toY] = all[(corner + 1) % 4]! as [number, number];
        const teeth = corner % 2 ? 10 : 12;
        return Array.from({ length: teeth * 2 }, (_, k) => {
          const share = k / (teeth * 2);
          const bitten = k % 2 ? 0.94 : 1;
          return [(x! + (toX - x!) * share) * bitten, (y! + (toY - y!) * share) * bitten] as const;
        });
      });
      a.plate(outline, 0.03, [0, 0.02, 0], LABEL, 0, { turn: [UP, 0, 0] });
      draw(a);
    });
  });
}

function chalk(...lines: readonly string[]): Carver {
  const a = new Carver(9180, 0);
  for (const [i, line] of lines.entries()) a.write(line, 0.62, [0, -i * 1.05, 0.02], CHALK, [-UP, 0, 0], 0.05, LIT);
  return a;
}

function plank(a: Carver, length: number, draw: () => void): void {
  a.box([RULER.half * 2, length, RULER.thick], [0, 0, -RULER.thick / 2], MAPLE, 0.03, GLAZED);
  a.at([0, 0, 0], [0, 0, UP], () => grain(a, [length, RULER.half * 1.7], [0, 0, 0], MAPLE, 9));
  draw();
}

function flame(a: Carver, up: number, size: number): void {
  a.lathe([[0, 0], [0.7, 0.35], [1, 0.95], [0.86, 1.6], [0.42, 2.5], [0, 3.2]].map(([r, z]) => [r! * size, z! * size] as const), [0, 0, up], 0xffb040, 16, { ...LIT, foot: 0xfff0b0, smooth: 80 });
}

const OWN = {
  glass_coil: () => {
    const a = new Carver(9103, 0);
    slide(a, 84, 18);
    return a;
  },
  copper_home: () => {
    const a = new Carver(9150, 0.6);
    shell(a);
    for (let quarter = 0; quarter < 4; quarter += 1) {
      const [first, last] = quarter === 0 ? DOOR_ROWS : WINDOW_ROWS;
      const [low, high] = [BANDS[first]!, BANDS[last + 1]!];
      const at = ([radius, z]: readonly [number, number], share: number, out = 0): Vec => {
        const angle = ((quarter + share / 3) / 4) * TAU;
        return [Math.sin(angle) * (radius - SKIN / 2 + out), -Math.cos(angle) * (radius - SKIN / 2 + out), z];
      };
      const shares = [0, 0.25, 0.5, 0.75, 1];
      const between = BANDS.slice(first + 1, last + 1);
      const frame = (out: number) => [...shares.map((share) => at(low, share, out)), ...between.map((band) => at(band, 1, out)), ...shares.toReversed().map((share) => at(high, share, out)), ...between.toReversed().map((band) => at(band, 0, out))];
      a.tube(frame(0), 0.13, WALNUT, 10, { ...GLAZED, isClosed: true });
      for (const out of [-0.13, 0.13]) a.tube(frame(out), 0.035, BRASS, 6, { ...POLISHED, isClosed: true });
      if (quarter === 0) continue;
      a.tube([at(low, 0.5), at(high, 0.5)], 0.045, WALNUT, 8, GLAZED);
      const sill = [(low[0] + high[0]) / 2, (low[1] + high[1]) / 2] as const;
      a.tube(shares.map((share) => at(sill, share)), 0.045, WALNUT, 8, GLAZED);
      a.ball(0.075, at(sill, 0.5), BRASS, 2, POLISHED);
    }
    for (const [radius, z, thick] of [[4.24, 1, 0.13], [4.84, 6.4, 0.13], [1.5, 9.4, 0.13]] as const) a.tube(Array.from({ length: COLUMNS }, (_, i): Vec => [Math.cos((i / COLUMNS) * TAU) * radius, Math.sin((i / COLUMNS) * TAU) * radius, z]), thick, BRASS, 6, { ...POLISHED, isClosed: true });
    for (let i = 0; i < 16; i += 1) a.ball(0.12, [Math.sin(((i + 0.5) / 16) * TAU) * 4.72, -Math.cos(((i + 0.5) / 16) * TAU) * 4.72, 1.55], GILT, 2, POLISHED);
    furnishWalls(a);
    disc(a, HOME.radius + 0.4, 0.1, [0, 0, FLOOR - 0.14], blend(WALNUT, INK, 0.5), 48);
    for (let i = -5; i <= 5; i += 1) {
      const [x, half] = [i * 0.78, Math.sqrt(4.42 ** 2 - (Math.abs(i * 0.78) + 0.38) ** 2)];
      const wood = blend(WALNUT, i % 3 ? WHITE : 0xc98a52, 0.05 + ((i * 5 + 30) % 4) * 0.045);
      a.box([0.765, half * 2, 0.05], [x, 0, FLOOR - 0.025], wood, 0.012, GLAZED);
      a.at([x, 0, FLOOR], [0, 0, UP], () => grain(a, [half * 1.9, 0.62], [0, 0, 0], wood, 4));
      for (const end of SIDES) for (const side of SIDES) dot(a, 0.028, [x + side * 0.27, end * (half - 0.14)], IRON, lyingAt([0, 0, FLOOR + 0.003]));
    }
    [0xa8443c, 0xe2d3b0, 0x5d6f9a, 0xe2d3b0, 0xc9a45c].forEach((color, ring) => disc(a, 2.32 - ring * 0.14, 0.012 + ring * 0.003, [0, 0, FLOOR], color, 48));
    for (let i = 0; i < 72; i += 1) a.at([0, 0, 0], [0, 0, (i / 72) * TAU], () => stroke(a, [[2.3, 0], [2.44, 0]], 0.04, 0xe2d3b0, lyingAt([0, 0, FLOOR + 0.012])));
    a.tube([[0, 0, LAMP + 0.42], [0.04, 0, LAMP + 1.6], [0, 0, 9.2]], 0.022, IRON, 6);
    a.tube([[-1.3, 0, 9.2], [1.3, 0, 9.2]], 0.06, WALNUT, 8, GLAZED);
    turned(a, [[0.62, -0.16], [0.64, -0.13], [0.58, 0.05], [0.42, 0.24], [0.2, 0.36], [0.07, 0.42], [0.05, 0.5]], [0, 0, LAMP], 0x3f6f62, 32, GLAZED);
    turned(a, [[0.61, -0.15], [0.55, 0.04], [0.39, 0.22], [0.18, 0.33], [0, 0.36]], [0, 0, LAMP], 0xffe2a8, 32, LIT);
    a.ball(0.15, [0, 0, LAMP - 0.02], 0xfff0c8, 3, LIT);
    return a;
  },
  matchbox_bed: () => {
    const a = new Carver(9151, 0.4);
    for (const x of SIDES) for (const y of SIDES) a.at([x * 0.46, y * 0.94, 0], [0, 0, 0], () => {
      a.box([0.09, 0.09, 0.3], [0, 0, 0.17], blend(MAPLE, WHITE, 0.2), 0.012, { foot: MAPLE });
      a.ball(0.075, [0, 0, 0.05], CLOTH, 2, { stretch: [1, 1, 0.8] });
    });
    a.box([1.14, 2.1, 0.03], [0, 0, 0.24], TICKING, 0.006);
    for (const x of SIDES) {
      a.box([0.03, 2.1, 0.36], [x * 0.555, 0, 0.42], 0x3f6f8c, 0.006);
      a.box([0.006, 1.98, 0.17], [x * 0.572, 0, 0.42], 0x5a3a34, 0);
      for (let i = 0; i < 34; i += 1) a.quad(0.02, 0.02, [x * 0.5775, -0.95 + ((i * 0.618) % 1) * 1.9, 0.35 + ((i * 0.37) % 1) * 0.14], 0x8a6a5c, { turn: [0, 0, x * UP] });
    }
    for (const y of SIDES) a.box([1.08, 0.028, 0.42], [0, y * 1.035, 0.45], TICKING, 0.006);
    paper(a, [0.86, 0.3], flatAt([0, -1.0505, 0.45]), 0, { edge: 0.02, frame: CLOTH, face: 0xf2d9a0 });
    print(a, "GOOD NIGHT", 0.1, flatAt([0, -1.0515, 0.49]), 0, CLOTH);
    print(a, "40 MATCHES", 0.055, flatAt([0, -1.0515, 0.38]));
    a.box([1.02, 2, 0.24], [0, 0, 0.5], LABEL, 0.09, { foot: blend(LABEL, INK, 0.3) });
    for (let row = 0; row < 6; row += 1) for (let column = 0; column < 4; column += 1) a.box([0.272, 0.236, 0.075], [(column - 1.5) * 0.268, -0.9 + row * 0.232, 0.635 - Math.abs(column - 1.5) * 0.012], PATCHES[(row * 2 + column * 3) % PATCHES.length]!, 0.03);
    for (const side of SIDES) for (let row = 0; row < 6; row += 1) a.box([0.05, 0.236, 0.24], [side * 0.55, -0.9 + row * 0.232, 0.54], PATCHES[(row * 2 + (side > 0 ? 4 : 1)) % PATCHES.length]!, 0.02);
    a.box([1.1, 0.24, 0.085], [0, 0.4, 0.65], LABEL, 0.036);
    a.at([0.03, 0.75, 0.66], [0.18, 0, 0.05], () => {
      a.ball(0.36, [0, 0, 0], WHITE, 3, { stretch: [1.15, 0.6, 0.34], foot: blend(LABEL, INK, 0.25) });
      stroke(a, [[-0.17, 0.02], [-0.05, -0.015], [0.09, 0.02], [0.18, -0.01]], 0.012, blend(LABEL, INK, 0.3), lyingAt([0, 0, 0.1235]));
    });
    return a;
  },
  spool_table: () => {
    const a = new Carver(9152, 0.4);
    const rim = (z: number) => turned(a, [[0, 0], [0.56, 0], [0.62, 0.02], [0.635, 0.05], [0.62, 0.08], [0.56, 0.1], [0, 0.1]], [0, 0, z], MAPLE, 36, GLAZED);
    rim(0);
    rim(0.7);
    turned(a, Array.from({ length: 31 }, (_, i) => [0.425 + Math.abs(Math.sin((i / 30) * Math.PI * 10)) * 0.032, 0.1 + (i / 30) * 0.6] as const), [0, 0, 0], CLOTH, 24, { smooth: 80 });
    a.tube(Array.from({ length: 13 }, (_, i): Vec => [Math.cos(i * 0.26) * (0.46 + i * 0.022), Math.sin(i * 0.26) * (0.46 + i * 0.022), Math.max(0.025, 0.4 - i * 0.04)]), 0.018, CLOTH, 6);
    grain(a, [1, 0.8], [0, 0, 0.8], MAPLE, 7);
    a.at([0.16, -0.16, 0.8], [0, 0, 0.3], () => {
      for (const side of SIDES) {
        a.at([side * 0.115, 0, 0.03], [0, side * 0.12, 0], () => a.box([0.22, 0.3, 0.035], [0, 0, 0], LABEL, 0.008));
        for (let i = 0; i < 6; i += 1) stroke(a, [[side * 0.04, 0.1 - i * 0.036], [side * (0.13 + ((i * 7) % 4) * 0.02), 0.1 - i * 0.036]], 0.007, INK, lyingAt([0, 0, 0.0495]));
      }
      a.box([0.47, 0.33, 0.014], [0, 0, 0.007], CLOTH, 0.004);
      a.box([0.022, 0.42, 0.004], [0.02, -0.04, 0.052], 0xc9a45c);
    });
    turned(a, [[0, 0], [0.13, 0], [0.15, 0.012], [0.145, 0.03], [0.12, 0.022], [0.05, 0.03], [0.034, 0.05], [0.046, 0.075], [0.034, 0.1], [0.05, 0.125], [0.066, 0.15], [0.05, 0.155]], [-0.28, 0.16, 0.8], BRASS, 24, POLISHED);
    a.ring(0.045, 0.012, [-0.42, 0.22, 0.83], BRASS, 16, 6, [0, 0, 0]);
    a.cylinder(0.045, 0.14, [-0.28, 0.16, 0.945], WAX, 0.012, 16);
    a.at([-0.28, 0.16, 0], [0, 0, 0], () => flame(a, 1.085, 0.04));
    return a;
  },
  coat_pin: () => {
    const a = new Carver(9153, 0.4);
    a.cylinder(0.03, 1.9, [0, 0, 0], 0xc3c8cd, 0, 14, POLISHED);
    a.ball(0.13, [0, 0, 1.97], 0x2fa38c, 3, GLAZED);
    turned(a, [[0, 0], [0.33, 0], [0.35, 0.02], [0.34, 0.09], [0.32, 0.11], [0, 0.115]], [0, 0, 0], 0xb98a5a, 32);
    for (let i = 0; i < 16; i += 1) a.ball(0.014 + (i % 3) * 0.004, [Math.cos(i * 2.4) * (0.06 + i * 0.016), Math.sin(i * 2.4) * (0.06 + i * 0.016), 0.112], 0x8a6238, 1, { stretch: [1, 1, 0.3] });
    const wool = 0xe9e4d6;
    const hem = Array.from({ length: 33 }, (_, i) => (i / 32) * TAU - UP + 0.09);
    const skirt = ([[0.62, 0.37], [0.8, 0.345], [1.05, 0.3], [1.28, 0.27], [1.45, 0.265], [1.56, 0.2], [1.62, 0.1]] as const).map(([z, r], row) => hem.map((angle, i): Vec => {
      const fold = 1 + Math.sin(i * 1.55) * 0.05 * Math.max(0, 1 - row / 3);
      return [Math.cos(angle) * r * fold, Math.sin(angle) * r * 0.58 * fold, z];
    }));
    a.sheet(skirt, [0, 0, 1.1], (row) => ({ color: row === 0 ? blend(wool, INK, 0.08) : wool }), 70);
    for (const side of SIDES) {
      a.tube([[side * 0.2, 0, 1.52], [side * 0.29, -0.01, 1.42], [side * 0.345, -0.03, 1.18], [side * 0.35, -0.06, 0.94]], 0.072, wool, 14);
      a.ring(0.074, 0.014, [side * 0.35, -0.058, 0.95], blend(wool, INK, 0.12), 14, 6, [0.1, 0, 0]);
      a.at([side * 0.075, -0.172, 1.43], [0.16, side * 0.42, 0], () => a.box([0.075, 0.014, 0.24], [0, 0, 0], blend(wool, WHITE, 0.4), 0.005));
      a.box([0.13, 0.012, 0.022], [side * 0.16, -0.188, 0.93], blend(wool, INK, 0.14), 0.004, { turn: [0, 0, side * 0.45] });
    }
    a.ring(0.115, 0.03, [0, 0, 1.6], blend(wool, WHITE, 0.4), 20, 8);
    for (const z of [0.82, 0.99, 1.16, 1.31]) a.at([0.03, -0.206 + (z - 0.82) * 0.09, z], [UP, 0, 0], () => {
      turned(a, [[0.026, 0], [0.027, 0.006], [0.021, 0.009], [0, 0.006]], [0, 0, 0], 0x6b4a34, 14, GLAZED);
    });
    a.tube([[-0.12, 0.02, 1.62], [0, -0.13, 1.6], [0.13, -0.02, 1.62], [0.02, 0.12, 1.63]], 0.045, CLOTH, 8, { isClosed: true });
    a.sheet([[0, 1.6], [0.02, 1.35], [-0.01, 1.1], [0.01, 0.98]].map(([sway, z]): Vec[] => [-0.06, 0, 0.06].map((x): Vec => [0.09 + x + sway!, -0.215 + (x === 0 ? -0.018 : 0), z!])), [0.09, 1, 1.3], (row) => ({ color: row === 2 ? LABEL : CLOTH }), 60);
    return a;
  },
  candle_end: () => {
    const a = new Carver(9165, 0.2);
    turned(a, [[0, 0], [0.36, 0], [0.42, 0.012], [0.4, 0.035], [0.3, 0.05], [0.25, 0.09], [0.24, 0.16], [0.24, 1.2], [0.232, 1.27], [0.21, 1.295], [0.18, 1.285], [0.12, 1.25], [0, 1.24]], [0, 0, 0], WAX, 32, { ...GLAZED, foot: blend(WAX, INK, 0.12) });
    a.tube(Array.from({ length: 41 }, (_, i): Vec => [Math.cos((i / 40) * TAU * 2.5) * 0.236, Math.sin((i / 40) * TAU * 2.5) * 0.236, 0.1 + (i / 40) * 1.1]), 0.026, 0xd9536a, 7, GLAZED);
    for (const [turn, from, to] of [[0.4, 1.28, 0.72], [1.7, 1.28, 0.95], [2.2, 1.28, 0.42], [4.1, 1.28, 0.8], [5.3, 1.28, 0.6]] as const) {
      a.tube([[Math.cos(turn) * 0.215, Math.sin(turn) * 0.215, from], [Math.cos(turn) * 0.25, Math.sin(turn) * 0.25, from - 0.05], [Math.cos(turn) * 0.252, Math.sin(turn) * 0.252, to]], 0.026, WAX, 7, GLAZED);
      a.ball(0.037, [Math.cos(turn) * 0.253, Math.sin(turn) * 0.253, to], WAX, 2, { ...GLAZED, stretch: [1, 1, 1.4] });
    }
    a.tube([[0, 0, 1.23], [0, 0, 1.36], [0.012, 0, 1.42], [0.035, 0, 1.45]], 0.014, INK, 6);
    flame(a, 1.37, 0.085);
    return a;
  },
  thimble: () => {
    const a = new Carver(9154, 0.3);
    turned(a, [[0.6, 0.015], [0.63, 0], [0.7, 0.01], [0.715, 0.05], [0.7, 0.1], [0.655, 0.13], [0.645, 0.2], [0.655, 0.22], [0.64, 0.24], [0.605, 0.5], [0.565, 0.85], [0.52, 1.1], [0.45, 1.25], [0.33, 1.34], [0.18, 1.385], [0, 1.4]], [0, 0, 0], BRASS, 44, POLISHED);
    turned(a, [[0.6, 0.015], [0.59, 0.3], [0.54, 0.85], [0.42, 1.2], [0, 1.34]], [0, 0, 0], 0x6e5324, 32);
    const wall = radiusOf([[0.64, 0.24], [0.605, 0.5], [0.565, 0.85], [0.52, 1.1], [0.45, 1.25]], 0.001);
    for (let row = 0; row < 8; row += 1) {
      const up = 0.32 + row * 0.108;
      for (let i = 0; i < 26; i += 1) a.at([0, 0, up], [0, 0, ((i + (row % 2) / 2) / 26) * TAU], () => dot(a, 0.034, [0, 0], 0x7d5c24, { spotOf: (across, over) => [wall(up + over) + 0.003, across, up + over], behind: [0, 0, up] }));
    }
    return a;
  },
  foam: () => {
    const a = new Carver(9155, 0.1);
    for (let i = 0; i < 26; i += 1) {
      const [turn, away, size] = [i * 2.4, Math.sqrt(i / 26) * 0.95, 0.32 - (i / 26) * 0.2 + (i % 4) * 0.025];
      a.ball(size, [Math.cos(turn) * away, Math.sin(turn) * away, size * 0.45], [0xf2fbff, 0xdff0fa, 0xeef0ff][i % 3]!, size > 0.24 ? 3 : 2, { ...GLAZED, foot: 0xb5d3e6 });
    }
    return a;
  },
  great_bubble: () => {
    const a = new Carver(9156, 0);
    const arc = (radius: number, turn: number, from: number, to: number): Vec[] => Array.from({ length: 11 }, (_, i): Vec => {
      const lift = from + (i / 10) * (to - from);
      return [Math.cos(turn) * Math.cos(lift) * radius, Math.sin(turn) * Math.cos(lift) * radius, 1.2 + Math.sin(lift) * radius];
    });
    for (const [turn, from, to, thick, color] of [[-1.1, 0.35, 1.05, 0.036, 0xffffff], [-0.95, 0.5, 0.95, 0.018, 0xffd3ec], [2.1, -0.5, 0.1, 0.022, 0xc9fff0], [2.25, -0.4, 0.2, 0.016, 0xffe9b8], [0.4, -0.35, -0.05, 0.02, 0xd3d8ff]] as const) a.tube(arc(1.31, turn, from, to), thick, color, 6, LIT);
    a.ball(0.055, [Math.cos(-1.1) * 1.31 * Math.cos(0.18), Math.sin(-1.1) * 1.31 * Math.cos(0.18), 1.2 + Math.sin(0.18) * 1.31], WHITE, 2, LIT);
    for (let i = 0; i < 30; i += 1) {
      const [turn, size] = [(i / 30) * TAU, 0.08 + (i % 4) * 0.022];
      a.ball(size, [Math.cos(turn) * 0.98, Math.sin(turn) * 0.98, 0.29 - (i % 2) * 0.03], i % 3 ? 0xf2fbff : 0xdfe8ff, 2, { ...GLAZED, foot: 0xb5d3e6 });
    }
    turned(a, [[1, 0.27], [0.98, 0.31], [0.6, 0.322], [0, 0.325]], [0, 0, 0], 0xd3eef8, 36, { ...GLAZED, foot: 0xa9d2e6 });
    return a;
  },
  cricket: () => {
    const a = new Carver(9157, 0.2);
    a.lathe([[0, -0.44], [0.07, -0.42], [0.13, -0.32], [0.165, -0.18], [0.185, -0.02], [0.2, 0.14], [0.19, 0.26], [0, 0.28]], [0, 0.1, 0.34], HIDE, 18, { ...GLAZED, smooth: 60, turn: [UP, 0, 0] });
    for (let i = 0; i < 5; i += 1) a.ring(0.198 - i * 0.012 - (i > 2 ? (i - 2) * 0.022 : 0), 0.011, [0, 0.06 + i * 0.1, 0.34], BELLY, 18, 5, [UP, 0, 0]);
    a.ball(0.2, [0, -0.17, 0.39], blend(HIDE, BELLY, 0.3), 3, { ...GLAZED, stretch: [1.02, 0.75, 1] });
    a.ball(0.19, [0, -0.38, 0.4], BELLY, 3, { ...GLAZED, stretch: [1, 0.85, 1.05] });
    a.tube([[-0.1, -0.53, 0.33], [0, -0.555, 0.305], [0.1, -0.53, 0.33]], 0.012, HIDE, 5);
    for (const side of SIDES) {
      a.ball(0.066, [side * 0.128, -0.49, 0.47], 0x1a1714, 3, GLAZED);
      a.ball(0.017, [side * 0.138, -0.548, 0.497], WHITE, 1, LIT);
      a.ball(0.2, [side * 0.09, 0.16, 0.45], blend(HIDE, BELLY, 0.4), 3, { ...GLAZED, stretch: [0.5, 1.9, 0.42], turn: [-0.08, 0, 0] });
      for (const vein of [-0.03, 0.03]) a.tube([[side * 0.12 + vein, -0.12, 0.525], [side * 0.13 + vein, 0.16, 0.538], [side * 0.11 + vein * 0.4, 0.42, 0.51]], 0.006, HIDE, 4);
      a.tube([[side * 0.07, -0.5, 0.56], [side * 0.14, -0.7, 0.78], [side * 0.24, -0.93, 0.86], [side * 0.36, -1.12, 0.76]], 0.009, HIDE, 5);
      a.tube([[side * 0.17, 0.08, 0.32], [side * 0.26, 0.25, 0.56], [side * 0.36, 0.5, 0.8]], 0.05, BELLY, 8, GLAZED);
      a.ball(0.042, [side * 0.363, 0.505, 0.802], HIDE, 2, GLAZED);
      a.tube([[side * 0.363, 0.505, 0.8], [side * 0.385, 0.66, 0.38], [side * 0.4, 0.78, 0.03], [side * 0.42, 0.92, 0.015]], 0.02, blend(BELLY, HIDE, 0.4), 6, GLAZED);
      for (let i = 0; i < 4; i += 1) a.box([0.008, 0.05, 0.008], [side * (0.372 + i * 0.006), 0.6 + i * 0.043, 0.6 - i * 0.115], HIDE, 0, { turn: [0.5, 0, 0] });
      for (const y of [-0.32, -0.08]) {
        a.tube([[side * 0.15, y, 0.3], [side * 0.29, y - 0.03, 0.42], [side * 0.38, y - 0.06, 0.34]], 0.024, BELLY, 6, GLAZED);
        a.tube([[side * 0.38, y - 0.06, 0.34], [side * 0.45, y - 0.09, 0.03], [side * 0.5, y - 0.15, 0.015]], 0.014, HIDE, 5);
      }
    }
    return a;
  },
  ruler_ramp: () => {
    const a = new Carver(9158, 0.3);
    const length = straight([RAMP_WAY[0], RAMP_WAY[1]]) + 0.3;
    plank(a, length, () => {
      for (let i = 1; i * 0.4 < length; i += 1) {
        const y = -length / 2 + i * 0.4;
        a.box([i % 5 ? 0.3 : 0.62, 0.03, 0.006], [RULER.half - (i % 5 ? 0.15 : 0.31), y, 0], IRON);
        if (i % 5 === 0) print(a, String(i / 5), 0.34, lyingAt([-0.15, y, 0.004]), 0, IRON);
      }
      a.box([0.05, length, 0.05], [RULER.half - 0.02, 0, -0.022], BRASS, 0.008, POLISHED);
      disc(a, 0.13, 0.004, [-0.42, length / 2 - 0.42, 0.002], INK, 24);
      a.ring(0.135, 0.022, [-0.42, length / 2 - 0.42, 0.006], BRASS, 24, 6);
    });
    return a;
  },
  match_ramp: () => {
    const a = new Carver(9159, 0.3);
    const length = straight([RAMP_WAY[1], RAMP_WAY[2]]) + 0.2;
    for (let i = -2; i <= 2; i += 1) {
      const wood = blend(MAPLE, WHITE, 0.2 + Math.abs(i % 2) * 0.12);
      const isBurnt = i === 1;
      a.box([0.28, length, 0.2], [i * 0.31, 0, -0.1], wood, 0.03);
      a.at([i * 0.31, 0, 0], [0, 0, UP], () => grain(a, [length * 0.94, 0.22], [0, 0, 0], wood, 4));
      if (isBurnt) a.box([0.286, 0.42, 0.206], [i * 0.31, 0.21 - length / 2, -0.1], 0x3a2c26, 0.03);
      a.ball(0.2, [i * 0.31, -length / 2 - 0.06, -0.09], isBurnt ? 0x2b2523 : 0xb8392c, 3, { stretch: [0.95, 1.4, 0.9], rough: isBurnt ? 0.16 : 0.04 });
    }
    return a;
  },
  pepper_bed: () => {
    const a = new Carver(9160, 0.4);
    const top = BOWL.floor;
    disc(a, BOWL.radius + 0.16, 0.5, [0, 0, top - 0.52], 0x7e2a1e, 28);
    for (let i = 0; i < 46; i += 1) {
      const [turn, away] = [i * 2.4, Math.sqrt((i + 0.5) / 46) * 2.9];
      a.ball(0.2 + (i % 3) * 0.05, [Math.cos(turn) * away, Math.sin(turn) * away, top - 0.09], [0x9c3a26, 0x5f2018, 0xb8543a][i % 3]!, 2, { stretch: [1.2, 0.9, 0.5], turn: [0, 0, i], rough: 0.14, foot: 0x3f1710 });
    }
    return a;
  },
  ember_bed: () => {
    const a = new Carver(9161, 0);
    disc(a, BOWL.radius + 0.1, 0.02, [0, 0, 0], 0xff7a3a, 28, 0, PAINTED);
    return a;
  },
  clamp: () => {
    const a = new Carver(9162, 0.3);
    const length = straight(LANDING);
    a.box([1.7, length + 0.5, 0.22], [0, 0, -0.11], WALNUT, 0.04, GLAZED);
    a.at([0, 0, 0], [0, 0, UP], () => grain(a, [length + 0.3, 1.5], [0, 0, 0], WALNUT, 11));
    for (const side of SIDES) {
      a.box([0.14, length + 0.5, 0.18], [side * 0.86, 0, 0.05], BRASS, 0.03, POLISHED);
      a.tube([[side * 0.86, length / 2 + 0.1, 0], [side * 1.5, length / 2 + 0.4, 0.5], [side * 1.32, length / 2 + 0.7, 1.4]], 0.1, BRASS, 12, POLISHED);
    }
    return a;
  },
  night_shop: () => {
    const a = new Carver(9164, 0.6);
    const { halfWidth, back, front, height } = ROOM;
    const [wide, deep, middle] = [halfWidth * 2, front - back, -(front + back) / 2];
    for (let i = 0; i < 12; i += 1) for (let k = 0; k < 13; k += 1) a.quad(0.48, 0.46, [-halfWidth + (i + 0.5) * 0.5, -front + (k + 0.5) * 0.48, 0], (i + k) % 2 ? 0x3f5f57 : 0x9db0a6, { turn: [-UP, 0, 0] });
    a.box([wide, deep, 0.06], [0, middle, height + 0.03], 0x4c5a62);
    for (let i = 0; i < 5; i += 1) a.box([0.14, deep, 0.12], [(i - 2) * 1.25, middle, height - 0.06], WALNUT, 0.01);
    a.box([wide, 0.08, height], [0, -back + 0.04, height / 2], 0x6f8c86);
    for (const side of SIDES) a.box([0.08, deep, height], [side * (halfWidth + 0.04), middle, height / 2], 0x6f8c86);
    a.box([wide, 0.08, 0.5], [0, -front - 0.04, 0.25], PINE);
    a.box([wide, 0.08, 0.42], [0, -front - 0.04, height - 0.21], PINE);
    a.quad(wide, 1.9, [0, -front - 0.03, 1.45], MOONLIT, { ...LIT, turn: [0, 0, Math.PI] });
    a.at([1.35, -front - 0.026, 2.05], [-UP, 0, 0], () => disc(a, 0.17, 0.002, [0, 0, 0], 0xf4f8ff, 32, 0, LIT));
    for (const [x, w, h] of [[-2.6, 0.7, 0.75], [-1.75, 0.9, 1.05], [-0.85, 0.8, 0.8], [0, 0.85, 0.95], [0.9, 0.85, 0.7], [1.8, 0.9, 0.9], [2.65, 0.7, 0.65]] as const) {
      a.box([w, 0.006, h], [x, -front - 0.022, 0.5 + h / 2], 0x6f8fd0, 0, LIT);
      a.plate([[-w / 2, 0], [w / 2, 0], [0, 0.34]], 0.006, [x, -front - 0.019, 0.5 + h], 0x6484c6, 0, { ...LIT, turn: [UP, 0, 0] });
      for (const side of SIDES) for (const up of [0.24, 0.52]) if ((Math.round(x * 10) + up * 100 + side) % 3) a.box([0.12, 0.006, 0.16], [x + side * w * 0.22, -front - 0.017, 0.5 + up], (Math.round(x * 20) + side) % 4 ? 0x8fabe6 : 0xffdf9a, 0, LIT);
    }
    for (let i = 0; i <= 6; i += 1) a.box([0.07, 0.1, 1.9], [(i - 3) * (wide / 6), -front, 1.45], PINE, 0.012, GLAZED);
    a.box([wide, 0.1, 0.06], [0, -front, 1.7], PINE, 0.012, GLAZED);
    a.box([wide, 0.22, 0.05], [0, -front + 0.06, 0.52], WALNUT, 0.012, GLAZED);
    for (const side of SIDES) {
      a.box([0.04, deep, 0.14], [side * (halfWidth - 0.02), middle, 0.07], PINE, 0.01, GLAZED);
      a.box([0.05, deep, 0.06], [side * (halfWidth - 0.02), middle, 0.98], PINE, 0.012, GLAZED);
      a.box([0.09, deep, 0.09], [side * (halfWidth - 0.03), middle, height - 0.05], blend(PINE, WHITE, 0.2), 0.02);
    }
    return a;
  },
  chalk_back: () => chalk("WELCOME BACK"),
  chalk_still: () => chalk("BE STILL"),
  chalk_round: () => chalk("ROUND", "AND ROUND"),
} as const satisfies Recipes;

const { counter_segment, still_kettle, phial_wall, drawer_chest, jar_shelf, globe_lamp } = FURNITURE;
const { counter_jar, jar_label_0, jar_label_1, jar_label_2, jar_label_3, jar_label_4, jar_label_5, jar_label_6, jar_label_7, jar_label_8, marble_mortar, stone_pestle, flask_stand, flask_liquid, coil_drop, phial, shelf_jar, shelf_bottle, show_globe, puff, music_note } = WARES;

export const MODELS: Recipes = {
  counter_segment, still_kettle, phial_wall, drawer_chest, jar_shelf, globe_lamp,
  counter_jar, jar_label_0, jar_label_1, jar_label_2, jar_label_3, jar_label_4, jar_label_5, jar_label_6, jar_label_7, jar_label_8, marble_mortar, stone_pestle, flask_stand, flask_liquid, coil_drop, phial, shelf_jar, shelf_bottle, show_globe, puff, music_note,
  ...OWN,
};
