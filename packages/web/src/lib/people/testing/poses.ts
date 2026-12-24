import * as THREE from "three";
import { createGait, hangArms, planArmSwing } from "../../gait3d.ts";
import { layDown } from "../../knockdown3d.ts";
import { type Skeleton, gaitBodyOf } from "../skeleton.ts";

type Angles = readonly [x: number, y: number, z: number];

function bend(skeleton: Skeleton, angles: Partial<Record<Exclude<keyof Skeleton, "fit">, Angles>>): void {
  for (const [joint, [x, y, z]] of Object.entries(angles)) skeleton[joint as Exclude<keyof Skeleton, "fit">].rotation.set(x, y, z);
}

function* stride(skeleton: Skeleton, speed: number): Generator<string> {
  const root = new THREE.Group();
  root.add(skeleton.root);
  const gait = createGait(gaitBodyOf(root, skeleton));
  for (let frame = 0; frame < 90; frame += 1) {
    root.position.z += speed / 60;
    const { leftLead, running } = gait.step(1 / 60, true);
    const [left, right] = [planArmSwing(leftLead, running), planArmSwing(-leftLead, running)];
    bend(skeleton, { leftArm: [left.arm, 0, 0], rightArm: [right.arm, 0, 0], leftElbow: [left.elbow, 0, 0], rightElbow: [right.elbow, 0, 0] });
    if (frame > 50 && frame % 6 === 0) yield `frame ${frame}`;
  }
}

const PLAYS: Readonly<Record<string, (skeleton: Skeleton) => Iterable<string>>> = {
  stand(skeleton) {
    const [left, right] = hangArms(0);
    bend(skeleton, { leftArm: [left.arm, 0, left.spread], rightArm: [right.arm, 0, right.spread], leftElbow: [left.elbow, 0, 0], rightElbow: [right.elbow, 0, 0] });
    return ["at ease"];
  },
  walk: (skeleton) => stride(skeleton, 3),
  run: (skeleton) => stride(skeleton, 13.6),
  sit(skeleton) {
    bend(skeleton, { leftLeg: [-1.44, 0, 0], rightLeg: [-1.44, 0, 0], leftKnee: [1.44, 0, 0], rightKnee: [1.44, 0, 0], leftArm: [-0.22, 0, 0], rightArm: [-0.22, 0, 0], leftElbow: [-0.68, 0, 0], rightElbow: [-0.68, 0, 0] });
    return ["seated"];
  },
  ride(skeleton) {
    bend(skeleton, { leftLeg: [-0.16, 0, 0], rightLeg: [0.16, 0, 0], leftKnee: [0.18, 0, 0], rightKnee: [0.18, 0, 0], leftArm: [0, 0, -0.32], rightArm: [0, 0, 0.32], leftElbow: [-0.14, 0, 0], rightElbow: [-0.14, 0, 0] });
    return ["on a board"];
  },
  carry(skeleton) {
    bend(skeleton, { leftArm: [-2.65, 0, 0.14], rightArm: [-2.65, 0, -0.14], leftElbow: [-0.35, 0, 0], rightElbow: [-0.35, 0, 0] });
    return ["overhead"];
  },
  "knocked down"(skeleton) {
    bend(skeleton, { leftArm: [0.06, 0, -1.25], rightArm: [0.06, 0, 1.6], leftLeg: [-0.35, 0, 0], rightLeg: [0.02, 0, 0] });
    layDown(skeleton.body, 1, false);
    return ["on the back"];
  },
  *"thrown over the handlebar"(skeleton) {
    bend(skeleton, { leftArm: [0.06, 0, -1.25], rightArm: [0.06, 0, 1.6], leftLeg: [-0.35, 0, 0], rightLeg: [0.02, 0, 0] });
    for (const fallen of [0.3, 0.6, 1]) {
      layDown(skeleton.body, fallen, true);
      yield `${fallen * 100} % of the somersault`;
      skeleton.body.rotation.x = 0;
      skeleton.body.position.set(0, 0, 0);
    }
  },
};

export const POSES = Object.keys(PLAYS);

export function play(pose: string, skeleton: Skeleton): Iterable<string> {
  skeleton.root.removeFromParent();
  skeleton.root.traverse((joint) => joint.rotation.set(0, 0, 0, joint === skeleton.body ? "YXZ" : "XYZ"));
  for (const joint of [skeleton.body, skeleton.spine, skeleton.neck]) joint.position.set(0, 0, 0);
  return PLAYS[pose]!(skeleton);
}
