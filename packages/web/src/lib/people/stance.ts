import type { Stance } from "@t3-office/protocol";
import { type Matrix4, Vector3 } from "three";
import { type Posture, turnAbout } from "../bodySway3d.ts";
import type { BearerBody } from "../things/bearerBody.ts";
import type { Side } from "./anatomy.ts";
import { type ArmPose, RELAXED, poseArm } from "./armPose.ts";
import { type Dancer, danceAt, handAt } from "./dancing.ts";
import { smooth } from "./form.ts";
import { settleHips } from "./hips.ts";

const SECONDS = { floor: { down: 1.05, up: 0.85 }, dance: { down: 0.35, up: 0.35 } } as const;
const WALKS_OFF = 0.3;
const LEANS = 0.42;
const TO_THE_FLOOR = 0.665;

const ABOVE_THE_KNEE = 0.09;

const knee = new Vector3();

export class Standing {
  readonly #dancer: Dancer;
  readonly #progress = { floor: 0, dance: 0 };
  #beat = 0;

  constructor(dancer: Dancer) {
    this.#dancer = dancer;
  }

  get isActive(): boolean {
    return this.#progress.floor > 0 || this.#progress.dance > 0;
  }

  get isLow(): boolean {
    return this.#progress.floor > 0;
  }

  get posture(): Posture {
    return { aside: danceAt(this.#beat, this.#dancer.routine).aside * this.#share("dance"), arch: 0 };
  }

  loweredBy({ scale }: BearerBody): number {
    return TO_THE_FLOOR * scale * this.#share("floor");
  }

  getUp(): void {
    Object.assign(this.#progress, { floor: 0, dance: 0 });
  }

  step(stance: Stance | null, isWalking: boolean, beat: number, dt: number): void {
    this.#beat = beat + this.#dancer.behind;
    for (const kind of ["floor", "dance"] as const) {
      const { down, up } = SECONDS[kind];
      const change = stance === kind && !isWalking ? dt / down : -dt / (isWalking ? WALKS_OFF : up);
      this.#progress[kind] = Math.min(1, Math.max(0, this.#progress[kind] + change));
    }
  }

  pose(body: BearerBody, freeSides: readonly Side[], view: Matrix4 | null): void {
    if (!this.isActive) return;
    const [floor, dance] = [this.#share("floor"), this.#share("dance")];
    const { drop, twist, nod, tilt, lifts } = danceAt(this.#beat, this.#dancer.routine);
    settleHips(body, { drop: TO_THE_FLOOR * floor + drop * dance, twist: twist * dance, lean: LEANS * Math.sin(Math.PI * floor), tucked: this.#progress.floor, lifts: [lifts[0] * dance, lifts[1] * dance] });
    if (dance > 0) turnAbout(body.gait.neck, body.gait.head.position.y, nod * dance, 0, tilt * dance);
    for (const side of freeSides) {
      if (floor > 0) poseArm(body, side, this.#onKnee(body, side), floor, null);
      if (dance > 0) poseArm(body, side, { ...RELAXED, at: handAt(this.#beat, side, this.#dancer.routine), elbowOut: 0.4, fold: 0.85 }, dance, view);
    }
  }

  #onKnee({ gait: { spine }, legs }: BearerBody, side: Side): ArmPose {
    legs[side < 0 ? 0 : 1].knee.getWorldPosition(knee).y += ABOVE_THE_KNEE;
    return { ...RELAXED, at: spine.worldToLocal(knee).toArray(), elbowOut: 0.35, palm: [0, -1, 0] };
  }

  #share(kind: Stance): number {
    return smooth(0, 1, this.#progress[kind]);
  }
}
