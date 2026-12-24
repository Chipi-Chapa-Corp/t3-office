import * as THREE from "three";
import { CANOPY } from "./kinds/umbrella.ts";
import type { Grip, Hold, Pose } from "./thing.ts";

const NEARBY = 1.15;
const SAME_FLOOR = 0.6;
const FURTHEST = { body: 0.26, view: 0.1 } as const;
const RISE = 0.35;
const STEEPEST = 0.15;
const ALONE = 0.01;
const ON_THE_LEFT = 0.1;
const BARELY = 0.01;
const LEND_SPEED = 5;
const SWAP_SPEED = 9;

const turn = new THREE.Quaternion();
const tilt = new THREE.Quaternion();
const axis = new THREE.Vector3();
const angles = new THREE.Euler();
const hand = new THREE.Vector3();
const grip = new THREE.Vector3();
const over = new THREE.Vector2();

const turnOf = ([pitch, yaw, roll]: Pose["turn"]) => turn.setFromEuler(angles.set(pitch, yaw, roll, "YXZ"));
const gripOf = ({ hands: [right, left] }: Hold) => grip.set(...(right ?? left!).at);
const mirrored = ({ at: [x, y, z], turn: [pitch, yaw, roll] }: Pose): Pose => ({ at: [-x, y, z], turn: [pitch, -yaw, -roll] });

function inOtherHand(hold: Hold): Hold {
  const { at, palm, fingers, fold }: Grip = hold.hands[0]!;
  const grasped: Grip = { at: [-at[0], at[1], at[2]], palm: [-palm[0], palm[1], palm[2]], fingers: fingers && [-fingers[0], fingers[1], fingers[2]], fold };
  return { ...mirrored(hold), hands: [null, grasped], gaze: hold.gaze, view: mirrored(hold.view) };
}

function guestOf({ x, y, z }: THREE.Vector3, yaw: number, others: Iterable<THREE.Vector3>): readonly [side: number, ahead: number] | null {
  const [sin, cos] = [Math.sin(yaw), Math.cos(yaw)];
  let guest: readonly [number, number] | null = null;
  let nearest = NEARBY;
  for (const other of others) {
    const [dx, dz] = [other.x - x, other.z - z];
    const away = Math.hypot(dx, dz);
    if (away >= nearest || Math.abs(other.y - y) > SAME_FLOOR) continue;
    nearest = away;
    guest = [dx * cos - dz * sin, dx * sin + dz * cos];
  }
  return guest;
}

function reachOver(hold: Hold, [side, ahead]: readonly [number, number]): THREE.Vector2 {
  hand.copy(gripOf(hold)).applyQuaternion(turnOf(hold.turn)).add(axis.set(...hold.at));
  return over.set((side / 2 - hand.x) * Math.abs(side / Math.hypot(side, ahead)), ahead / 2 - hand.z);
}

function lend({ at, turn: held }: Pose, lean: THREE.Vector2, furthest: number): Pose {
  const [side, ahead] = [THREE.MathUtils.clamp(lean.x, -furthest, furthest), THREE.MathUtils.clamp(lean.y, 0, furthest)];
  const [asideLeft, aheadLeft] = [lean.x - side, lean.y - ahead];
  const reach = CANOPY.apex - grip.z;
  tilt.setFromAxisAngle(axis.set(aheadLeft, 0, -asideLeft).normalize(), Math.min(STEEPEST, Math.hypot(asideLeft, aheadLeft) / reach));
  hand.copy(grip).applyQuaternion(turnOf(held));
  angles.setFromQuaternion(tilt.multiply(turn));
  const raised = axis.copy(grip).applyQuaternion(tilt);
  return {
    at: [at[0] + hand.x - raised.x + side, at[1] + hand.y - raised.y + Math.hypot(side, ahead) * RISE, at[2] + hand.z - raised.z + ahead],
    turn: [angles.x, angles.y, angles.z],
  };
}

function holdOver(hold: Hold, lean: THREE.Vector2): Hold {
  if (lean.length() < ALONE) return hold;
  gripOf(hold);
  return { ...hold, ...lend(hold, lean, FURTHEST.body), view: lend(hold.view, lean, FURTHEST.view) };
}

export interface Holding {
  readonly from: Hold;
  readonly to: Hold;
  readonly share: number;
}

export class Sharing {
  readonly #lean = new THREE.Vector2();
  #swap = 0;

  get isInOtherHand(): boolean {
    return this.#swap > BARELY;
  }

  step({ from, to, share }: Holding, isOpen: boolean, at: THREE.Vector3, yaw: number, others: Iterable<THREE.Vector3>, dt: number): Holding {
    const guest = isOpen ? guestOf(at, yaw, others) : null;
    const other = inOtherHand(to);
    const isOnTheLeft = guest !== null && guest[0] > ON_THE_LEFT;
    if (!isOnTheLeft || share > 1 - BARELY) this.#swap += (Number(isOnTheLeft) - this.#swap) * (1 - Math.exp(-dt * SWAP_SPEED));
    this.#lean.lerp(guest ? reachOver(isOnTheLeft ? other : to, guest) : over.set(0, 0), 1 - Math.exp(-dt * LEND_SPEED));
    const own = holdOver(to, this.#lean);
    if (!this.isInOtherHand) return { from, to: own, share };
    const lent = holdOver(other, this.#lean);
    return { from: this.#swap > 1 - BARELY ? lent : own, to: lent, share: this.#swap };
  }
}
