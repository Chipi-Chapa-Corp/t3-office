import * as THREE from "three";
import type { VakhterPhase, VakhterStatus } from "@t3-office/protocol";
import { gaitBodyOf, bearerBodyOf } from "../people/skeleton.ts";
import type { Side } from "../people/anatomy.ts";
import { type ArmPose, poseArm, RELAXED, relaxFingers } from "../people/armPose.ts";
import type { Crowd, Person } from "../people/crowd.ts";
import { smooth } from "../people/form.ts";
import { VAKHTER_LOOK } from "../people/uniforms.ts";
import type { BearerBody } from "../things/bearerBody.ts";
import { BOOTH } from "../world/vakhterPlan.ts";
import type { VakhterBooth } from "./booth.ts";

type Counter = Pick<VakhterBooth, "root" | "handset" | "cradle" | "worldX" | "worldZ">;
type Gesture = "phone" | "ear" | "talk" | "salute" | "moustache" | "shrug";

const POST = { x: 0.02, z: -0.1 } as const;
const NOTICES_WITHIN = 3.2;
const SALUTE_SECONDS = 1.9;
const MOUSTACHE = { every: 19, from: 11, seconds: 2.6 } as const;
const PACE = 5;
const PHONE_PACE = 1.6;
const LIFTS_AFTER = 0.42;
const BREATH = 1.55;

const AT_EASE = (side: Side): ArmPose => ({ ...RELAXED, at: [side * 0.2, 0.865, 0.3], elbowOut: 0.42, palm: [0, -1, 0.12], fold: 0.12 });
const BY_THE_EAR: ArmPose = { ...RELAXED, on: "head", at: [-0.142, 0.112, 0.045], elbowOut: 0.5, palm: [0.75, 0, 0.65], fold: 0.1 };
const TO_THE_PEAK: ArmPose = { ...RELAXED, on: "head", at: [0.118, 0.176, 0.128], elbowOut: 0.75, palm: [-0.45, -0.85, 0.2], fold: 0 };
const TO_THE_EAR = { spot: new THREE.Vector3(0.143, 0.086, 0.042), turn: new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.1, -1.32, 1.16, "YXZ")) } as const;

const [spot, ear] = [new THREE.Vector3(), new THREE.Vector3()];
const [turn, lying] = [new THREE.Quaternion(), new THREE.Quaternion()];

const isNear = (post: THREE.Vector3) => (person: THREE.Vector3) => Math.hypot(person.x - post.x, person.z - post.z) < NOTICES_WITHIN;

export class Vakhter {
  readonly #crowd: Crowd;
  readonly #shares: Record<Gesture, number> = { phone: 0, ear: 0, talk: 0, salute: 0, moustache: 0, shrug: 0 };
  #person: Person | null = null;
  #body: BearerBody | null = null;
  #company = 0;
  #sinceGreeting = Infinity;
  #lean = 0;

  constructor(crowd: Crowd) {
    this.#crowd = crowd;
  }

  step(booth: Counter, { phase }: VakhterStatus, people: readonly THREE.Vector3[], seconds: number, dt: number): void {
    if (phase === "offline") return this.#goHome(booth);
    const person = (this.#person ??= this.#arrive());
    const body = (this.#body ??= bearerBodyOf(gaitBodyOf(person.skeleton.root, person.skeleton), person.skeleton));
    const { root } = person.skeleton;
    root.position.set(booth.worldX + POST.x, BOOTH.floor, booth.worldZ + POST.z);
    this.#greet(people.filter(isNear(root.position)).length, dt);
    this.#move(phase, seconds, dt);
    this.#stand(person, phase, seconds, dt);
    root.updateMatrixWorld(true);
    this.#reach(body, seconds);
    this.#lift(booth, body);
    root.updateMatrixWorld(true);
  }

  #arrive(): Person {
    return this.#crowd.enter(VAKHTER_LOOK, () => undefined);
  }

  #goHome(booth: Counter): void {
    if (!this.#person) return;
    this.#person.leave();
    this.#person = this.#body = null;
    this.#shares.phone = 0;
    this.#hangUp(booth);
  }

  #greet(company: number, dt: number): void {
    this.#sinceGreeting = company > this.#company ? 0 : this.#sinceGreeting + dt;
    this.#company = company;
  }

