import * as THREE from "three";
import { type JanitorPhase, type JanitorRoom, planJanitorBed, WORLD_SCALE } from "@t3-office/protocol";
import type { Person } from "../people/crowd.ts";
import { type Chair, Seating } from "../people/seating.ts";
import { SIDES } from "../people/anatomy.ts";
import { bendLegs, lowerOnto } from "../sitting3d.ts";
import { type BearerBody, reachWithArm } from "../things/bearerBody.ts";
import { UPRIGHT } from "../world/seatPoses.ts";
import type { Seated } from "../world/seats.ts";
import { STILL } from "../world/sways.ts";
import { JANITOR_LOOK } from "../people/uniforms.ts";
import { Blanket, type Hem } from "./blanket.ts";
import { Boots } from "./boots.ts";
import { ACROSS, ARM, ASLEEP, BACK, CAP_OFF, ELBOW, FEET_LEAVE, HEM_RISE, HEM_X, HOLDS_CAP, HOLDS_HEM, HOLDS_SHOES, IN_BED, LEGS_DOWN, MATTRESS, NOD, NUDGED, SEAT_AT_LEAN, SHOES_OFF, THIGH, YAW, at, shinAt } from "./timeline.ts";

export interface Sleeper {
  readonly root: THREE.Object3D;
  readonly person: Person;
  readonly bearer: BearerBody;
  currentYaw: number;
}

interface Night {
  readonly phase: JanitorPhase;
  readonly room: JanitorRoom;
  readonly target: THREE.Vector3;
  readonly time: number;
}

const WAKES_FASTER = 1.35;
const HIPS = { above: 0.158, lying: 0.765, leg: 0.82 } as const;
const BED_MOVED = 0.05;
const FOLLOWS = 10;
const JOINTS_EASE = 16;
const SECOND_LEG = 0.19;
const GRIP = 0.17;
const OUTWARDS = { shoes: 0.2, hem: 0.8, cap: 0.5 } as const;
const BOOT_TOP = { height: 0.2, ahead: 0.03 } as const;
const BRIM = new THREE.Vector3(0, 0.185, 0.2);
const HOOK = { x: -1.75, y: 0.9, z: 0.675, arc: 0.1 } as const;
const SLIPS_OUT = { squeezed: 0.18, free: 0.24, stretched: 0.36 } as const;
const ANKLE = 0.095;
const TURNS = { every: 26, lasts: 2.6, roll: 1.25, lifts: 0.08, leans: 0.03, thigh: -0.62, shin: 0.42, perSecond: 0.9 } as const;
const ON_THE_SIDE = {
  under: { arm: -1.4, elbow: -1.9, across: 0.13, leg: -0.12 },
  above: { arm: -0.75, elbow: -0.55, across: 0.95, leg: 0.33 },
  head: 0.7,
} as const;
const LIES = [0, 1, 0, -1, 1, 0, -1] as const;
const BREATH = { perSecond: 1.55, blanket: 0.035 } as const;
const UP = new THREE.Vector3(0, 1, 0);
const FACES_THE_BED = new THREE.Quaternion().setFromAxisAngle(UP, Math.PI / 2);

const { lerp, clamp, smoothstep, smootherstep } = THREE.MathUtils;
const [spot, away] = [new THREE.Vector3(), new THREE.Vector3()];
const [roll, home] = [new THREE.Quaternion(), new THREE.Quaternion()];
const unit = new THREE.Vector3();

function riseOf(ankle: THREE.Object3D): number {
  return ankle.getWorldPosition(away).y - ANKLE;
}

function lying(clock: number, legsClock: number, side: number): Seated {
  const back = at(BACK, clock);
  const height = lerp(MATTRESS, at(SEAT_AT_LEAN, back), at(ACROSS, clock));
  const droop = Math.asin((height + HIPS.above * Math.cos(back) - HIPS.lying) / HIPS.leg) * at(LEGS_DOWN, legsClock);
  return { floor: 0, height: height + side * TURNS.lifts, posture: { ...UPRIGHT, back: back + side * TURNS.leans, thigh: at(THIGH, legsClock) + droop + side * TURNS.thigh, shin: shinAt(legsClock) + droop + side * TURNS.shin } };
}

export function turnedAt(time: number): number {
  const night = Math.floor(time / TURNS.every);
  const [before, now] = [LIES[(((night - 1) % LIES.length) + LIES.length) % LIES.length]!, LIES[((night % LIES.length) + LIES.length) % LIES.length]!];
  return lerp(before, now, smootherstep(time - night * TURNS.every, 0, TURNS.lasts));
}

