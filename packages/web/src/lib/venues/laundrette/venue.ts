import { pose } from "../../world/seatPoses.ts";
import type { Vec } from "../../world/sculptor.ts";
import type { Furnishing, Venue } from "../venue.ts";
import { HANDS, Laundering } from "./laundering.ts";
import { furnish, heldPiece, lights, moving } from "./room.ts";
import { BENCH_TOP, PORTHOLES, STAND } from "./sizes.ts";

const NOWHERE: Vec = [0, 0, 0];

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
        grandstand: Array.from({ length: STAND.tiers * 4 }, (_, i) => pose([((i % 4) - 1.5) * (STAND.length / 4), STAND.rise * (Math.floor(i / 4) + 1), -STAND.tread * (Math.floor(i / 4) + 0.35)])),
        wash_bench: [-0.8, 0, 0.8].map((along) => pose([along, BENCH_TOP, 0])),
      },
      keys: {},
      keeper: null,
      lights: lights(0),
    };
  },
  run(room) {
    const laundering = new Laundering(room);
    return { step: (moment) => laundering.step(moment) };
  },
} satisfies Venue;
