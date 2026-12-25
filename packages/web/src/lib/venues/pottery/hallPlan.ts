import { ROOM_ECHO } from "../../audio/acoustics.ts";
import { flat, type FloorPiece } from "../../world/floors.ts";
import type { Quad } from "../../world/plan.ts";
import { encloseSpace, type HallPlan, type Space } from "../hall.ts";
import { digOldKiln, sunkAt } from "../old_kiln/plan.ts";
import { DOOR as KILN_DOOR, kilnAt } from "./firing.ts";
import { DOOR, KILN, KILN_AT, PLATFORM, SHOP_ROOM, THICK, WINDOW } from "./sizes.ts";

const { halfWidth, back, front, height } = SHOP_ROOM;
const INSIDE: Space = { quad: { x0: -halfWidth, x1: halfWidth, z0: back, z1: front }, low: 0, high: height };
const stageBack = PLATFORM.out - PLATFORM.depth / 2;
const stage = { x0: -halfWidth, x1: PLATFORM.width - halfWidth, z0: stageBack, z1: stageBack + PLATFORM.depth };
const stepAt = (stage.x0 + stage.x1) / 2 + PLATFORM.step.aside;
const CLOSED = 1;

function around(hole: Quad): FloorPiece[] {
  const { x0, x1, z0, z1 } = INSIDE.quad;
  return [{ x0, x1, z0, z1: hole.z0 }, { x0, x1: hole.x0, z0: hole.z0, z1: hole.z1 }, { x0: hole.x1, x1, z0: hole.z0, z1: hole.z1 }, { x0, x1, z0: hole.z1, z1 }].map((quad) => flat(quad, 0));
}

const old = digOldKiln(() => 0);
const sill = { x0: KILN_AT[0] - KILN.mouth.half, x1: KILN_AT[0] + KILN.mouth.half, z0: old.pit.z1, z1: KILN_AT[2] + KILN.radius };

export const POTTERY_HALL: HallPlan = {
  spaces: [INSIDE],
  wings: [{ folder: "old_kiln", spaces: old.spaces, entry: [KILN_AT[0], KILN_AT[2]], reach: { open: 5, close: 48 }, roomForEyes: old.roomForEyes }],
  entrance: 0,
  echo: ROOM_ECHO,
  ...encloseSpace(INSIDE, THICK, -front, [{ ...DOOR, isDoor: true }, { ...WINDOW, isDoor: false }]),
  floors: (at, notes) => ({
    ...at,
    pits: [INSIDE.quad],
    pieces: [
      ...around({ ...old.pit, z1: sill.z1 }),
      { ...flat(sill, KILN.sill), lift: (clock) => (kilnAt(notes.read("kiln"), clock * 1000).door === KILN_DOOR.open ? 0 : CLOSED) },
      flat({ x0: stepAt - PLATFORM.step.width / 2, x1: stepAt + PLATFORM.step.width / 2, z0: stageBack - PLATFORM.step.tread, z1: stageBack }, PLATFORM.height / 2),
      flat(stage, PLATFORM.height),
      ...digOldKiln((clock) => sunkAt(notes.read("lift"), clock)).pieces,
    ],
  }),
};
