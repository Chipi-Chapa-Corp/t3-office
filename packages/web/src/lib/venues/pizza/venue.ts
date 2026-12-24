import type { Vec } from "../../world/sculptor.ts";
import { pose, type Posture, UPRIGHT } from "../../world/seatPoses.ts";
import { DISH_SCALE } from "../kitchen/ingredients.ts";
import type { Furnishing, Piece, Room, Venue } from "../venue.ts";
import { type Counter, cook, equipment, MARBLE_KEYS, type Mover, OVEN_KEYS } from "./kitchen.ts";
import { TALLIES } from "./feast.ts";
import { ovenAt, PLACES } from "./places.ts";
import { BENCH, FRIDGE, MARBLE, OVEN } from "./sizes.ts";
import { LOG } from "./wood.ts";

const QUARTER = Math.PI / 2;
const TAU = Math.PI * 2;
const STANDING: Posture = { ...UPRIGHT, verb: "Step up" };
const LAMPLIGHT = { color: 0xffd9a6, strength: 3.4, reach: 9 } as const;
const FIRELIGHT = { color: 0xffa050, strength: 2, reach: 5 } as const;
const KEEPER: Vec = [-1.05, 0, -4.68];
const BARK = [0x8a6446, 0x77553c, 0x9a7250] as const;
const SODAS = [0xd9472f, 0xf0a030, 0x4d8f6a, 0x8a4a2a] as const;
const RIPE = [0xd63a22, 0xea5a30, 0xc8301e] as const;
const HEAPS = [null, { asset: "mozzarella_ball", count: 14 }, { asset: "salami_round", count: 16 }, { asset: "mushroom_cut", count: 16 }, { asset: "olive_ring", count: 32 }] as const;
const LABELS = [0xb5382a, 0x2f5a4c, 0xe0a83e] as const;
const BOXES = 3.45;
const SMALL: Vec = [DISH_SCALE, DISH_SCALE, DISH_SCALE];

const stand = (asset: string, across: number, deep: number, up = 0, turn = 0, finish: Pick<Piece, "tint" | "pitch" | "roll" | "scale"> = {}): Piece => ({ asset, at: [across, up, -deep], turn, ...finish });

const on = ({ at: [across, up, out], turn = 0 }: Piece, asset: string, x: number, deep: number, rise: number, finish: Pick<Piece, "tint" | "pitch" | "roll" | "scale" | "turn">): Piece => ({
  asset,
  at: [across + x * Math.cos(turn) - deep * Math.sin(turn), up + rise, out - x * Math.sin(turn) - deep * Math.cos(turn)],
  ...finish,
});

interface Pile {
  readonly lines: number;
  readonly step: number;
  readonly rise: number;
  readonly length: number;
}

function pile(across: number, deep: number, up: number, { lines, step, rise, length }: Pile): Piece[] {
  const thick = step / 2 / LOG.radius;
  return Array.from({ length: lines }, (_, line) => Array.from({ length: 6 - (line % 2) }, (__, i) => {
    const which = line * 6 + i;
    return stand("log", across + (i - 2.5 + (line % 2) / 2) * step, deep + ((which * 5) % 7) * 0.007, up + line * rise, 0, { roll: which * 2.3, tint: BARK[(which * 2 + line) % 3]!, scale: [thick * (0.92 + ((which * 3) % 5) * 0.02), thick * (0.92 + ((which * 3) % 5) * 0.02), length / LOG.length] });
  })).flat();
}

const crateful = (crate: Piece): Piece[] => [
  crate,
  ...Array.from({ length: 28 }, (_, i) => {
    const size = 0.92 + ((i * 5) % 7) * 0.024;
    return on(crate, "tomato", -0.215 + (i % 7) * 0.072, -0.12 + Math.floor(i / 7) * 0.079, 0.112 + ((i * 3) % 4) * 0.007, { turn: i * 1.7, tint: RIPE[(i * 4) % 3]!, scale: [size, size, size] });
  }),
];

const fillTub = (tub: Piece, heap: (typeof HEAPS)[number]): Piece[] => [
  tub,
  ...(heap === null ? [{ ...tub, asset: "tub_sauce" }] : Array.from({ length: heap.count }, (_, i) => {
    const [around, away] = [i * 2.4, Math.sqrt((i + 0.4) / heap.count) * 0.3];
    const rise = 0.36 - away * 0.35 + ((i * 5) % 7) * 0.007;
    return on(tub, heap.asset, Math.cos(around) * away * DISH_SCALE, Math.sin(around) * away * DISH_SCALE, rise * DISH_SCALE, { turn: i * 1.9, pitch: (((i * 3) % 7) - 3) * 0.13, roll: (((i * 5) % 7) - 3) * 0.13, scale: SMALL });
  })),
];

