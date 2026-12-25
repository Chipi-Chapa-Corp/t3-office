import type { Vec } from "../world/sculptor.ts";
import { boxBody } from "./spots.ts";
import { AT_REST, CALM, type ThingSpec } from "./thing.ts";

const rest = { roll: 0, lift: 0, motion: AT_REST };

interface FixedThing extends Pick<ThingSpec, "name" | "model" | "pieces" | "sound"> {
  readonly centre: Vec;
  readonly size: Vec;
}

export const fixedSpec = ({ centre, size, ...own }: FixedThing): ThingSpec => ({
  ...own,
  isSolid: false,
  afloat: CALM,
  paints: [0xffffff],
  halfLength: Math.max(...size) / 2,
  rests: { put: rest, fallen: [rest] },
  body: boxBody(centre, size, 0, 1),
  carry: { type: "held", at: [0, 1, 0.3], turn: [0, 0, 0], hands: [null, null], gaze: 0, view: { at: [0, 0, 0.5], turn: [0, 0, 0] } },
  use: { type: "fixed" },
});
