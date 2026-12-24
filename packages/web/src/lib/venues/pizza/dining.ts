import { Carver } from "../../world/carver.ts";
import { blend, type Vec } from "../../world/sculptor.ts";
import { BRASS, LIT, OAK, WALNUT } from "../../world/shopJoinery.ts";
import { enlarged, GLOSSY, SMALL } from "../kitchen/ingredients.ts";
import { on, stand } from "../kitchen/stand.ts";
import type { Piece, Room } from "../venue.ts";
import { DINING, PASS, PIANO, RACK } from "./sizes.ts";

const LINEN = 0xf4ead8;
const PINK = 0xdf9b88;
const RED = 0xb83c30;
const FROM_WALL = 1.05;
const TWO_ROWS_FROM = 5.5;

const diningTable = (): Carver => {
  const a = new Carver(1701, 0.35);
  const { width, depth, top } = DINING;
  for (const side of [-1, 1]) {
    a.box([0.07, 0.07, top - 0.1], [side * (width / 2 - 0.17), 0, (top - 0.1) / 2 + 0.05], WALNUT, 0.012, GLOSSY);
    a.box([0.08, depth - 0.16, 0.055], [side * (width / 2 - 0.17), 0, 0.03], WALNUT, 0.014, GLOSSY);
    a.box([0.07, depth - 0.14, 0.05], [side * (width / 2 - 0.17), 0, top - 0.06], WALNUT, 0.01, GLOSSY);
  }
  a.box([width - 0.36, 0.035, 0.07], [0, 0, 0.24], WALNUT, 0.008, GLOSSY);
  a.box([width - 0.03, depth - 0.03, 0.035], [0, 0, top - 0.02], OAK, 0.008);
  const hem = (x: number, y: number): number => top - 0.15 + 0.012 * Math.sin(x * 21) + 0.012 * Math.sin(y * 24);
  const skirt = Array.from({ length: 41 }, (_, i): Vec => {
    const along = (i / 40) * 4;
    const [side, t] = [Math.floor(along) % 4, along % 1];
    const [x, y] = ([[t - 0.5, -0.5], [0.5, t - 0.5], [0.5 - t, 0.5], [-0.5, 0.5 - t]] as const)[side]!;
    return [x * width, y * depth, top];
  });
  a.sheet([skirt, skirt.map(([x, y]): Vec => [x * (1.012 + 0.006 * Math.sin(y * 40 + x * 30)), y * (1.02 + 0.01 * Math.sin(x * 34)), hem(x, y)])], [0, 0, top - 0.07], (_, column) => ({ color: column % 2 ? PINK : LINEN }), 30);
  a.box([width, depth, 0.004], [0, 0, top - 0.001], LINEN);
  const lines = (length: number): number[] => Array.from({ length: Math.round(length / 0.13) }, (_, i) => (i + 0.5 - Math.round(length / 0.13) / 2) * 0.13);
  const flat: Vec = [-Math.PI / 2, 0, 0];
  for (const x of lines(width)) a.quad(0.065, depth, [x, 0, top + 0.0025], PINK, { turn: flat });
  for (const y of lines(depth)) a.quad(width, 0.065, [0, y, top + 0.004], PINK, { turn: flat });
  for (const x of lines(width)) for (const y of lines(depth)) a.quad(0.065, 0.065, [x, y, top + 0.0055], RED, { turn: flat });
  return a;
};

const diningBench = (): Carver => {
  const a = new Carver(1702, 0.3);
  const { width, seat } = DINING;
  for (const y of [-0.075, 0.075]) a.box([width - 0.06, 0.14, 0.035], [0, y, seat - 0.018], blend(OAK, 0x9a6b3f, y > 0 ? 0.3 : 0.12), 0.01, GLOSSY);
  for (const side of [-1, 1]) {
    for (const y of [-0.1, 0.1]) a.box([0.045, 0.045, seat - 0.03], [side * (width / 2 - 0.16), y * 1.15, (seat - 0.03) / 2], WALNUT, 0.008, { ...GLOSSY, turn: [y * 0.6, 0, 0] });
    a.box([0.045, 0.27, 0.045], [side * (width / 2 - 0.16), 0, seat - 0.055], WALNUT, 0.006, GLOSSY);
  }
  a.box([width - 0.32, 0.03, 0.05], [0, 0, seat - 0.09], WALNUT, 0.006, GLOSSY);
  return a;
};

