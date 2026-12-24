import type { Look } from "@t3-office/protocol";
import { type Vec, mix } from "../world/sculptor.ts";
import { type Bind, type Bone, type Ring, collapse, profile, rigid, smooth } from "./form.ts";

export type Side = -1 | 1;
export const SIDES: readonly Side[] = [-1, 1];
export const HIP_HEIGHT = 0.82;
export const EYE_HEIGHT = 0.114;
export const LASH_HEIGHT = 0.0245;
export const SMILE_HEIGHT = 0.0425;
export const NECK_BASE = 1.395;

interface Shape {
  readonly shoulders: number;
  readonly chest: number;
  readonly waist: number;
  readonly hips: number;
  readonly limbs: number;
  readonly arms: number;
  readonly belly: number;
}

const SHAPES: Readonly<Record<Look["build"], Shape>> = {
  medium: { shoulders: 1, chest: 1, waist: 1, hips: 1, limbs: 1, arms: 1, belly: 0 },
  slight: { shoulders: 0.92, chest: 0.91, waist: 0.88, hips: 0.92, limbs: 0.86, arms: 0.88, belly: -0.004 },
  slim: { shoulders: 0.96, chest: 0.95, waist: 0.92, hips: 0.95, limbs: 0.92, arms: 0.94, belly: -0.002 },
  curvy: { shoulders: 0.94, chest: 1.02, waist: 0.95, hips: 1.11, limbs: 1, arms: 0.98, belly: 0.002 },
  sturdy: { shoulders: 1.03, chest: 1.06, waist: 1.12, hips: 1.06, limbs: 1.07, arms: 1.03, belly: 0.014 },
  broad: { shoulders: 1.05, chest: 1.12, waist: 1.22, hips: 1.12, limbs: 1.13, arms: 1.06, belly: 0.032 },
};

export const STATURES: Readonly<Record<Look["height"], number>> = {
  average: 1.12,
  short: 1.085,
  petite: 1.055,
  tall: 1.145,
  towering: 1.17,
};

const TORSO = profile([
  [0.74, 0.17, 0.09, 0.096],
  [0.79, 0.173, 0.098, 0.108],
  [0.84, 0.173, 0.105, 0.114],
  [0.9, 0.169, 0.104, 0.108],
  [0.97, 0.16, 0.1, 0.096],
  [1.04, 0.16, 0.102, 0.096],
  [1.11, 0.172, 0.108, 0.105],
  [1.17, 0.186, 0.11, 0.111],
  [1.22, 0.191, 0.106, 0.111],
  [1.262, 0.186, 0.096, 0.103],
  [1.294, 0.156, 0.08, 0.092],
  [1.318, 0.112, 0.064, 0.078],
  [1.34, 0.072, 0.052, 0.064],
  [1.36, 0.053, 0.046, 0.058],
]);

const ARM = profile([
  [-0.034, 0.01],
  [-0.026, 0.024],
  [-0.01, 0.0345],
  [0.02, 0.039],
  [0.08, 0.038],
  [0.16, 0.0355],
  [0.24, 0.0345],
  [0.29, 0.0355],
  [0.36, 0.0325],
  [0.43, 0.027],
  [0.46, 0.0235],
]);

const LEG = profile([
  [-0.062, 0.016],
  [-0.045, 0.048],
  [-0.015, 0.067],
  [0.04, 0.072],
  [0.12, 0.069],
  [0.22, 0.06],
  [0.32, 0.051],
  [0.385, 0.05],
  [0.44, 0.047],
  [0.52, 0.048],
  [0.62, 0.039],
  [0.7, 0.031],
  [0.76, 0.03],
]);

const ELBOW_DROP = 0.255;
export const WRIST_DROP = 0.46;
export const KNEE_DROP = 0.385;
const ANKLE_DROP = 0.735;
const FINGERTIP_DROP = 0.576;
const KNUCKLE_DROP = 0.064;
const THUMB_DROP = 0.026;

export interface Body {
  readonly look: Look;
  readonly limbs: number;
  joint(bone: Bone): Vec;
  torso(height: number, ease: number, turn: number, squareness?: number): Vec;
  arm(side: Side, drop: number, ease: number, turn: number): Vec;
  leg(side: Side, drop: number, ease: number, turn: number): Vec;
}

