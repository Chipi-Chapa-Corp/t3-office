import * as THREE from "three";
import type { BearerBody } from "./bearerBody.ts";
import { type Surroundings, depthAt, within } from "./besideWalls.ts";
import { CANOPY, openedTo } from "./kinds/umbrella.ts";
import type { Hold } from "./thing.ts";

const STEPS = 8;
const FURTHEST = { tilt: 0.64, shift: 0.16, pastTheShoulder: 0.12 } as const;
const REACH = 1.2;
const FOLLOWS = 9;
const AT_REST = 0.001;
const RIM = Array.from({ length: 12 }, (_, i) => (i / 12) * Math.PI * 2).map((turn) => new THREE.Vector3(Math.cos(turn) * CANOPY.radius, Math.sin(turn) * CANOPY.radius, CANOPY.apex - CANOPY.depth));

const [hand, axis, point, middle] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
const [tilt, there, leant, away] = [new THREE.Matrix4(), new THREE.Matrix4(), new THREE.Matrix4(), new THREE.Vector2()];

function lean(held: THREE.Matrix4, { hands: [right, left] }: Hold, { x, y }: THREE.Vector2, target: THREE.Matrix4): THREE.Matrix4 {
  const back = Math.max(0, -y) * (1 - Math.abs(x));
  const z = Math.max(0, y) - back;
  const share = Math.hypot(x, z);
  if (share < AT_REST) return target.copy(held);
  hand.set(...(right ?? left!).at).applyMatrix4(held);
  tilt.makeRotationAxis(axis.set(z, 0, -x).normalize(), share * FURTHEST.tilt);
  target.multiplyMatrices(tilt, there.makeTranslation(-hand.x, -hand.y, -hand.z)).multiply(held);
  return target.premultiply(there.makeTranslation(hand.x + x * FURTHEST.shift + Math.sign(hand.x) * back * FURTHEST.pastTheShoulder, hand.y, hand.z + z * FURTHEST.shift));
}

function pushOn(around: Surroundings, held: THREE.Matrix4, body: BearerBody, yaw: number, push: THREE.Vector2): number {
  let deepest = 0;
  push.set(0, 0);
  middle.set(0, 0, CANOPY.apex).applyMatrix4(held);
  for (const rim of RIM) {
    const depth = depthAt(around, point.copy(rim).applyMatrix4(held), body, yaw);
    deepest = Math.max(deepest, depth);
    push.x -= (point.x - middle.x) * depth;
    push.y -= (point.z - middle.z) * depth;
  }
  return deepest;
}

export class ShelterTilt {
  readonly #lean = new THREE.Vector2();
  #open = 1;

  get open(): number {
    return this.#open;
  }

  keepOut(around: Surroundings, isOpen: boolean, held: THREE.Matrix4, hold: Hold, body: BearerBody, yaw: number, dt: number): void {
    const near = within(around, body, REACH);
    const target = new THREE.Vector2();
    let least = 0;
    if (isOpen && near.walls.length > 0) {
      least = pushOn(near, held, body, yaw, away);
      const push = away.clone().normalize();
      for (let i = 1; i <= STEPS && least > 0; i += 1) {
        const depth = pushOn(near, lean(held, hold, away.copy(push).multiplyScalar(i / STEPS), leant), body, yaw, away);
        if (depth >= least) continue;
        least = depth;
        target.copy(push).multiplyScalar(i / STEPS);
      }
    }
    const share = 1 - Math.exp(-dt * FOLLOWS);
    this.#open += (openedTo(CANOPY.radius - least) - this.#open) * share;
    this.#lean.lerp(target, share);
    held.copy(lean(held, hold, this.#lean, leant));
  }
}
