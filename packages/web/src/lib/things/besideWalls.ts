import { type Collider, distanceToCollider, WORLD_SCALE } from "@t3-office/protocol";
import * as THREE from "three";
import { turnFurther } from "../bodySway3d.ts";
import type { BearerBody } from "./bearerBody.ts";
import type { Hold, ThingSpec } from "./thing.ts";

export interface Surroundings {
  readonly walls: readonly Collider[];
  readonly rise: number;
}

const STRIDE = Math.PI / 12;
const FURTHEST = { oneHand: 8, bothHands: 3 } as const;
const BEHIND = -0.25;
const CHEST = 0.2;
const FOLLOWS = 9;
const AT_REST = 0.001;

const [middle, inwards] = [new THREE.Vector3(), new THREE.Vector3()];
const turned = new THREE.Matrix4();

function outline({ body, halfLength }: ThingSpec, held: THREE.Matrix4): readonly THREE.Vector3[] {
  const ends = body.type === "rigid" ? body.corners : ([[-halfLength, 0, 0], [halfLength, 0, 0], [0, 0, -halfLength], [0, 0, halfLength]] as const);
  return ends.map((at) => new THREE.Vector3(...at).applyMatrix4(held));
}

const needsBoth = ({ hands: [right, left] }: Hold) => right !== null && left !== null;

const metresFrom = (wall: Collider, x: number, z: number) => distanceToCollider(wall, x / WORLD_SCALE, z / WORLD_SCALE) * WORLD_SCALE;

export function within({ walls, rise }: Surroundings, { gait: { root: { position } } }: BearerBody, reach: number): Surroundings {
  return { walls: walls.filter((wall) => metresFrom(wall, position.x, position.z) < reach), rise };
}

export function depthAt({ walls, rise }: Surroundings, { x, y, z }: THREE.Vector3, { gait: { root }, scale }: BearerBody, yaw: number): number {
  const [sin, cos] = [Math.sin(yaw) * scale, Math.cos(yaw) * scale];
  let deepest = 0;
  for (const wall of walls) {
    if (wall.bottom < rise + y * scale && wall.top > rise + y * scale) deepest = Math.max(deepest, -metresFrom(wall, root.position.x + x * cos + z * sin, root.position.z - x * sin + z * cos));
  }
  return deepest;
}

const depthIn = (around: Surroundings, points: readonly THREE.Vector3[], body: BearerBody, yaw: number): number => points.reduce((deepest, point) => Math.max(deepest, depthAt(around, point, body, yaw)), 0);

interface Way {
  readonly turn: number;
  readonly draw: number;
}

const STRAIGHT: Way = { turn: 0, draw: 0 };

function awayFrom(around: Surroundings, spec: ThingSpec, held: THREE.Matrix4, hold: Hold, body: BearerBody, yaw: number): Way {
  middle.setFromMatrixPosition(held);
  const reach = (Math.hypot(middle.x, middle.z) + spec.halfLength * 2) * body.scale;
  const near = within(around, body, reach);
  if (near.walls.length === 0) return STRAIGHT;
  const points = outline(spec, held);
  let [best, least] = [0, depthIn(near, points, body, yaw)];
  const furthest = needsBoth(hold) ? FURTHEST.bothHands : FURTHEST.oneHand;
  for (let i = 1; i <= furthest && least > 0; i += 1) for (const turn of [i * STRIDE, -i * STRIDE]) {
    if (middle.z * Math.cos(turn) - middle.x * Math.sin(turn) < BEHIND) continue;
    const depth = depthIn(near, points, body, yaw + turn);
    if (depth < least) [best, least] = [turn, depth];
  }
  return { turn: best, draw: Math.min(least, Math.max(0, Math.min(...points.map(({ x: side, z: ahead }) => (side * middle.x + ahead * middle.z) / Math.hypot(middle.x, middle.z))) - CHEST)) };
}

export class BesideWalls {
  #turn = 0;
  #draw = 0;

  keepOut(around: Surroundings, spec: ThingSpec, held: THREE.Matrix4, hold: Hold, body: BearerBody, yaw: number, dt: number): void {
    const { turn, draw } = awayFrom(around, spec, held, hold, body, yaw);
    const share = 1 - Math.exp(-dt * FOLLOWS);
    this.#turn += (turn - this.#turn) * share;
    this.#draw += (draw - this.#draw) * share;
    if (Math.abs(this.#turn) + this.#draw < AT_REST) return;
    middle.setFromMatrixPosition(held);
    held.setPosition(middle.addScaledVector(inwards.set(-middle.x, 0, -middle.z).normalize(), this.#draw));
    if (needsBoth(hold)) {
      turnFurther(body.gait.spine, this.#turn);
      turnFurther(body.gait.neck, -this.#turn);
    } else held.premultiply(turned.makeRotationY(this.#turn));
  }
}
