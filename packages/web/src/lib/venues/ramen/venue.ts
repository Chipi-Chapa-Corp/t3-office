import { pose } from "../../world/seatPoses.ts";
import { bubble } from "../kitchen/sounds.ts";
import type { Furnishing, Piece, Room, Venue } from "../venue.ts";
import { basketSpots } from "./hearth.ts";
import { HOUSE_BOWLS, lay, serve, TRAYS } from "./heaps.ts";
import { BENCH, COUNTER, HEARTH, STOOL_HEIGHT } from "./sizes.ts";

const QUARTER = Math.PI / 2;
const TO_COUNTER = 2.35;
const HEARTH_DEEP = TO_COUNTER + 2.16;
const POT_TOP = HEARTH.top + 0.1;
const RACK = 2.02;
const LAMPLIGHT = { color: 0xffa862, strength: 3.2, reach: 7.5 } as const;
const FIRELIGHT = { color: 0xff8a3c, strength: 2.2, reach: 4.5 } as const;
const CAT = { across: 1.62, fromWall: 0.4 } as const;
const WAVE = { every: 1.6, reach: 0.85, snap: 0.7 } as const;
const BUBBLES_PER_SECOND = 9;
const SERVED = [0, 3, 4, 6, 8] as const;

interface Place {
  readonly across: number;
  readonly deep: number;
  readonly turn: number;
}

const POTTERY = [0x23365c, 0xb23a2a, 0x26262a, 0xe9dcc0, 0x3f6f62] as const;
const SHELVED = POTTERY.map((tint, i) => ({ across: -0.42 + i * 0.36, tint, tall: 2 + ((i * 2) % 3) }));
const NEST = { asset: "noodle_nest", at: [0, 0, 0], turn: [0, 0, 0] } as const;
const SLICED = [0, 1, 2, 3].map((i) => ({ asset: "pork_slice", at: [0.62 + i * 0.13, 0.02, 0.05], turn: [0, 0.45, i * 1.2] }) as const);
const SIDE = COUNTER.corners[2][0];
const PLACES: readonly Place[] = [
  ...[1.95, 1.2].map((back) => ({ across: -SIDE, deep: TO_COUNTER + back, turn: -QUARTER })),
  ...[-1.76, -0.88, 0, 0.88, 1.76].map((across) => ({ across, deep: TO_COUNTER, turn: 0 })),
  ...[0.95, 1.7, 2.45].map((back) => ({ across: SIDE, deep: TO_COUNTER + back, turn: QUARTER })),
];

function stand(asset: string, across: number, deep: number, up = 0, turn = 0, finish: Pick<Piece, "tint"> = {}): Piece {
  return { asset, at: [across, up, -deep], turn, ...finish };
}

function before({ across, deep, turn }: Place, away: number, aside = 0): readonly [across: number, deep: number] {
  return [across - Math.sin(turn) * away + Math.cos(turn) * aside, deep + Math.cos(turn) * away + Math.sin(turn) * aside];
}

function layPlace(place: Place, i: number): Piece[] {
  const middle = COUNTER.depth / 2 - 0.03;
  return [
    stand("stool", ...before(place, -0.3), 0, place.turn),
    stand("place_mat", ...before(place, middle), COUNTER.top, place.turn),
    ...(i % 2 ? [stand("condiments", ...before(place, COUNTER.ledge.from + 0.1, 0.02), COUNTER.ledge.top, place.turn)] : []),
  ];
}

function wave({ back }: Room, clock: number): Piece {
  const beckon = Math.max(0, Math.sin((clock * Math.PI * 2) / WAVE.every)) ** WAVE.snap;
  return { ...stand("cat_paw", CAT.across + 0.07, -back - CAT.fromWall - 0.01, BENCH.top + 0.12), pitch: beckon * WAVE.reach };
}

const lanternSpots = [
  ...[-1.85, -0.62, 0.62, 1.85].map((across) => [across, TO_COUNTER + 0.25] as const),
  ...[1.5, 2.9].flatMap((far) => [-SIDE, SIDE].map((across) => [across, TO_COUNTER + far] as const)),
];

