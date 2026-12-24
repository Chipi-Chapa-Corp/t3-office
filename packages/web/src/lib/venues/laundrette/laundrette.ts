import type { Carver } from "../../world/carver.ts";
import { type Placement, toWorldSpot } from "../../world/plan.ts";
import { DYES, dyedTogether } from "./dye.ts";
import { FITTINGS } from "./fittings.ts";
import { GOODS } from "./goods.ts";
import { BAR, DOORWAY, INSIDE, PORTHOLES, RAIL, ROOM, type Room, STAND, WASHERS, WHEEL } from "./laundrettePlan.ts";
import { MACHINES } from "./machines.ts";
import { SHELL } from "./shell.ts";
import { CORAL, SAGE } from "./palette.ts";
import { CYCLE, drumAngle, foamAt, phaseAt, pressAt, rattleAt } from "./washCycle.ts";

const QUARTER = Math.PI / 2;
const LUMPS = 6;
const FOAMS = 4;
const FLOOR_FOAMS = 9;
const DOOR_OPEN = 1.9;
const DRUM_AT = 0.1;
const OVERFLOWS = 1.2;
const TIER = { from: INSIDE.side - STAND.tiers * STAND.tread, into: STAND.from + STAND.length / 2 } as const;

export const LAUNDRETTE_MODELS: Readonly<Record<string, () => Carver>> = { ...SHELL, ...MACHINES, ...GOODS, ...FITTINGS };

export interface Wash {
  readonly since: number;
  readonly load: readonly number[];
  readonly soap: number;
}

type Stand = (asset: string, x: number, into: number, up?: number, turn?: number, tint?: number, scale?: Placement["scale"]) => Placement;

function standing(room: Room): Stand {
  return (asset, x, into, up = 0, turn = 0, tint = 0xffffff, scale = 1) => ({ asset, ...toWorldSpot(room, x, -into), y: room.y + up, rotY: room.rotY + turn, scale, tint, isShadowless: true });
}

