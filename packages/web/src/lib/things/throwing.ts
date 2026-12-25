import type { ThingSpot } from "@t3-office/protocol";
import * as THREE from "three";
import { shootAt } from "./ballPlay.ts";
import { letFly } from "./falling.ts";
import type { Launch } from "./flight.ts";
import { runningOf } from "./footwork.ts";
import { findAim, type Goal } from "./goals.ts";
import { arcTo, lob } from "./lob.ts";
import { findFriend, passTo } from "./pass.ts";
import type { ThingSpec, Throw } from "./thing.ts";
import type { HandsWorld } from "./thingHands.ts";
import type { Carriage } from "./thingStage.ts";

const HIGHEST = 1.2;

type Release = Pick<Launch, "at" | "turn">;

interface Thrown {
  readonly path: readonly ThingSpot[];
  readonly isSwallowed: boolean;
}

export function spinOf(velocity: THREE.Vector3, body: ThingSpec["body"]): THREE.Vector3 {
  return new THREE.Vector3(velocity.z, 0, -velocity.x).multiplyScalar(body.type === "round" ? 0.6 / body.radius : 0.5);
}

export function releasedFrom({ matrix }: Carriage): Release {
  const [at, turn] = [new THREE.Vector3(), new THREE.Quaternion()];
  matrix.decompose(at, turn, new THREE.Vector3());
  return { at, turn };
}

export function throwFrom(from: Release, { aims, speed, loft }: Throw, spec: ThingSpec, world: HandsWorld, people: Iterable<THREE.Vector3>, goals: readonly Goal[]): Thrown {
  const { angle } = world.self;
  const running = runningOf(world.self);
  const fling = (velocity: THREE.Vector3): Thrown => ({ path: letFly(spec, { ...from, velocity, spin: spinOf(velocity, spec.body) }, world), isSwallowed: false });
  const shot = aims === "hoop" && shootAt(world.hoops, from.at, angle, running.length());
  if (shot) return fling(shot);
  if (aims === "people" || aims === "hoop") {
    const friend = findFriend(people, from.at, angle);
    if (friend) return fling(passTo(friend, spec, from, (velocity) => spinOf(velocity, spec.body), world).velocity);
  } else if (aims) {
    const aim = findAim(goals, aims, from.at, angle);
    if (aim?.isIn) return { path: lob(from, aim), isSwallowed: aim.goal.kind === "bin" };
    if (aim) return fling(arcTo(from.at, aim.at).velocity);
  }
  const up = Math.min(HIGHEST, world.aim) * loft;
  const [forward, rise] = [Math.cos(up) * speed, Math.sin(up) * speed];
  return fling(running.add(new THREE.Vector3(Math.sin(angle) * forward, rise, Math.cos(angle) * forward)));
}
