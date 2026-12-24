import * as THREE from "three";
import type { Impact } from "../carHit.ts";

const PART = { person: 2.4, ride: 3, share: 0.72, up: 2.6 } as const;
const OVER_THE_BAR = { share: 0.5, up: 3.9 } as const;
const KICKED_BACK = { share: -0.16, up: 1.7 } as const;
const SLIPS = { share: 0.7, up: 1.4 } as const;

export interface Push {
  readonly velocity: THREE.Vector3;
  readonly spin: THREE.Vector3;
}

export interface Crash {
  readonly person: Pick<Impact, "vx" | "vz" | "up">;
  readonly thing: Push;
}

export function partAfterHit({ vx, vz, up, yaw, aside }: Impact): Crash {
  const side = aside < 0 ? -1 : 1;
  const [ahead, across] = [new THREE.Vector3(Math.sin(yaw), 0, Math.cos(yaw)), new THREE.Vector3(Math.cos(yaw), 0, -Math.sin(yaw))];
  const speed = Math.hypot(vx, vz);
  return {
    person: { vx: vx + across.x * side * PART.person, vz: vz + across.z * side * PART.person, up },
    thing: {
      velocity: ahead.clone().multiplyScalar(speed * PART.share).addScaledVector(across, -side * PART.ride).setY(PART.up),
      spin: across.clone().multiplyScalar(speed * 0.35).addScaledVector(ahead, side * 5).setY(-side * 3.5),
    },
  };
}

export function flyOverTheBar(angle: number, speed: number): Crash {
  const ahead = new THREE.Vector3(Math.sin(angle), 0, Math.cos(angle));
  const across = new THREE.Vector3(Math.cos(angle), 0, -Math.sin(angle));
  const side = Math.sin(angle * 7) < 0 ? -1 : 1;
  return {
    person: { vx: ahead.x * speed * OVER_THE_BAR.share, vz: ahead.z * speed * OVER_THE_BAR.share, up: OVER_THE_BAR.up },
    thing: {
      velocity: ahead.clone().multiplyScalar(speed * KICKED_BACK.share).setY(KICKED_BACK.up),
      spin: across.multiplyScalar(3.4).addScaledVector(ahead, side * 2.2).setY(side * 1.6),
    },
  };
}

export function slip(vx: number, vz: number): Push {
  return {
    velocity: new THREE.Vector3(vx * SLIPS.share, SLIPS.up, vz * SLIPS.share),
    spin: new THREE.Vector3(vz, 1, -vx).multiplyScalar(0.8),
  };
}
