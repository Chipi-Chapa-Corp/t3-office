import { pose } from "../../world/seatPoses.ts";
import type { Vec } from "../../world/sculptor.ts";
import type { Piece, Room, Venue } from "../venue.ts";
import { DOOR } from "./firing.ts";
import { GLAZES } from "./glazes.ts";
import { AT_THE_WHEEL } from "./potter.ts";
import { KILN, KILN_AT, PLATFORM, RACK, TUBS, WHEELS } from "./sizes.ts";
import { WHEEL_KEYS } from "./wheelWork.ts";
import { type Moving, openWorkshop, placeKilnDoor, placeKilnFloor } from "./workshop.ts";

const QUARTER = Math.PI / 2;
const GLAZE_OUT = -5.35;
const RACKS_OUT = [-4.05, -5.65, -7.25] as const;
const LAMPS = [[-2.75, -1.35], [-0.75, -1.35], [2.6, -1.7], [2.5, -4.6], [-2.4, -5.3], [-1.9, -8.2], [1.6, -8.2]] as const;
const LAMPLIGHT = { color: 0xffd296, strength: 2.2, reach: 7 } as const;
const FIRELIGHT = { at: [KILN_AT[0], 0.95, KILN_AT[2] + KILN.radius + 0.4], color: 0xff8a3a, reach: 6, strength: 2.6 } as const;
const LAMP_DROP = 1;
const PLATES = [1.1, 0.85, 1.25, 0.95, 1.15, 0.9, 1.3, 0.85, 1.1, 0.95] as const;
const PLATE_RAIL = 2.4;
const PLATE_GLAZES = [1, 4, 0, 5, 2] as const;

const inFrontOfTheRack = ({ halfWidth }: Room) => halfWidth - RACK.depth / 2 - 0.02;

export function placesOnRacks(room: Room): Vec[] {
  return RACKS_OUT.flatMap((out) => RACK.boards.slice(1).flatMap((up) => [-0.5, -0.17, 0.17, 0.5].map((along): Vec => [inFrontOfTheRack(room), up, out + along])));
}

export function tubAt({ halfWidth }: Room, glaze: number): Vec {
  return [-halfWidth + 0.36 + TUBS.ahead, TUBS.height, GLAZE_OUT - (glaze - (GLAZES.length - 1) / 2) * TUBS.across];
}

function furnishPieces(room: Room): Piece[] {
  const { halfWidth, back, height } = room;
  const wall = back + 0.4;
  return [
    { asset: "platform", at: [-halfWidth + PLATFORM.width / 2, 0, PLATFORM.out] },
    { asset: "platform_step", at: [-halfWidth + PLATFORM.width / 2 + PLATFORM.step.aside, 0, PLATFORM.out - (PLATFORM.depth + PLATFORM.step.tread) / 2] },
    { asset: "kiln", at: KILN_AT },
    ...KILN.shelves.map((up): Piece => ({ asset: "kiln_shelf", at: [KILN_AT[0], up, KILN_AT[2]] })),
    ...WHEELS.map((at): Piece => ({ asset: "wheel", at })),
    ...RACKS_OUT.map((out): Piece => ({ asset: "rack", at: [inFrontOfTheRack(room), 0, out], turn: -QUARTER })),
    { asset: "counter", at: [halfWidth - 0.45, 0, -2.35], turn: -QUARTER },
    { asset: "glaze_bench", at: [-halfWidth + 0.36, 0, GLAZE_OUT], turn: QUARTER },
    { asset: "tiles", at: [-halfWidth + 0.04, 1.86, GLAZE_OUT], turn: QUARTER },
    { asset: "aprons", at: [-halfWidth + 0.03, 0, -7.85], turn: QUARTER },
    { asset: "splashback", at: [-1.15, 0.92, back + 0.045] },
    { asset: "sink", at: [-halfWidth + 0.6, 0, wall - 0.05] },
    { asset: "moulds", at: [-halfWidth + 1.5, 0, wall - 0.1] },
    { asset: "wedging_table", at: [-1.05, 0, wall + 0.1] },
    { asset: "pug_mill", at: [1.05, 0, wall + 0.05] },
    { asset: "clay_store", at: [2.75, 0, wall + 0.05] },
    { asset: "wood", at: [1.95, 0, -6.95], turn: -0.5 },
    { asset: "stool", at: [-2.55, 0, -4.3] },
    { asset: "stool", at: [1.7, 0, -3.9] },
    ...PLATES.map((size, i): Piece => ({ asset: "plate", at: [-halfWidth + 0.55 + i * 0.72, PLATE_RAIL + (i % 2) * 0.16, back + 0.01], scale: [size, size, size], tint: GLAZES[PLATE_GLAZES[i % PLATE_GLAZES.length]!]!.fired })),
    ...LAMPS.map(([across, out]): Piece => ({ asset: "lamp", at: [across, height, out] })),
  ];
}

export default {
  furnish(room) {
    const [across, up, out] = WHEELS[0]!;
    return {
      pieces: furnishPieces(room),
      moving: {
        kilnDoor: placeKilnDoor(DOOR.open),
        kilnFloor: placeKilnFloor(0),
        kilnFire: { asset: "kiln_fire", at: KILN_AT },
        head1: { asset: "wheel_head", at: WHEELS[0]! },
        head2: { asset: "wheel_head", at: WHEELS[1]! },
      },
      panes: [],
      seats: { wheel: [pose(AT_THE_WHEEL.at, 0, AT_THE_WHEEL.posture)] },
      keys: { wheel: WHEEL_KEYS },
      keeper: { at: [across, up, out + AT_THE_WHEEL.at[2]], turn: 0 },
      lights: [...LAMPS.map(([lampAcross, lampOut]) => ({ ...LAMPLIGHT, at: [lampAcross, room.height - LAMP_DROP, lampOut] as const })), { ...FIRELIGHT, strength: 0 }],
    };
  },
  run: (live) => openWorkshop(live, { nth: LAMPS.length, strength: FIRELIGHT.strength }, { tubs: GLAZES.map((_, glaze) => tubAt(live.room, glaze)), racks: placesOnRacks(live.room) }),
} satisfies Venue<Moving>;
