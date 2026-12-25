import type { Held } from "./chores.ts";
import { DYES } from "./dye.ts";
import { CORAL, POWDERS, SAGE } from "./palette.ts";
import type { Piece } from "../venue.ts";
import { BAR, HINGE, INSIDE, LINES, PORTHOLES, RAIL, ROOM, STAND, WASHERS, WET, WHEEL } from "./sizes.ts";
import { CYCLE, drumAngle, foamAt, phaseAt, pressAt, rattleAt } from "./washCycle.ts";
import type { Vec } from "../../world/sculptor.ts";

const QUARTER = Math.PI / 2;
const LUMPS = 6;
const FOAMS = 4;
const FLOOR_FOAMS = 9;
const DOOR_OPEN = 1.9;
const DRUM_AT = 0.1;
const OVERFLOWS = 1.2;
const RAIL_DYES = [0, 6, 8, 11, 5, 1, 9, 3] as const;
const CHILDREN = 0.54;
const PUSH = { reach: 0.75, tilt: 0.62 } as const;
const TIER = { from: INSIDE.side - STAND.tiers * STAND.tread, into: STAND.from + STAND.length / 2 } as const;
export const POWDER_NAMES = ["rose", "mint", "sun"] as const;
const SHEETS = LINES.into.flatMap((into, row) => [0, 1].map((i) => ({ x: LINES.from + 0.66 + i * 1.2, into, dye: [5, 0, 0, 8, 3, 0][row * 2 + i]! })));

export interface Wash {
  readonly since: number;
  readonly load: readonly number[];
  readonly soap: number;
  readonly dyed: number;
}

function stand(asset: string, x: number, into: number, up = 0, turn = 0, tint = 0xffffff, size = 1): Piece {
  return { asset, at: [x, up, -into], turn, tint, scale: [size, size, size] };
}

const TABLE = { x: 3, into: 1.12, half: 1.5 } as const;
const TROLLEY = { x: 1.55, into: 8.25, turn: 0.5 } as const;
const REST = { x: -0.9, into: 5.1 } as const;
const BESIDE = { door: 1.5, things: 0.5 } as const;
const AT_THE_WINDOW = [2.1, -2.1, 0, 4.5, -4.5] as const;

const tableAt = (doorX: number): number => (doorX > 0 ? -TABLE.x : TABLE.x);
const freeAtTheWindow = (doorX: number): readonly number[] => AT_THE_WINDOW.filter((x) => Math.abs(x - doorX) > BESIDE.door && Math.abs(x - tableAt(doorX)) > TABLE.half + BESIDE.things);
export const pileSpots = (doorX: number): readonly (readonly [across: number, into: number])[] => [[freeAtTheWindow(doorX)[0]!, 1.1], [TROLLEY.x, TROLLEY.into], [REST.x + 0.95, REST.into - 1.1]];