export class Bedtime {
  readonly props = new THREE.Group();
  readonly #sleeper: Sleeper;
  readonly #cap: THREE.Object3D;
  readonly #blanket = new Blanket();
  #boots: Boots | null = null;
  readonly #bed = new THREE.Vector3(Infinity, 0, 0);
  readonly #capAt: THREE.Vector3;
  readonly #edge = new THREE.Vector3();
  readonly #rest = new THREE.Vector3();
  #seating = new Seating();
  #clock = 0;
  #turned = 0;
  #isNew = true;

  constructor(sleeper: Sleeper, cap: THREE.Object3D) {
    this.#sleeper = sleeper;
    this.#cap = cap;
    this.#capAt = cap.position.clone();
    this.props.add(this.#blanket.root);
  }

  get isInBed(): boolean {
    return this.#clock > 0 || this.#seating.isDown;
  }

  get yaw(): number | null {
    return this.#seating.yaw;
  }

  get tilt(): number | null {
    return this.isInBed ? -at(BACK, this.#clock) : null;
  }

  leaveAtOnce(): void {
    if (!this.isInBed) return;
    this.#seating = new Seating();
    this.#clock = 0;
    this.#isNew = false;
    this.#sleeper.person.isAsleep = false;
    this.#dress();
    this.#hangCap();
  }

  move({ phase, room, target, time }: Night, dt: number): void {
    const { root, bearer, currentYaw } = this.#sleeper;
    const wantsBed = phase === "sleeping" || phase === "lying_down";
    const seat = this.#findBed(room);
    if (this.#isNew && phase === "sleeping") [this.#clock, this.#turned] = [IN_BED, turnedAt(time)];
    this.#isNew = false;
    this.#clock = clamp(this.#clock + (wantsBed ? (this.#seating.isSettled ? dt : 0) : -dt * WAKES_FASTER), 0, IN_BED);
    if (!this.#seating.move(root.position, target, wantsBed || this.#clock > 0 ? seat : null, false, currentYaw, bearer, dt)) root.position.lerp(target, Math.min(1, dt * FOLLOWS));
  }

  lie({ time }: Pick<Night, "time">, dt: number): void {
    const { person, bearer, root } = this.#sleeper;
    const { skeleton } = person;
    const clock = this.#clock;
    const wanted = clock === IN_BED ? turnedAt(time) : 0;
    this.#turned += clamp(wanted - this.#turned, -dt * TURNS.perSecond, dt * TURNS.perSecond);
    const turned = this.#turned;
    const side = Math.abs(turned);
    const seated = clock > 0 ? lying(clock, clock, side) : this.#seating.seatedOn(bearer)!;
    const yaw = clock > 0 ? at(YAW, clock) : this.#sleeper.currentYaw;
    this.#sleeper.currentYaw = yaw;
    skeleton.body.rotation.set(0, yaw, 0);
    lowerOnto(seated, skeleton, yaw, STILL);
    if (clock > 0) root.position.lerpVectors(this.#edge, this.#rest, at(ACROSS, clock));
    skeleton.body.quaternion.multiply(roll.setFromAxisAngle(UP, turned * TURNS.roll));
    this.#bend(turned, seated, dt);
    skeleton.head.rotation.set(at(NOD, clock) * (1 - side * 0.8), 0, turned * -ON_THE_SIDE.head);
    person.isAsleep = clock > ASLEEP;
    this.#dress();
    root.updateMatrixWorld(true);
    this.#useHands(1 - side);
    this.#cover(side, time);
  }

  settle(room: JanitorRoom, time: number): void {
    this.#findBed(room);
    this.#cover(0, time);
  }

  #findBed(room: JanitorRoom): Chair {
    const { edge, rest } = planJanitorBed(room);
    const { x, y, w, h } = room.bedRect;
    spot.set((x + w / 2) * WORLD_SCALE, 0, (y + h / 2) * WORLD_SCALE);
    this.#edge.set(edge.x * WORLD_SCALE, 0, edge.y * WORLD_SCALE);
    this.#rest.set(rest.x * WORLD_SCALE, 0, rest.y * WORLD_SCALE);
    if (spot.distanceTo(this.#bed) > BED_MOVED) {
      this.#bed.copy(spot);
      this.#seating = new Seating();
    }
    return { x: this.#edge.x, z: this.#edge.z, yaw: 0, floor: 0, height: MATTRESS, posture: UPRIGHT };
  }

  #dress(): void {
    const isShoeless = this.#clock > SHOES_OFF;
    this.#sleeper.person.wear(JANITOR_LOOK, false, isShoeless);
    this.#sleeper.bearer.legs.forEach(({ ankle }) => ankle.scale.set(1, 1, isShoeless ? lerp(SLIPS_OUT.squeezed, 1, smoothstep(riseOf(ankle), SLIPS_OUT.free, SLIPS_OUT.stretched)) : 1));
    if (isShoeless && !this.#boots) this.props.add((this.#boots = new Boots()).root);
    if (!this.#boots) return;
    this.#boots.root.visible = isShoeless;
    this.#boots.stand(this.#edge, this.#seating.feetAhead, at(NUDGED, this.#clock));
  }

  #bend(turned: number, seated: Seated, dt: number): void {
    const { bearer, currentYaw } = this.#sleeper;
    const clock = this.#clock;
    const soft = Math.min(1, dt * JOINTS_EASE);
    const ease = clock > 0 ? 1 : soft;
    const turn = ({ rotation }: THREE.Object3D, x: number, z = 0) => rotation.set(lerp(rotation.x, x, ease), lerp(rotation.y, 0, ease), lerp(rotation.z, z, ease));
    const onSide = Math.abs(turned);
    const placeOf = (i: number) => (SIDES[i]! * turned < 0 ? ON_THE_SIDE.above : ON_THE_SIDE.under);
    bearer.arms.forEach(({ shoulder, elbow }, i) => {
      const place = placeOf(i);
      turn(shoulder, clock > 0 ? lerp(at(ARM, clock), place.arm, onSide) : seated.posture.arm, -SIDES[i]! * place.across * onSide);
      turn(elbow, clock > 0 ? lerp(at(ELBOW, clock), place.elbow, onSide) : seated.posture.elbow);
    });
    if (clock < FEET_LEAVE) {
      this.#seating.bend(bearer, currentYaw, STILL, dt);
      return;
    }
    bearer.legs.forEach(({ hip, knee, ankle }, i) => {
      const { leg, knee: fold } = bendLegs(lying(clock, clock === IN_BED ? clock : clock - i * SECOND_LEG, onSide), STILL);
      turn(hip, leg, -SIDES[i]! * placeOf(i).leg * onSide);
      turn(knee, fold);
      ankle.quaternion.slerp(home.identity(), soft);
    });
  }

  #useHands(share: number): void {
    const clock = this.#clock;
    const { feetAhead } = this.#seating;
    const { legs } = this.#sleeper.bearer;
    const [shoes, hem, cap] = [at(HOLDS_SHOES, clock), at(HOLDS_HEM, clock) * share, at(HOLDS_CAP, clock)];
    SIDES.forEach((side, i) => {
      if (shoes > 0) this.#reach(i, spot.set(this.#edge.x + side * Math.abs(legs[i]!.hip.position.x), BOOT_TOP.height, this.#edge.z + feetAhead + BOOT_TOP.ahead), OUTWARDS.shoes, shoes);
      if (hem > 0) this.#reach(i, this.#blanket.hemAt(this.#bed, this.#hem, this.#rest.z - this.#bed.z - side * GRIP, spot), OUTWARDS.hem, hem);
    });
    this.#hangCap();
    if (cap > 0) this.#reach(0, this.#cap.localToWorld(spot.copy(BRIM)), OUTWARDS.cap, cap);
  }

  #reach(i: number, point: THREE.Vector3, outwards: number, share: number): void {
    const arm = this.#sleeper.bearer.arms[i]!;
    const { shoulder, elbow } = arm;
    const [resting, folded] = [home.copy(shoulder.quaternion), elbow.rotation.x];
    reachWithArm(arm, shoulder.parent!.worldToLocal(point).sub(shoulder.position), SIDES[i]! * outwards);
    shoulder.quaternion.slerpQuaternions(resting, roll.copy(shoulder.quaternion), share);
    elbow.rotation.x = lerp(folded, elbow.rotation.x, share);
  }

  get #hem(): Hem {
    return { x: at(HEM_X, this.#clock), rise: at(HEM_RISE, this.#clock) };
  }

  #cover(turned: number, time: number): void {
    this.#blanket.lie(this.#bed, { hem: this.#hem, turned, breath: Math.sin(time * BREATH.perSecond) * BREATH.blanket });
  }

  #hangCap(): void {
    const { head } = this.#sleeper.person.skeleton;
    const share = at(CAP_OFF, this.#clock);
    const parent = share > 0 ? this.props : head;
    if (this.#cap.parent !== parent) parent.add(this.#cap);
    if (share === 0) {
      this.#cap.position.copy(this.#capAt);
      this.#cap.rotation.set(0, 0, 0);
      this.#cap.scale.setScalar(1);
    } else {
      head.matrixWorld.decompose(away, home, unit);
      away.copy(this.#capAt).applyMatrix4(head.matrixWorld);
      spot.set(this.#bed.x + HOOK.x, HOOK.y, this.#bed.z + HOOK.z);
      this.#cap.position.lerpVectors(away, spot, share).y += Math.sin(share * Math.PI) * HOOK.arc;
      this.#cap.quaternion.slerpQuaternions(home, FACES_THE_BED, share);
      this.#cap.scale.copy(unit);
    }
    this.#cap.updateWorldMatrix(true, false);
  }
}
