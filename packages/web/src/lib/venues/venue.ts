import type { SolidShape } from "@t3-office/protocol";
import type { Carver } from "../world/carver.ts";
import type { PackedKit } from "../world/kitFormat.ts";
import type { Placement } from "../world/plan.ts";
import type { Vec } from "../world/sculptor.ts";
import type { SeatPose } from "../world/seatPoses.ts";

export type Recipes = Readonly<Record<string, () => Carver>>;

export interface VenuePack {
  readonly kit: PackedKit;
  readonly solids: Readonly<Record<string, readonly SolidShape[]>>;
}

export interface Room {
  readonly halfWidth: number;
  readonly back: number;
  readonly front: number;
  readonly height: number;
  readonly doorX: number;
  readonly paint: number;
  readonly seed: number;
}

export interface Piece extends Pick<Placement, "pitch" | "roll" | "tint"> {
  readonly asset: string;
  readonly at: Vec;
  readonly turn?: number;
  readonly scale?: Vec;
}

export interface RoomLight {
  readonly at: Vec;
  readonly reach: number;
  readonly color: number;
  readonly strength: number;
}

export interface Furnishing<Moving extends string = string> {
  readonly pieces: readonly Piece[];
  readonly moving: Readonly<Record<Moving, Piece>>;
  readonly seats: Readonly<Record<string, readonly SeatPose[]>>;
  readonly keeper: { readonly at: Vec; readonly turn: number };
  readonly lights: readonly RoomLight[];
}

export type Ring = (ctx: BaseAudioContext, volume: number) => AudioNode;

export interface LiveRoom<Moving extends string = string> {
  readonly room: Room;
  move(name: Moving, piece: Piece): void;
  play(ring: Ring, at: Vec): void;
}

export interface Moment {
  readonly dt: number;
  readonly clock: number;
  readonly hour: number;
  readonly day: number;
  readonly guests: readonly Vec[];
}

export interface Running {
  step(moment: Moment): void;
}

export interface Venue<Moving extends string = string> {
  furnish(room: Room): Furnishing<Moving>;
  run(room: LiveRoom<Moving>): Running;
}
