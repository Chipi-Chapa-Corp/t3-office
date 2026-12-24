import type { ThingSpot } from "@t3-office/protocol";
import * as THREE from "three";
import { type FlightWorld, type Launch, plunge, roll, spotOf } from "./flight.ts";
import { glide, rise } from "./glide.ts";
import { findSpot, type PlacingWorld } from "./placing.ts";
import { soar } from "./soar.ts";
import { restOn } from "./spots.ts";
import type { ThingSpec } from "./thing.ts";
import { tumble } from "./tumble.ts";

const SETTLING_STEPS = 7;
const forward = new THREE.Vector3();

function layStill(spec: ThingSpec, last: ThingSpot, world: PlacingWorld): ThingSpot {
  const turn = new THREE.Quaternion(...last.turn);
  forward.set(0, 0, 1).applyQuaternion(turn);
  const [x, y, z] = last.at;
  const wish = { x, z, yaw: Math.atan2(forward.x, forward.z) };
  const lying = (roll: number) => new THREE.Quaternion().setFromEuler(new THREE.Euler(0, wish.yaw, roll, "YXZ"));
  const nearest = spec.rests.fallen.reduce((best, rest) => (turn.angleTo(lying(rest.roll)) < turn.angleTo(lying(best.roll)) ? rest : best));
  return findSpot(spec, nearest, wish, world) ?? restOn(nearest, { ...wish, y: world.groundAt(x, z, y), pitch: 0 });
}

export function letFly(spec: ThingSpec, launch: Launch, world: FlightWorld): ThingSpot[] {
  if (spec.body.type === "round") return roll(launch, spec.body, world);
  if (spec.body.type === "disc") return glide(launch, spec.body, world);
  if (spec.body.type === "plane") return soar(launch, spec.body, world);
  if (spec.body.type === "fragile") return plunge(launch, spec.body, world);
  if (spec.body.type === "light") return rise(launch);
  const path = tumble(launch, spec.body, world);
  const last = path.at(-1)!;
  const end = layStill(spec, last, world);
  const [fromAt, toAt] = [new THREE.Vector3(...last.at), new THREE.Vector3(...end.at)];
  const [fromTurn, toTurn] = [new THREE.Quaternion(...last.turn), new THREE.Quaternion(...end.turn)];
  for (let i = 1; i < SETTLING_STEPS; i += 1) {
    const share = (i / SETTLING_STEPS) ** 2;
    path.push(spotOf(fromAt.clone().lerp(toAt, share), fromTurn.clone().slerp(toTurn, share)));
  }
  return [...path, spotOf(toAt, toTurn)];
}
