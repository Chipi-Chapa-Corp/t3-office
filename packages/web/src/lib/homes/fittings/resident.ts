import type { Errand, Piece, Resident } from "../../venues/venue.ts";
import type { SeatPose } from "../../world/seatPoses.ts";
import { type Hours, isWithin } from "../flats/outings.ts";
import { beside } from "./household.ts";

const COMES_TO_THE_DOOR_FOR = 9;
const STAYS_FOR = 32;
const WAVES = { from: 1.6, to: 4.2 } as const;
const TAKEN_WITHIN = 0.45;
const IDLE = { headPitch: 0, isWaving: false } as const;

type Place = Omit<Errand, "hands" | "isGoingOut">;
type Hands = (clock: number) => Errand["hands"];

export interface Task extends Place {
  readonly hands: Hands;
}

interface Habits {
  readonly look: Resident["look"];
  readonly door: Place;
  readonly bed: Place;
  readonly out: Hours;
  readonly asleep: Hours;
  readonly tasks: readonly [Task, ...Task[]];
}

export const RESTING: Hands = () => null;

export const atWork = (pace: number): Hands => (clock) => {
  const stroke = Math.sin(clock * pace) * 0.6 + Math.sin(clock * pace * 0.37) * 0.4;
  return { right: [-0.78 + stroke * 0.09, 0.05, -1.02 - stroke * 0.12], left: [-0.62, -0.95 + stroke * 0.04], headPitch: 0.42, isWaving: false };
};

const waving = (clock: number): Errand["hands"] => ({ ...IDLE, right: [-2.55, 0.24 + Math.sin(clock * 11) * 0.22, -0.35], left: [0.08, -0.3], isWaving: true });

export function standing(x: number, z: number, turn: number): Place {
  return { at: [x, 0, z], turn, posture: null };
}

export function seatedAt(piece: Piece, { at, rotY = 0, posture }: SeatPose): Place {
  return { at: beside(piece, at), turn: (piece.turn ?? 0) + rotY, posture };
}

export function livesBy({ look, door, bed, out, asleep, tasks }: Habits): Resident {
  return {
    look,
    errandAt({ clock, hour, guests, knockedAt }) {
      const stay = { hands: null, isGoingOut: false } as const;
      if (isWithin(hour, out)) return { ...door, ...stay, isGoingOut: true };
      if (isWithin(hour, asleep)) return { ...bed, ...stay };
      const since = clock - knockedAt;
      if (since < COMES_TO_THE_DOOR_FOR) return { ...door, ...stay, hands: since > WAVES.from && since < WAVES.to ? waving(clock) : null };
      const isTaken = ({ at }: Place) => guests.some((guest) => Math.hypot(guest.at[0] - at[0], guest.at[2] - at[2]) < TAKEN_WITHIN);
      const first = Math.floor(clock / STAYS_FOR) % tasks.length;
      const task = tasks.map((_, i) => tasks[(first + i) % tasks.length]!).find((own) => !isTaken(own)) ?? tasks[0];
      return { ...task, ...stay, hands: task.hands(clock) };
    },
  };
}
