import { pose } from "../../world/seatPoses.ts";
import type { Vec } from "../../world/sculptor.ts";
import type { Furnishing, Piece, Venue } from "../venue.ts";
import { SPECKS } from "./effects.ts";
import { CUPS, Mixing } from "./mixing.ts";
import { MIXTURES } from "./mixtures.ts";
import { FLASK_AT, hideAway, MORTAR_AT, placeMixture, placePhial } from "./placing.ts";
import { BENCH, besideTheDoor, CHEST, FLASK, KETTLE, RING, SHELF, tableAt, WALL } from "./sizes.ts";

const SPECK_ASSETS = ["bubble", "ember", "crescent", "blossom", "puff", "star", "music_note", "flake"] as const;
const LAMPLIGHT = { color: 0xffd9a0, strength: 3, reach: 8 } as const;
const SHELF_TONES = [0xd7e4dc, 0xb8d4cc, 0xe6cf94, 0xd59a86, 0x9db7c9, 0xc7b3d9] as const;
const GLOBE_TONES = [0x2fa38c, 0xd84f42, 0x3f86c8] as const;

function fillShelf(at: Vec, turn: number, seed: number): Piece[] {
  return [
    { asset: "jar_shelf", at, turn },
    ...SHELF.rows.flatMap((up, row) => Array.from({ length: SHELF.jars }, (_, i): Piece => {
      const along = ((i + 0.5) / SHELF.jars - 0.5) * (SHELF.w - 0.12);
      return { asset: (i + row + seed) % 3 ? "shelf_jar" : "shelf_bottle", at: [at[0] + Math.cos(turn) * along, up, at[2] - Math.sin(turn) * along], turn: turn + (((i * 7 + row * 3 + seed) % 5) - 2) * 0.08, tint: SHELF_TONES[(i * 2 + row * 3 + seed) % SHELF_TONES.length]! };
    })),
  ];
}

export default {
  furnish(room): Furnishing {
    const { halfWidth, back, front, height, doorX } = room;
    const side = besideTheDoor(doorX);
    const besideTheWall = Math.floor((halfWidth - WALL.w / 2 - 0.08) / (SHELF.w + 0.04));
    const alongTheSide = halfWidth - RING.outer > 1.9 ? 3 : 0;
    const paint = { tint: room.paint };
    const table = tableAt(room);
    const lamps = [-1.95, back + 1.15].map((out): Vec => [0, height, out]);
    return {
      pieces: [
        ...Array.from({ length: RING.segments }, (_, i): Piece => ({ asset: i % 2 ? "counter_corner" : "counter_segment", at: [0, 0, RING.out], turn: (i / RING.segments) * Math.PI * 2, ...paint })),
        { asset: "still_kettle", at: [0, KETTLE.up, RING.out] },
        { asset: "glass_coil", at: [0, 0, RING.out] },
        { asset: "marble_mortar", at: MORTAR_AT },
        { asset: "flask_stand", at: FLASK_AT, turn: FLASK.angle },
        { asset: "phial_wall", at: [0, 0, back + WALL.out], ...paint },
        ...[-1, 1].map((end): Piece => ({ asset: "drawer_chest", at: [(end * CHEST.w) / 2, 0, back + CHEST.d / 2 + 0.01], ...paint })),
        { asset: "brass_balance", at: [0.42, CHEST.h, back + 0.29], turn: -0.15 },
        ...[-1, 1].flatMap((end) => Array.from({ length: besideTheWall }, (_, i) => fillShelf([end * (WALL.w / 2 + 0.1 + (i + 0.5) * (SHELF.w + 0.04)), 0, back + SHELF.d / 2 + 0.02], 0, i + end + 1)).flat()),
        ...[-1, 1].flatMap((end) => Array.from({ length: alongTheSide }, (_, i) => fillShelf([end * (halfWidth - SHELF.d / 2 - 0.02), 0, back + 1.05 + i * (SHELF.w + 0.04)], (-end * Math.PI) / 2, i * 2 + end + 1)).flat()),
        { asset: "window_table", at: table, ...paint },
        ...GLOBE_TONES.map((tint, i): Piece => ({ asset: "show_globe", at: [table[0] + (i - 1) * 0.42, i === 1 ? 0.8 : 0.64, table[2]], tint })),
        { asset: "waiting_bench", at: [side * (halfWidth - 0.26), 0, front - 1.5], turn: (-side * Math.PI) / 2 },
        { asset: "green_cross", at: [side * (halfWidth - 0.03), 1.75, front - 1.5], turn: (-side * Math.PI) / 2 },
        ...[-1, 1].flatMap((end) => [0, 1, 2, 3].map((i): Piece => ({ asset: "herb_bunch", at: [end * (halfWidth - 0.24 - (i % 2) * 0.1), height, back + 1.3 + i * 0.62], turn: i * 1.3 + end }))),
        ...lamps.map((at): Piece => ({ asset: "globe_lamp", at })),
      ],
      moving: {
        ...placeMixture(null, 0),
        ...Object.fromEntries(MIXTURES.map((_, i) => [`phial${i}`, placePhial(room, i, 0)])),
        ...Object.fromEntries(Array.from({ length: CUPS * SPECKS }, (_, i) => [`speck${Math.floor(i / SPECKS)}_${i % SPECKS}`, hideAway(SPECK_ASSETS[i % SPECK_ASSETS.length]!)])),
      },
      panes: [],
      seats: { waiting_bench: [-0.3, 0.3].map((along) => pose([along, BENCH.up + 0.045, 0.02])) },
      keys: {},
      keeper: { at: [0, 0, RING.out], turn: 0 },
      lights: lamps.map(([across, up, out]) => ({ ...LAMPLIGHT, at: [across, up - 0.55, out] })),
    };
  },
  run(room) {
    const mixing = new Mixing(room);
    return { step: (moment) => mixing.step(moment) };
  },
} satisfies Venue;
