import type { Look } from "@t3-office/protocol";
import * as THREE from "three";
import type { BearerBody } from "../../things/bearerBody.ts";
import type { Seated } from "../../world/seats.ts";
import { STILL } from "../../world/sways.ts";
import { Seating } from "../seating.ts";
import type { Skeleton } from "../skeleton.ts";
import { Actor } from "./actor.ts";
import { Doll } from "./doll.ts";

const FRAMES = 12;
const DT = 1 / 30;

export interface Seat extends Seated {
  readonly x: number;
  readonly z: number;
  readonly yaw: number;
}

export interface Sitter {
  readonly skeleton: Skeleton;
  readonly body: BearerBody;
  readonly doll: Doll;
  readonly fromWorld: THREE.Matrix4;
}

export function sitOn({ x, z, yaw, floor, height, posture }: Seat, look: Look): Sitter {
  const [actor, seating, target] = [new Actor(look), new Seating(), new THREE.Vector3()];
  const chair = { x: 0, z: 0, yaw: 0, floor, height: height!, posture };
  for (let i = 0; i < FRAMES; i += 1) {
    seating.move(actor.root.position, target, chair, height === 0, 0, actor.body, DT);
    actor.root.position.y = floor;
    for (const _ of actor.play({ pace: 0, seat: seating.seatedOn(actor.body) ?? undefined }, DT / 2));
    seating.bend(actor.body, 0, STILL, DT);
  }
  actor.root.updateMatrixWorld(true);
  return { skeleton: actor.skeleton, body: actor.body, doll: new Doll(look, actor.skeleton), fromWorld: new THREE.Matrix4().makeRotationY(-yaw).multiply(new THREE.Matrix4().makeTranslation(-x, 0, -z)) };
}
