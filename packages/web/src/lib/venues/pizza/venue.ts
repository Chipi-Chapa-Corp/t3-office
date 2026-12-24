import type { Vec } from "../../world/sculptor.ts";
import { AT_TABLE, pose, type Posture, UPRIGHT } from "../../world/seatPoses.ts";
import { DISH_SCALE, SMALL } from "../kitchen/ingredients.ts";
import { on, stand } from "../kitchen/stand.ts";
import type { Furnishing, Piece, Room, Venue } from "../venue.ts";
import { type Counter, cook, equipment, MARBLE_KEYS, type Mover, OVEN_KEYS, TABLE_KEYS } from "./kitchen.ts";
import { furnishDining, pianoIn } from "./dining.ts";
import { DOUGH_COLOR, type Layer, layerAt, sizeOf } from "./drawing.ts";
import { TALLIES } from "./feast.ts";
import { crateful, fillTub, HEAPS, pile } from "./layout.ts";
import { BALL, FULL, type Pie } from "./pie.ts";
import { type PianoKey, PIANO_KEYS, pianoKeys, playPiano } from "./piano.ts";
import { ovenAt, PLACES } from "./places.ts";
import { BENCH, DINING, FRIDGE, MARBLE, OVEN, PIANO } from "./sizes.ts";

const QUARTER = Math.PI / 2;
const TAU = Math.PI * 2;
const STANDING: Posture = { ...UPRIGHT, verb: "Step up" };
const LAMPLIGHT = { color: 0xffd9a6, strength: 3.4, reach: 9 } as const;
const FIRELIGHT = { color: 0xffa050, strength: 2, reach: 5 } as const;
const KEEPER: Vec = [-1.05, 0, -4.68];
const SODAS = [0xd9472f, 0xf0a030, 0x4d8f6a, 0x8a4a2a] as const;
const LABELS = [0xb5382a, 0x2f5a4c, 0xe0a83e] as const;
const BOXES = 3.45;

const LEFTOVER: Pie = { ...BALL, phase: "board", size: FULL, baked: 13 };
const LEFTOVER_LAYERS: readonly Layer[] = ["crust", "sauce", "cheese", "salami"];
const besideThePies = (asset: string, turn: number, away: number): Piece => ({ asset, at: [MARBLE.across + Math.sin(turn) * away, MARBLE.top + 0.001, Math.cos(turn) * away - MARBLE.deep], turn, scale: SMALL });
const TABLE = MARBLE.top + 0.056;
const onTheTable: readonly Piece[] = [
  stand("turntable", MARBLE.across, MARBLE.deep, MARBLE.top),
  ...HEAPS.flatMap((heap, i) => fillTub(stand("tub", MARBLE.across + Math.sin((i / 5) * TAU) * 0.275, MARBLE.deep + Math.cos((i / 5) * TAU) * 0.275, TABLE, i, { scale: SMALL }), heap)),
  stand("basil_pot", MARBLE.across, MARBLE.deep, TABLE, 0, { scale: SMALL }),
  besideThePies("hand_print", 0.5, 0.79),
  besideThePies("flour", -0.52, 0.76),
  besideThePies("scraper", -0.6, 0.73),
];

function pantryBench(bench: Piece): Piece[] {
  const lay = (asset: string, x: number, deep: number, turn: number, finish: Pick<Piece, "tint" | "scale"> = {}, rise = 0) => on(bench, asset, x, deep, BENCH.top + rise, { turn, ...finish });
  return [
    bench,
    ...[0, 1, 2].map((i) => lay("dough_tray", -0.55, 0, (i - 1) * 0.03, {}, i * 0.086)),
    lay("flour", -0.06, -0.06, 0.4, { scale: SMALL }),
    ...([[-0.14, 0.03, 1], [-0.02, 0.05, 0.92], [-0.1, -0.1, 0.8]] as const).map(([x, deep, size]) => lay("dough_ball", x, deep, x * 40, { tint: DOUGH_COLOR, scale: [DISH_SCALE * size, DISH_SCALE * size, DISH_SCALE * size] }, 0.001)),
    lay("scraper", 0.05, -0.12, 0.6, { scale: SMALL }, 0.002),
    lay("cloth", 0.2, 0.17, 0.3, { scale: SMALL }),
    lay("grater", 0.36, -0.06, -0.25, { scale: SMALL }),
    lay("oil_can", 0.41, 0.17, -0.7),
    lay("cheese_wheel", 0.64, 0.04, 0.6),
    lay("cheese_wheel", 0.64, 0.04, 2.4, { scale: [0.86, 0.9, 0.86] }, 0.122),
  ];
}

