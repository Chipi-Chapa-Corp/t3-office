import * as THREE from "three";
import { cutawayUniforms, isPeeking, WHOLE } from "./cutaway.ts";
import { KIT_UNIT, type PackedModel } from "./kitFormat.ts";
import { SHOP } from "./shopPlan.ts";

const SPARED_BEFORE_THE_PERSON = 1.1;
const SHOULDERS = { leaving: 0.25, returning: 0.6 } as const;
const VANISHES_WITHIN = 0.2;
const ACROSS_A_ROOM = [-1, -0.5, 0, 0.5, 1] as const;

type Extent = Pick<PackedModel, "low" | "high">;

const toModel = new THREE.Matrix4();
const box = new THREE.Box3();
const sight = new THREE.Ray();
const spot = new THREE.Vector3();

function enter({ low, high }: Extent, body: THREE.Matrix4): void {
  toModel.copy(body).invert();
  box.min.fromArray(low).multiplyScalar(KIT_UNIT);
  box.max.fromArray(high).multiplyScalar(KIT_UNIT);
}

function isBefore(x: number, y: number, z: number, spared: number): boolean {
  const reach = sight.direction.set(x, y, z).applyMatrix4(toModel).sub(sight.origin).length();
  sight.direction.divideScalar(reach);
  return sight.intersectBox(box, spot) !== null && spot.distanceTo(sight.origin) < reach - spared;
}

function hidesPerson(eye: THREE.Vector3, shoulders: number): boolean {
  const { x, y, z } = cutawayUniforms.uPeek.value;
  const facing = Math.atan2(x - eye.x, z - eye.z);
  return [-shoulders, 0, shoulders].some((side) => isBefore(x + Math.cos(facing) * side, y, z - Math.sin(facing) * side, SPARED_BEFORE_THE_PERSON));
}

function hidesRoom(): boolean {
  const { uRoomAt: { value: at }, uRoomTurn: { value: turn }, uRoomSize: { value: size } } = cutawayUniforms;
  return ACROSS_A_ROOM.some((share) => {
    const across = share * size.x;
    return isBefore(at.x + across * turn.x + SHOP.front * turn.y, at.y + 1, at.z - across * turn.y + SHOP.front * turn.x, 0);
  });
}

export function isUnderThePerson(extent: Extent, body: THREE.Matrix4): boolean {
  enter(extent, body);
  const { x, y, z } = cutawayUniforms.uPeek.value;
  spot.set(x, y, z).applyMatrix4(toModel);
  return spot.x > box.min.x && spot.x < box.max.x && spot.z > box.min.z && spot.z < box.max.z;
}

export class InTheWay {
  #gone = 0;

  step(extent: Extent, body: THREE.Matrix4, eye: THREE.Vector3, isAboard: boolean, dt: number): number {
    const isGone = !isAboard && this.#blocks(extent, body, eye);
    this.#gone = THREE.MathUtils.clamp(this.#gone + ((isGone ? 1 : -1) * dt) / VANISHES_WITHIN, 0, 1);
    return isAboard ? 0 : WHOLE.unit * (1 + Math.round(this.#gone * WHOLE.steps));
  }

  #blocks(extent: Extent, body: THREE.Matrix4, eye: THREE.Vector3): boolean {
    const [isWatched, isRoomOpen] = [isPeeking(), cutawayUniforms.uRoomAt.value.w > 0];
    if (!isWatched && !isRoomOpen) return false;
    enter(extent, body);
    sight.origin.copy(eye).applyMatrix4(toModel);
    if (box.containsPoint(sight.origin)) return true;
    return (isWatched && hidesPerson(eye, this.#gone > 0 ? SHOULDERS.returning : SHOULDERS.leaving)) || (isRoomOpen && hidesRoom());
  }
}
