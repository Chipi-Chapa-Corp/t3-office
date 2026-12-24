import { AT_TABLE, pose, type Posture, STOOL_RING, UPRIGHT } from "../../world/seatPoses.ts";
import { steam } from "../kitchen/steam.ts";
import type { Furnishing, Moment, Piece, Room, Venue } from "../venue.ts";
import { type DawnMover, dawnOver, outlook, outlookLights } from "./dawn.ts";
import { furnishRoastery } from "./layout.ts";
import { KEEPER, QUARTER, STOOL_HEIGHT } from "./places.ts";
import { coffees, OVER_CUPS, pour, type PourMover, STOOL_KEYS } from "./pouring.ts";
import { HOT, OPERATOR_KEYS, roast, roastery, type RoastMover } from "./roasting.ts";

type Mover = RoastMover | PourMover | DawnMover;

const STANDING: Posture = { ...UPRIGHT, verb: "Roast" };
const BAR_LIGHT = { color: 0xffd6a0, strength: 3.4, reach: 8 } as const;
const ROASTER_LIGHT = { color: 0xffc78c, strength: 2.6, reach: 7 } as const;
const STORE_LIGHT = { color: 0xffd2a0, strength: 2.6, reach: 8 } as const;
const DIMS = 0.8;
const LAMPS = [BAR_LIGHT, ROASTER_LIGHT, STORE_LIGHT] as const;

function lightsOf(room: Room) {
  const { lamp, valley, glow } = outlookLights(room, STORE_LIGHT);
  const { within } = lamp;
  return [
    { ...BAR_LIGHT, at: [2.3, 1.95, -3.6], within },
    { ...ROASTER_LIGHT, at: [-1.9, 2.05, -5.1], within },
    { ...lamp, at: [0.9, 2.05, -8.7] },
    valley,
    glow,
  ] as const;
}

export default {
  furnish(room): Furnishing<Mover> {
    const moving = { ...roastery(), ...coffees(), ...outlook(), ...(Object.fromEntries(steam([...HOT, ...OVER_CUPS], 0)) as Record<`steam${number}`, Piece>) };
    return {
      pieces: furnishRoastery(room),
      moving,
      panes: [],
      seats: {
        operator_mat: [pose([0, 0, 0], Math.PI, STANDING)],
        stool: [pose([0, STOOL_HEIGHT, 0.015], Math.PI, AT_TABLE, STOOL_RING)],
        farm_bench: [-0.5, 0, 0.5].map((side) => pose([side, 0.46, 0], Math.PI)),
      },
      keys: { operator_mat: OPERATOR_KEYS, stool: STOOL_KEYS },
      keeper: { at: KEEPER, turn: -QUARTER },
      lights: lightsOf(room),
    };
  },
  run(live) {
    const [roasting, pouring, dawning] = [roast(live), pour(live, HOT.length), dawnOver(live, { valley: LAMPS.length, glow: LAMPS.length + 1 })];
    let heldBefore: ReadonlySet<string> = new Set();
    return {
      step({ clock, dt, guests, held }: Moment) {
        const pressed = (code: string) => held.has(code) && !heldBefore.has(code);
        roasting(clock, dt, guests, pressed);
        pouring(clock, dt, guests, pressed);
        const open = dawning(clock);
        for (const [i, { strength }] of LAMPS.entries()) live.shine(i, strength * (1 - DIMS * open));
        heldBefore = new Set(held);
      },
    };
  },
} satisfies Venue<Mover>;