export function furnish(doorX: number): Piece[] {
  const middle = (ROOM.front + INSIDE.back) / 2;
  const washersInto = WASHERS.from + (WASHERS.columns * WASHERS.w) / 2;
  const tone = (i: number) => DYES[i]!;
  const cushions = [[0, -1, CORAL], [0, 1, SAGE], [1, 0, 0xf1d9a8], [1, -1, CORAL], [2, 1, SAGE], [2, 0, 0xf1d9a8], [2, -1, SAGE]] as const;
  const socks = [1, 6, 7, 5, 3, 8, 4] as const;
  const [bar, table, trolley, bench] = [INSIDE.back - BAR.out, { x: tableAt(doorX), into: TABLE.into }, TROLLEY, REST];
  const [basketX, fernX] = freeAtTheWindow(doorX) as [number, number];
  return [
    stand("tiles_back", 0, INSIDE.back),
    stand("tiles_side", -INSIDE.side, middle, 0, QUARTER),
    stand("tiles_side", INSIDE.side, middle, 0, -QUARTER),
    stand("washer_wall", -INSIDE.side + WASHERS.depth, washersInto, 0, QUARTER),
    ...PORTHOLES.map(({ x, into, up }) => stand("washer_front", x, into, up - 0.46, QUARTER)),
    ...Array.from({ length: WASHERS.columns }, (_, i) => stand("wet_mosaic", -INSIDE.side + WASHERS.depth + WET.d / 2, WASHERS.from + (i + 0.5) * WASHERS.w, 0, QUARTER)),
    stand("floor_drain", -INSIDE.side + WASHERS.depth + 0.2, washersInto, 0, QUARTER),
    stand("dryer_house", WHEEL.x, INSIDE.back - WHEEL.house),
    stand("grandstand", TIER.from, TIER.into, 0, -QUARTER),
    ...cushions.map(([tier, along, tint], i) => stand("cushion", TIER.from + STAND.tread * (tier + 0.5) + 0.06, TIER.into + (along * STAND.length) / 4, STAND.rise * (tier + 1), -QUARTER + ((i * 7) % 5) * 0.09 - 0.18, tint)),
    stand("soap_bar", BAR.x, bar),
    stand("soap_silos", BAR.x, INSIDE.back - 0.22),
    stand("desk_bell", BAR.x - 1.1, bar - 0.1, 1),
    stand("soap_scale", BAR.x + 1.05, bar, 1),
    ...[0, 1, 2].map((i) => stand("soap_box", BAR.x + 0.1 + i * 0.24, bar + 0.12, 1, 0.12 - i * 0.14)),
    ...[0, 1, 2].map((i) => stand("rubber_duck", BAR.x - 0.65 + i * 0.17, bar - 0.12 + (i % 2) * 0.09, 1, i * 0.9 - 0.4)),
    stand("folding_table", table.x, table.into),
    stand("flat_iron", table.x - 0.75, table.into, 0.92, 0.6),
    ...[5, 0, 1, 3].map((dye, i) => stand("towel", table.x + 1.15 + (i % 2) * 0.01, table.into, 0.908 + i * 0.066, i * 0.04, tone(dye))),
    ...[6, 1, 5].map((dye, i) => stand("magazine", table.x + 0.55, table.into, 0.908 + i * 0.013, 0.3 - i * 0.35, tone(dye))),
    stand("laundry_basket", basketX, 1.1, 0, 0.3),
    ...[0, 1, 6].map((dye, i) => stand(i === 1 ? "wash_twist" : "wash_lump", basketX + (i - 1) * 0.11, 1.1 + (i % 2) * 0.05, 0.23 + (i % 2) * 0.05, i * 1.4, tone(dye))),
    stand("laundry_trolley", trolley.x, trolley.into, 0, trolley.turn),
    ...[0, 3, 0, 8].map((dye, i) => stand("wash_lump", trolley.x + (i % 2) * 0.28 - 0.14, trolley.into + Math.floor(i / 2) * 0.16 - 0.08, 0.24 + i * 0.06, i * 1.9, tone(dye))),
    ...([[-0.24, "hung_tee", 4], [0.02, "hung_dress", 8], [0.28, "hung_tee", 6]] as const).map(([along, asset, dye], i) => stand(asset, trolley.x + along * Math.cos(trolley.turn), trolley.into + along * Math.sin(trolley.turn), 1.56, trolley.turn + QUARTER - 0.25 + i * 0.2, tone(dye))),
    stand("wash_bench", bench.x, bench.into, 0, QUARTER),
    stand("laundry_basket", bench.x + 0.95, bench.into - 1.1, 0, 1.1),
    ...[8, 0, 3].map((dye, i) => stand(i === 1 ? "wash_twist" : "wash_lump", bench.x + 0.95 + (i % 2) * 0.06, bench.into - 1.1 + (i - 1) * 0.11, 0.23 + (i % 2) * 0.05, i * 1.4, tone(dye))),
    stand("soap_box", bench.x, bench.into + 0.95, 0.465, QUARTER + 0.3),
    stand("magazine", bench.x + 0.03, bench.into - 0.85, 0.465, QUARTER - 0.4, tone(7)),
    stand("care_signs", INSIDE.side, TIER.into, 2.4, -QUARTER),
    stand("sock_board", INSIDE.side, 1.45, 1.75, -QUARTER),
    ...socks.map((dye, i) => stand("odd_sock", INSIDE.side - 0.075, 1.45 + ((i % 4) - 1.5) * 0.33, 1.915 - Math.floor(i / 4) * 0.36, -QUARTER, tone(dye))),
    ...[0, 1].flatMap((row) => [
      stand("towel_board", -INSIDE.side, 9.35, 1.3 + row * 0.44, QUARTER),
      ...[0, 1, 2, 3, 4, 5].map((i) => stand("towel", -INSIDE.side + 0.17, 8.9 + (i % 3) * 0.45, 1.32 + row * 0.44 + Math.floor(i / 3) * 0.066, QUARTER, tone([[5, 0, 3], [1, 8, 0]][row]![(i + row) % 3]!))),
    ]),
    stand("drying_lines", 0, LINES.into[1]),
    stand("wash_fern", fernX, 0.98),
    stand("wash_fern", -1.65, 11.15, 0, 1),
    stand("rail_track", RAIL.x, (RAIL.from + RAIL.to) / 2, RAIL.up),
    ...([[table.x - 0.95, table.into], [table.x + 0.95, table.into], [BAR.x - 0.9, bar], [BAR.x + 0.9, bar]] as const).map(([x, into]) => stand("wash_lamp", x, into, ROOM.height)),
  ];
}