function takeaway(bench: Piece): Piece[] {
  const lay = (asset: string, x: number, deep: number, turn: number, finish: Pick<Piece, "scale"> = {}, rise = 0) => on(bench, asset, x, deep, BENCH.top + rise, { turn: turn - QUARTER, ...finish });
  const box = lay("open_box", 0.13, -0.02, 0.06, { scale: SMALL });
  const [across, up, out] = box.at;
  return [
    bench,
    ...Array.from({ length: 12 }, (_, i) => lay("pizza_box", 0.61, 0.02 + (i % 3) * 0.006, ((i * 5) % 7 - 3) * 0.018, {}, i * 0.0372)),
    box,
    ...Array.from({ length: 5 }, (_, slice) => LEFTOVER_LAYERS.map((layer) => layerAt(layer, LEFTOVER, slice, { at: [across, up + 0.005, out], turn: 0.9 }, sizeOf(FULL)))).flat(),
    lay("order_pad", -0.24, -0.1, 0.22, { scale: SMALL }),
    lay("basil_pot", -0.62, 0.02, 1, { scale: [0.4, 0.4, 0.4] }),
  ];
}

const chalkUp = ({ halfWidth }: Room): Piece[] =>
  Array.from({ length: TALLIES }, (_, i) => {
    const isStroke = i % 5 === 4;
    const aside = -0.36 + Math.floor(i / 5) * 0.27 + (isStroke ? 0.045 : (i % 5) * 0.03);
    return stand("tally", halfWidth - 0.063, BOXES - aside, 1.95 - 0.365, -QUARTER, isStroke ? { roll: 1.05, scale: [1, 2, 1] } : {});
  });

const counterOf = (room: Room): Counter => ({ table: onTheTable, tallies: chalkUp(room) });

