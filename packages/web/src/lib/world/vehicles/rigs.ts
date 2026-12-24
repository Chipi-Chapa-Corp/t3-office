import * as THREE from "three";
import { bicycle } from "../../things/kinds/bicycle.ts";
import { AT_REST } from "../../things/thing.ts";
import { FLEET, LEG, type Pedals, SHIN, THIGH, TRAM, TRAM_DOOR, TRAM_DOOR_LEAF, TRAM_SECTION, TRAM_TAIL, TWO_WHEELERS, type TwoWheelerName, type Undercarriage, WHEEL, WHEEL_RADIUS, WHEEL_WIDTH } from "./catalog.ts";

const SPOKE_WHEEL = { asset: "bicycle#wheel", radius: 0.34, width: 0.09 } as const;
const CRANK_LENGTH = 0.165;
const PEDAL_SPREAD = 0.125;
const DOOR_TRAVEL = 0.4;
const SIDES = [1, -1] as const;
const DOWN = new THREE.Vector3(0, -1, 0);

export interface Motion {
  readonly tint: number;
  readonly steer: number;
  readonly travelled: number;
  readonly doors: number;
}

export interface Part {
  readonly asset: string;
  readonly tint: number | null;
}

type Put = (part: number, matrix: THREE.Matrix4) => void;

export interface Rig {
  readonly parts: readonly Part[];
  readonly pose: (ground: THREE.Matrix4, body: THREE.Matrix4, motion: Motion, put: Put) => void;
}

const local = new THREE.Matrix4();
const placed = new THREE.Matrix4();
const turn = new THREE.Euler(0, 0, 0, "YXZ");
const spin = new THREE.Quaternion();
const at = new THREE.Vector3();
const size = new THREE.Vector3();
const hip = new THREE.Vector3();
const knee = new THREE.Vector3();
const ankle = new THREE.Vector3();
const bone = new THREE.Vector3();
const upright = new THREE.Vector3(1, 1, 1);

function rollWheel(base: THREE.Matrix4, { style, radius, width }: Undercarriage, side: number, up: number, ahead: number, yaw: number, travelled: number, facing: 1 | -1): THREE.Matrix4 {
  const model = style === "spoke" ? SPOKE_WHEEL : { radius: WHEEL_RADIUS, width: WHEEL_WIDTH };
  spin.setFromEuler(turn.set((travelled / radius) * facing, yaw + (facing > 0 ? 0 : Math.PI), 0));
  local.compose(at.set(side, up, ahead), spin, size.set(width / model.width, radius / model.radius, radius / model.radius));
  return placed.multiplyMatrices(base, local);
}

const wheelAsset = ({ style }: Undercarriage) => (style === "spoke" ? SPOKE_WHEEL.asset : WHEEL + style);

function fourWheels(wheels: Undercarriage): Rig {
  const { front, rear, radius } = wheels;
  return {
    parts: Array.from({ length: 4 }, () => ({ asset: wheelAsset(wheels), tint: null })),
    pose: (ground, _, { steer, travelled }, put) =>
      [front, rear].forEach(({ at: ahead, track }, k) => {
        for (const [i, side] of SIDES.entries()) put(k * 2 + i, rollWheel(ground, wheels, track * side, radius, ahead, k === 0 ? steer : 0, travelled, side));
      }),
  };
}

function twoWheels(wheels: Undercarriage): Rig {
  const { front, rear, radius } = wheels;
  return {
    parts: [front, rear].map(() => ({ asset: wheelAsset(wheels), tint: null })),
    pose: (_, body, { steer, travelled }, put) => [front, rear].forEach(({ at: ahead }, k) => put(k, rollWheel(body, wheels, 0, radius, ahead, k === 0 ? steer : 0, travelled, 1))),
  };
}

function lay(body: THREE.Matrix4, from: THREE.Vector3, to: THREE.Vector3): THREE.Matrix4 {
  spin.setFromUnitVectors(DOWN, bone.subVectors(to, from).normalize());
  return placed.multiplyMatrices(body, local.compose(from, spin, upright));
}