function lumpSpot(seconds: number, i: number, press: number): readonly [across: number, up: number, roll: number] {
  const beat = seconds * 0.62 + i / LUMPS + Math.sin(i * 9.1) * 0.06;
  const share = beat - Math.floor(beat);
  const lift = 0.62;
  const [low, high] = [-QUARTER + 0.35, 2.3];
  const reach = 0.215;
  const drop = Math.max(0, (share - lift) / (1 - lift));
  const angle = low + (high - low) * Math.min(1, share / lift);
  const [x0, y0] = [Math.cos(high) * reach, Math.sin(high) * reach];
  const [x1, y1] = [Math.cos(low) * reach, Math.sin(low) * reach];
  const [x, y] = drop > 0 ? [x0 + (x1 - x0) * drop, y0 + (y1 - y0) * drop * drop] : [Math.cos(angle) * reach, Math.sin(angle) * reach];
  const pressed = drumAngle(seconds) + (i / LUMPS) * Math.PI * 2;
  return [x + (Math.cos(pressed) * 0.27 - x) * press, y + (Math.sin(pressed) * 0.27 - y) * press, beat * 2.2 * (1 - press) + pressed * press];
}

function restSpot(i: number): readonly [across: number, up: number, roll: number] {
  return [((i % 3) - 1) * 0.15, -0.24 + Math.floor(i / 3) * 0.11, i * 1.3];
}

export function drumPieces(k: number, wash: Wash | null, seconds: number, load: readonly number[] = wash?.load ?? []): Record<string, Piece> {
  const pieces: Record<string, Piece> = {};
  const { x, into, up } = PORTHOLES[k]!;
  const age = wash ? seconds - wash.since : 0;
  const shake = wash ? Math.sin(seconds * 83 + k) * 0.007 * rattleAt(age) : 0;
  const isShut = wash !== null && phaseAt(age) !== "done";
  pieces[`drum${k}`] = { ...stand("washer_drum", x - DRUM_AT, into, up + shake, QUARTER), roll: drumAngle(age) };
  pieces[`door${k}`] = stand("washer_door", x + 0.005, into - HINGE, up + shake, QUARTER - (isShut ? 0 : DOOR_OPEN + (k % 3) * 0.12));
  for (let i = 0; i < LUMPS; i += 1) {
    const dye = load[i];
    const isIn = dye !== undefined;
    const [across, high, roll] = wash && isShut ? lumpSpot(age, i, pressAt(age)) : restSpot(i);
    const isDyed = wash !== null && age > (CYCLE.fill + CYCLE.wash) / 2;
    pieces[`lump${k}_${i}`] = { ...stand(i % 3 === 1 ? "wash_twist" : "wash_lump", x - DRUM_AT - 0.16 - (i % 3) * 0.12, into - across, up + high, QUARTER, isIn ? (isDyed ? wash.dyed : DYES[dye]!) : undefined, isIn ? 0.86 : 0), roll };
  }
  const foam = wash ? foamAt(age, wash.soap) : 0;
  for (let i = 0; i < FOAMS; i += 1) {
    const swell = Math.min(1, foam) * (0.8 + 0.2 * Math.sin(seconds * 2 + i * 2));
    pieces[`foam${k}_${i}`] = stand("foam", x - DRUM_AT - 0.03, into + (i - 1.5) * 0.12, up - 0.27 + Math.min(1, foam) * 0.06 * (i % 2), i * 1.7, undefined, swell * 0.72);
  }
  for (let i = 0; i < FLOOR_FOAMS; i += 1) {
    const spilt = Math.min(1, Math.max(0, (foam - OVERFLOWS) * 2.4 - i * 0.12));
    const isClinging = i < 3;
    const [out, aside] = isClinging ? [0.06, (i - 1) * 0.16] : [0.2 + (i % 3) * 0.24, (i - 5.5) * 0.17];
    pieces[`spill${k}_${i}`] = stand("foam", x + out, into + aside, isClinging ? (up - 0.33) * (1 - i * 0.28) : 0, i * 2.1, undefined, spilt * (1.1 + (i % 3) * 0.35));
  }
  return pieces;
}

