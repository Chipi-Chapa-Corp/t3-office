import { flat } from "../../world/floors.ts";
import { encloseSpace, type HallPlan, type Space } from "../hall.ts";
import { angleOf, around, DOOR, HOUSE, PORCH, PORTICO, ROTUNDA, SECRET, SEGMENT, SHELF_FRONT } from "./rotunda.ts";

const { radius, out } = ROTUNDA;
const SLICES = 6;
const HIGH = ROTUNDA.crown + 0.16;
const ROOM: Space = { quad: { x0: -radius, x1: radius, z0: out - radius, z1: out + radius }, low: 0, high: HIGH };
const PASSAGE: Space = { quad: { x0: -PORCH.half, x1: PORCH.half, z0: ROOM.quad.z1, z1: HOUSE.front }, low: 0, high: PORCH.height };
const WHOLE = { ...ROOM.quad, z1: HOUSE.front };
const { walls, ...enclosure } = encloseSpace({ quad: WHOLE, low: 0, high: HIGH }, HOUSE.half - radius, -HOUSE.front, [{ ...DOOR, isDoor: true }]);

function frontOfSecret(): Space[] {
  const angle = angleOf(SECRET);
  const [x, , z] = around(angle, SHELF_FRONT);
  const slice = SEGMENT / SLICES;
  const deep = (slice / 2) * Math.abs(Math.sin(angle));
  return Array.from({ length: SLICES }, (_, i) => {
    const along = (i - (SLICES - 1) / 2) * slice;
    const middle = z - along * Math.sin(angle);
    return { quad: { x0: -radius, x1: x + along * Math.cos(angle), z0: middle - deep, z1: middle + deep }, low: 0, high: ROTUNDA.gallery };
  });
}

export const LIBRARY_HALL: HallPlan = {
  ...enclosure,
  spaces: [ROOM, PASSAGE],
  wings: [],
  entrance: 0,
  echo: 0.05,
  walls: [
    ...walls,
    ...[-1, 1].map((side): Space => {
      const [near, far] = [side * PORCH.half, side * radius];
      return { quad: { x0: Math.min(near, far), x1: Math.max(near, far), z0: PASSAGE.quad.z0, z1: PASSAGE.quad.z1 }, low: 0, high: HIGH };
    }),
    ...frontOfSecret(),
    ...PORTICO.columns.map((x): Space => {
      const reach = PORTICO.plinth / 2;
      return { quad: { x0: x - reach, x1: x + reach, z0: PORTICO.out - reach, z1: PORTICO.out + reach }, low: 0, high: PORTICO.height };
    }),
  ],
  floors: (at) => ({ ...at, pits: [], pieces: [flat(WHOLE, 0)] }),
};
