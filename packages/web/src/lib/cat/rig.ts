import * as THREE from "three";
import { mix } from "../world/sculptor.ts";
import { CAT_BONES, type CatBone, FLANKS, type Flank, JOINTS, SOLE, TAIL } from "./anatomy.ts";

export const PARTS = ["at", "pelvis", "loin", "chest", "neck", "head", "leftFore", "rightFore", "leftHind", "rightHind", ...TAIL, "leftEar", "rightEar", "face", "girth", "bun"] as const;
export type Pose = Readonly<Record<(typeof PARTS)[number], readonly number[]>>;

type Bones = Readonly<Record<CatBone, THREE.Matrix4>>;

const LONGEST_REACH = 0.998;
const LID_TRAVEL = 1.36;
const SINK = 0.0045;
const JAW = 0.62;
const BLADE_SLIDE = 0.032;

const turnOf = new THREE.Euler(0, 0, 0, "YXZ");
const spin = new THREE.Matrix4();
const [pole, place] = [new THREE.Vector3(), new THREE.Vector3()];
const [side, ahead, toward] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];

const restOf = (bone: CatBone) => new THREE.Vector3(...JOINTS[bone]);

function hang(target: THREE.Matrix4, parent: THREE.Matrix4, from: CatBone, bone: CatBone, [pitch = 0, yaw = 0, roll = 0]: readonly number[], long = 1): THREE.Matrix4 {
  const [a, b] = [JOINTS[from], JOINTS[bone]];
  spin.makeRotationFromEuler(turnOf.set(pitch, yaw, roll)).setPosition(b[0] - a[0], b[1] - a[1], (b[2] - a[2]) * long);
  return target.multiplyMatrices(parent, spin);
}

function aim(target: THREE.Matrix4, from: THREE.Vector3, to: THREE.Vector3, hinge: THREE.Vector3): THREE.Matrix4 {
  toward.subVectors(to, from).normalize();
  return target.makeBasis(hinge, toward, ahead.crossVectors(hinge, toward)).setPosition(from);
}

function hingeOf(top: THREE.Vector3, middle: THREE.Vector3, low: THREE.Vector3): THREE.Vector3 {
  return new THREE.Vector3().crossVectors(toward.subVectors(middle, top), side.subVectors(low, top)).normalize();
}

interface Limb {
  readonly flank: Flank;
  readonly isFore: boolean;
  readonly bones: readonly [CatBone, CatBone];
  readonly rests: readonly [THREE.Vector3, THREE.Vector3, THREE.Vector3];
  readonly lengths: readonly [number, number];
  readonly unaimed: readonly [THREE.Matrix4, THREE.Matrix4];
}

const LIMBS: readonly Limb[] = FLANKS.flatMap((flank) =>
  ([["Arm", "Forearm", "Paw"], ["Thigh", "Shin", "Hock"]] as const).map(([upper, lower, end], i): Limb => {
    const bones = [`${flank}${upper}`, `${flank}${lower}`] as const;
    const rests = [restOf(bones[0]), restOf(bones[1]), restOf(`${flank}${end}`)] as const;
    const hinge = hingeOf(...rests);
    const unaim = (from: THREE.Vector3, to: THREE.Vector3) => aim(new THREE.Matrix4(), from, to, hinge).setPosition(0, 0, 0).transpose();
    return { flank, isFore: i === 0, bones, rests, lengths: [rests[0].distanceTo(rests[1]), rests[1].distanceTo(rests[2])], unaimed: [unaim(rests[0], rests[1]), unaim(rests[1], rests[2])] };
  }),
);

function bend(bones: Bones, trunk: THREE.Matrix4, { bones: [upper, lower], rests, lengths: [a, b], unaimed, flank, isFore }: Limb, end: THREE.Vector3, out: number, up: number, trunkRest: THREE.Vector3, size: THREE.Vector3): void {
  const top = rests[0].clone().sub(trunkRest).multiply(size).applyMatrix4(trunk);
  if (isFore) {
    const slack = top.distanceTo(end) - (a + b) * 0.93;
    top.addScaledVector(toward.subVectors(end, top).normalize(), Math.max(-BLADE_SLIDE, Math.min(BLADE_SLIDE, slack)));
  }
  const way = end.clone().sub(top);
  const reach = Math.min(way.length(), (a + b) * LONGEST_REACH);
  way.normalize();
  end.copy(top).addScaledVector(way, reach);
  const shift = (reach * reach + a * a - b * b) / (2 * reach);
  pole.set((flank === "left" ? 1 : -1) * out, up, isFore ? -1 : 1).transformDirection(trunk);
  pole.addScaledVector(way, -pole.dot(way)).normalize();
  const middle = top.clone().addScaledVector(way, shift).addScaledVector(pole, Math.sqrt(Math.max(0, a * a - shift * shift)));
  const hinge = hingeOf(top, middle, end);
  aim(bones[upper], top, middle, hinge).multiply(unaimed[0]);
  aim(bones[lower], middle, end, hinge).multiply(unaimed[1]);
}

