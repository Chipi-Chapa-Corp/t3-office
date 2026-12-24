import type { Block } from "../../../elsewhere/elsewhere.ts";
import type { Vec } from "../../../world/sculptor.ts";
import type { Piece } from "../../venue.ts";
import { colorOf, INGREDIENTS, MIXTURES } from "../mixtures.ts";
import { FLASK_AT, jarAngle, MORTAR_AT, raised } from "../placing.ts";
import { GLOBES, MIDNIGHT } from "../secret.ts";
import { FLASK, KETTLE, MORTAR, onCounter, RING, SHELF, WALL } from "../sizes.ts";
import { big, grown } from "./growth.ts";
import { BOWL, CLIMB, CRICKET_HOME, HOME, LANDING, LANDING_TURN, MORTAR_FOOT, RAMP_TURN, RAMP_WAY, THIMBLE } from "./sizes.ts";

const HALF_DOOR = Math.PI / 12;
const [DOOR_ACROSS, , DOOR_OUT] = CLIMB.at(-1)!;
const DOOR_TURN = Math.atan2(DOOR_ACROSS, DOOR_OUT) - HALF_DOOR;
const SHELF_TONES = [0x7f9a94, 0x5f8079, 0x9a8450, 0x8f5f52, 0x5f7488, 0x7d6c90] as const;
const BACK = RING.out - 2.72;
const ASIDE = 2.84;
const WINDOW = RING.out + 2.9;
const SHELF_STEP = SHELF.w + 0.02;

const between = ([from, to]: readonly [Vec, Vec]): Vec => [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2, (from[2] + to[2]) / 2];
const pitchOf = ([from, to]: readonly [Vec, Vec]): number => Math.atan2(to[1] - from[1], Math.hypot(to[0] - from[0], to[2] - from[2]));
const lay = (asset: string, way: readonly [Vec, Vec], turn: number, pitch: number): Piece => ({ asset, at: between(way), turn, pitch });

function shelfOf(at: Vec, turn: number, seed: number): Piece[] {
  return [
    big("jar_shelf", at, { turn }),
    ...SHELF.rows.flatMap((up, row) => Array.from({ length: SHELF.jars }, (_, i): Piece => {
      const along = ((i + 0.5) / SHELF.jars - 0.5) * (SHELF.w - 0.12);
      return big((i + row + seed) % 3 ? "shelf_jar" : "shelf_bottle", [at[0] + Math.cos(turn) * along, up, at[2] - Math.sin(turn) * along], { turn: turn + ((i * 7 + row * 3 + seed) % 5) * 0.1, tint: SHELF_TONES[(i * 2 + row * 3 + seed) % SHELF_TONES.length]! });
    })),
  ];
}

const inHome = (angle: number, reach: number, turn: number): Pick<Piece, "at" | "turn"> => ({ at: [Math.sin(angle) * reach, HOME.up, Math.cos(angle) * reach], turn });
const small = (asset: string, [across, up, out]: Vec, rest: Pick<Piece, "turn" | "tint"> = {}): Piece => ({ asset, at: [across, HOME.up + up, out - RING.out], ...rest });

const theCounter = (put: typeof big, paint: number): Piece[] => [
  ...Array.from({ length: RING.segments }, (_, i) => put("counter_segment", [0, 0, RING.out], { turn: (i / RING.segments) * Math.PI * 2, tint: paint })),
  put("glass_coil", [0, 0, RING.out]),
  put("flask_stand", FLASK_AT, { turn: FLASK.angle }),
  ...INGREDIENTS.map(({ color }, jar) => put("counter_jar", onCounter(jarAngle(jar)), { turn: jarAngle(jar), tint: color })),
];