export function heldPiece(held: Held | null, at: Vec, turn: number): Piece {
  if (held?.kind === "soap") return { asset: "soap_scoop", at, turn, tint: POWDERS[held.powder]! };
  if (!held) return { asset: "soap_scoop", at, turn, scale: [0, 0, 0] };
  return { asset: held.kind === "wash" ? "wash_lump" : "wash_twist", at, turn, tint: held.kind === "wash" ? held.color : DYES[held.dye]!, scale: [1, 1, 1] };
}

export function alwaysMoving(seconds: number, run: number, guests: readonly Vec[], hungUp: readonly number[] = []): Record<string, Piece> {
  const pieces: Record<string, Piece> = {};
  pieces.wheel = { ...stand("dryer_wheel", WHEEL.x, INSIDE.back - WHEEL.house + 0.06, WHEEL.up), roll: run };
  const straight = RAIL.to - RAIL.from - RAIL.half * 2;
  const bend = Math.PI * RAIL.half;
  const length = (straight + bend) * 2;
  for (let i = 0; i < RAIL.hangers; i += 1) {
    const s = ((i / RAIL.hangers) * length + seconds * 0.16) % length;
    const [half, along] = [Math.floor(s / (straight + bend)), s % (straight + bend)];
    const angle = Math.max(0, along - straight) / RAIL.half;
    const [side, into] = [Math.cos(angle) * RAIL.half, Math.min(along, straight) + Math.sin(angle) * RAIL.half];
    const sign = half === 0 ? 1 : -1;
    pieces[`hanger${i}`] = stand(["hung_tee", "hung_coat", "hung_dress"][(i * 5) % 3]!, RAIL.x + side * sign, (RAIL.from + RAIL.to) / 2 + sign * (into - straight / 2), RAIL.up - 0.19, sign * (QUARTER - angle) + Math.sin(seconds * 1.7 + i) * 0.05, hungUp[i] ?? DYES[RAIL_DYES[i % RAIL_DYES.length]!]!, CHILDREN);
  }
  SHEETS.forEach(({ x, into, dye }, i) => {
    const push = guests.reduce((sum, [across, , out]) => {
      const away = -out - into;
      const share = Math.max(0, 1 - Math.hypot(across - x, away) / PUSH.reach);
      return sum - Math.sign(away) * share;
    }, 0);
    pieces[`sheet${i}`] = { ...stand("wet_sheet", x, into, LINES.up, 0, DYES[dye]!), pitch: Math.max(-1, Math.min(1, push)) * PUSH.tilt + Math.sin(seconds * 0.9 + i * 1.7) * 0.025 };
  });
  return pieces;
}

export function moving(seconds: number, washes: readonly (Wash | null)[], run: number, guests: readonly Vec[]): Record<string, Piece> {
  return Object.assign({}, ...washes.map((wash, k) => drumPieces(k, wash, seconds)), alwaysMoving(seconds, run, guests));
}

export function lights(night: number) {
  const lamp = (x: number, into: number, up: number, reach: number, color: number, strength: number) => ({ at: [x, up, -into] as const, reach, color, strength });
  return [
    lamp(0.2, 3.4, 2.3, 10, 0xffd9a8, 3.2 + night * 1.6),
    lamp(0.4, 8.4, 2.3, 10, 0xffcf94, 3 + night * 1.4),
    lamp(-3.2, 5.1, 1.3, 5, 0x8fe8e0, night * 1.6),
    lamp(WHEEL.x, 9.6, 1.4, 4.5, 0xff9a45, 0.7 + night * 2.2),
  ];
}
