import type { Moment as CatMoment } from "../cat/journey.ts";
import type { Deed as Told, OfficeLayout, PlacedFurniture } from "@t3-office/protocol";
import type * as THREE from "three";
import type { Score } from "../audio/score.ts";
import type { Guest, LiveRoom, Moment, Pane, Piece, RoomLight, SeatKey } from "../venues/venue.ts";
import type { Skeleton } from "../people/skeleton.ts";
import type { FloorPiece } from "../world/floors.ts";
import type { Stance } from "../world/plan.ts";
import type { SeatPose } from "../world/seatPoses.ts";
import type { Vec } from "../world/sculptor.ts";

export interface Arrival {
  readonly at: Vec;
  readonly turn: number;
}

export interface Block {
  readonly from: Vec;
  readonly to: Vec;
}

export interface Space extends Block {
  readonly echo: number;
}

export interface Air {
  readonly dark: number;
  readonly moon: number;
  readonly colour: number;
  readonly fog: { readonly color: number; readonly from: number; readonly to: number };
  readonly ambient: { readonly color: number; readonly strength: number };
  readonly edge: { readonly color: number; readonly strength: number };
}

export interface Shaft {
  readonly from: Vec;
  readonly to: Vec;
  readonly wide: number;
  readonly color: number;
  readonly strength: number;
}

export interface Upstairs {
  readonly door: Stance | null;
  readonly layout: OfficeLayout;
  readonly furniture: readonly PlacedFurniture[];
}

export interface Log {
  read(): readonly Told[];
  tell(what: string): void;
  restart(brief: string): void;
}

export interface Names {
  readonly moving: string;
  readonly gate: string;
  readonly footing: string;
  readonly voice: string;
  readonly arrival: string;
}

export interface Prop extends Piece {
  readonly isWhole?: true;
}

export interface Setting<N extends Names = Names> {
  readonly arrivals: Readonly<Record<N["arrival"] | "start", Arrival>>;
  readonly air: Air;
  readonly spaces: readonly Space[];
  readonly floors: readonly FloorPiece[];
  readonly walls: readonly Block[];
  readonly gates: Readonly<Record<N["gate"], Block>>;
  readonly footings: Readonly<Record<N["footing"], FloorPiece>>;
  readonly pieces: readonly Prop[];
  readonly borrowed: readonly Piece[];
  readonly moving: Readonly<Record<N["moving"], Prop>>;
  readonly panes: readonly Pane[];
  readonly seats: Readonly<Record<string, readonly SeatPose[]>>;
  readonly keys: Readonly<Record<string, readonly SeatKey[]>>;
  readonly lights: readonly RoomLight[];
  readonly shafts: readonly Shaft[];
  readonly voices: Readonly<Record<N["voice"], Score>>;
}

export interface LiveElsewhere<N extends Names = Names> extends Omit<LiveRoom<N["moving"]>, "room" | "direct" | "inWorld" | "sculpt" | "isTaken" | "shine" | "prepare" | "enter" | "noteFrom" | "wares"> {
  readonly copy: string;
  readonly brief: string;
  readonly log: Log;
  shine(light: number, strength: number, at?: Vec): void;
  bar(gate: N["gate"], isShut: boolean): void;
  lay(footing: N["footing"], piece: FloorPiece | null): void;
  sing(voice: N["voice"], loudness: number): void;
  breathe(air: Air, seconds: number): void;
  wake(arrival: N["arrival"] | "start"): void;
  rest(arrival: N["arrival"] | "start"): void;
  shift(by: Vec): void;
  become(copy: string, shift: Vec): void;
  cast(key: string, figure: Figure | null): void;
  lead(cat: CatMoment | null): void;
  go(place: string, arrival: string): void;
  leave(): void;
}

export interface Double {
  readonly like: string;
  readonly place: THREE.Matrix4;
  bend?(skeleton: Skeleton): void;
}

export interface Character {
  readonly wears: string;
  readonly place: THREE.Matrix4;
  bend(skeleton: Skeleton): void;
}

export type Figure = Double | Character;

export interface Companion extends Guest {
  readonly turn: number;
  readonly speed: number;
  readonly isSeen: boolean;
}

export interface Neighbour {
  readonly id: string;
  readonly at: Vec;
  readonly turn: number;
}

export interface Now extends Omit<Moment, "guests" | "passers" | "away"> {
  readonly guests: readonly Companion[];
  readonly beat: number;
  readonly overhead: readonly (readonly [x: number, z: number])[];
  readonly upstairs: readonly Neighbour[];
}

export interface Elsewhere<N extends Names = Names> {
  readonly lender: string | null;
  readonly next: readonly string[];
  brief(upstairs: Upstairs): string;
  furnish(brief: string): Setting<N>;
  run(live: LiveElsewhere<N>): { step(now: Now): void };
}
