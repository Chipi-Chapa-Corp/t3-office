import * as THREE from "three";

export interface SwayBody {
  readonly bodyPivot: THREE.Object3D;
  readonly spine: THREE.Object3D;
  readonly neck: THREE.Object3D;
}

export interface Stride {
  readonly leftLead: number;
  readonly leftStance: number;
  readonly running: number;
  readonly effort: number;
}

export interface Push {
  readonly forward: number;
  readonly sideways: number;
  readonly turning: number;
}

export interface Posture {
  readonly aside: number;
  readonly arch: number;
}

export interface Sway {
  step(stride: Stride, push: Push, posture: Posture, dt: number): void;
  release(): void;
}

const LEAN_SECONDS = 0.08;
const HARD_PUSH = 55;
const RUNNING_LEAN = 0.17;
const START_LEAN = 0.3;
const BRAKE_LEAN = 0.24;
const BANK = 0.42;
const LOOK_INTO_TURN = 0.05;
const FURTHEST_LOOK = 0.45;
const SPINE_SHARE = 0.35;
const LEVEL_HEAD = 0.75;
const PIVOT_AT_HIP = 0.6;
const WAIST_ABOVE_HIP = 1.07;
const ASIDE = { shift: 0.07, drop: 0.12 } as const;
const ARCH = 0.16;

export function turnAbout(node: THREE.Object3D, height: number, x: number, y: number, z: number): void {
  node.rotation.set(x, y, z, "YXZ");
  node.position.set(0, height, 0).applyEuler(node.rotation).negate();
  node.position.y += height;
}

export function turnFurther(node: THREE.Object3D, turn: number): void {
  node.rotation.y += turn;
  node.position.applyAxisAngle(THREE.Object3D.DEFAULT_UP, turn);
}

export function createSway({ bodyPivot, spine, neck }: SwayBody, hipHeight: number, neckHeight: number): Sway {
  const hip = new THREE.Vector3();
  const mix = THREE.MathUtils.lerp;
  let pitch = 0;
  let roll = 0;
  let look = 0;

  return {
    release() {
      pitch = 0;
      roll = 0;
      look = 0;
      bodyPivot.position.set(0, bodyPivot.position.y, 0);
      turnAbout(spine, 0, 0, 0, 0);
      turnAbout(neck, 0, 0, 0, 0);
    },
    step({ leftLead, leftStance, running, effort }, { forward, sideways, turning }, { aside, arch }, dt) {
      const catchUp = 1 - Math.exp(-dt / LEAN_SECONDS);
      const surge = Math.tanh(forward / HARD_PUSH) * (forward > 0 ? START_LEAN : BRAKE_LEAN);
      pitch = mix(pitch, surge + RUNNING_LEAN * running * effort, catchUp);
      roll = mix(roll, -Math.tanh(sideways / HARD_PUSH) * BANK, catchUp);
      look = mix(look, THREE.MathUtils.clamp(turning * LOOK_INTO_TURN, -FURTHEST_LOOK, FURTHEST_LOOK), catchUp);

      const pelvisTwist = effort * leftLead * mix(0.1, 0.2, running);
      const chestTwist = look - effort * leftLead * mix(0.13, 0.34, running);
      const pelvisDrop = aside * ASIDE.drop - effort * leftStance * mix(0.045, 0.075, running);
      const chestTilt = effort * leftStance * mix(0.03, 0.06, running);
      const nod = effort * running * 0.05 * (2 * leftStance * leftStance - 1);

      const facing = bodyPivot.rotation.y;
      bodyPivot.rotation.set(
        pitch * (1 - SPINE_SHARE),
        facing + pelvisTwist,
        roll * (1 - SPINE_SHARE) + pelvisDrop,
        "YXZ",
      );
      hip.set(0, hipHeight, 0).applyEuler(bodyPivot.rotation);
      const shift = hipHeight * (aside * ASIDE.shift - effort * leftStance * mix(0.035, 0.02, running));
      bodyPivot.position.set(
        -hip.x * PIVOT_AT_HIP + Math.cos(facing) * shift,
        0,
        -hip.z * PIVOT_AT_HIP - Math.sin(facing) * shift,
      );
      turnAbout(
        spine,
        hipHeight * WAIST_ABOVE_HIP,
        pitch * SPINE_SHARE + nod - arch * ARCH,
        chestTwist - pelvisTwist,
        roll * SPINE_SHARE - pelvisDrop + chestTilt,
      );
      turnAbout(neck, neckHeight, -(pitch + nod) * LEVEL_HEAD, look * 1.4 - chestTwist, -(roll + chestTilt) * LEVEL_HEAD);
    },
  };
}