export default {
  furnish(room): Furnishing<"paw"> {
    const { halfWidth, back, height } = room;
    const wall = -back;
    const bench = wall - BENCH.depth / 2;
    return {
      pieces: [
        stand("counter", 0, TO_COUNTER),
        ...PLACES.flatMap(layPlace),
        ...SERVED.flatMap((seat, i) => {
          const place = PLACES[seat]!;
          const [across, deep] = before(place, COUNTER.depth / 2 - 0.02, -0.03);
          return [
            ...lay(HOUSE_BOWLS[i % HOUSE_BOWLS.length]!, { across, deep, up: COUNTER.top + 0.006, turn: place.turn + (i - 2) * 0.12 }),
            stand("spoon", ...before(place, COUNTER.depth / 2 - 0.02, 0.105), COUNTER.top + 0.007, place.turn + 0.1),
          ];
        }),
        ...TRAYS.flatMap((tray, i) => lay(tray, { across: -0.84 + i * 0.28, deep: TO_COUNTER + COUNTER.ledge.to + 0.15, up: 0.902, turn: Math.PI })),
        stand("hearth", 0, HEARTH_DEEP),
        stand("noodle_boiler", -0.5, HEARTH_DEEP, POT_TOP),
        stand("broth_pot", 0.5, HEARTH_DEEP, POT_TOP),
        ...basketSpots.slice(0, 4).flatMap(([across, deep, turn], i) => [
          stand("strainer", across - 0.5, HEARTH_DEEP + deep, POT_TOP + 0.378, turn),
          ...(i % 2 ? [] : lay([NEST], { across: across - 0.5, deep: HEARTH_DEEP + deep, up: POT_TOP + 0.285, turn })),
        ]),
        stand("rack", 0, HEARTH_DEEP, RACK),
        ...[-0.75, -0.5, 0.52, 0.76].map((across, i) => i % 3 === 1 ? { ...stand("strainer", across, HEARTH_DEEP - 0.42, RACK - 0.37), roll: QUARTER } : stand("ladle", across, HEARTH_DEEP - 0.42, RACK - 0.015, i * 0.2)),
        ...[-0.4, 0.42].map((across) => stand("ladle", across, HEARTH_DEEP + 0.42, RACK - 0.015, Math.PI)),
        stand("cutting_bench", -0.45, bench),
        stand("stove_bench", 1.05, bench),
        stand("cutting_bench", 2.55, bench),
        ...SHELVED.flatMap(({ across, tint, tall }) => Array.from({ length: tall }, (_, i) => lay(serve(tint, null, []), { across, deep: wall - 0.15, up: 1.518 + i * 0.034, turn: i }))).flat(),
        ...SHELVED.flatMap(({ across, tint }, i) => [stand("flask", across - 0.12, wall - 0.14, 1.938, 0, { tint }), stand("cup", across + 0.02, wall - 0.14, 1.938, 0, { tint: SHELVED[(i + 2) % SHELVED.length]!.tint }), stand("cup", across + 0.02, wall - 0.14, 1.98, 0, { tint })]),
        ...lay(SLICED, { across: -0.63, deep: bench - 0.03, up: BENCH.top + 0.052, turn: 0 }),
        ...[0, 1, 2, 3, 4, 5].flatMap((i) => lay([NEST], { across: 2.335 + (i % 3) * 0.155, deep: 0.675 + Math.floor(i / 3) * 0.15, up: 0.912, turn: i * 1.7 })),
        stand("bowl_shelf", 0.3, wall - 0.16, 1.5),
        stand("menu_tablets", 2.55, wall - 0.02, 1.6),
        stand("menu_tablets", halfWidth - 0.03, 3.6, 1.5, -QUARTER),
        stand("nook_curtain", -2.55, wall - 0.06, 2),
        stand("lucky_cat", CAT.across, wall - CAT.fromWall, BENCH.top),
        stand("noodle_table", 2.05, 0.72),
        stand("scallion_crate", 0.6, 0.62, 0, 0.1),
        stand("water_station", 0.2 - halfWidth, 1.95, 0, QUARTER),
        ...lanternSpots.map(([across, deep]) => stand("lantern", across, deep, height)),
      ],
      moving: { paw: wave(room, 0) },
      seats: { stool: [pose([0, STOOL_HEIGHT, 0], Math.PI)] },
      keeper: { at: [0, 0, -(TO_COUNTER + 1.39)], turn: 0 },
      lights: [
        ...[-1.6, 1.6].map((across) => ({ ...LAMPLIGHT, at: [across, 2.1, -TO_COUNTER] as const })),
        { ...FIRELIGHT, at: [0, 1, -(HEARTH_DEEP - 0.7)] },
      ],
    };
  },
  run: ({ room, move, play }) => ({
    step({ clock, dt }) {
      move("paw", wave(room, clock));
      for (const across of [-0.5, 0.5]) if (Math.random() < BUBBLES_PER_SECOND * dt) play(bubble, [across, POT_TOP + 0.4, -HEARTH_DEEP]);
    },
  }),
} satisfies Venue<"paw">;