const candleBottle = (): Carver => {
  const a = enlarged(1703, 0.06);
  a.lathe([[0.03, 0], [0.047, 0.005], [0.05, 0.02], [0.05, 0.1], [0.036, 0.145], [0.016, 0.175], [0.0145, 0.225], [0.017, 0.228], [0.017, 0.236]], [0, 0, 0], 0x35614a, 18, { ...GLOSSY, isOpen: true });
  a.lathe([[0.052, 0.012], [0.053, 0.05], [0.05, 0.09]], [0, 0, 0], 0xc79a5e, 18, { isOpen: true });
  for (let i = 0; i < 4; i += 1) a.ring(0.0525, 0.0022, [0, 0, 0.02 + i * 0.02], 0xa87c44, 18, 3);
  a.lathe([[0.022, 0.215], [0.021, 0.238], [0.0105, 0.244], [0.0105, 0.31], [0.006, 0.314], [0, 0.311]], [0, 0, 0], 0xf6ead2, 12, { isOpen: true });
  for (let i = 0; i < 7; i += 1) {
    const [turn, long] = [i * 0.9, 0.03 + ((i * 5) % 7) * 0.012];
    a.tube([[Math.cos(turn) * 0.018, Math.sin(turn) * 0.018, 0.238], [Math.cos(turn) * 0.021, Math.sin(turn) * 0.021, 0.222], [Math.cos(turn) * 0.0185, Math.sin(turn) * 0.0185, 0.236 - long]], 0.0042, 0xf6ead2, 5);
  }
  a.lathe([[0.002, 0.312], [0.0065, 0.323], [0.004, 0.338], [0, 0.352]], [0, 0, 0], 0xffb43c, 8, { ...LIT, isOpen: true });
  return a;
};

const chiliShaker = (): Carver => {
  const a = enlarged(1704, 0.05);
  a.lathe([[0.024, 0], [0.028, 0.004], [0.027, 0.05], [0.023, 0.068]], [0, 0, 0], 0xb93a26, 14, { ...GLOSSY, isOpen: true });
  a.lathe([[0.0285, 0.05], [0.024, 0.07]], [0, 0, 0], 0xe8e2d4, 14, { ...GLOSSY, isOpen: true });
  a.lathe([[0.026, 0.068], [0.026, 0.082], [0.018, 0.092], [0, 0.095]], [0, 0, 0], BRASS, 14, GLOSSY);
  for (let i = 0; i < 6; i += 1) a.lathe([[0.0022, 0], [0, 0.0005]], [Math.cos(i * 1.05) * 0.01, Math.sin(i * 1.05) * 0.01, 0.0935], 0x3a2a20, 5, { isOpen: true });
  return a;
};

export const DINING_MODELS = { dining_table: diningTable, dining_bench: diningBench, candle_bottle: candleBottle, chili_shaker: chiliShaker } as const;

function layTable(across: number, deep: number, sides: readonly (1 | -1)[]): Piece[] {
  const table = stand("dining_table", across, deep);
  const lay = (asset: string, x: number, inward: number, turn: number): Piece => on(table, asset, x, inward, DINING.top + 0.006, { turn, scale: SMALL });
  return [
    table,
    lay("candle_bottle", 0.04, 0.03, deep),
    lay("chili_shaker", -0.12, -0.06, 0.5),
    ...sides.map((side) => stand("dining_bench", across, deep + side * DINING.apart, 0, side > 0 ? Math.PI : 0)),
  ];
}

const QUARTER = Math.PI / 2;
const FIRST_ROW = 2.2;
const HALF_TABLE = 0.78;
const PASS_FROM_KITCHEN = 0.45;
const CAPSULES = [0x7a1f2a, 0x2f5a4c, 0xc9a053, 0x35507a] as const;

