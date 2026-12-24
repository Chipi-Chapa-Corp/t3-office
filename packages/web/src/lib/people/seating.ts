import * as THREE from "three";
import { turnBetween } from "../gait3d.ts";
import { HIP } from "../sitting3d.ts";
import type { BearerBody } from "../things/bearerBody.ts";
import type { Seated } from "../world/seats.ts";
import { STILL, type Sway } from "../world/sways.ts";
import { SIDES } from "./anatomy.ts";
import { SteppingFoot, placeAnkle } from "./footing.ts";

export interface Chair extends Seated {
  readonly height: number;
  readonly x: number;
  readonly z: number;
  readonly yaw: number;
}

const PACE = { least: 2.6, perMetre: 3, gainPerSecond: 24 } as const;
const SECONDS = { down: 0.72, up: 0.55, inAHurry: 0.2, loosen: 0.25 } as const;
const LEAN = 0.56;
const TURNS_WITHIN = 0.35;
const FACES_WITHIN = 0.2;
const TOO_FAR = 3;
const HURRIES_AFTER = 1.9;
const BESIDE = { side: 0.62, ahead: 0.25, slack: 0.07 } as const;
const FEET_AHEAD = 0.34;
const LEG_REACH = 0.97;
const DEEPEST_KNEE = 2.6;
const STEPPED = { above: 0.75, seat: 0.475 } as const;
const SINKS = 0.014;
const STRIDE_FADES_BY = 0.3;
const FEET_LEAVE_AT = 0.5;
const ARMS_REST_FROM = 0.7;
const UP = new THREE.Vector3(0, 1, 0);
const RIGHT = new THREE.Vector3(1, 0, 0);

const { smoothstep, lerp } = THREE.MathUtils;
const [goal, spot] = [new THREE.Vector3(), new THREE.Vector3()];
const [facing, legTurn, atRest] = [new THREE.Quaternion(), new THREE.Quaternion(), new THREE.Quaternion()];
const intoBody = new THREE.Matrix4();

const stepUnder = ({ height }: Chair): number => (height > STEPPED.above ? height - STEPPED.seat : 0);

function isSame(a: Chair, b: Chair): boolean {
  return a.height === b.height && Math.hypot(a.x - b.x, a.z - b.z) < 0.05;
}

function hangingFoot({ height, posture: { back, thigh, shin } }: Chair, { legs: [leg], scale }: BearerBody): { readonly ahead: number; readonly up: number } {
  const above = leg.hip.position.y - HIP;
  return {
    ahead: above * scale * Math.sin(back) - (leg.thigh * Math.sin(thigh) + leg.shin * Math.sin(shin)) * scale,
    up: height + (above * Math.cos(back) - leg.thigh * Math.cos(thigh) - leg.shin * Math.cos(shin)) * scale,
  };
}

function feetAhead(seat: Chair, body: BearerBody): number {
  if (seat.height === 0) return 0;
  if (seat.posture.feet === "free") {
    const { ahead } = hangingFoot(seat, body);
    return ahead < 0 ? ahead : THREE.MathUtils.clamp(ahead, 0.2, 0.42) * body.scale;
  }
  const { legs: [leg], scale } = body;
  const drop = seat.height - stepUnder(seat) + (leg.hip.position.y - HIP - leg.soleHeight) * scale;
  const reach = (leg.thigh + leg.shin) * scale * LEG_REACH;
  return Math.min(FEET_AHEAD * scale, Math.sqrt(Math.max(0, reach * reach - drop * drop)));
}

export class Seating {
  readonly #feet = [new SteppingFoot(), new SteppingFoot()] as const;
  readonly #behind = new THREE.Vector3();
  #chair: Chair | null = null;
  #ridden: Seated | null = null;
  #ahead = 0;
  #down = 0;
  #isRising = false;
  #isTracking = false;
  #loose = 0;
  #isNew = true;
  #yaw: number | null = null;
  #isWalking = false;
  #pace = 0;
  #stride = { lean: 0, sag: 0 };

  get isDown(): boolean {
    return this.#ridden !== null || this.#down > 0;
  }

  get isSettled(): boolean {
    return this.#down === 1;
  }

  get feetAhead(): number {
    return this.#ahead;
  }

  get isWalking(): boolean {
    return this.#isWalking;
  }

  get yaw(): number | null {
    return this.#yaw;
  }

