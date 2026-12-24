import type { CatDoing } from "@t3-office/protocol";
import { type Anatomy, JOINTS, SOLE } from "./anatomy.ts";
import { GAITS, type Gait, type Pace } from "./gait.ts";
import { POSES } from "./poses.ts";
import type { Pose } from "./rig.ts";

export interface Beast extends Anatomy {
  readonly halfBody: number;
  readonly gaits: Readonly<Record<Pace, Gait>>;
  readonly poses: Readonly<Record<CatDoing | "leap", Pose>>;
}

export const CAT: Beast = { joints: JOINTS, sole: SOLE, halfBody: 0.14, gaits: GAITS, poses: POSES };