function layWines(rack: Piece): Piece[] {
  const [across, up] = [(RACK.width - 0.06) / RACK.columns, (RACK.height - 0.06) / RACK.rows];
  return Array.from({ length: RACK.columns * RACK.rows }, (_, i) => i).filter((i) => (i * 5) % 7 > 1).map((i) =>
    on(rack, "wine_bottle", -RACK.width / 2 + 0.03 + ((i % RACK.columns) + 0.5) * across, RACK.depth / 2 - 0.02, 0.03 + 0.044 + Math.floor(i / RACK.columns) * up, { turn: rack.turn!, pitch: QUARTER, tint: CAPSULES[Math.floor(i / RACK.columns) % CAPSULES.length]! }));
}

function setPass(halfWidth: number, deep: number): Piece[] {
  const count = halfWidth > TWO_ROWS_FROM ? 3 : 2;
  const spots = [-1, 1].flatMap((side) => Array.from({ length: count }, (_, i) => side * (halfWidth - PASS.width / 2 - 0.02 - i * PASS.width)));
  const inner = halfWidth - 0.02 - count * PASS.width;
  return [
    ...spots.map((across) => stand("pass", across, deep)),
    ...[spots[0]! - 0.1, spots[count]! + 0.2].flatMap((across, side) => Array.from({ length: 7 - side * 2 }, (_, i) => stand("dinner_plate", across + (i % 2) * 0.003, deep + 0.04, PASS.top + i * 0.0085, i * 0.9))),
    ...[-1, 1].flatMap((side) => [stand("garlic_string", side * (inner + 0.36), deep - 0.07, PASS.beam - 0.05, side), stand("pepper_string", side * (inner + 0.22), deep - 0.07, PASS.beam - 0.05, side * 2)]),
  ];
}

export const pianoIn = (pieces: readonly Piece[]): Piece | undefined => pieces.find(({ asset }) => asset === "piano");

export function furnishDining({ halfWidth, doorX, height }: Room, spare: number): Piece[] {
  if (spare < 2) return layTable(-Math.sign(doorX) * (halfWidth - FROM_WALL), 0.72, [1]);
  const quiet = -Math.sign(doorX);
  const columns = [-1, 1].flatMap((side) => [side * (halfWidth - 1.3), ...(halfWidth > TWO_ROWS_FROM ? [side * (halfWidth - 3.9)] : [])]);
  const room = spare + 0.2 - HALF_TABLE - FIRST_ROW;
  const rows = 1 + Math.floor(room / DINING.pitch);
  const rowAt = (row: number) => FIRST_ROW + (room - (rows - 1) * DINING.pitch) / 2 + row * DINING.pitch;
  const onWall = (asset: string, side: number, away: number, deep: number, up: number, roll = 0) => stand(asset, side * (halfWidth - away), deep, up, -side * QUARTER, { roll });
  const piano = onWall("piano", quiet, PIANO.depth / 2 + 0.03, 1.75, 0);
  const rack = onWall("wine_rack", -quiet, RACK.depth / 2 + 0.03, rowAt(1), 1.28);
  const lengths = Math.floor((spare - 1) / 2);
  const lights = Math.round(halfWidth);
  return [
    ...Array.from({ length: rows }, (_, row) => columns.flatMap((across) => (row === 0 && Math.sign(across) === quiet && Math.abs(across) > halfWidth - 2 ? [] : layTable(across, rowAt(row), [-1, 1])))).flat(),
    piano,
    on(piano, "piano_stool", 0, -PIANO.away, 0, { turn: piano.turn! }),
    rack,
    ...layWines(rack),
    onWall("dresser", -quiet, 0.24, rowAt(0) + DINING.pitch / 2, 0),
    onWall("wedding", -quiet, 0.02, rowAt(0) + DINING.pitch / 2 - 0.05, 1.62, 0.012),
    onWall("boat", quiet, 0.02, 2.02, 1.62, -0.02),
    onWall("family_oven", quiet, 0.02, rowAt(1) - 0.1, 1.6, 0.01),
    ...Array.from({ length: lengths }, (_, i) => stand("runner", 0, 1.15 + (spare - 1.2 - lengths * 2) / 2 + 1 + i * 2)),
    ...[1.2, 3.3, 5.4].filter((deep) => deep < spare).flatMap((deep) => Array.from({ length: lights }, (_, i) => stand("festoon", ((i + 0.5) / lights * 2 - 1) * halfWidth, deep, height - 0.02, 0, { scale: [halfWidth / lights, 1, 1] }))),
    ...setPass(halfWidth, spare + PASS_FROM_KITCHEN),
  ];
}