  get floor(): number | null {
    if (this.#ridden) return this.#ridden.floor;
    return this.#chair && this.#chair.floor + stepUnder(this.#chair);
  }

  seatedOn({ scale }: BearerBody): Seated | null {
    if (this.#ridden) return this.#ridden;
    if (!this.#chair || !this.isDown) return null;
    const { floor, height, posture } = this.#chair;
    const rest = height - stepUnder(this.#chair);
    if (this.#down === 1) return { floor, height: rest, posture };
    const lowered = smoothstep(this.#down, 0, 0.82);
    const rested = smoothstep(this.#down, ARMS_REST_FROM, 1);
    const effort = Math.sin(Math.PI * smoothstep(this.#down, 0, 0.95));
    const stride = this.#isRising ? 0 : 1 - smoothstep(this.#down, 0, STRIDE_FADES_BY);
    const sunk = SINKS * Math.sin(Math.PI * smoothstep(this.#down, 0.78, 1));
    return {
      floor,
      height: lerp(HIP * scale, rest, lowered) - sunk + this.#stride.sag * scale * stride,
      posture: { ...posture, back: posture.back * lowered + LEAN * effort + this.#stride.lean * stride, arm: posture.arm * rested - 0.55 * effort, elbow: lerp(-0.3, posture.elbow, rested) },
    };
  }

  ride(seat: Seated): void {
    this.#ridden = seat;
    this.#chair = null;
    this.#down = 0;
    this.#isRising = false;
    this.#isTracking = false;
    this.#isWalking = false;
    this.#yaw = null;
    this.#behind.setScalar(0);
  }

  move(root: THREE.Vector3, target: THREE.Vector3, chair: Chair | null, staysUp: boolean, bodyYaw: number, body: BearerBody, dt: number): boolean {
    this.#ridden = null;
    this.#isWalking = false;
    this.#yaw = null;
    const isNew = this.#isNew;
    this.#isNew = false;
    if (chair && (!this.isDown || isSame(chair, this.#chair!))) {
      if (!this.isDown && !staysUp && (isNew || Math.hypot(root.x - chair.x, root.z - chair.z) > TOO_FAR)) this.#down = 1;
      this.#chair = chair;
      this.#ahead = feetAhead(chair, body);
      this.#behind.setScalar(0);
      if (!staysUp) {
        this.#isRising = false;
        if (!this.isDown) {
          const { rotation, position } = body.gait.bodyPivot;
          this.#stride = { lean: rotation.x, sag: position.y };
        }
        if (this.isDown || this.#approach(root, chair, bodyYaw, dt)) this.#down = Math.min(1, this.#down + dt / SECONDS.down);
      } else if (!this.isDown) this.#approach(root, chair, bodyYaw, dt);
    }
    if (!this.#chair) return this.#catchUp(root, target, dt);
    if (this.isDown && (!chair || staysUp || !isSame(chair, this.#chair))) {
      this.#isRising = true;
      const isHurried = !chair && Math.hypot(target.x - root.x, target.z - root.z) > HURRIES_AFTER;
      this.#down = Math.max(0, this.#down - dt / (isHurried ? SECONDS.inAHurry : SECONDS.up));
    }
    if (this.isDown || this.#isRising) this.#place(root, this.#chair);
    if (this.isDown) {
      this.#pace = 0;
      if (this.#down < 1) this.#yaw = this.#chair.yaw;
      return true;
    }
    this.#isRising = false;
    this.#isTracking = false;
    if (!chair) {
      this.#chair = null;
      this.#behind.subVectors(root, target).setY(0);
    }
    return true;
  }

  bend(body: BearerBody, yaw: number, sway: Sway, dt: number): void {
    if (!this.#chair || !this.isDown) return;
    const { gait: { root, bodyPivot }, legs, scale } = body;
    bodyPivot.updateWorldMatrix(true, false);
    atRest.setFromAxisAngle(RIGHT, this.#chair.posture.toes);
    const isFree = this.#chair.posture.feet === "free" || sway !== STILL;
    const hangs = isFree && !this.#isRising && this.#down > FEET_LEAVE_AT;
    this.#loose = THREE.MathUtils.clamp(this.#loose + (hangs ? dt : -dt) / SECONDS.loosen, 0, 1);
    if (hangs && this.#down === 1 && this.#loose === 1 && this.#feet.every(({ isPlanted }) => isPlanted)) {
      for (const { ankle } of legs) ankle.quaternion.copy(atRest);
      this.#isTracking = false;
      return;
    }
    const hanging = hangingFoot(this.#chair, body);
    const [ahead, up] = hangs ? [hanging.ahead, this.#chair.floor + hanging.up] : [this.#ahead, root.position.y + legs[0].soleHeight * scale];
    const [sin, cos] = [Math.sin(yaw), Math.cos(yaw)];
    intoBody.copy(bodyPivot.matrixWorld).invert();
    facing.setFromAxisAngle(UP, yaw).premultiply(bodyPivot.getWorldQuaternion(legTurn).invert());
    SIDES.forEach((side, i) => {
      const [leg, foot, other] = [legs[i]!, this.#feet[i]!, this.#feet[1 - i]!];
      const aside = side * Math.abs(leg.hip.position.x) * scale;
      goal.set(this.#chair!.x + sin * ahead + cos * aside, up, this.#chair!.z + cos * ahead - sin * aside);
      if (!this.#isTracking) foot.stand(this.#down === 1 ? goal : leg.ankle.getWorldPosition(spot));
      foot.step(goal, other.isPlanted, dt);
      placeAnkle(leg, spot.copy(foot.at).applyMatrix4(intoBody).sub(leg.hip.position), DEEPEST_KNEE);
      legTurn.multiplyQuaternions(leg.hip.quaternion, leg.knee.quaternion).invert();
      leg.ankle.quaternion.multiplyQuaternions(legTurn, facing).slerp(atRest, this.#loose);
    });
    this.#isTracking = true;
  }

  #place(root: THREE.Vector3, { x, z, yaw }: Chair): void {
    const before = this.#ahead * (1 - smoothstep(this.#down, 0, 0.82));
    root.x = x + Math.sin(yaw) * before;
    root.z = z + Math.cos(yaw) * before;
  }

  #approach(root: THREE.Vector3, { x, z, yaw }: Chair, bodyYaw: number, dt: number): boolean {
    const [sin, cos] = [Math.sin(yaw), Math.cos(yaw)];
    const [dx, dz] = [root.x - x, root.z - z];
    const [ahead, side] = [dx * sin + dz * cos, dx * cos - dz * sin];
    const isBehind = ahead < Math.min(0.1, this.#ahead - 0.05);
    const [toSide, toAhead] = isBehind ? [Math.sign(side || 1) * Math.max(BESIDE.side, Math.abs(side)), Math.abs(side) < BESIDE.side - BESIDE.slack ? ahead : BESIDE.ahead] : [0, this.#ahead];
    goal.set(x + sin * toAhead + cos * toSide, 0, z + cos * toAhead - sin * toSide);
    const [gx, gz] = [goal.x - root.x, goal.z - root.z];
    const left = Math.hypot(gx, gz);
    const step = Math.min(left, this.#hasten(PACE.least + left, dt) * dt);
    if (left > 0) [root.x, root.z] = [root.x + (gx / left) * step, root.z + (gz / left) * step];
    this.#isWalking = left > 0.01;
    if (isBehind || left > TURNS_WITHIN) this.#yaw = Math.atan2(gx, gz);
    else if (this.#isWalking || Math.abs(turnBetween(bodyYaw, yaw)) > FACES_WITHIN) this.#yaw = yaw;
    return !isBehind && !this.#isWalking && Math.abs(turnBetween(bodyYaw, yaw)) < FACES_WITHIN;
  }

  #hasten(wanted: number, dt: number): number {
    this.#pace = Math.min(wanted, this.#pace + PACE.gainPerSecond * dt);
    return this.#pace;
  }

  #catchUp(root: THREE.Vector3, target: THREE.Vector3, dt: number): boolean {
    const gap = this.#behind.length();
    if (gap === 0) {
      this.#pace = 0;
      return false;
    }
    this.#behind.multiplyScalar(Math.max(0, gap - this.#hasten(PACE.least + gap * PACE.perMetre, dt) * dt) / gap);
    root.x = target.x + this.#behind.x;
    root.z = target.z + this.#behind.z;
    this.#isWalking = true;
    if (gap > TURNS_WITHIN) this.#yaw = Math.atan2(-this.#behind.x, -this.#behind.z);
    return true;
  }
}
