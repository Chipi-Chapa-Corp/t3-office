import { AT_LOW_TABLE, pose } from "../../world/seatPoses.ts";
import type { Vec } from "../../world/sculptor.ts";
import { openness } from "../openness.ts";
import type { Furnishing, Piece, Room, Venue } from "../venue.ts";
import { secondOf, KNOCK_AT, knockOnBamboo, ROUND, tiltAt } from "./fountain.ts";
import { slideOnWood } from "./screen.ts";
import { ALCOVE, BASIN, CABINET, COUNTER, MAT, SCREEN, STAND, TABLE } from "./sizes.ts";

const TINS = [0x4d6b46, 0x8c3f38, 0xc99a45, 0x35507a, 0x2f3340] as const;
const CUSHIONS = [0x8c3f38, 0x35507a] as const;
const TINS_ON_A_SHELF = 5;
const AISLE = 1.05;
const TABLE_ROOM = 1.75;
const TABLES_OUT = -2.95;
const FROM_THE_BACK = 1.62;
const KEEPER_BEHIND = 0.66;
const LAMPLIGHT = { color: 0xffc98a, strength: 3, reach: 8 } as const;
const LANTERN_DROP = 0.7;
const HANDLE_BEHIND = 1.4;

type Moving = "spout" | "screen";

const farSide = ({ doorX }: Room) => (doorX < 0 ? 1 : -1);

function setTable(across: number): Piece[] {
  const [low, high] = [MAT.thickness, MAT.thickness + TABLE.top];
  return [
    { asset: "low_table", at: [across, low, TABLES_OUT] },
    { asset: "teapot", at: [across + 0.06, high, TABLES_OUT], turn: 0.7 },
    ...[-1, 1].flatMap((side) =>
      [-1, 1].flatMap((end): Piece[] => [
        { asset: "zabuton", at: [across + side * 0.32, low, TABLES_OUT + end * 0.62], turn: end > 0 ? Math.PI : 0, tint: CUSHIONS[side < 0 ? 0 : 1] },
        { asset: "tea_cup", at: [across + side * 0.34, high, TABLES_OUT + end * 0.2], tint: 0xe6ddc6 },
      ]),
    ),
  ];
}

function fillCabinet(across: number, out: number): Piece[] {
  return [
    { asset: "tea_cabinet", at: [across, 0, out] },
    ...CABINET.rows.flatMap((height, row) =>
      Array.from({ length: TINS_ON_A_SHELF }, (_, i): Piece => ({
        asset: "tea_tin",
        at: [across + ((i + 0.5) / TINS_ON_A_SHELF - 0.5) * (CABINET.width - 0.12), height, out + 0.03],
        turn: (((i * 7 + row * 3) % 5) - 2) * 0.09,
        tint: TINS[(i + row * 2) % TINS.length],
      })),
    ),
  ];
}

function layMats({ halfWidth, back }: Room, from: number, to: number): Piece[] {
  const columns = Math.floor((halfWidth * 2) / MAT.width);
  const rows = Math.floor((from - to) / MAT.length);
  const wide = (halfWidth * 2) / columns / MAT.width;
  return Array.from({ length: columns * rows }, (_, i) => ({
    asset: "tatami",
    at: [-halfWidth + ((i % columns) + 0.5) * MAT.width * wide, 0, Math.max(from - (Math.floor(i / columns) + 0.5) * MAT.length, back + MAT.length / 2)],
    scale: [wide, 1, 1],
  }));
}

function placeSpout(room: Room, tilt: number): Piece {
  const [across, out] = basinSpot(room);
  return { asset: "water_spout", at: [across + BASIN.across, BASIN.pivot, out], roll: tilt };
}

function basinSpot({ halfWidth, front, ...room }: Room): readonly [number, number] {
  return [farSide({ halfWidth, front, ...room }) * (halfWidth - 0.75), front - 0.62];
}

function placeScreen(room: Room, nth: 0 | 1, slid: number): Piece {
  const side = farSide(room);
  return { asset: "shoji", at: [side * (room.halfWidth - SCREEN.tracks[nth]), 0, room.front - 1.85 - (nth + slid) * SCREEN.apart], turn: (-side * Math.PI) / 2 };
}

