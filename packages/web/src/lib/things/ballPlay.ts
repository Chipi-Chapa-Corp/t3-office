import * as THREE from "three";
import { turnBetween } from "../gait3d.ts";
import { DT, GRAVITY } from "./flight.ts";
import type { Hoop } from "./hoop.ts";
import { arcTo } from "./lob.ts";
import type { ThingSpec } from "./thing.ts";
import type { FoundThing } from "./thingStage.ts";

const SPRINGY = 0.5;
const TOUCH = { ahead: 1.7, faster: 2, aims: 2.4 } as const;
const FOOT = { reach: 0.26, highest: 0.6, controls: 1.4, strays: 0.12 } as const;
const SHOVE = { share: 1.25, lift: 0.28 } as const;
const STRIKE = { speed: 14, lowest: 0.12, highest: 0.75, loft: 0.55, carries: 0.5 } as const;
const SHOT = { nearest: 0.6, furthest: 9.5, facing: 0.7, least: 0.5, perMetre: 0.14 } as const;
const MISS = { least: 0.03, perMetre: 0.014, perPace: 0.03 } as const;

export function isSpringy({ body, use }: ThingSpec): boolean {
  return use.type === "throw" && body.type === "round" && body.bounce > SPRINGY;
}

function touchAhead(running: THREE.Vector3, away: THREE.Vector3): THREE.Vector3 {
  const faster = TOUCH.faster * (1 - away.length() / TOUCH.ahead);
  return running.clone().setLength(TOUCH.aims).sub(away).setLength(running.length() + faster);
}

export function strike(angle: number, aim: number, running: THREE.Vector3): THREE.Vector3 {
  const up = THREE.MathUtils.clamp(aim * STRIKE.loft, STRIKE.lowest, STRIKE.highest);
  return new THREE.Vector3(Math.sin(angle) * Math.cos(up), Math.sin(up), Math.cos(angle) * Math.cos(up)).multiplyScalar(STRIKE.speed).addScaledVector(running, STRIKE.carries);
}

function shove(running: THREE.Vector3, away: THREE.Vector3): THREE.Vector3 {
  const pace = running.length();
  return running.clone().normalize().add(away.clone().normalize()).setLength(pace * SHOVE.share).setY(pace * SHOVE.lift);
}

export function touch(loose: readonly FoundThing[], atFeet: string | null, feet: THREE.Vector3, running: THREE.Vector3): { readonly thing: FoundThing; readonly push: THREE.Vector3 } | null {
  for (const thing of loose) {
    const { spec, spot } = thing;
    const away = new THREE.Vector3(...spot.at).sub(feet);
    const height = away.y;
    away.setY(0);
    if (spec.use.type !== "throw" || height > FOOT.highest) continue;
    const ahead = away.dot(running) / running.length();
    const isTouching = away.length() < FOOT.reach + spec.halfLength && (ahead > 0 || thing.id === atFeet);
    const isStraying = thing.id === atFeet && ahead > 0 && away.length() < FOOT.controls && Math.sqrt(away.lengthSq() - ahead ** 2) > FOOT.strays;
    if (!isTouching && !isStraying) continue;
    return { thing, push: isSpringy(spec) ? touchAhead(running, away) : shove(running, away) };
  }
  return null;
}

export function shootAt(hoops: readonly Hoop[], from: THREE.Vector3, angle: number, pace: number): THREE.Vector3 | null {
  for (const { ring, yaw } of hoops) {
    const [x, z] = [ring.x - from.x, ring.z - from.z];
    const distance = Math.hypot(x, z);
    const isInFront = x * Math.sin(yaw) + z * Math.cos(yaw) < 0;
    if (!isInFront || distance < SHOT.nearest || distance > SHOT.furthest || Math.abs(turnBetween(angle, Math.atan2(x, z))) > SHOT.facing) continue;
    const spread = MISS.least + MISS.perMetre * distance + MISS.perPace * pace;
    const [miss, aside] = [spread * Math.sqrt(-2 * Math.log(1 - Math.random())), Math.random() * Math.PI * 2];
    const { velocity } = arcTo(from, new THREE.Vector3(Math.cos(aside) * miss, 0, Math.sin(aside) * miss).add(ring), SHOT);
    return velocity.setY(velocity.y + (GRAVITY * DT) / 2);
  }
  return null;
}