export function shapeBody(look: Look): Body {
  const shape = SHAPES[look.build];
  const shoulder: Vec = [0.2125 * shape.shoulders, 1.262, -0.0045];
  const elbow: Vec = [0.026 + Math.max(0, shape.waist - 1) * 0.12, -ELBOW_DROP, 0.0068];
  const joints: Partial<Record<Bone, Vec>> = {
    body: [0, 0, 0],
    spine: [0, 0, 0],
    head: [0, NECK_BASE, 0],
    skirtFront: [0, HIP_HEIGHT, 0],
    skirtBack: [0, HIP_HEIGHT, 0],
    mouth: [0, NECK_BASE + 0.05, 0.1085],
    gaze: [0, NECK_BASE + EYE_HEIGHT, 0],
    lashes: [0, NECK_BASE + EYE_HEIGHT, 0],
    smile: [0, NECK_BASE + SMILE_HEIGHT, 0.1085],
  };
  for (const side of SIDES) {
    const name = side < 0 ? "left" : "right";
    joints[`${name}Arm`] = [side * shoulder[0], shoulder[1], shoulder[2]];
    joints[`${name}Elbow`] = [side * (shoulder[0] + elbow[0]), shoulder[1] + elbow[1], shoulder[2] + elbow[2]];
    const wrist = [side * (shoulder[0] + elbow[0] + (WRIST_DROP - ELBOW_DROP) * 0.022), shoulder[1] - WRIST_DROP, shoulder[2] + elbow[2] + (WRIST_DROP - ELBOW_DROP) * 0.166 - 0.0245] as const;
    joints[`${name}Wrist`] = wrist;
    joints[`${name}Fingers`] = [wrist[0], wrist[1] - KNUCKLE_DROP, wrist[2]];
    joints[`${name}Thumb`] = [wrist[0], wrist[1] - THUMB_DROP, wrist[2] + 0.018];
    joints[`${name}Leg`] = [side * 0.0952, HIP_HEIGHT, 0];
    joints[`${name}Skirt`] = [0, HIP_HEIGHT, 0];
    joints[`${name}Knee`] = [side * 0.0952, HIP_HEIGHT - KNEE_DROP, 0.0068];
    joints[`${name}Ankle`] = [side * 0.0952, HIP_HEIGHT - ANKLE_DROP, -0.0067];
  }
  const widthAt = (height: number) =>
    height > 1.17
      ? mix(shape.chest, shape.shoulders, smooth(1.17, 1.25, height)) * (1 - smooth(1.3, 1.35, height)) + smooth(1.3, 1.35, height)
      : height > 0.97
        ? mix(shape.waist, shape.chest, smooth(0.99, 1.15, height))
        : mix(shape.hips, shape.waist, smooth(0.86, 0.99, height));
  return {
    look,
    limbs: shape.limbs,
    joint: (bone) => joints[bone]!,
    torso(height, ease, turn, squareness = 0.84) {
      const [width, front, back] = TORSO(height) as [number, number, number];
      const grow = widthAt(height);
      const belly = shape.belly * Math.exp(-(((height - 0.96) / 0.11) ** 2));
      const [side, ahead] = [Math.sin(turn), Math.cos(turn)];
      const depth = (ahead > 0 ? front + belly : back) * mix(1, grow, 0.7) + ease;
      return [Math.sign(side) * Math.abs(side) ** squareness * (width * grow + ease), height, Math.sign(ahead) * Math.abs(ahead) ** squareness * depth];
    },
    arm(side, drop, ease, turn) {
      const forearm = Math.max(0, drop - ELBOW_DROP);
      const upper = Math.min(1, Math.max(0, drop / ELBOW_DROP));
      const radius = ARM(drop)[0]! * shape.arms + ease;
      const cap = Math.max(0, 0.045 - drop);
      return [
        side * (shoulder[0] + elbow[0] * upper + forearm * 0.022 - cap * 0.75) + Math.sin(turn) * radius,
        shoulder[1] - drop,
        shoulder[2] + elbow[2] * upper + forearm * 0.166 + Math.cos(turn) * radius * 1.04,
      ];
    },
    leg(side, drop, ease, turn) {
      const lower = Math.max(0, drop - KNEE_DROP);
      const radius = LEG(drop)[0]! * shape.limbs + ease;
      const calf = 0.008 * Math.exp(-(((drop - 0.5) / 0.07) ** 2));
      return [
        side * 0.0952 + Math.sin(turn) * radius,
        HIP_HEIGHT - drop,
        0.0068 * Math.min(1, Math.max(0, drop / KNEE_DROP)) - lower * 0.035 - calf + Math.cos(turn) * radius * 1.04,
      ];
    },
  };
}

export function turns(count: number, from = 0, to = Math.PI * 2): number[] {
  const isWhole = Math.abs(to - from - Math.PI * 2) < 1e-6;
  return Array.from({ length: count }, (_, i) => from + ((to - from) * i) / (isWhole ? count : count - 1));
}

export function steps(from: number, to: number, count: number): number[] {
  return Array.from({ length: count + 1 }, (_, i) => mix(from, to, i / count));
}