function furnishKitchen(room: Room): Furnishing<Mover> {
  const { halfWidth, back, height } = room;
  const wall = -back;
  const bench = wall - BENCH.depth / 2 - 0.02;
  const [ovenAcross, , ovenOut] = ovenAt(room);
  const [fridge, chill] = [halfWidth - FRIDGE.width / 2 - 0.04, wall - 0.31];
  const pantry = 0.93 - halfWidth;
  return {
    pieces: [
      stand("marble", MARBLE.across, MARBLE.deep),
      ...PLACES.map(({ at: [across, up, out], turn }) => stand("floor_mat", across, -out, up, turn)),
      stand("oven_mat", ovenAcross + 0.1, -ovenOut - OVEN.depth / 2 - 0.36),
      stand("oven", ovenAcross, -ovenOut),
      stand("gauge", ovenAcross, -ovenOut - OVEN.depth / 2 - 0.012, 1.82, 0, { scale: SMALL }),
      stand("oven_door", -1.2, wall - 0.1, 1.518, 0, { pitch: -0.16 }),
      ...pile(ovenAcross, -ovenOut - 0.5, 0.11, { lines: 4, step: 0.165, rise: 0.145, length: 0.5 }),
      ...[0, 1, 2, 3].map((i) => stand("log", ovenAcross - 0.54 + (i % 2) * 0.03, -ovenOut - 0.42 + i * 0.18, OVEN.floor + 0.045 + (i % 2) * 0.04, (i - 1.5) * 0.35, { roll: i * 2, tint: 0x5a4038, scale: [0.5, 0.5, 0.62] })),
      stand("lamp", MARBLE.across, MARBLE.deep, height, 0, { scale: [1.35, 1, 1.35] }),
      stand("lamp", pantry, bench - 0.5, height),
      stand("wood_rack", -1.2, wall - 0.24),
      ...pile(-1.2, wall - 0.42, 0.137, { lines: 9, step: 0.148, rise: 0.132, length: 0.36 }),
      ...pantryBench(stand("prep_bench", pantry, bench)),
      stand("wall_shelf", pantry, wall - 0.13, 1.8),
      ...Array.from({ length: 13 }, (_, i) => stand("tomato_can", pantry - 0.62 + (i % 7) * 0.17 + (i > 6 ? 0.085 : 0), wall - 0.13, 1.818 + (i > 6 ? 0.172 : 0), (i % 5) * 0.12 - 0.2, { tint: LABELS[(i + (i > 6 ? 1 : 0)) % 3]! })),
      ...[-0.66, -0.44, -0.2, 0.3, 0.52].map((aside, i) => stand("salami_string", pantry + aside, wall - 0.13, 1.784, i * 1.3, { scale: [1, 0.86 + (i % 3) * 0.12, 1] })),
      ...[0, 1, 2].map((i): Piece => stand("tomato_crate", 0.2 - halfWidth, 3.45 + (i === 2 ? 0.05 : 0) + (i === 1 ? 0.62 : 0), i === 2 ? 0.182 : 0, QUARTER + (i - 1) * 0.04)).flatMap((crate, i) => (i === 0 ? [crate] : crateful(crate))),
      stand("flour_sack", 0.22 - halfWidth, 4.82, 0, QUARTER),
      stand("peel_rack", 1.86, wall - 0.02, 1.8),
      ...[-0.24, 0.24].map((aside) => stand("peel", 1.86 + aside, wall - 0.075, 0.53, 0, { pitch: -QUARTER })),
      stand("soda_fridge", fridge, chill),
      ...Array.from({ length: FRIDGE.shelves * 6 }, (_, i) => stand("soda_bottle", fridge - 0.255 + (i % 6) * 0.102, chill - 0.14 + ((i * 3) % 4) * 0.012, FRIDGE.floor + 0.004 + Math.floor(i / 6) * FRIDGE.step, i * 1.9, { tint: SODAS[(Math.floor(i / 6) + Math.floor((i % 6) / 2)) % SODAS.length]!, scale: SMALL })),
      ...[0, 1].map((i) => stand("flour_sack", halfWidth - 0.2, 5.05 - i * 0.44, 0, -QUARTER + i * 0.12)),
      ...takeaway(stand("prep_bench", halfWidth - BENCH.depth / 2 - 0.02, BOXES, 0, -QUARTER)),
      stand("menu_board", halfWidth - 0.03, BOXES, 1.95, -QUARTER),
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
}

const BUILT_FOR = 6.44;
const spareOf = ({ back }: Room): number => -back - BUILT_FOR;
const kitchenOf = (room: Room): Room => ({ ...room, back: -BUILT_FOR });
const inward = ([across, up, out]: Vec, spare: number): Vec => [across, up, out - spare];

export default {
  furnish(room): Furnishing<Mover | PianoKey> {
    const spare = spareOf(room);
    const { pieces, moving, panes, seats, keys, keeper, lights } = furnishKitchen(kitchenOf(room));
    const sunk = <Placed extends { readonly at: Vec }>(placed: Placed): Placed => ({ ...placed, at: inward(placed.at, spare) });
    const dining = furnishDining(room, spare);
    const piano = pianoIn(dining);
    const tables = dining.filter(({ asset }) => asset === "dining_table");
    return {
      pieces: [...pieces.map(sunk), ...dining, ...tables.map(({ at: [across, , out] }) => stand("lamp", across, -out, room.height))],
      moving: { ...(Object.fromEntries(Object.entries(moving).map(([name, piece]) => [name, sunk(piece)])) as Record<Mover, Piece>), ...(piano && pianoKeys(piano)) },
      panes: panes.map(sunk),
      seats: { ...seats, dining_bench: [-0.32, 0.32].map((side) => pose([side, DINING.seat, 0], Math.PI, AT_TABLE)), ...(piano && { piano_stool: [pose([0, PIANO.stool, 0], Math.PI, AT_TABLE)] }) },
      keys: { ...keys, dining_bench: TABLE_KEYS, piano_stool: PIANO_KEYS },
      keeper: keeper && sunk(keeper),
      lights: [...lights.map(sunk), ...tables.filter((_, i) => i % 2 === 0).map(({ at: [across, , out] }) => ({ ...LAMPLIGHT, strength: 2, at: [across, 2.05, out] as const }))],
    };
  },
  run(live) {
    const { room, move, play, direct } = live;
    const spare = spareOf(room);
    const kitchen = kitchenOf(room);
    const running = cook(
      {
        ...live,
        room: kitchen,
        move: (name, piece) => move(name, { ...piece, at: inward(piece.at, spare) }),
        play: (ring, at) => play(ring, inward(at, spare)),
        direct: (at, pose, bend) => direct(inward(at, spare), pose, bend),
      },
      KEEPER,
      counterOf(kitchen),
    );
    const piano = pianoIn(furnishDining(room, spare));
    const playing = piano && playPiano(live, piano);
    let heldBefore: ReadonlySet<string> = new Set();
    return {
      step(moment) {
        const { clock, dt, guests, held } = moment;
        const listening = playing?.(clock, dt, guests, (code) => held.has(code) && !heldBefore.has(code));
        if (listening) direct(inward(KEEPER, spare), listening);
        running.step({ ...moment, guests: guests.map((guest) => ({ ...guest, at: inward(guest.at, -spare) })) });
        heldBefore = new Set(held);
      },
    };
  },
} satisfies Venue<Mover | PianoKey>;