export function furnishLaundrette(room: Room): Placement[] {
  const at = standing(room);
  const middle = (ROOM.front + INSIDE.back) / 2;
  const washersInto = WASHERS.from + (WASHERS.columns * WASHERS.w) / 2;
  const tone = (i: number) => DYES[i]!;
  const cushions = [[0, -1.5, CORAL], [0, 0.35, SAGE], [1, -0.6, 0xf1d9a8], [1, 1.45, CORAL], [2, -1.4, SAGE], [2, 0.2, 0xf1d9a8], [2, 1.6, SAGE]] as const;
  const socks = [1, 6, 7, 5, 3, 8, 4] as const;
  return [
    at("laundrette_hull", 0, 0),
    at("laundrette_front", 0, 0),
    at("laundrette_back", 0, INSIDE.back),
    at("laundrette_side", -INSIDE.side, middle, 0, QUARTER),
    at("laundrette_side", INSIDE.side, middle, 0, -QUARTER),
    at("laundrette_door", DOORWAY.x - DOORWAY.w / 2 + 0.05, ROOM.front / 2, 0.01, 1.25),
    at("washer_wall", -INSIDE.side + WASHERS.depth, washersInto, 0, QUARTER),
    ...PORTHOLES.map(({ x, into, up }) => at("washer_front", x, into, up - 0.46, QUARTER)),
    at("floor_drain", -INSIDE.side + WASHERS.depth + 0.2, washersInto, 0, QUARTER),
    at("dryer_house", WHEEL.x, INSIDE.back - WHEEL.house),
    at("grandstand", TIER.from, TIER.into, 0, -QUARTER),
    ...cushions.map(([tier, along, tint], i) => at("cushion", TIER.from + STAND.tread * (tier + 0.5) + 0.06, TIER.into + along, STAND.rise * (tier + 1), -QUARTER + ((i * 7) % 5) * 0.09 - 0.18, tint)),
    at("soap_bar", BAR.x, INSIDE.back - BAR.out),
    at("soap_silos", BAR.x + 0.25, INSIDE.back - 0.22),
    at("desk_bell", BAR.x - 1.1, INSIDE.back - BAR.out - 0.1, 1),
    at("soap_scale", BAR.x + 1.05, INSIDE.back - BAR.out, 1),
    ...[0, 1, 2].map((i) => at("soap_box", BAR.x + 0.1 + i * 0.24, INSIDE.back - BAR.out + 0.12, 1, 0.12 - i * 0.14)),
    ...[0, 1, 2].map((i) => at("rubber_duck", BAR.x - 0.65 + i * 0.17, INSIDE.back - BAR.out - 0.12 + (i % 2) * 0.09, 1, i * 0.9 - 0.4)),
    at("folding_table", -1.35, 1.15),
    at("flat_iron", -2.1, 1.12, 0.92, 0.6),
    ...[0, 1, 2, 3].map((i) => at("towel", -0.1 + (i % 2) * 0.01, 1.15, 0.908 + i * 0.066, i * 0.04, tone([5, 0, 1, 3][i]!))),
    ...[0, 1, 2].map((i) => at("magazine", -0.75, 1.15, 0.908 + i * 0.013, 0.3 - i * 0.35, tone([6, 1, 5][i]!))),
    at("laundry_basket", -3.3, 1.2, 0, 0.3),
    ...[0, 1, 2].map((i) => at(i === 1 ? "wash_twist" : "wash_lump", -3.3 + (i - 1) * 0.11, 1.2 + (i % 2) * 0.05, 0.23 + (i % 2) * 0.05, i * 1.4, tone([0, 1, 6][i]!))),
    at("laundry_trolley", -0.9, 4.3, 0, 0.5),
    ...[0, 1, 2, 3].map((i) => at("wash_lump", -0.9 + (i % 2) * 0.28 - 0.14, 4.3 + Math.floor(i / 2) * 0.16 - 0.08, 0.24 + i * 0.06, i * 1.9, tone([0, 3, 0, 8][i]!))),
    ...[-0.24, 0.02, 0.28].map((x, i) => at(["hung_tee", "hung_dress", "hung_tee"][i]!, -0.9 + x * Math.cos(0.5), 4.3 - x * Math.sin(0.5), 1.56, 0.5 + QUARTER - 0.25 + i * 0.2, tone([4, 8, 6][i]!))),
    at("sock_board", INSIDE.side, 1.25, 1.75, -QUARTER),
    ...socks.map((dye, i) => at("odd_sock", INSIDE.side - 0.075, 1.25 - ((i % 4) - 1.5) * 0.33, 1.915 - Math.floor(i / 4) * 0.36, -QUARTER, tone(dye))),
    ...[0, 1].flatMap((row) => [at("towel_board", INSIDE.side, 7.75, 1.72 + row * 0.44, -QUARTER), ...[0, 1, 2, 3, 4, 5].map((i) => at("towel", INSIDE.side - 0.17, 7.3 + (i % 3) * 0.45, 1.74 + row * 0.44 + Math.floor(i / 3) * 0.066, -QUARTER, tone([[5, 0, 3], [1, 8, 0]][row]![(i + row) % 3]!)))]),
    at("wash_fern", 4.05, 0.78),
    at("wash_fern", -0.75, 8.85, 0, 1),
    at("rail_track", RAIL.x, (RAIL.from + RAIL.to) / 2, RAIL.up),
    ...[[-2.6, 1.15], [-0.3, 1.15], [BAR.x - 0.9, INSIDE.back - BAR.out], [BAR.x + 0.9, INSIDE.back - BAR.out]].map(([x, into]) => at("wash_lamp", x!, into!, ROOM.height)),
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

export function liveLaundrette(room: Room, seconds: number, washes: readonly (Wash | null)[], run: number): Placement[] {
  const at = standing(room);
  const placements: Placement[] = [];
  PORTHOLES.forEach(({ x, into, up }, k) => {
    const wash = washes[k]!;
    const age = wash ? seconds - wash.since : 0;
    const shake = wash ? Math.sin(seconds * 83 + k) * 0.007 * rattleAt(age) : 0;
    const isShut = wash !== null && phaseAt(age) !== "done";
    placements.push({ ...at("washer_drum", x - DRUM_AT, into, up + shake, QUARTER), roll: drumAngle(age) });
    placements.push(at("washer_door", x + 0.005, into + 0.345, up + shake, QUARTER + (isShut ? 0 : -DOOR_OPEN - (k % 3) * 0.12)));
    const dyed = wash && dyedTogether(wash.load).getHex();
    for (let i = 0; i < LUMPS; i += 1) {
      const dye = wash?.load[i];
      const isIn = wash !== null && dye !== undefined;
      const [across, high, roll] = isIn ? lumpSpot(age, i, pressAt(age)) : [0, 0, 0];
      const isDyed = isIn && age > (CYCLE.fill + CYCLE.wash) / 2;
      placements.push({ ...at(i % 3 === 1 ? "wash_twist" : "wash_lump", x - DRUM_AT - 0.16 - (i % 3) * 0.12, into - across, up + high, QUARTER, isIn ? (isDyed ? dyed! : DYES[dye]!) : undefined, isIn ? 0.86 : 0), roll });
    }
    const foam = wash ? foamAt(age, wash.soap) : 0;
    for (let i = 0; i < FOAMS; i += 1) {
      const swell = Math.min(1, foam) * (0.8 + 0.2 * Math.sin(seconds * 2 + i * 2));
      placements.push(at("foam", x - DRUM_AT - 0.03, into + (i - 1.5) * 0.12, up - 0.27 + Math.min(1, foam) * 0.06 * (i % 2), i * 1.7, undefined, swell * 0.72));
    }
    for (let i = 0; i < FLOOR_FOAMS; i += 1) {
      const spilt = Math.min(1, Math.max(0, (foam - OVERFLOWS) * 2.4 - i * 0.12));
      const isClinging = i < 3;
      const [out, aside] = isClinging ? [0.06, (i - 1) * 0.16] : [0.2 + (i % 3) * 0.24, (i - 5.5) * 0.17];
      placements.push(at("foam", x + out, into + aside, isClinging ? (up - 0.33) * (1 - i * 0.28) : 0, i * 2.1, undefined, spilt * (1.1 + (i % 3) * 0.35)));
    }
  });
  placements.push({ ...at("dryer_wheel", WHEEL.x, INSIDE.back - WHEEL.house + 0.06, WHEEL.up), roll: run });
  const straight = RAIL.to - RAIL.from - RAIL.half * 2;
  const bend = Math.PI * RAIL.half;
  const length = (straight + bend) * 2;
  for (let i = 0; i < RAIL.hangers; i += 1) {
    const s = ((i / RAIL.hangers) * length + seconds * 0.16) % length;
    const [half, along] = [Math.floor(s / (straight + bend)), s % (straight + bend)];
    const angle = Math.max(0, along - straight) / RAIL.half;
    const [side, into] = [Math.cos(angle) * RAIL.half, Math.min(along, straight) + Math.sin(angle) * RAIL.half];
    const sign = half === 0 ? 1 : -1;
    placements.push(at(["hung_tee", "hung_coat", "hung_dress"][(i * 5) % 3]!, RAIL.x + side * sign, (RAIL.from + RAIL.to) / 2 + sign * (into - straight / 2), RAIL.up - 0.19, sign * (QUARTER - angle) + Math.sin(seconds * 1.7 + i) * 0.05, DYES[(i * 7) % DYES.length]!));
  }
  return placements;
}

export function lampsOfLaundrette(room: Room, night: number) {
  const at = (x: number, into: number, up: number) => ({ ...toWorldSpot(room, x, -into), y: room.y + up });
  return [
    { ...at(0.3, 2.2, 2.7), reach: 9, color: 0xffd9a8, strength: 3.2 - night * 1.4 },
    { ...at(1.2, 6.9, 2.6), reach: 8, color: 0xffcf94, strength: 3 - night * 0.8 },
    { ...at(-2.3, 4.3, 1.3), reach: 5.5, color: 0x9fe6e0, strength: night * 3.4 },
    { ...at(WHEEL.x, 7.2, 1.4), reach: 4.5, color: 0xff9a45, strength: 0.7 + night * 2.2 },
  ];
}

