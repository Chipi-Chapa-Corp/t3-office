import { pose } from "../../world/seatPoses.ts";
import { bubble } from "../kitchen/sounds.ts";
import type { Furnishing, Piece, Room, Venue } from "../venue.ts";
import { basketSpots } from "./hearth.ts";
import { eat, type Mover, SEAT_KEYS, tableware } from "./eating.ts";
import { lay, lump, TRAYS } from "./heaps.ts";
import { POTTERY } from "./meal.ts";
import { TABLETS } from "./moon.ts";
import { type NightMover, nightfall, nightThings } from "./night.ts";
import { before, BOWL_AWAY, type Place, PLACES, TO_COUNTER, trayAt } from "./places.ts";
import { BENCH, COUNTER, HEARTH, STOOL_HEIGHT } from "./sizes.ts";

const QUARTER = Math.PI / 2;
const HEARTH_DEEP = TO_COUNTER + 2.16;
const POT_TOP = HEARTH.top + 0.1;
const RACK = 2.02;
const LAMPLIGHT = { color: 0xffcf9e, strength: 4, reach: 9 } as const;
const FIRELIGHT = { color: 0xff8a3c, strength: 2.2, reach: 4.5 } as const;
const CAT = { across: 1.62, fromWall: 0.4 } as const;
const WAVE = { every: 1.6, reach: 0.85, snap: 0.7 } as const;
const BUBBLES_PER_SECOND = 9;
const KEEPER = [0, 0, -(TO_COUNTER + 1.39)] as const;

const SHELVED = POTTERY.map((tint, i) => ({ across: -0.42 + i * 0.36, tint, tall: 2 + ((i * 2) % 3) }));
const CONDIMENTS = [
  { asset: "condiment_tray", aside: 0, up: 0 },
  { asset: "chopstick_jar", aside: -0.12, up: 0.014 },
  { asset: "sauce_bottle", aside: -0.045, up: 0.014, tint: 0x3a1a10 },
  { asset: "sauce_bottle", aside: 0.02, up: 0.014, tint: 0xe9dcc0 },
  { asset: "chili_pot", aside: 0.082, up: 0.014 },
  { asset: "pepper_shaker", aside: 0.143, up: 0.014 },
] as const;
const DISHES_OF_THE_DAY = ["tablet_bowl", "tablet_egg", "tablet_swirl"] as const;
const PLANKS = [0xdcb784, 0xe9cfa0, 0xd2a870, 0xe2c08e] as const;
const BENCHES = [-0.45, 1.05, 2.55] as const;
const JARS = [0x5c2a18, 0x26262a, 0xe0c48a] as const;
const NEST = { asset: "noodle_nest", at: [0, 0, 0], turn: [0, 0, 0] } as const;
const SLICED = [0, 1, 2, 3].map((i) => ({ asset: "pork_slice", at: [0.62 + i * 0.13, 0.02, 0.05], turn: [0, 0.45, i * 1.2] }) as const);
const SIDE = COUNTER.corners[2][0];

function stand(asset: string, across: number, deep: number, up = 0, turn = 0, finish: Pick<Piece, "tint" | "pitch" | "roll"> = {}): Piece {
  return { asset, at: [across, up, -deep], turn, ...finish };
}

function layPlace(place: Place, i: number): Piece[] {
  const middle = COUNTER.depth / 2 - 0.03;
  return [
    stand("stool", ...before(place, -0.3), 0, place.turn),
    stand("place_mat", ...before(place, middle), COUNTER.top, place.turn),
    stand("spoon", ...before(place, BOWL_AWAY, 0.105), COUNTER.top + 0.007, place.turn + 0.1),
    stand("chopsticks", ...before(place, middle, 0.162), COUNTER.top + 0.014, place.turn),
    ...(i % 2 ? CONDIMENTS.map(({ asset, aside, up, ...finish }) => stand(asset, ...before(place, COUNTER.ledge.from + 0.1, 0.02 + aside), COUNTER.ledge.top + up, place.turn, finish)) : []),
  ];
}

function hangTablets(across: number, deep: number, up: number, turn: number): Piece[] {
  return Array.from({ length: TABLETS }, (_, i) => {
    const aside = (i - (TABLETS - 1) / 2) * 0.15;
    return stand(DISHES_OF_THE_DAY[i % 3]!, across + Math.cos(turn) * aside + Math.sin(turn) * 0.014, deep + Math.sin(turn) * aside - Math.cos(turn) * 0.014, up, turn, { tint: i % 5 === 2 ? 0xc94a34 : PLANKS[i % PLANKS.length]!, roll: ((i * 7) % 5 - 2) * 0.012 });
  });
}