export function createBones(): Bones {
  return Object.fromEntries(CAT_BONES.map((bone) => [bone, new THREE.Matrix4()])) as unknown as Bones;
}

export function bendCat(bones: Bones, pose: Pose): void {
  const [x, y, z] = pose.at as [number, number, number];
  const [pitch, yaw, roll] = pose.pelvis as [number, number, number];
  bones.pelvis.makeRotationFromEuler(turnOf.set(pitch, yaw, roll)).setPosition(x, y, z);
  const size = new THREE.Vector3().fromArray(pose.girth);
  const long = size.z;
  hang(bones.loin, bones.pelvis, "pelvis", "loin", pose.loin, long);
  hang(bones.chest, bones.loin, "loin", "chest", pose.chest, long);
  hang(bones.neck, bones.chest, "chest", "neck", pose.neck, long);
  hang(bones.head, bones.neck, "neck", "head", pose.head, long);
  const [risen] = pose.bun as [number];
  place.setFromMatrixPosition(bones.loin);
  bones.bun.makeScale(risen, risen, risen).setPosition(place.x, place.y * (1 - risen), place.z);
  const [shut, yawn, wide] = pose.face as [number, number, number];
  hang(bones.jaw, bones.head, "head", "jaw", [yawn * JAW]);
  const open = wide * (1 - Math.max(0, shut));
  const sunk = Math.max(0, shut) ** 2 * SINK;
  hang(bones.eyes, bones.head, "head", "eyes", []).multiply(spin.makeTranslation(0, 0, -sunk));
  hang(bones.lids, bones.head, "head", "lids", []).multiply(spin.makeRotationX(shut * LID_TRAVEL).setPosition(0, 0, -sunk * 0.6));
  let parent: CatBone = "pelvis";
  for (const bone of TAIL) {
    const [climb, heading] = pose[bone] as [number, number];
    hang(bones[bone], bones[parent], parent, bone, []);
    place.setFromMatrixPosition(bones[bone]);
    bones[bone].makeRotationFromEuler(turnOf.set(climb, -heading, 0)).setPosition(place);
    parent = bone;
  }
  for (const flank of FLANKS) {
    hang(bones[`${flank}Ear`], bones.head, "head", `${flank}Ear`, pose[`${flank}Ear`]);
    hang(bones[`${flank}Pupil`], bones.eyes, "eyes", `${flank}Pupil`, []).scale(side.set(mix(0.2, 1.4, open), mix(1.05, 1.32, open), 1));
  }
  for (const limb of LIMBS) {
    const { flank, isFore } = limb;
    const [px, py, pz, lean, turn, out, up, tuck, droop] = pose[`${flank}${isFore ? "Fore" : "Hind"}`] as [number, number, number, number, number, number, number, number, number];
    const sole = new THREE.Vector3(...SOLE[isFore ? "fore" : "hind"]);
    if (flank === "right") sole.x *= -1;
    const [foot, heel] = isFore ? ([`${flank}Paw`, `${flank}Paw`] as const) : ([`${flank}Toes`, `${flank}Hock`] as const);
    const joint = restOf(foot).sub(sole);
    bones[foot].makeRotationFromEuler(turnOf.set(isFore ? lean : droop, turn, 0));
    joint.applyMatrix4(bones[foot]).add(side.set(px, py, pz));
    bones[foot].setPosition(joint);
    const end = joint.clone();
    if (!isFore) {
      bones[heel].makeRotationFromEuler(turnOf.set(lean, turn, 0));
      end.add(restOf(heel).sub(restOf(foot)).applyMatrix4(bones[heel]));
    }
    const wanted = end.clone();
    bend(bones, isFore ? bones.chest : bones.pelvis, limb, end, out, up, restOf(isFore ? "chest" : "pelvis"), size);
    joint.add(end).sub(wanted);
    bones[foot].setPosition(joint);
    if (!isFore) bones[heel].setPosition(end);
    if (tuck > 0) for (const bone of [...limb.bones, foot]) bones[bone].scale(side.setScalar(1 - tuck));
  }
  for (const bone of ["pelvis", "loin", "chest"] as const) bones[bone].scale(size);
}

const placed = new THREE.Matrix4();

export function writeCat(target: Float32Array, start: number, bones: Bones, root: THREE.Matrix4): void {
  CAT_BONES.forEach((bone, code) => {
    const { elements: m } = placed.multiplyMatrices(root, bones[bone]);
    const [x, y, z] = JOINTS[bone];
    for (let row = 0; row < 3; row += 1) {
      const at = start + code * 12 + row * 4;
      const [a, b, c] = [m[row]!, m[row + 4]!, m[row + 8]!];
      target[at] = a;
      target[at + 1] = b;
      target[at + 2] = c;
      target[at + 3] = m[row + 12]! - a * x - b * y - c * z;
    }
  });
}

