import type { RoomLight, Venue } from "../venue.ts";
import { KILN, KILN_AT } from "../pottery/sizes.ts";
import { MISSING, OLD_POTS } from "../pottery/song.ts";
import { GAP, isWhole, openChoir } from "./choir.ts";
import { CHAIN_AT, depthOf, pullChain } from "./lift.ts";
import { type Chamber, CRAWLWAY, digOldKiln, LIFT } from "./plan.ts";

const { chambers } = digOldKiln(() => 0);
const [MIDDLE, , SHAFT_OUT] = KILN_AT;
const BOTTOM = KILN.floor - LIFT.sinks;
const LAST = chambers.at(-1)!;
const COLORS = [0xffb060, 0xff8a4a, 0xffc070, 0xff6a3a, 0xf0a050, 0xff7a5a, 0xff5a2a] as const;
const BRIGHTNESS = 3.4;
const FIRE = 2.6;
const middleOf = ({ out: [back, front] }: Chamber) => (back + front) / 2;

function lightOf(chamber: Chamber, nth: number): RoomLight {
  const { niche, floor, height } = chamber;
  return { at: [MIDDLE + (niche[0] - MIDDLE) * 0.55, floor + height * 0.6, middleOf(chamber)], reach: 4.6, color: COLORS[nth]!, strength: 0 };
}

const potIn = (nth: number) => ({ asset: `old_pot${nth + 1}`, at: chambers[nth]!.niche }) as const;
const liftFloorAt = (sunk: number) => ({ asset: "lift_floor", at: [MIDDLE, KILN.floor - sunk, SHAFT_OUT] }) as const;

export default {
  furnish: () => ({
    pieces: [
      { asset: "shaft", at: [MIDDLE, BOTTOM, SHAFT_OUT] },
      { asset: "chain", at: CHAIN_AT },
      { asset: "crawlway", at: [MIDDLE, BOTTOM, SHAFT_OUT - LIFT.half - CRAWLWAY.length / 2] },
      ...chambers.map((chamber, i) => ({ asset: `chamber${i + 1}`, at: [MIDDLE, chamber.floor, middleOf(chamber)] as const })),
      ...chambers.slice(1).map((below, i) => ({ asset: "passage", at: [MIDDLE, chambers[i]!.floor, (chambers[i]!.out[0] + below.out[1]) / 2] as const })),
      ...OLD_POTS.flatMap((_, i) => (i === MISSING ? [] : [potIn(i)])),
      { asset: "first_fire", at: [MIDDLE, LAST.floor, LAST.out[0] + 0.03] },
    ],
    moving: { liftFloor: liftFloorAt(0), returned: potIn(MISSING) },
    panes: [],
    seats: {},
    keys: {},
    keeper: null,
    lights: [...chambers.map(lightOf), { at: [MIDDLE, LAST.floor + 0.7, LAST.out[0] + 0.8], reach: 6, color: 0xff6a2a, strength: FIRE }],
  }),
  run(live) {
    const choir = openChoir(live, chambers, BRIGHTNESS);
    return {
      step(moment) {
        choir.step(moment);
        const { clock } = moment;
        live.show("returned", isWhole(live.notes.read(GAP)));
        live.move("liftFloor", liftFloorAt(depthOf(live.notes, clock)));
        for (const from of ["kiln", "below"] as const) {
          const deed = pullChain(live.notes, clock, from);
          if (deed) live.offer(deed);
        }
      },
    };
  },
} satisfies Venue<"liftFloor" | "returned">;
