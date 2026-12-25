import type { ThingSpot } from "@t3-office/protocol";
import * as THREE from "three";
import type { Side } from "../people/anatomy.ts";
import { smooth } from "../people/form.ts";
import type { BearerBody } from "./bearerBody.ts";
import { reachTo } from "./holding.ts";
import { matrixOf } from "./spots.ts";
import type { Use } from "./uses.ts";

const REACHES = 0.16;
const LETS_GO = 0.4;
const PRESS_LASTS = 0.8;

const [middle, extent, near, nearest] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
const [place, intoThing] = [new THREE.Matrix4(), new THREE.Matrix4()];
const box = new THREE.Box3();

export const isPressing = (seconds: number) => seconds >= 0 && seconds < PRESS_LASTS;

export function pressOn(body: BearerBody, sides: readonly Side[], spot: ThingSpot, { centre: [, up], size }: Pick<Use, "centre" | "size">, seconds: number): void {
  box.setFromCenterAndSize(middle.set(0, up, 0), extent.set(...size));
  intoThing.copy(matrixOf(spot, place)).invert();
  let [hand, closest]: [Side | null, number] = [null, Infinity];
  for (const side of sides) {
    const { shoulder } = body.arms[side < 0 ? 0 : 1];
    const reach = box.distanceToPoint(shoulder.getWorldPosition(near).applyMatrix4(intoThing));
    if (reach >= closest) continue;
    [hand, closest] = [side, reach];
    box.clampPoint(near, nearest);
  }
  if (hand === null) return;
  nearest.applyMatrix4(place);
  if (body.gait.spine.worldToLocal(near.copy(nearest)).z < 0) return;
  reachTo(body.arms[hand < 0 ? 0 : 1], nearest, smooth(0, REACHES, seconds) * smooth(PRESS_LASTS, LETS_GO, seconds), hand);
}
