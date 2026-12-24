import type { Mesh } from "../people/form.ts";
import type { Vec } from "../world/sculptor.ts";
import { type CatBone, FLANKS, type Flank, JOINTS, SOLE, TAIL, onHead } from "./anatomy.ts";
import { type Lump, melt, rule } from "./melt.ts";

type Shape = readonly [from: Vec, to: Vec, radii: readonly [number, number], bones: readonly [CatBone, CatBone], merge?: number, flat?: Vec];

const ROUND: Vec = [1, 1, 1];

const lump = ([from, to, radii, bones, merge = 0.03, flat = ROUND]: Shape): Lump<CatBone> => ({ from, to, radii, bones, merge, flat });

const onSkull = ([from, to, radii, bones, merge, flat]: Shape): Shape => [onHead(from), onHead(to), [radii[0] * 1.1, radii[1] * 1.1], bones, merge, flat];

const TRUNK: readonly Shape[] = [
  [[0, 0.243, -0.155], [0, 0.243, -0.08], [0.057, 0.06], ["pelvis", "loin"], 0.05, [0.98, 1, 1]],
  [[0, 0.24, -0.08], [0, 0.237, 0.01], [0.06, 0.066], ["loin", "chest"], 0.05, [0.98, 1, 1]],
  [[0, 0.237, 0.01], [0, 0.24, 0.095], [0.066, 0.062], ["chest", "chest"], 0.05, [0.92, 1, 1]],
  [[0, 0.247, 0.1], [0, 0.288, 0.16], [0.055, 0.047], ["chest", "neck"], 0.05],
  [[0, 0.285, 0.155], [0, 0.318, 0.19], [0.047, 0.046], ["neck", "head"], 0.03],
  [[0, 0.212, 0.142], [0, 0.262, 0.172], [0.03, 0.032], ["chest", "neck"], 0.035],
  [[0, 0.198, -0.08], [0, 0.192, 0.0], [0.024, 0.024], ["loin", "chest"], 0.04],
];

const SKULL: readonly Shape[] = [
  [[0, 0.038, 0.034], [0, 0.038, 0.044], [0.05, 0.05], ["head", "head"], 0.02, [1.16, 0.93, 1]],
  [[0, 0.037, 0.074], [0, 0.021, 0.097], [0.021, 0.0125], ["head", "head"], 0.018, [1, 0.9, 1]],
  [[0, -0.005, 0.072], [0, -0.006, 0.091], [0.017, 0.012], ["jaw", "jaw"], 0.012, [1.05, 0.85, 1]],
];

const HALF_SKULL = (ear: CatBone): readonly Shape[] => [
  [[0.031, 0.016, 0.048], [0.031, 0.016, 0.048], [0.033, 0.033], ["head", "head"], 0.022, [1, 0.88, 1]],
  [[0.044, 0.013, 0.04], [0.062, 0.003, 0.02], [0.021, 0.0095], ["head", "head"], 0.03],
  [[0.036, 0.001, 0.04], [0.045, -0.012, 0.026], [0.016, 0.009], ["head", "head"], 0.028],
  [[0.0125, 0.0095, 0.097], [0.0145, 0.008, 0.094], [0.0148, 0.0155], ["head", "head"], 0.007, [1, 0.9, 1]],
  [[0.035, 0.058, 0.03], [0.041, 0.072, 0.026], [0.02, 0.012], ["head", ear], 0.02, [1, 1, 0.7]],
  [[0.017, 0.053, 0.071], [0.037, 0.053, 0.066], [0.012, 0.011], ["head", "head"], 0.018],
];

const HALF_BODY = (bone: (part: string) => CatBone): readonly Shape[] => [
  [[0.034, 0.252, 0.118], [0.045, 0.2, 0.118], [0.034, 0.031], ["chest", bone("Arm")], 0.03, [0.8, 1, 1.1]],
  [[0.045, 0.2, 0.118], JOINTS.leftForearm, [0.031, 0.0225], [bone("Arm"), bone("Arm")], 0.02, [0.8, 1, 1]],
  [JOINTS.leftForearm, JOINTS.leftPaw, [0.0235, 0.0172], [bone("Forearm"), bone("Forearm")], 0.02],
  [JOINTS.leftPaw, [0.044, 0.02, 0.112], [0.0172, 0.018], [bone("Paw"), bone("Paw")], 0.014],
  [[0.044, 0.0155, 0.112], [0.044, 0.014, 0.124], [0.017, 0.017], [bone("Paw"), bone("Paw")], 0.012, [1.15, 0.92, 1]],
  [[0.036, 0.236, -0.146], [0.048, 0.18, -0.132], [0.05, 0.047], ["pelvis", bone("Thigh")], 0.04, [0.72, 1.05, 1.12]],
  [[0.048, 0.18, -0.132], JOINTS.leftShin, [0.046, 0.032], [bone("Thigh"), bone("Thigh")], 0.03, [0.72, 1, 1.05]],
  [JOINTS.leftShin, JOINTS.leftHock, [0.03, 0.0162], [bone("Shin"), bone("Shin")], 0.02],
  [JOINTS.leftHock, JOINTS.leftToes, [0.0158, 0.015], [bone("Hock"), bone("Hock")], 0.012],
  [[0.048, 0.0148, -0.162], [0.048, 0.0138, -0.146], [0.016, 0.0163], [bone("Toes"), bone("Toes")], 0.012, [1.15, 0.92, 1]],
  ...([[SOLE.fore, "Paw"], [SOLE.hind, "Toes"]] as const).flatMap(([[x, , z], part]) =>
    ([[-0.0135, 0.011], [-0.0047, 0.0165], [0.0047, 0.0165], [0.0135, 0.011]] as const).map(
      ([aside, ahead]): Shape => [[x + aside, 0.0125, z + ahead - 0.004], [x + aside * 1.05, 0.0094, z + ahead + 0.004], [0.0084, 0.008], [bone(part), bone(part)], 0.0035],
    ),
  ),
];

const BRUSH = [0.026, 0.0235, 0.0235, 0.0235, 0.0225, 0.012];
const BRUSH_TAIL: readonly Shape[] = TAIL.map((bone, i): Shape => {
  const from = JOINTS[bone];
  const next = TAIL[i + 1];
  return [i === 0 ? [0, from[1] - 0.014, from[2] + 0.03] : from, next ? JOINTS[next] : [0, from[1], from[2] - 0.05], [BRUSH[i]!, BRUSH[i + 1]!], [i === 0 ? "pelvis" : bone, next ?? bone], i === 0 ? 0.03 : 0.004];
});

const flip = ([x, y, z]: Vec): Vec => [-x, y, z];

function halfOf(flank: Flank): Shape[] {
  const shapes = [...HALF_SKULL(`${flank}Ear`).map(onSkull), ...HALF_BODY((part) => `${flank}${part}` as CatBone)];
  return flank === "left" ? shapes : shapes.map(([from, to, ...rest]): Shape => [flip(from), flip(to), ...rest]);
}

export function meltCat(): Mesh<CatBone> {
  return melt([...TRUNK, ...SKULL.map(onSkull), ...FLANKS.flatMap(halfOf), ...BRUSH_TAIL].map(lump), [
    rule(-0.095, 0.095, () => 0.005),
    rule(-0.012, 0.44, (y) => (y < 0.034 ? 0.0036 : y < 0.285 ? 0.0095 : 0.005)),
    rule(-0.53, 0.32, (z) => (z > 0.18 ? 0.0048 : z > 0.09 && z < 0.15 ? 0.0058 : 0.0095)),
  ]);
}