const TABLE = MARBLE.top + 0.056;
const onTheTable: readonly Piece[] = [
  stand("turntable", MARBLE.across, MARBLE.deep, MARBLE.top),
  ...HEAPS.flatMap((heap, i) => fillTub(stand("tub", MARBLE.across + Math.sin((i / 5) * TAU) * 0.275, MARBLE.deep + Math.cos((i / 5) * TAU) * 0.275, TABLE, i, { scale: SMALL }), heap)),
  stand("basil_pot", MARBLE.across, MARBLE.deep, TABLE, 0, { scale: SMALL }),
];

const chalkUp = ({ halfWidth }: Room): Piece[] =>
  Array.from({ length: TALLIES }, (_, i) => {
    const isStroke = i % 5 === 4;
    const aside = -0.36 + Math.floor(i / 5) * 0.27 + (isStroke ? 0.045 : (i % 5) * 0.03);
    return stand("tally", halfWidth - 0.063, BOXES - aside, 1.95 - 0.365, -QUARTER, isStroke ? { roll: 1.05, scale: [1, 2, 1] } : {});
  });

const counterOf = (room: Room): Counter => ({ table: onTheTable, tallies: chalkUp(room) });

export default {
  furnish(room): Furnishing<Mover> {
    const { halfWidth, back, height } = room;
    const wall = -back;
    const bench = wall - BENCH.depth / 2 - 0.02;
    const [ovenAcross, , ovenOut] = ovenAt(room);
    const [fridge, chill] = [halfWidth - FRIDGE.width / 2 - 0.04, wall - 0.31];
    const pantry = 0.93 - halfWidth;
    const awayFromDoor = -Math.sign(room.doorX);
    return {
      pieces: [
        stand("marble", MARBLE.across, MARBLE.deep),
        ...PLACES.map(({ at: [across, up, out], turn }) => stand("floor_mat", across, -out, up, turn)),
        stand("oven_mat", ovenAcross + 0.1, -ovenOut - OVEN.depth / 2 - 0.36),
        stand("oven", ovenAcross, -ovenOut),
        stand("gauge", ovenAcross, -ovenOut - OVEN.depth / 2 - 0.012, 1.82),
        stand("oven_door", -1.2, wall - 0.1, 1.518, 0, { pitch: -0.16 }),
        ...pile(ovenAcross, -ovenOut - 0.5, 0.11, { lines: 4, step: 0.165, rise: 0.145, length: 0.5 }),
        ...[0, 1, 2, 3].map((i) => stand("log", ovenAcross - 0.54 + (i % 2) * 0.03, -ovenOut - 0.42 + i * 0.18, OVEN.floor + 0.045 + (i % 2) * 0.04, (i - 1.5) * 0.35, { roll: i * 2, tint: 0x5a4038, scale: [0.5, 0.5, 0.62] })),
        stand("lamp", MARBLE.across, MARBLE.deep, height, 0, { scale: [1.35, 1, 1.35] }),
        stand("lamp", pantry, bench - 0.5, height),
        stand("lamp", awayFromDoor * (halfWidth - 1.2), 0.8, height),

        stand("wood_rack", -1.2, wall - 0.24),
        ...pile(-1.2, wall - 0.42, 0.137, { lines: 9, step: 0.148, rise: 0.132, length: 0.36 }),
        stand("prep_bench", pantry, bench),
        ...[0, 1, 2].map((i) => stand("dough_tray", pantry - 0.45, bench, BENCH.top + i * 0.086, (i - 1) * 0.03)),
        stand("dough_tray", pantry + 0.2, bench - 0.02, BENCH.top, 0.05),
        stand("cheese_wheel", pantry + 0.64, bench + 0.04, BENCH.top, 0.6),
        stand("cheese_wheel", pantry + 0.64, bench + 0.04, BENCH.top + 0.122, 2.4, { scale: [0.86, 0.9, 0.86] }),
        stand("oil_can", pantry + 0.42, bench - 0.19, BENCH.top, -0.7),
        stand("wall_shelf", pantry, wall - 0.13, 1.8),
        ...Array.from({ length: 13 }, (_, i) => stand("tomato_can", pantry - 0.62 + (i % 7) * 0.17 + (i > 6 ? 0.085 : 0), wall - 0.13, 1.818 + (i > 6 ? 0.172 : 0), (i % 5) * 0.12 - 0.2, { tint: LABELS[(i + (i > 6 ? 1 : 0)) % 3]! })),
        ...[-0.66, -0.44, -0.2, 0.3, 0.52].map((aside, i) => stand("salami_string", pantry + aside, wall - 0.13, 1.784, i * 1.3, { scale: [1, 0.86 + (i % 3) * 0.12, 1] })),

        ...[0, 1, 2].map((i): Piece => stand("tomato_crate", 0.2 - halfWidth, 3.45 + (i === 2 ? 0.05 : 0) + (i === 1 ? 0.62 : 0), i === 2 ? 0.182 : 0, QUARTER + (i - 1) * 0.04)).flatMap((crate, i) => (i === 0 ? [crate] : crateful(crate))),
        stand("flour_sack", 0.22 - halfWidth, 4.82, 0, QUARTER),

        stand("peel_rack", 1.86, wall - 0.02, 1.8),
        ...[-0.24, 0.24].map((aside) => stand("peel", 1.86 + aside, wall - 0.075, 0.53, 0, { pitch: -QUARTER })),
        stand("soda_fridge", fridge, chill),
        ...Array.from({ length: FRIDGE.shelves * 6 }, (_, i) => stand("soda_bottle", fridge - 0.255 + (i % 6) * 0.102, chill - 0.14 + ((i * 3) % 4) * 0.012, FRIDGE.floor + 0.004 + Math.floor(i / 6) * FRIDGE.step, i * 1.9, { tint: SODAS[(Math.floor(i / 6) + Math.floor((i % 6) / 2)) % SODAS.length]! })),
        ...[0, 1].map((i) => stand("flour_sack", halfWidth - 0.2, 5.05 - i * 0.44, 0, -QUARTER + i * 0.12)),

        stand("prep_bench", halfWidth - BENCH.depth / 2 - 0.02, BOXES, 0, -QUARTER),
        ...Array.from({ length: 19 }, (_, i) => stand("pizza_box", halfWidth - 0.32 + (i % 3) * 0.006, BOXES - 0.52 + (i > 11 ? 0.42 : 0), BENCH.top + (i > 11 ? i - 12 : i) * 0.0372, -QUARTER + ((i * 5) % 7 - 3) * 0.018)),
        stand("menu_board", halfWidth - 0.03, BOXES, 1.95, -QUARTER),
        stand("basil_pot", halfWidth - 0.34, BOXES + 0.62, BENCH.top, 1, { scale: [0.4, 0.4, 0.4] }),

        stand("prep_bench", awayFromDoor * (halfWidth - 1.2), 0.65, 0, Math.PI),
        ...[0, 1, 2].map((i) => stand("basil_pot", awayFromDoor * (halfWidth - 1.78 + i * 0.36), 0.66, BENCH.top, i * 2, { scale: [0.42, 0.42, 0.42] })),
        ...[0, 1, 2, 3].map((i) => stand("pizza_box", awayFromDoor * (halfWidth - 0.64), 0.65, BENCH.top + i * 0.0372, Math.PI + (i % 2) * 0.05)),
      ],
      moving: equipment(room, counterOf(room)),
      panes: [{ at: [fridge, 0.9, FRIDGE.depth / 2 + 0.012 - chill], size: [0.56, 1.27] }],
      seats: { floor_mat: [pose([0, 0, 0], Math.PI, STANDING)], oven_mat: [pose([0, 0, 0], Math.PI, STANDING)] },
      keys: { floor_mat: MARBLE_KEYS, oven_mat: OVEN_KEYS },
      keeper: { at: KEEPER, turn: 0 },
      lights: [
        { ...LAMPLIGHT, at: [MARBLE.across, 2.05, -MARBLE.deep] },
        { ...FIRELIGHT, at: [ovenAcross - 0.2, OVEN.floor + 0.3, ovenOut + OVEN.depth / 2 + 0.15] },
      ],
    };
  },
  run: (live) => cook(live, KEEPER, counterOf(live.room)),
} satisfies Venue<Mover>;