function pedalling({ hip: [hipAhead, hipUp], crank: [crankAhead, crankUp], metresPerTurn, trousers }: Pedals): Rig {
  const pants = { asset: THIGH, tint: trousers };
  const shin = { asset: SHIN, tint: trousers };
  return {
    parts: [{ asset: "bicycle#crank", tint: null }, { asset: "bicycle#pedal", tint: null }, { asset: "bicycle#pedal", tint: null }, pants, shin, pants, shin],
    pose: (_, body, { travelled }, put) => {
      const angle = (travelled / metresPerTurn) * Math.PI * 2;
      spin.setFromEuler(turn.set(angle, 0, 0));
      put(0, placed.multiplyMatrices(body, local.compose(at.set(0, crankUp, crankAhead), spin, upright)));
      SIDES.forEach((side, i) => {
        const [ahead, up] = [crankAhead + side * Math.sin(angle) * CRANK_LENGTH, crankUp + side * Math.cos(angle) * CRANK_LENGTH];
        put(1 + i, placed.multiplyMatrices(body, local.makeTranslation(side * PEDAL_SPREAD, up, ahead)));
        hip.set(side * LEG.hipSide, hipUp, hipAhead);
        ankle.set(side * PEDAL_SPREAD, up + LEG.ankleUp, ahead - 0.05);
        const reach = hip.distanceTo(ankle);
        const along = (reach * reach + LEG.thigh ** 2 - LEG.shin ** 2) / (2 * reach);
        const bow = Math.sqrt(Math.max(0, LEG.thigh ** 2 - along ** 2));
        bone.subVectors(ankle, hip).divideScalar(reach);
        knee.copy(hip).addScaledVector(bone, along);
        knee.y += bow * bone.z;
        knee.z -= bow * bone.y;
        put(3 + i * 2, lay(body, hip, knee));
        put(4 + i * 2, lay(body, knee, ankle));
      });
    },
  };
}

const BICYCLE_PARTS = ["bicycle#frame", "bicycle#fork"] as const;
const bicycleFrame: Rig = {
  parts: BICYCLE_PARTS.map((asset) => ({ asset, tint: null })),
  pose: (_, body, { steer }, put) => {
    const pieces = bicycle.pieces({ ...AT_REST, steer });
    BICYCLE_PARTS.forEach((asset, i) => put(i, placed.multiplyMatrices(body, pieces.find((piece) => piece.asset === asset)!.matrix!)));
  },
};

const tramDoors = (facing: 1 | -1): Rig => ({
  parts: TRAM_SECTION.doors.flatMap(() => SIDES.map(() => ({ asset: TRAM_DOOR, tint: null }))),
  pose: (_, body, { doors }, put) =>
    TRAM_SECTION.doors.forEach((middle, door) => {
      SIDES.forEach((side, leaf) => {
        spin.setFromEuler(turn.set(0, facing > 0 ? 0 : Math.PI, 0));
        local.compose(at.set(0, 0, middle + side * (TRAM_DOOR_LEAF + doors * DOOR_TRAVEL)), spin, upright);
        put(door * 2 + leaf, placed.multiplyMatrices(body, local));
      });
    }),
});

function join(...rigs: readonly Rig[]): Rig {
  return {
    parts: rigs.flatMap(({ parts }) => parts),
    pose: (ground, body, motion, put) => {
      let first = 0;
      for (const rig of rigs) {
        const start = first;
        rig.pose(ground, body, motion, (part, matrix) => put(start + part, matrix));
        first += rig.parts.length;
      }
    },
  };
}

function rigTwoWheeler(name: TwoWheelerName): Rig {
  const { wheels, pedals } = TWO_WHEELERS[name];
  const rolling = twoWheels(wheels);
  if (!pedals) return rolling;
  return name.startsWith("cyclist") ? join(rolling, pedalling(pedals), bicycleFrame) : join(rolling, pedalling(pedals));
}

export const RIGS: ReadonlyMap<string, Rig> = new Map([
  ...Object.entries(FLEET).map(([name, { wheels }]): [string, Rig] => [name, fourWheels(wheels)]),
  ...(Object.keys(TWO_WHEELERS) as TwoWheelerName[]).map((name): [string, Rig] => [name, rigTwoWheeler(name)]),
  [TRAM, join(fourWheels(TRAM_SECTION.wheels), tramDoors(1))],
  [TRAM_TAIL, join(fourWheels(TRAM_SECTION.wheels), tramDoors(-1))],
]);
