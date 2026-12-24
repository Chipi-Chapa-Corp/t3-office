import { flat } from "../../world/floors.ts";
import { AISLE, FOUL_LINE, HALL, STEPS } from "../bowling/hall.ts";
import { DOOR, WINDOW } from "../bowling/shell.ts";
import { encloseSpace, type HallPlan } from "../hall.ts";

const INSIDE = { quad: { x0: -HALL.halfWidth, x1: HALL.halfWidth, z0: HALL.back, z1: HALL.front }, low: 0, high: HALL.height };
export const STAIRS = { x0: STEPS.from, x1: STEPS.from + STEPS.width, z0: HALL.gallery - STEPS.risers * STEPS.tread, z1: HALL.gallery };
export const LANES: HallPlan = {
  spaces: [INSIDE],
  entrance: HALL.drop,
  ...encloseSpace(INSIDE, 0.16, [{ ...DOOR, isDoor: true }, { ...WINDOW, isDoor: false }]),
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