export function torsoBind([, height, depth]: Vec): Bind {
  if (height > 1.3) return ["spine", "head", smooth(1.33, 1.42, height)];
  if (height > 0.86) return ["body", "spine", smooth(0.86, 0.98, height)];
  return ["body", depth > 0 ? "skirtFront" : "skirtBack", 0.6 * smooth(0.83, 0.74, height) * smooth(0.02, 0.07, Math.abs(depth))];
}

export function armBind(side: Side, body: Body): (point: Vec) => Bind {
  const [arm, elbow]: readonly [Bone, Bone] = side < 0 ? ["leftArm", "leftElbow"] : ["rightArm", "rightElbow"];
  const top = body.joint(arm)[1];
  return ([, height]) => [arm, elbow, smooth(ELBOW_DROP - 0.05, ELBOW_DROP + 0.05, top - height)];
}

export function fingerBind(side: Side, body: Body, finger: "Fingers" | "Thumb"): (point: Vec) => Bind {
  const name = side < 0 ? "left" : "right";
  const joint = body.joint(`${name}${finger}`)[1];
  const bends = finger === "Thumb" ? 0.012 : 0.042;
  return ([, height]) => [`${name}Wrist`, `${name}${finger}`, smooth(0, bends, joint - height)];
}

export function handBind(side: Side, body: Body): (point: Vec) => Bind {
  const name = side < 0 ? "left" : "right";
  const wrist = body.joint(`${name}Wrist`)[1];
  return ([, height]) => [`${name}Elbow`, `${name}Wrist`, smooth(-0.004, 0.02, wrist - height)];
}

export function legBind(side: Side): (point: Vec) => Bind {
  const [leg, knee]: readonly [Bone, Bone] = side < 0 ? ["leftLeg", "leftKnee"] : ["rightLeg", "rightKnee"];
  return ([, height]) => [leg, knee, smooth(KNEE_DROP - 0.06, KNEE_DROP + 0.06, HIP_HEIGHT - height)];
}

export function ankleBind(side: Side): (point: Vec) => Bind {
  const [ankle, knee]: readonly [Bone, Bone] = side < 0 ? ["leftAnkle", "leftKnee"] : ["rightAnkle", "rightKnee"];
  return ([, height]) => [ankle, knee, smooth(0.082, 0.112, height)];
}

export const HAND_COLUMNS = 14;

export function handOf(body: Body, side: Side): Ring[] {
  const wrist = body.arm(side, WRIST_DROP, 0, 0);
  const [x, y, z] = [wrist[0], wrist[1], wrist[2] - 0.0245];
  const palm: readonly Vec[] = [
    [0.0165, 0.021, 0],
    [0.0165, 0.022, 0.018],
    [0.0175, 0.028, 0.034],
    [0.0165, 0.0305, 0.052],
    [0.0135, 0.0295, 0.068],
    [0.008, 0.026, 0.075],
  ];
  const rings = palm.map(([thick, wide, drop]): Ring =>
    turns(HAND_COLUMNS).map((turn): Vec => [x + Math.sin(turn) * thick, y - drop, z + drop * 0.05 + Math.cos(turn) * wide]),
  );
  return [...rings, collapse(rings.at(-1)!)];
}

export function fingersOf(body: Body, side: Side): { readonly path: readonly Vec[]; readonly radii: readonly number[] }[] {
  const wrist = body.arm(side, WRIST_DROP, 0, 0);
  const at = (across: number, drop: number, ahead: number): Vec => [wrist[0] - side * across, wrist[1] - drop, wrist[2] - 0.0245 + ahead];
  const reach = FINGERTIP_DROP - WRIST_DROP - KNUCKLE_DROP;
  const fingers = ([[0.92, 0.01], [1, 0.013], [0.95, 0.016], [0.78, 0.018]] as const).map(([length, curl], i) => {
    const ahead = 0.0245 - i * 0.0148;
    const spread = (1.5 - i) * 0.002;
    const l = length * reach;
    return {
      path: [at(0, KNUCKLE_DROP, ahead), at(curl * 0.15, KNUCKLE_DROP + l * 0.45, ahead + spread * 0.5), at(curl * 0.6, KNUCKLE_DROP + l * 0.8, ahead + spread), at(curl * 1.1, KNUCKLE_DROP + l, ahead + spread)],
      radii: [0.0082, 0.008, 0.0072, 0.0042],
    };
  });
  const thumb = {
    path: [at(0.002, 0.02, 0.014), at(0.008, 0.037, 0.032), at(0.013, 0.054, 0.039), at(0.014, 0.068, 0.04)],
    radii: [0.0105, 0.0098, 0.0086, 0.0045],
  };
  return [...fingers, thumb];
}
