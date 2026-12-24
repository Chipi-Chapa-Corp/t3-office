import * as THREE from "three";
import { HAND_WAITS_MS } from "@t3-office/protocol";
import type { Gestured } from "../avatarStore.ts";
import type { Posture } from "../bodySway3d.ts";
import type { BearerBody } from "../things/bearerBody.ts";
import type { Vec } from "../world/sculptor.ts";
import { SIDES, type Side } from "./anatomy.ts";
import { type ArmPose, RELAXED, poseArm } from "./armPose.ts";
import { smooth } from "./form.ts";

const LASTS = { wave: 2.4, clap: 2.6, thumbsUp: 2.4, highFive: HAND_WAITS_MS / 1000 } as const;
const MEETING = { seconds: 0.8, at: 0.45, apart: 0.5, watched: 0.16 } as const;
const GAP = { palms: 0.88, pat: 0.62 } as const;
const MOVE_SECONDS = 0.28;
const CLAPS_PER_SECOND = 4.2;
const AHEAD: Vec = [0, 0, 1];
const ABOVE_THE_NECK = 0.13;
const ABOVE_THE_SHOULDER = 0.05;
const HALF_A_PALM = 0.016;
const CLAPS_AT: Vec = [0, 1.23, 0.4];

const [own, theirs] = [new THREE.Vector3(), new THREE.Vector3()];

export interface Partner {
  readonly bearer: BearerBody;
  readonly freeSides: readonly Side[];
}

export interface Impact {
  readonly at: THREE.Vector3;
  readonly kind: "clap" | "palms" | "pat";
}

export class Gesturing {
  readonly #meeting = new THREE.Vector3();
  #current: Gestured | null = null;
  #age = 0;
  #beat = 0;

  get isGreeting(): boolean {
    return this.#current !== null && this.#current.gesture !== "clap";
  }

  get isMeetingHands(): boolean {
    return this.partnerId !== null && Math.abs(this.#age - MEETING.at) < MEETING.watched;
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

  stepInto(position: THREE.Vector3, partnerX: number, partnerZ: number, isFree: boolean, isPartnerFree: boolean): void {
    if (!isFree) return;
    const [gap, stride] = isPartnerFree ? [GAP.palms, 0.5] : [GAP.pat, 1];
    const share = smooth(0, MEETING.at, this.#age) * smooth(MEETING.seconds, MEETING.at, this.#age);
    const [x, z] = [partnerX - position.x, partnerZ - position.z];
    const step = Math.max(0, 1 - gap / Math.hypot(x, z)) * stride * share;
    position.x += x * step;
    position.z += z * step;
  }

  step(latest: Gestured | null, nowMs: number): void {
    this.#age = latest ? Math.max(0, (nowMs - latest.at) / 1000) : 0;
    if (latest !== this.#current) this.#beat = 0;
    this.#current = latest && this.#age < (latest.partnerId ? MEETING.seconds : LASTS[latest.gesture]) ? latest : null;
  }

  reach(body: BearerBody, freeSides: readonly Side[], partner: Partner | null, view: THREE.Matrix4 | null): Impact | null {
    const [side] = freeSides;
    if (!this.#current || side === undefined) return null;
    const { gesture } = this.#current;
    const share = this.#share(this.#current);
    if (gesture === "clap") {
      if (freeSides.length < 2) return null;
      for (const hand of SIDES) poseArm(body, hand, this.#clapping(hand), share, view);
      return this.#onBeat(Math.floor(this.#age * CLAPS_PER_SECOND), body, "clap", theirs.set(...CLAPS_AT));
    }
    if (gesture !== "highFive" || !partner) {
      poseArm(body, side, gesture === "wave" ? this.#waving(side) : gesture === "thumbsUp" ? this.#approving(side) : this.#offering(side), share, view);
      return null;
    }
    const isPat = partner.freeSides.length === 0;
    this.#aim(body, partner.bearer, side, isPat);
    poseArm(body, side, isPat ? { ...this.#meetingHand(this.#meeting), palm: [0, -1, 0] } : this.#meetingHand(this.#meeting), share, null);
    return this.#onBeat(this.#age > MEETING.at ? 1 : 0, body, isPat ? "pat" : "palms", this.#meeting);
  }

  #aim({ gait: { spine, head } }: BearerBody, { gait, arms }: BearerBody, side: Side, isPat: boolean): void {
    head.updateWorldMatrix(true, false);
    if (isPat) this.#meeting.setFromMatrixPosition(arms[side < 0 ? 1 : 0].shoulder.matrixWorld).y += ABOVE_THE_SHOULDER;
    else {
      own.setFromMatrixPosition(head.matrixWorld);
      theirs.setFromMatrixPosition(gait.head.matrixWorld);
      this.#meeting.addVectors(own, theirs).multiplyScalar(0.5).y += ABOVE_THE_NECK;
    }
    spine.worldToLocal(this.#meeting);
  }

  #share({ gesture, partnerId }: Gestured): number {
    const lasts = partnerId ? MEETING.seconds : LASTS[gesture];
    return smooth(0, MOVE_SECONDS, partnerId ? this.#age + MOVE_SECONDS : this.#age) * smooth(lasts, lasts - MOVE_SECONDS, this.#age);
  }

  #onBeat(beat: number, { gait: { spine } }: BearerBody, kind: Impact["kind"], at: THREE.Vector3): Impact | null {
    if (beat <= this.#beat) return null;
    this.#beat = beat;
    return { at: spine.localToWorld(at.clone()), kind };
  }

  #waving(side: Side): ArmPose {
    const swing = Math.sin(this.#age * 10);
    return { ...RELAXED, at: [side * (0.34 + swing * 0.1), 1.66 - Math.abs(swing) * 0.012, 0.13], elbowOut: 0.7, palm: AHEAD };
  }

  #approving(side: Side): ArmPose {
    const push = Math.exp(-this.#age * 4) * Math.sin(this.#age * 14);
    return { ...RELAXED, at: [side * 0.17, 1.17 + push * 0.03, 0.38 + push * 0.04], elbowOut: 1.1, palm: [-side * 0.4, 0, -1], fold: 1, thumb: 1 };
  }

  #offering(side: Side): ArmPose {
    return { ...RELAXED, at: [side * 0.3, 1.67 + Math.sin(this.#age * 5) * 0.01, 0.2], elbowOut: 0.5, palm: AHEAD };
  }

  #clapping(side: Side): ArmPose {
    const apart = Math.abs(Math.sin(this.#age * CLAPS_PER_SECOND * Math.PI));
    const [, height, ahead] = CLAPS_AT;
    return { ...RELAXED, at: [side * (HALF_A_PALM + apart * 0.1), height, ahead], elbowOut: 0.12, palm: [-side, 0, 0] };
  }

  #meetingHand({ x, y, z }: THREE.Vector3): ArmPose {
    const away = MEETING.apart * (1 - smooth(0, MEETING.at, this.#age));
    return { ...RELAXED, at: [x * (1 - away), y + away * 0.12, (z - HALF_A_PALM) * (1 - away)], elbowOut: 0.5, palm: AHEAD };
  }
}