function hangMenu(across: number, deep: number, up: number, turn: number): Piece[] {
  return [
    stand("menu_rail", across, deep, up, turn),
    ...hangTablets(across, deep, up, turn),
  ];
}

function wave({ back }: Room, clock: number): Piece {
  const beckon = Math.max(0, Math.sin((clock * Math.PI * 2) / WAVE.every)) ** WAVE.snap;
  return { ...stand("cat_paw", CAT.across + 0.07, -back - CAT.fromWall - 0.01, BENCH.top + 0.12), pitch: beckon * WAVE.reach };
}

const turningTablets = ({ back }: Room): Piece[] => hangTablets(2.55, -back - 0.02, 2.16, 0);

const lanternSpots = [
  ...[-1.85, -0.62, 0.62, 1.85].map((across) => [across, TO_COUNTER + 0.25] as const),
  ...[1.5, 2.9].flatMap((far) => [-SIDE, SIDE].map((across) => [across, TO_COUNTER + far] as const)),
];

export default {
  furnish(room): Furnishing<"paw" | Mover | NightMover> {
    const { halfWidth, back, height } = room;
    const wall = -back;
    const bench = wall - BENCH.depth / 2;
    return {
      pieces: [
        stand("counter", 0, TO_COUNTER),
        ...PLACES.flatMap(layPlace),
        ...TRAYS.flatMap((tray, i) => lay(tray, trayAt(i))),
        stand("hearth", 0, HEARTH_DEEP),
        ...[-0.5, 0.5].map((across) => stand("burner", across, HEARTH_DEEP, HEARTH.top)),
        stand("noodle_boiler", -0.5, HEARTH_DEEP, POT_TOP),
        stand("broth_pot", 0.5, HEARTH_DEEP, POT_TOP),
        ...basketSpots.slice(0, 4).flatMap(([across, deep, turn], i) => [
          stand("strainer", across - 0.5, HEARTH_DEEP + deep, POT_TOP + 0.378, turn),
          ...(i % 2 ? [] : lay([NEST], { across: across - 0.5, deep: HEARTH_DEEP + deep, up: POT_TOP + 0.285, turn })),
        ]),
        stand("rack", 0, HEARTH_DEEP, RACK),
        stand("garlic_braid", -0.2, HEARTH_DEEP - 0.42, RACK),
        stand("chili_braid", 0.27, HEARTH_DEEP - 0.42, RACK),
        ...[-0.75, -0.5, 0.52, 0.76].map((across, i) => i % 3 === 1 ? { ...stand("strainer", across, HEARTH_DEEP - 0.42, RACK - 0.37), roll: QUARTER } : stand("ladle", across, HEARTH_DEEP - 0.42, RACK - 0.015, i * 0.2)),
        ...[-0.4, 0.42].map((across) => stand("ladle", across, HEARTH_DEEP + 0.42, RACK - 0.015, Math.PI)),
        ...BENCHES.flatMap((across) => [stand("bench", across, bench), stand("splash", across, wall - 0.012, BENCH.top)]),
        ...[-0.63, 2.45].map((across) => stand("cutting_board", across, bench - 0.03, BENCH.top)),
        stand("pork_roll", -0.81, bench - 0.01, BENCH.top + 0.05),
        ...[-0.45, 2.55].map((across) => stand("knife", across, bench - 0.17, BENCH.top + 0.05, 0.16)),
        ...[0, 1, 2, 3, 4].map((i) => stand("leek", 0.12, bench + 0.03 + (i % 3) * 0.036, BENCH.top + 0.02 + Math.floor(i / 3) * 0.032, 0.03 * (i - 2), { roll: QUARTER })),
        ...[0, 1].map((i) => stand("leek", 2.66, bench - 0.03 + i * 0.05, BENCH.top + 0.07, 0.08 * i, { roll: QUARTER })),
        stand("rice_pot", 0.61, bench, BENCH.top),
        ...JARS.map((tint, i) => stand("jar", 0.94 + i * 0.165, bench + 0.06, BENCH.top, 0, { tint })),
        stand("egg_box", 2, bench + 0.02, BENCH.top),
        ...Array.from({ length: 11 }, (_, i) => stand("egg", 1.892 + (i % 4) * 0.072, bench - 0.052 + Math.floor(i / 4) * 0.072, BENCH.top + 0.012, i * 1.3)),
        ...SHELVED.flatMap(({ across, tint, tall }) => Array.from({ length: tall }, (_, i) => lay([lump("bowl", [0, 0, 0], [0, 0, 0], tint)], { across, deep: wall - 0.15, up: 1.518 + i * 0.034, turn: i }))).flat(),
        ...SHELVED.flatMap(({ across, tint }, i) => [stand("flask", across - 0.12, wall - 0.14, 1.938, 0, { tint }), stand("cup", across + 0.02, wall - 0.14, 1.938, 0, { tint: SHELVED[(i + 2) % SHELVED.length]!.tint }), stand("cup", across + 0.02, wall - 0.14, 1.98, 0, { tint })]),
        ...lay(SLICED, { across: -0.63, deep: bench - 0.03, up: BENCH.top + 0.052, turn: 0 }),
        ...[0, 1, 2, 3, 4, 5].flatMap((i) => lay([NEST], { across: 2.335 + (i % 3) * 0.155, deep: 0.675 + Math.floor(i / 3) * 0.15, up: 0.912, turn: i * 1.7 })),
        stand("bowl_shelf", 0.3, wall - 0.16, 1.5),
        stand("menu_rail", 2.55, wall - 0.02, 2.16),
        ...hangMenu(halfWidth - 0.03, 3.6, 2.06, -QUARTER),
        stand("nook_curtain", -2.55, wall - 0.06, 2),
        stand("lucky_cat", CAT.across, wall - CAT.fromWall, BENCH.top),
        stand("noodle_table", 2.05, 0.72),
        stand("noodle_maker", 1.57, 0.74, 0.86, 0.1),
        stand("dough", 1.93, 0.8, 0.86),
        stand("noodle_tray", 2.49, 0.75, 0.86),
        ...[0, 1, 2].map((i) => stand("noodle_tray", 2.47, 0.72, 0.256 + i * 0.056, (i - 1) * 0.03)),
        stand("flour_bag", 1.65, 0.74, 0.256),
        stand("crate", 0.6, 0.62, 0, 0.1),
        ...Array.from({ length: 11 }, (_, i) => stand("leek", 0.41 + (i % 6) * 0.075 + Math.floor(i / 6) * 0.03, 0.55 + Math.floor(i / 6) * 0.14, 0.025, i * 1.1, { pitch: ((i * 3) % 5 - 2) * 0.03 })),
        stand("water_station", 0.2 - halfWidth, 1.95, 0, QUARTER),
        stand("water_jug", 0.17 - halfWidth, 1.84, 0.825, QUARTER),
        ...Array.from({ length: 6 }, (_, i) => stand("cup", 0.12 - halfWidth + Math.floor(i / 2) * 0.085, 2.03 + (i % 2) * 0.09, 0.825, 0, { tint: 0xd9ecee })),
      ],
      moving: { paw: wave(room, 0), ...tableware(lanternSpots, height), ...nightThings(room, turningTablets(room)) },
      panes: [],
      seats: { stool: [pose([0, STOOL_HEIGHT, 0], Math.PI)] },
      keys: { stool: SEAT_KEYS },
      keeper: { at: KEEPER, turn: 0 },
      lights: [
        { ...LAMPLIGHT, at: [0, 2.15, -(TO_COUNTER + 0.6)] },
        { ...FIRELIGHT, at: [0, 1.5, -HEARTH_DEEP] },
      ],
    };
  },
  run(live) {
    const { room, move, play } = live;
    const eating = eat(live, lanternSpots, KEEPER);
    const darken = nightfall(live, { lanterns: lanternSpots.length, tablets: turningTablets(room), keeper: KEEPER, lamps: [LAMPLIGHT, FIRELIGHT] });
    return {
      step(moment) {
        move("paw", wave(room, moment.clock));
        for (const across of [-0.5, 0.5]) if (Math.random() < BUBBLES_PER_SECOND * moment.dt) play(bubble, [across, POT_TOP + 0.4, -HEARTH_DEEP]);
        eating.step(moment);
        darken(moment.guests, moment.clock, moment.dt);
      },
    };
  },
} satisfies Venue<"paw" | Mover | NightMover>;
