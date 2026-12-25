import type { Bench, Look, SolidShape } from "@t3-office/protocol";
import type * as THREE from "three";
import type { Ring } from "../audio/rings.ts";
import type { Figure } from "../elsewhere/elsewhere.ts";
import type { Skeleton } from "../people/skeleton.ts";
import type { BearerBody } from "../things/bearerBody.ts";
import type { Ware, WaresDesk } from "../things/wares.ts";
import type { RaisedBlock } from "../world/architecture.ts";
import type { KeeperPose } from "../world/keeper.ts";
import type { Fixture } from "../world/kitBatch.ts";
import type { Kit } from "../world/kitMesh.ts";
import type { Placement, Quad } from "../world/plan.ts";
import type { PropPack } from "../world/propPack.ts";
import type { Vec } from "../world/sculptor.ts";
import type { Posture, SeatPose } from "../world/seatPoses.ts";
import type { Site } from "../world/site.ts";
import type { Space } from "./hall.ts";

export type { Recipes } from "../world/propPack.ts";

export interface VenuePack extends PropPack {
  readonly walls: RaisedWalls | null;
}

export interface Walls {
  readonly solids: readonly SolidShape[];
  raise(site: Site): void;
}

export interface RaisedWalls {
  readonly block: RaisedBlock;
  readonly solids: readonly SolidShape[];
}

export interface Room {
  readonly halfWidth: number;
  readonly back: number;
  readonly front: number;
  readonly height: number;
  readonly deep: number;
  readonly doorX: number;
  readonly paint: number;
  readonly seed: number;
  readonly parts: readonly Space[];
}

export interface Piece extends Pick<Placement, "pitch" | "roll" | "tint"> {
  readonly asset: string;
  readonly at: Vec;
  readonly turn?: number;
  readonly scale?: Vec;
}

export interface Pane {
  readonly at: Vec;
  readonly size: readonly [width: number, height: number];
  readonly turn?: number;
  readonly pitch?: number;
  readonly isRound?: boolean;
}

export type Sheet = readonly [Vec, Vec, Vec, Vec];

export interface SeatKey {
  readonly code: string;
  readonly label: string;
  readonly verb: string;
}

export interface RoomLight {
  readonly at: Vec;
  readonly reach: number;
  readonly color: number;
  readonly strength: number;
  readonly within?: Quad;
}

export interface Furnishing<Moving extends string = string> {
  readonly pieces: readonly Piece[];
  readonly moving: Readonly<Record<Moving, Piece>>;
  readonly panes: readonly Pane[];
  readonly sheets?: readonly Sheet[];
  readonly seats: Readonly<Record<string, readonly SeatPose[]>>;
  readonly keys: Readonly<Record<string, readonly SeatKey[]>>;
  readonly keeper: { readonly at: Vec; readonly turn: number } | null;
  readonly lights: readonly RoomLight[];
}

export type { Ring };

export interface Deed {
  readonly at: Vec;
  readonly verb: string;
  readonly isWithHeld?: true;
  readonly also?: { readonly verb: string; press(): void };
  press(): void;
}

export interface SharedNotes {
  read(name: string): Bench | null;
  write(name: string, note: string): void;
}

export interface WareRoom extends Omit<WaresDesk, "display"> {
  display(homes: readonly Pick<Piece & Ware, "id" | "at">[]): void;
}

export interface LiveRoom<Moving extends string = string> {
  readonly room: Room;
  readonly notes: SharedNotes;
  readonly wares: WareRoom;
  readonly inWorld: THREE.Matrix4;
  isTaken(asset: string): boolean;
  move(name: Moving, piece: Piece): void;
  pose(name: Moving, place: THREE.Matrix4): void;
  sculpt(kit: Kit, asset: string): (place: THREE.Matrix4) => void;
  signal(name: Moving, color: number, state: number): void;
  show(name: Moving, isShown: boolean): void;
  shine(light: number, strength: number): void;
  play(ring: Ring, at: Vec): void;
  offer(deed: Deed): void;
  bend(guest: Guest, bend: (skeleton: Skeleton, bearer: BearerBody) => void): void;
  direct(at: Vec, pose: KeeperPose, bend?: (skeleton: Skeleton) => void): void;
  hang(fixture: Fixture): void;
  prepare(place: string): void;
  noteFrom(place: string, copy: string, name: string): Bench | null;
  enter(place: string, copy: string): void;
  inRoom(spot: THREE.Vector3): Vec;
  cast(key: string, figure: Figure | null): void;
}

export interface Guest {
  readonly id: string;
  readonly name: string;
  readonly at: Vec;
  readonly facing: number;
  readonly seat: string | null;
  readonly isYou: boolean;
}

export interface Traveller extends Guest {
  readonly place: string;
  readonly copy: string;
}

export interface Moment {
  readonly dt: number;
  readonly clock: number;
  readonly hour: number;
  readonly day: number;
  readonly guests: readonly Guest[];
  readonly passers: readonly Guest[];
  readonly away: readonly Traveller[];
  readonly held: ReadonlySet<string>;
}

export interface Running {
  step(moment: Moment): void;
}

export interface Errand {
  readonly at: Vec;
  readonly turn: number;
  readonly posture: Posture | null;
  readonly hands: Pick<KeeperPose, "right" | "left" | "headPitch" | "isWaving"> | null;
  readonly isGoingOut: boolean;
}

export interface Resident {
  readonly look: Look;
  errandAt(moment: Pick<Moment, "clock" | "hour" | "guests"> & { readonly knockedAt: number }): Errand;
}

export interface Venue<Moving extends string = string> {
  furnish(room: Room): Furnishing<Moving>;
  letSunIn?(site: Site, sun: { readonly x: number; readonly y: number; readonly z: number }): void;
  run(room: LiveRoom<Moving>): Running;
  readonly resident?: Resident;
}