  #move(phase: VakhterPhase, seconds: number, dt: number): void {
    const isCalm = phase === "idle";
    const wanted: Readonly<Record<Gesture, boolean>> = {
      phone: phase === "thinking",
      ear: phase === "listening",
      talk: phase === "speaking",
      shrug: phase === "error",
      salute: isCalm && this.#sinceGreeting < SALUTE_SECONDS,
      moustache: isCalm && this.#sinceGreeting > SALUTE_SECONDS + 1 && (seconds % MOUSTACHE.every) - MOUSTACHE.from > 0 && (seconds % MOUSTACHE.every) - MOUSTACHE.from < MOUSTACHE.seconds,
    };
    for (const gesture of Object.keys(wanted) as Gesture[]) {
      const pace = gesture === "phone" ? PHONE_PACE : PACE;
      this.#shares[gesture] = THREE.MathUtils.clamp(this.#shares[gesture] + (wanted[gesture] ? dt : -dt) * pace * 0.6, 0, 1);
    }
    this.#lean = THREE.MathUtils.lerp(this.#lean, phase === "listening" ? 1 : phase === "speaking" ? 0.55 : 0, 1 - Math.exp(-PACE * dt));
  }

  #stand(person: Person, phase: VakhterPhase, seconds: number, dt: number): void {
    const { spine, neck, head } = person.skeleton;
    const breath = Math.sin(seconds * BREATH);
    spine.rotation.set(this.#lean * 0.11 + breath * 0.007, Math.sin(seconds * 0.37) * 0.03, Math.sin(seconds * 0.29) * 0.012);
    spine.position.y = breath * 0.0018;
    neck.rotation.x = -this.#lean * 0.04;
    const isTalking = phase === "speaking";
    const isOnThePhone = this.#shares.phone === 1;
    const nod = isTalking ? Math.sin(seconds * 4.6) * 0.045 : isOnThePhone ? Math.max(0, Math.sin(seconds * 2.1)) * 0.06 : 0;
    const wander = phase === "error" ? { turn: Math.sin(seconds * 6) * 0.4, tilt: 0.05 } : { turn: Math.sin(seconds * 0.45) * 0.45 * Math.max(0, Math.sin(seconds * 0.17)), tilt: 0.04 };
    person.expression.turnHead(dt, 1 - this.#shares.moustache * 0.8, wander, nod);
    head.rotation.z = smooth(0, 1, this.#shares.ear) * 0.12 - smooth(0.5, 1, this.#shares.phone) * 0.07;
    const syllable = 0.5 + 0.5 * Math.sin(seconds * 13.7) * Math.cos(seconds * 5.3 + 1);
    person.voice = isTalking ? 0.18 + syllable * 0.75 : isOnThePhone && Math.sin(seconds * 0.9) > 0.2 ? syllable * 0.55 : 0;
    person.isWaving = this.#shares.salute > 0.5;
  }

  #reach(body: BearerBody, seconds: number): void {
    relaxFingers(body);
    for (const side of [-1, 1] as const) poseArm(body, side, AT_EASE(side), 1, null);
    const beat = Math.sin(seconds * 3.1);
    const talking = (side: Side): ArmPose => ({ ...RELAXED, at: [side * (0.25 + 0.03 * Math.sin(seconds * 2.3 + side)), 1.04 + 0.05 * Math.sin(seconds * 3.4 + side * 0.9), 0.31 + 0.025 * beat], elbowOut: 0.32, palm: [-side * 0.45, 0.8, 0.25], fold: 0.22 });
    const shrug = (side: Side): ArmPose => ({ ...RELAXED, at: [side * 0.36, 1.08, 0.24], elbowOut: 0.2, palm: [0, 1, 0.2], fold: 0.06 });
    const twirl: ArmPose = { ...RELAXED, on: "head", at: [0.056 + 0.006 * Math.sin(seconds * 7), 0.044 + 0.005 * Math.cos(seconds * 7), 0.145], elbowOut: 0.3, palm: [-0.6, 0, -0.8], fold: 0.62 };
    this.#pose(body, 1, talking(1), "talk");
    this.#pose(body, -1, talking(-1), "talk");
    this.#pose(body, 1, shrug(1), "shrug");
    this.#pose(body, -1, shrug(-1), "shrug");
    this.#pose(body, -1, BY_THE_EAR, "ear");
    this.#pose(body, 1, TO_THE_PEAK, "salute");
    this.#pose(body, 1, twirl, "moustache");
  }

  #pose(body: BearerBody, side: Side, pose: ArmPose, gesture: Gesture): void {
    const share = smooth(0, 1, this.#shares[gesture]);
    if (share > 0) poseArm(body, side, pose, share, null);
  }

  #lift(booth: Counter, body: BearerBody): void {
    const { phone } = this.#shares;
    if (phone === 0) return this.#hangUp(booth);
    const { handset, root, cradle } = booth;
    const { head, spine } = body.gait;
    const lifted = smooth(LIFTS_AFTER, 1, phone);
    head.updateWorldMatrix(true, false);
    root.worldToLocal(head.localToWorld(ear.copy(TO_THE_EAR.spot)));
    handset.position.lerpVectors(cradle, ear, lifted);
    handset.position.y += Math.sin(lifted * Math.PI) * 0.05;
    handset.position.z += Math.sin(lifted * Math.PI) * 0.12;
    head.getWorldQuaternion(turn).multiply(TO_THE_EAR.turn);
    handset.quaternion.copy(lying.identity()).slerp(turn, lifted);
    handset.updateMatrixWorld(true);
    spine.worldToLocal(root.localToWorld(spot.copy(handset.position)));
    poseArm(body, 1, { ...RELAXED, at: [spot.x + 0.016 * lifted, spot.y + 0.02 * (1 - lifted), spot.z], elbowOut: 0.25 + lifted * 0.35, palm: [-lifted, lifted - 1, 0.1], fold: 0.62 * smooth(0.25, LIFTS_AFTER, phone) }, smooth(0, LIFTS_AFTER, phone), null);
  }

  #hangUp({ handset, cradle }: Counter): void {
    if (handset.position.equals(cradle)) return;
    handset.position.copy(cradle);
    handset.quaternion.identity();
    handset.updateMatrixWorld(true);
  }
}
