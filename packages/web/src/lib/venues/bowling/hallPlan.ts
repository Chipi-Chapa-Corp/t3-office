import { flat } from "../../world/floors.ts";
import { encloseSpace, type HallPlan, type Space } from "../hall.ts";
import { AISLE, DOOR, FOUL_LINE, HALL, PLINTH, STEPS, THICK, WINDOW } from "./hall.ts";

const INSIDE: Space = { quad: { x0: -HALL.halfWidth, x1: HALL.halfWidth, z0: HALL.back, z1: HALL.front }, low: 0, high: HALL.height };
export const STAIRS = { x0: STEPS.from, x1: STEPS.from + STEPS.width, z0: HALL.gallery - STEPS.risers * STEPS.tread, z1: HALL.gallery } as const;

export const BOWLING_HALL: HallPlan = {
  spaces: [INSIDE],
  entrance: HALL.drop,
  ...encloseSpace(INSIDE, THICK, PLINTH - HALL.front, [{ ...DOOR, isDoor: true }, { ...WINDOW, isDoor: false }]),
  floors: (at) => ({
    ...at,
    pits: [INSIDE.quad],
    pieces: [
      flat({ ...INSIDE.quad, z0: HALL.gallery }, HALL.drop),
      { quad: STAIRS, rise: [0, 0, HALL.drop, HALL.drop], treads: STEPS.risers + 1 },
      flat({ ...INSIDE.quad, x0: STAIRS.x1, z0: FOUL_LINE, z1: HALL.gallery }, 0),
      flat({ ...INSIDE.quad, x1: STAIRS.x1, z0: FOUL_LINE, z1: STAIRS.z0 }, 0),
      flat({ ...INSIDE.quad, x1: AISLE, z1: FOUL_LINE }, 0),
    ],
  }),
};
