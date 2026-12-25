import type { SharedNotes, Deed } from "../venue.ts";
import type { Vec } from "../../world/sculptor.ts";
import { KILN, KILN_AT } from "../pottery/sizes.ts";
import { LIFT, sunkAt } from "./plan.ts";

const NOTE = "lift";
const HAND = 1.25;
export const CHAIN_AT: Vec = [KILN_AT[0] + LIFT.half * 0.72, 0, KILN_AT[2] - LIFT.half * 0.5];

export const depthOf = (notes: Pick<SharedNotes, "read">, clock: number): number => sunkAt(notes.read(NOTE), clock);

export function pullChain(notes: SharedNotes, clock: number, from: "shop" | "kiln" | "below"): Deed | null {
  const sunk = depthOf(notes, clock);
  const isMoving = sunk > 0 && sunk < LIFT.sinks;
  const isDown = sunk === LIFT.sinks;
  if (isMoving || (from === "shop" && !isDown)) return null;
  const [across, , out] = CHAIN_AT;
  const at: Vec = from === "shop" ? [KILN_AT[0], HAND, KILN_AT[2] + KILN.radius] : [across, KILN.floor + HAND - (from === "below" ? LIFT.sinks : 0), out];
  return { at, verb: "Pull the chain", press: () => notes.write(NOTE, isDown ? "up" : "down") };
}