export default {
  furnish(room): Furnishing<Moving> {
    const { halfWidth, back, front, height, doorX } = room;
    const side = farSide(room);
    const tables = Math.max(1, Math.floor((Math.abs(side * halfWidth - doorX) - AISLE) / TABLE_ROOM));
    const wall = back + CABINET.depth / 2 + 0.02;
    const counter: Vec = [side * (halfWidth - COUNTER.width / 2 - 0.1), 0, back + FROM_THE_BACK];
    const alcove: Vec = [-side * (halfWidth - ALCOVE.width / 2 - 0.05), 0, back + ALCOVE.depth / 2 + 0.02];
    const cabinets = Math.floor((halfWidth * 2 - ALCOVE.width - 0.15) / (CABINET.width + 0.04));
    const [basinAcross, basinOut] = basinSpot(room);
    const [bonsaiAcross, bonsaiOut] = [basinAcross - side * 1.05, front - 0.5];
    const lanterns = [TABLES_OUT, counter[2]].map((out): Vec => [side * halfWidth * 0.4, height, out]);
    return {
      pieces: [
        ...layMats(room, front - 1.45, back),
        ...Array.from({ length: tables }, (_, i) => setTable(side * (halfWidth - 0.95 - i * TABLE_ROOM))).flat(),
        ...Array.from({ length: cabinets }, (_, i) => fillCabinet(side * (halfWidth - (i + 0.5) * (CABINET.width + 0.04)), wall)).flat(),
        { asset: "garden_view", at: [side * (halfWidth - 0.02), 0, front - 1.85], turn: (-side * Math.PI) / 2 },
        placeScreen(room, 0, 1),
        { asset: "tea_counter", at: counter },
        { asset: "iron_kettle", at: [counter[0] + side * 0.55, COUNTER.top, counter[2]], turn: side < 0 ? 0 : Math.PI },
        ...[0, 1, 2, 3].map((i): Piece => ({ asset: "tea_cup", at: [counter[0] - side * (0.1 + i * 0.11), COUNTER.top, counter[2] + 0.08], tint: i % 2 ? 0x54707a : 0xe6ddc6 })),
        { asset: "alcove", at: alcove },
        { asset: "ikebana", at: [alcove[0] + side * 0.36, ALCOVE.sill, alcove[2] - 0.02] },
        { asset: "water_basin", at: [basinAcross, 0, basinOut] },
        { asset: "bonsai_stand", at: [bonsaiAcross, 0, bonsaiOut] },
        { asset: "bonsai", at: [bonsaiAcross, STAND, bonsaiOut] },
        ...lanterns.map((at): Piece => ({ asset: "paper_lantern", at })),
      ],
      moving: { spout: placeSpout(room, tiltAt(0)), screen: placeScreen(room, 1, -1) },
      panes: [],
      seats: { zabuton: [pose([0, 0.22, -0.04], 0, AT_LOW_TABLE)] },
      keys: {},
      keeper: { at: [counter[0], 0, counter[2] - KEEPER_BEHIND], turn: 0 },
      lights: lanterns.map(([across, up, out]) => ({ ...LAMPLIGHT, at: [across, up - LANTERN_DROP, out] })),
    };
  },
  run({ room, notes, move, play, offer }) {
    let knocks: number | null = null;
    let slidAt: number | null = null;
    const [across, out] = basinSpot(room);
    return {
      step({ clock }) {
        move("spout", placeSpout(room, tiltAt(secondOf(clock))));
        const heard = Math.floor((clock - KNOCK_AT) / ROUND);
        if (knocks !== null && heard > knocks) play(knockOnBamboo, [across, BASIN.pivot, out]);
        knocks = heard;
        const note = notes.read("screen");
        const screen = placeScreen(room, 1, openness(note, clock) - 1);
        move("screen", screen);
        const movedAt = note?.at ?? 0;
        if (slidAt !== null && movedAt !== slidAt) play(slideOnWood, screen.at);
        slidAt = movedAt;
        const isOpen = note?.work === "open";
        offer({ at: [screen.at[0], 1.1, room.front - HANDLE_BEHIND], verb: isOpen ? "Slide shut" : "Slide open", press: () => notes.write("screen", isOpen ? "shut" : "open") });
      },
    };
  },
} satisfies Venue<Moving>;
