import * as THREE from "three";
import { HAND_WAITS_MS } from "@t3-office/protocol";
import type { Gestured } from "../avatarStore.ts";
import type { Posture } from "../bodySway3d.ts";
import type { BearerBody } from "../things/bearerBody.ts";
import type { Vec } from "../world/sculptor.ts";
import { SIDES, type Side } from "./anatomy.ts";
import { type ArmPose, poseArm } from "./armPose.ts";
import { smooth } from "./form.ts";

const LASTS = { wave: 2.4, clap: 2.6, highFive: HAND_WAITS_MS / 1000 } as const;
const MEETING = { seconds: 1.3, at: 0.45, apart: 0.5, gap: 0.88 } as const;
const MOVE_SECONDS = 0.28;
const CLAPS_PER_SECOND = 4.2;
const AHEAD: Vec = [0, 0, 1];
const ABOVE_THE_NECK = 0.13;
const HALF_A_PALM = 0.016;

const [own, theirs] = [new THREE.Vector3(), new THREE.Vector3()];

export interface Impact {
  readonly at: THREE.Vector3;
  readonly isHighFive: boolean;
}

function meetingPoint({ gait: { spine, head } }: BearerBody, partner: BearerBody, target: THREE.Vector3): THREE.Vector3 {
  head.updateWorldMatrix(true, false);
  own.setFromMatrixPosition(head.matrixWorld);
  theirs.setFromMatrixPosition(partner.gait.head.matrixWorld);
  target.addVectors(own, theirs).multiplyScalar(0.5);
  target.y += ABOVE_THE_NECK;
  return spine.worldToLocal(target);
}

export class Gesturing {
  readonly #meeting = new THREE.Vector3();
  #current: Gestured | null = null;
  #age = 0;
  #beat = 0;

  get isGreeting(): boolean {
    return this.#current !== null && this.#current.gesture !== "clap";
  }

  get partnerId(): string | null {
    return this.#current?.partnerId ?? null;
  }

  get isActive(): boolean {
    return this.#current !== null;
  }

  get posture(): Posture {
    return { aside: 0, arch: this.#current?.partnerId ? -this.#share(this.#current) * smooth(0, MEETING.at, this.#age) : 0 };
  }

  stepInto(position: THREE.Vector3, partnerX: number, partnerZ: number): void {
    const share = smooth(0, MEETING.at, this.#age) * smooth(MEETING.seconds, MEETING.at, this.#age);
    const [x, z] = [partnerX - position.x, partnerZ - position.z];
    const step = (Math.max(0, 1 - MEETING.gap / Math.hypot(x, z)) / 2) * share;
    position.x += x * step;
    position.z += z * step;
  }

  step(latest: Gestured | null, nowMs: number): void {
    this.#age = latest ? Math.max(0, (nowMs - latest.at) / 1000) : 0;
    if (latest !== this.#current) this.#beat = 0;
    this.#current = latest && this.#age < (latest.partnerId ? MEETING.seconds : LASTS[latest.gesture]) ? latest : null;
  }

  reach(body: BearerBody, freeSides: readonly Side[], partner: BearerBody | null): Impact | null {
    if (!this.#current) return null;
    const { gesture } = this.#current;
    const share = this.#share(this.#current);
    if (gesture === "clap") {
      if (freeSides.length < 2) return null;
      for (const side of SIDES) poseArm(body, side, this.#clapping(side), share);
      return this.#onBeat(Math.floor(this.#age * CLAPS_PER_SECOND), body, false);
    }
    const [side] = freeSides;
    if (side === undefined) return null;
    if (gesture === "wave" || !partner) poseArm(body, side, gesture === "wave" ? this.#waving(side) : this.#offering(side), share);
    else {
      poseArm(body, side, this.#meetingHand(meetingPoint(body, partner, this.#meeting)), share);
      return this.#onBeat(this.#age > MEETING.at ? 1 : 0, body, true);
    }
    return null;
  }

  #share({ gesture, partnerId }: Gestured): number {
    const lasts = partnerId ? MEETING.seconds : LASTS[gesture];
    return smooth(0, MOVE_SECONDS, partnerId ? this.#age + MOVE_SECONDS : this.#age) * smooth(lasts, lasts - MOVE_SECONDS, this.#age);
  }

  #onBeat(beat: number, body: BearerBody, isHighFive: boolean): Impact | null {
    if (beat <= this.#beat) return null;
    this.#beat = beat;
    return { at: body.gait.spine.localToWorld(isHighFive ? this.#meeting.clone() : new THREE.Vector3(0, 1.23, 0.4)), isHighFive };
  }

  #waving(side: Side): ArmPose {
    const swing = Math.sin(this.#age * 10);
    return { on: "spine", at: [side * (0.34 + swing * 0.1), 1.66 - Math.abs(swing) * 0.012, 0.13], elbowOut: 0.7, palm: AHEAD, fold: 0 };
  }

  #offering(side: Side): ArmPose {
    return { on: "spine", at: [side * 0.3, 1.67 + Math.sin(this.#age * 5) * 0.01, 0.2], elbowOut: 0.5, palm: AHEAD, fold: 0 };
  }

  #clapping(side: Side): ArmPose {
    const apart = Math.abs(Math.sin(this.#age * CLAPS_PER_SECOND * Math.PI));
    return { on: "spine", at: [side * (HALF_A_PALM + apart * 0.1), 1.23, 0.4], elbowOut: 0.12, palm: [-side, 0, 0], fold: 0 };
  }

  #meetingHand({ x, y, z }: THREE.Vector3): ArmPose {
    const away = MEETING.apart * (1 - smooth(0, MEETING.at, this.#age));
    const at: Vec = [x * (1 - away), y + away * 0.12, (z - HALF_A_PALM) * (1 - away)];
    return { on: "spine", at, elbowOut: 0.5, palm: AHEAD, fold: 0 };
  }
}
