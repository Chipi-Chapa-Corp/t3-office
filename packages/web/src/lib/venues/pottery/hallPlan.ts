import { ROOM_ECHO } from "../../audio/acoustics.ts";
import { flat } from "../../world/floors.ts";
import { encloseSpace, type HallPlan, type Space } from "../hall.ts";
import { DOOR, PLATFORM, SHOP_ROOM, THICK, WINDOW } from "./sizes.ts";

const { halfWidth, back, front, height } = SHOP_ROOM;
const INSIDE: Space = { quad: { x0: -halfWidth, x1: halfWidth, z0: back, z1: front }, low: 0, high: height };
const stageBack = PLATFORM.out - PLATFORM.depth / 2;
const stage = { x0: -halfWidth, x1: PLATFORM.width - halfWidth, z0: stageBack, z1: stageBack + PLATFORM.depth };
const stepAt = (stage.x0 + stage.x1) / 2 + PLATFORM.step.aside;

export const POTTERY_HALL: HallPlan = {
  spaces: [INSIDE],
  entrance: 0,
  echo: ROOM_ECHO,
  ...encloseSpace(INSIDE, THICK, -front, [{ ...DOOR, isDoor: true }, { ...WINDOW, isDoor: false }]),
  floors: (at) => ({
    ...at,
    pits: [INSIDE.quad],
    pieces: [
      flat(INSIDE.quad, 0),
      flat({ x0: stepAt - PLATFORM.step.width / 2, x1: stepAt + PLATFORM.step.width / 2, z0: stageBack - PLATFORM.step.tread, z1: stageBack }, PLATFORM.height / 2),
      flat(stage, PLATFORM.height),
    ],
  }),
};
