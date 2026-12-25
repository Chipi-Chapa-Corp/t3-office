import { pose, UPRIGHT } from "../../world/seatPoses.ts";
import type { Vec } from "../../world/sculptor.ts";
import type { Furnishing, Venue } from "../venue.ts";
import { HANDS, Laundering } from "./laundering.ts";
import { furnish, heldPiece, lights, moving } from "./room.ts";
import { BAR, BENCH_TOP, INSIDE, PORTHOLES, STAND } from "./sizes.ts";

const NOWHERE: Vec = [0, 1, -3];
const A_ROW = 4;
const FROM_THE_EDGE = 0.16;

const onTier = (tier: number) =>
  Array.from({ length: A_ROW }, (_, i) => pose([(i - (A_ROW - 1) / 2) * (STAND.length / A_ROW), STAND.rise * (tier + 1), -STAND.tread * tier - FROM_THE_EDGE], 0, UPRIGHT, STAND.rise * tier));

export default {
  furnish({ doorX }): Furnishing {
    return {
      pieces: furnish(doorX),
      moving: {
        ...moving(0, PORTHOLES.map(() => null), 0, []),
        ...Object.fromEntries(Array.from({ length: HANDS }, (_, k) => [`hold${k}`, heldPiece(null, NOWHERE, 0)])),
      },
      panes: [],
      seats: {
        grandstand: Array.from({ length: STAND.tiers }, (_, tier) => onTier(tier)).flatMap((row, tier) => (tier < STAND.tiers - 1 ? row : [row[0]!, row.at(-1)!])),
        wash_bench: [-0.35, 0.4].map((along) => pose([along, BENCH_TOP, 0])),
      },
      keys: {},
      keeper: { at: [BAR.x, 0, -(INSIDE.back - BAR.out / 2)], turn: 0 },
      lights: lights(0),
    };
  },
  run(room) {
    const laundering = new Laundering(room);
    return { step: (moment) => laundering.step(moment) };
  },
} satisfies Venue;
