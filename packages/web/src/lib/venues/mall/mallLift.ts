import type { Vec } from "../../world/sculptor.ts";
import { callLift, type LiftCall, liftDoors, liftHeight, readCall, writeCall } from "../moving/lift.ts";
import type { LiveRoom, Piece, SharedNotes } from "../venue.ts";
import { LEVELS, LIFT, LIFT_BRIDGE, MALL } from "./mallPlan.ts";

const NOTE = "lift";
export const AT_REST: LiftCall = { from: 0, to: 0, at: 0 };
const MIDDLE = (LIFT.car.z0 + LIFT.car.z1) / 2;

export const CAR_AT = { x: 0, z: MIDDLE } as const;
export const PLATE: Readonly<Record<"up" | "down", Vec>> = { up: [0.9, LIFT.hand, MIDDLE], down: [-0.9, LIFT.hand, MIDDLE] };

const FOLDED = 0.14;
const LANDINGS = LEVELS.flatMap((level) => [-1, 1].map((side) => ({ level, side })));
const LEAVES = [...LANDINGS, { level: null, side: -1 }, { level: null, side: 1 }] as const;

export type LiftPart = "lift_car" | `gate_${number}`;

export function placeLift(call: LiftCall, clock: number): Readonly<Record<LiftPart, Piece>> {
  const [height, doors] = [liftHeight(call, clock), liftDoors(call, clock)];
  const gates = LEAVES.map(({ level, side }, i): readonly [`gate_${number}`, Piece] => {
    const y = level === null ? height : level * MALL.storey;
    const open = Math.abs(height - y) < 1e-3 ? doors : 0;
    const z = LIFT.car.z0 + (level === null ? 0.05 : -0.15);
    return [`gate_${i}`, { asset: "lift_gate", at: [side * LIFT.car.x1, y, z], turn: side < 0 ? 0 : Math.PI, scale: [1 - open * (1 - FOLDED), 1, 1] }];
  });
  return { lift_car: { asset: "lift_car", at: [CAR_AT.x, height, CAR_AT.z] }, ...Object.fromEntries(gates) };
}

export function callOf({ read }: Pick<SharedNotes, "read">): LiftCall {
  const note = read(NOTE);
  return note ? readCall(note.work, note.at / 1000) : AT_REST;
}

export function runLift({ notes, move, offer }: Pick<LiveRoom<LiftPart>, "notes" | "move" | "offer">): (clock: number) => void {
  return (clock) => {
    const call = callOf(notes);
    const height = liftHeight(call, clock);
    for (const [part, piece] of Object.entries(placeLift(call, clock))) move(part as LiftPart, piece);
    if (Math.abs(height - call.to) > 1e-3 || liftDoors(call, clock) < 1) return;
    const here = Math.round(height / MALL.storey);
    const send = (level: number) => () => notes.write(NOTE, writeCall(callLift(call, level * MALL.storey, clock)));
    for (const level of LEVELS) if (level !== here) offer({ at: [LIFT.car.x1 + 0.22, level * MALL.storey + LIFT.hand, LIFT_BRIDGE.z1 - 0.1], verb: "Call the lift", press: send(level) });
    for (const [way, level] of [["up", here + 1], ["down", here - 1]] as const) {
      if (level < 0 || level >= MALL.storeys) continue;
      const [x, y, z] = PLATE[way];
      offer({ at: [x, height + y, z], verb: `Go ${way} to floor ${level}`, press: send(level) });
    }
  };
}
