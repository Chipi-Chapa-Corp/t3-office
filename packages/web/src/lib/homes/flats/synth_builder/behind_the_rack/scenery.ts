import type { Prop } from "../../../../elsewhere/elsewhere.ts";
import type { Piece } from "../../../../venues/venue.ts";
import type { Vec } from "../../../../world/sculptor.ts";
import { BARS, DECK, DELAY_KNOB, DOOR, FLOOR_BELOW, HALL, HER_PLACE, PLATE, RATE_KNOB, RING, STUDIO } from "./sizes.ts";
import { STEPS } from "./voices.ts";

const BACK = Math.PI;
const [LEFT, RIGHT] = [Math.PI / 2, -Math.PI / 2];
const put = (asset: string, at: Vec, turn = 0, scale: Vec = [1, 1, 1]): Piece => ({ asset, at, turn, scale });
const big = (asset: string, x: number, z: number, turn: number, size: number, foot = FLOOR_BELOW): Piece => put(asset, [x, foot, z], turn, [size, size, size]);

export type PlateName = "record" | "left" | "right";
export const PLATES: Readonly<Record<PlateName, Vec>> = { record: PLATE.record, left: PLATE.left, right: PLATE.right };

export const GAUGES: readonly Vec[] = [-0.6, -0.2, 0.2, 0.6].map((x) => [x, DOOR.high + 0.33, DOOR.at - DOOR.thick - 0.12]);

const TILES = [-1, 0, 1].flatMap((column) => Array.from({ length: 5 }, (_, row): Piece => put("board", [column * 8, FLOOR_BELOW, -4 + row * 8], ((column * 3 + row * 2 + 3) % 4) * (Math.PI / 2))));
const CITY: readonly Piece[] = [
  big("can", -6.2, 0.6, 0.3, 1.5), big("can", -8.4, 2.8, 1.2, 1.05), big("can", 7.4, 7.6, 2, 1.7), big("can", 9.4, 5.2, 0.8, 1.1), big("can", 7.6, 19, 0.4, 1.9),
  big("chip", 6, 0.4, RIGHT, 1.3), big("chip", -7.2, 9.4, 0.2, 1.5), big("chip", -7, 22.5, LEFT, 1.4),
  big("coil", -5.2, 5.6, 0.5, 1.2), big("coil", 5.8, 12.6, 1.1, 1.3), big("coil", -9, 15.6, 0.2, 1.5),
  big("resistor", 4.6, 4, 0.9, 1.2), big("resistor", -4.4, 12.4, 0.2, 1.3), big("resistor", 5, 16.4, 1.4, 1.2), big("resistor", -4.8, 18.6, 1.3, 1.2),
  big("film_cap", -10.4, 6.6, LEFT, 1.4), big("film_cap", 10.6, 11.4, RIGHT, 1.6), big("film_cap", 9.6, 15.6, RIGHT, 1.2), big("film_cap", -10.4, 19.6, LEFT, 1.5),
  big("valve", 10.4, 1, 0, 0.62), big("valve", -10.6, 11.8, 0, 0.7), big("valve", 4.9, 22.6, 0, 0.55),
];
const CORDS: readonly Piece[] = [
  put("cord_a", [-4.6, 2.6, 1.5], 0.2), put("cord_b", [4.8, 3, 4.4], 0.4), put("cord_c", [-5.4, 3.4, 7.8], -0.3), put("cord_a", [5.6, 3.4, 14.6], 1.8), put("cord_b", [-5, 3.8, 20.2], 1.2), put("cord_c", [5.2, 3.2, 20.8], 0.1),
];
const HALLWAY: readonly Piece[] = [0, 1].flatMap((i) => {
  const middle = HALL.from + 3.2 + i * 6.4;
  return [put("hall_floor", [0, BARS.top, middle]), put("hall_wall", [-HALL.half, BARS.top, middle], LEFT), put("hall_wall", [HALL.half, BARS.top, middle], RIGHT)];
});
const back = STUDIO.to - 0.36;

export const REELS: readonly Piece[] = [-1, 1].map((side) => put("reel", [side * 3, BARS.top + 2.55, HALL.middle - 0.16], BACK));
export const HER_PADS: readonly Piece[] = Array.from({ length: STEPS }, (_, i) => put("synth_pad", [(3.5 - i) * 0.136, BARS.top + 0.79, back - 0.28], BACK));
export const BANK: readonly Piece[] = Array.from({ length: 8 }, (_, i) => put(i < 4 ? "bank_lamp_a" : "bank_lamp_b", [(1.5 - (i % 4)) * 0.3, BARS.top + (i < 4 ? 2.62 : 2.52), back - 0.24]));

export const SCENERY: readonly Prop[] = [
  put("rack_back", [0, 0, -DECK.deep]),
  { ...put("deck", [0, 0, 0]), isWhole: true },
  { ...put("deck", [0, 0, RING.to], BACK), isWhole: true },
  put("valve", [0, FLOOR_BELOW, (RING.from + RING.to) / 2], 0, [0.95, 0.7, 0.95]),
  put("door_frame", [0, 0, DOOR.at - DOOR.thick / 2], BACK),
  put("rate_stand", RATE_KNOB, BACK),
  { ...put("gangway", [0, 0, DOOR.at]), isWhole: true },
  put("scope", [-6.4, 0.4, 18.6], LEFT),
  ...TILES,
  ...CITY,
  ...CORDS,
  ...HALLWAY,
  put("hall_front", [0, BARS.top, HALL.from], BACK),
  put("machine", [0, BARS.top, HALL.middle + DOOR.thick / 2], BACK),
  put("tape_path", [0, BARS.top, HALL.middle], BACK),
  put("machine", [0, BARS.top, HALL.to - DOOR.thick / 2], BACK),
  put("studio", [0, BARS.top, STUDIO.from]),
  ...[-1, 0, 1].map((i) => put("synth_wall_0", [i * 1.23, BARS.top, back], BACK)),
  put("synth_sequencer", [0, BARS.top, back - 0.02], BACK),
  put("synth_plant", [-2.6, BARS.top, 44.2]),
  put("synth_speaker", [2.35, BARS.top, back], BACK),
  put("synth_keys", [2.95, BARS.top, 42.2], RIGHT),
  put("synth_lava", [2.4, BARS.top + 0.96, back - 0.1], BACK),
  put("synth_neon", [-STUDIO.half + 0.03, BARS.top + 1.9, 41.6], LEFT),
  put("synth_crate", [-2.7, BARS.top, 40.4], 0.5),
  put("her_rug", [HER_PLACE[0], BARS.top, 42.4]),
  put("delay_stand", DELAY_KNOB, BACK),
];