export function borrowed(paint: number): Piece[] {
  return [
    ...theCounter(big, paint).filter(({ asset }) => asset !== "glass_coil"),
    ...theCounter(small, paint),
    small("still_kettle", [0, KETTLE.up, RING.out]),
    small("marble_mortar", MORTAR_AT),
    ...INGREDIENTS.flatMap((_, jar) => [0, Math.PI].map((turn) => big(`jar_label_${jar}`, onCounter(jarAngle(jar)), { turn: jarAngle(jar) + turn }))),
    ...INGREDIENTS.map((_, jar) => small(`jar_label_${jar}`, onCounter(jarAngle(jar)), { turn: jarAngle(jar) })),
    small("flask_liquid", raised(FLASK_AT, FLASK.foot), { tint: MIDNIGHT }),
    big("phial_wall", [0, 0, BACK + WALL.out], { tint: paint }),
    ...MIXTURES.map((mixture, i) => big("phial", [((i % WALL.columns) - (WALL.columns - 1) / 2) * WALL.pitch, WALL.up + (WALL.rows - 1 - Math.floor(i / WALL.columns)) * WALL.pitch, BACK + WALL.out], { tint: colorOf(mixture) })),
    ...[-1, 1].map((end) => big("drawer_chest", [end * 0.65, 0, BACK + 0.22], { tint: paint })),
    ...[-1, 1].flatMap((end) => shelfOf([end * (WALL.w / 2 + 0.1 + SHELF_STEP / 2), 0, BACK + SHELF.d / 2], 0, end + 1)),
    ...[-1, 1].flatMap((end) => [0, 1, 2].flatMap((i) => shelfOf([end * (ASIDE - 0.02), 0, BACK + 1.1 + i * SHELF_STEP], (-end * Math.PI) / 2, i * 2 + end + 1))),
    ...GLOBES.map(({ tint }, i) => big("show_globe", [1.7 + (i - 1) * 0.42, i === 1 ? 0.8 : 0.64, WINDOW], { tint })),
    ...LAMPS.map((at) => big("globe_lamp", at)),
  ];
}

export function pieces(): Piece[] {
  return [
    { asset: "matchbox_bed", ...inHome(1.35, 3.15, 1.35) },
    { asset: "spool_table", ...inHome(2.8, 3.3, 2.8) },
    { asset: "coat_pin", ...inHome(-1.1, 3.5, -1.1), tint: 0xe9e4d6 },
  ];
}

export function backdrop(): Piece[] {
  return [
    big("night_shop", [0, 0, RING.out]),
    big("glass_coil", [0, 0, RING.out]),
    { asset: "copper_home", at: [0, HOME.kettle, 0], turn: DOOR_TURN },
    big("marble_mortar", MORTAR_AT),
    { asset: "pepper_bed", at: MORTAR_FOOT },
    lay("ruler_ramp", [RAMP_WAY[0], RAMP_WAY[1]], RAMP_TURN, pitchOf([RAMP_WAY[0], RAMP_WAY[1]])),
    lay("match_ramp", [RAMP_WAY[1], RAMP_WAY[2]], RAMP_TURN, pitchOf([RAMP_WAY[1], RAMP_WAY[2]])),
    lay("clamp", LANDING, LANDING_TURN, 0),
    ...CANDLES.map((at): Piece => ({ asset: "candle_end", at })),
    { asset: "chalk_back", at: [0, 0, 18.9] },
    { asset: "chalk_still", at: [CRICKET_HOME[0] * 0.86, 0, CRICKET_HOME[2] * 0.86], turn: Math.atan2(-CRICKET_HOME[0], -CRICKET_HOME[2]) + Math.PI },
    { asset: "chalk_round", at: [RAMP_WAY[0][0] + 3.2, 0, RAMP_WAY[0][2] - 2.2], turn: MORTAR.angle },
  ];
}

const beside = ([across, , out]: Vec, by: number): Vec => {
  const [angle, reach] = [Math.atan2(across, out) + by, Math.hypot(across, out)];
  return [Math.sin(angle) * reach, 0, Math.cos(angle) * reach];
};
export const SMALL_FLASK: Vec = [FLASK_AT[0], HOME.up + FLASK_AT[1], FLASK_AT[2] - RING.out];
export const CANDLES = [beside(CRICKET_HOME, 0.07), beside(THIMBLE, -0.08)] as const;
export const CANDLE_TOP = 1.75;

export const LAMPS: readonly Vec[] = [[-1.7, 2.81, RING.out - 1.4], [1.8, 2.81, RING.out + 1.2]];
export const LAMP_GLOW = LAMPS.map(([across, up, out]) => grown([across, up - 0.55, out]));

const pillar = ([across, , out]: Vec, [halfAcross, halfOut]: readonly [number, number], top: number): Block => ({ from: [across - halfAcross, 0, out - halfOut], to: [across + halfAcross, top, out + halfOut] });
export const WALLS: readonly Block[] = ([[2.3, 1.2], [1.8, 1.8], [1.2, 2.3]] as const).map((half) => pillar(MORTAR_FOOT, half, BOWL.floor - 0.4));
