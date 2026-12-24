import { smooth } from "../people/form.ts";
import type { Vec } from "../world/sculptor.ts";
import { type CatBone, FLANKS, type Flank, JOINTS, HEAD_SIZE, SOLE, TAIL, onHead } from "./anatomy.ts";
import { noise } from "./coat.ts";
import { type Lump, melt, rule, surfaceOf } from "./melt.ts";

type Grain = Lump<CatBone>["grain"];
type Shape = readonly [from: Vec, to: Vec, radii: readonly [number, number], bones: readonly [CatBone, CatBone], merge?: number, flat?: Vec, grain?: Grain];

const ROUND: Vec = [1, 1, 1];

const STRANDS = 0.21;
const LIMB_STRANDS = 0.07;
const STRAY = 0.003;
const SOFTNESS = 5;
const NOSE = onHead([0, 0.02, 0.1]);
const strands = (across: number, [x, y, z]: Vec, along: number) => [across + STRAY * noise(x * 60, y * 60, z * 60), along * SOFTNESS] as const;
const alongTrunk: Grain = ([x, y, z]) => {
  const spine = z < -0.19 ? JOINTS.tail1[1] : 0.24 + 0.075 * smooth(0.08, 0.18, z);
  return strands(Math.atan2(x, y - spine) * STRANDS, [x, y, z], -z);
};
const fromNose: Grain = ([x, y, z]) => strands(Math.atan2(x, y - NOSE[1]) * STRANDS, [x, y, z], NOSE[2] - z);
const downLimb: Grain = ([x, y, z], axis) => strands(Math.atan2(x - axis[0], z - axis[2]) * LIMB_STRANDS, [x, y, z], -y);

const lump = ([from, to, radii, bones, merge = 0.03, flat = ROUND, grain]: Shape): Lump<CatBone> => ({ from, to, radii, bones, merge, flat, grain: grain ?? alongTrunk });

const onSkull = ([from, to, radii, bones, merge = 0.02, flat = ROUND]: Shape): Shape => [onHead(from), onHead(to), [radii[0] * HEAD_SIZE, radii[1] * HEAD_SIZE], bones, merge, flat, fromNose];

const TRUNK: readonly Shape[] = [
  [[0, 0.243, -0.155], [0, 0.243, -0.08], [0.057, 0.06], ["pelvis", "loin"], 0.05, [0.98, 1, 1]],
  [[0, 0.24, -0.08], [0, 0.237, 0.01], [0.06, 0.066], ["loin", "chest"], 0.05, [0.98, 1, 1]],
  [[0, 0.237, 0.01], [0, 0.24, 0.095], [0.066, 0.062], ["chest", "chest"], 0.05, [0.92, 1, 1]],
  [[0, 0.246, 0.092], [0, 0.284, 0.156], [0.057, 0.037], ["chest", "neck"], 0.035],
  [[0, 0.281, 0.154], [0, 0.31, 0.184], [0.036, 0.036], ["neck", "head"], 0.012],
  [[0, 0.206, 0.142], [0, 0.246, 0.16], [0.037, 0.035], ["chest", "neck"], 0.035],
  [[0, 0.236, 0.178], [0, 0.188, 0.177], [0.021, 0.004], ["chest", "chest"], 0.012, [1.1, 1, 0.8]],
  [[0.024, 0.236, 0.166], [0.026, 0.194, 0.162], [0.018, 0.003], ["chest", "chest"], 0.012, [1, 1, 0.8]],
  [[-0.024, 0.236, 0.166], [-0.025, 0.198, 0.163], [0.018, 0.003], ["chest", "chest"], 0.012, [1, 1, 0.8]],
  [[0, 0.212, -0.1], [0, 0.206, 0.0], [0.042, 0.042], ["loin", "loin"], 0.04, [1.1, 1, 1]],
  [[0, 0.206, 0.03], [0, 0.212, 0.115], [0.041, 0.04], ["chest", "chest"], 0.04, [1.05, 1, 1]],
];

const SKULL: readonly Shape[] = [
  [[0, 0.049, 0.02], [0, 0.051, 0.038], [0.043, 0.042], ["head", "head"], 0.024, [1.1, 1, 1]],
  [[0, 0.04, 0.03], [0, 0.038, 0.042], [0.05, 0.05], ["head", "head"], 0.02, [1.17, 0.95, 1]],
  [[0, 0.056, 0.064], [0, 0.034, 0.086], [0.019, 0.0115], ["head", "head"], 0.02, [1.1, 0.9, 1]],
  [[0, 0.034, 0.086], [0, 0.0235, 0.1015], [0.0115, 0.0088], ["head", "head"], 0.01, [1, 0.9, 1]],
  [[0, -0.006, 0.076], [0, -0.0068, 0.0915], [0.0155, 0.0108], ["jaw", "jaw"], 0.009, [1.1, 0.85, 1]],
];

const HALF_SKULL = (ear: CatBone): readonly Shape[] => [
  [[0.032, 0.014, 0.046], [0.034, 0.015, 0.04], [0.0325, 0.032], ["head", "head"], 0.024, [1, 0.86, 1]],
  [[0.044, 0.012, 0.038], [0.048, 0.006, 0.022], [0.022, 0.018], ["head", "head"], 0.03],
  [[0.05, 0.016, 0.03], [0.057, 0.006, 0.012], [0.013, 0.007], ["head", "head"], 0.02],
  [[0.046, 0.004, 0.034], [0.05, -0.012, 0.018], [0.014, 0.007], ["head", "head"], 0.02],
  [[0.036, -0.005, 0.036], [0.039, -0.022, 0.024], [0.012, 0.004], ["head", "head"], 0.02],
  [[0.0118, 0.0088, 0.099], [0.0165, 0.0075, 0.092], [0.0136, 0.0152], ["head", "head"], 0.0065, [1, 0.92, 1]],
  [[0.04, 0.054, 0.027], [0.047, 0.068, 0.023], [0.018, 0.01], ["head", ear], 0.02, [1, 1, 0.7]],
  [[0.013, 0.053, 0.0715], [0.042, 0.052, 0.061], [0.0145, 0.013], ["head", "head"], 0.014],
  [[0.0465, 0.044, 0.052], [0.047, 0.024, 0.052], [0.013, 0.013], ["head", "head"], 0.014],
  [[0.017, 0.0132, 0.081], [0.04, 0.015, 0.069], [0.0085, 0.009], ["head", "head"], 0.012],
];

const HALF_BODY = (bone: (part: string) => CatBone): readonly Shape[] => [
  [[0.03, 0.29, 0.082], [0.046, 0.222, 0.122], [0.022, 0.032], ["chest", bone("Arm")], 0.018, [0.75, 1, 1.15]],
  [[0.046, 0.216, 0.122], JOINTS.leftForearm, [0.033, 0.0215], [bone("Arm"), bone("Arm")], 0.02, [0.78, 1, 1.05]],
  [[0.047, 0.14, 0.078], [0.047, 0.134, 0.074], [0.0135, 0.011], [bone("Forearm"), bone("Forearm")], 0.012],
  [JOINTS.leftForearm, [0.0455, 0.1, 0.093], [0.0215, 0.0205], [bone("Forearm"), bone("Forearm")], 0.016, [0.92, 1, 1.05]],
  [[0.0455, 0.1, 0.093], JOINTS.leftPaw, [0.0205, 0.0148], [bone("Forearm"), bone("Forearm")], 0.016],
  [JOINTS.leftPaw, [0.044, 0.02, 0.112], [0.0152, 0.0175], [bone("Paw"), bone("Paw")], 0.014],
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

const BRUSH = [0.0255, 0.023, 0.0225, 0.0215, 0.018, 0.0055];
const BRUSH_TAIL: readonly Shape[] = TAIL.map((bone, i): Shape => {
  const from = JOINTS[bone];
  const next = TAIL[i + 1];
  return [i === 0 ? [0, from[1] - 0.014, from[2] + 0.03] : from, next ? JOINTS[next] : [0, from[1], from[2] - 0.062], [BRUSH[i]!, BRUSH[i + 1]!], [i === 0 ? "pelvis" : bone, next ?? bone], i === 0 ? 0.03 : 0.004];
});

const flip = ([x, y, z]: Vec): Vec => [-x, y, z];

function halfOf(flank: Flank): Shape[] {
  const shapes = [...HALF_SKULL(`${flank}Ear`).map(onSkull), ...HALF_BODY((part) => `${flank}${part}` as CatBone).map(([from, to, radii, bones, merge, flat]): Shape => [from, to, radii, bones, merge, flat, downLimb])];
  return flank === "left" ? shapes : shapes.map(([from, to, ...rest]): Shape => [flip(from), flip(to), ...rest]);
}

const BUN_FLOOR = 0.002;
const inBun: Grain = ([x, y, z]) => strands(Math.atan2(x, y - 0.08) * STRANDS, [x, y, z], -z);
const HALF_BUN = (side: number): readonly Shape[] => [
  [[side * 0.042, 0.05, -0.078], [side * 0.05, 0.042, -0.02], [0.056, 0.052], ["bun", "bun"], 0.07],
  [[side * 0.04, 0.06, 0.03], [side * 0.036, 0.034, 0.066], [0.052, 0.05], ["bun", "bun"], 0.07],
];
const BUN = ([
  [[0, 0.083, -0.062], [0, 0.088, 0.03], [0.083, 0.078], ["bun", "bun"], 0.07, [1.06, 1, 1]],
  [[0, 0.104, -0.04], [0, 0.104, -0.01], [0.074, 0.074], ["bun", "bun"], 0.07],
  [[0, 0.064, 0.064], [0, 0.108, 0.088], [0.066, 0.056], ["bun", "bun"], 0.07],
  [[0, 0.12, 0.05], [0, 0.165, 0.09], [0.06, 0.047], ["bun", "bun"], 0.07],
  ...[1, -1].flatMap(HALF_BUN),
] as const satisfies readonly Shape[]).map(([from, to, radii, bones, merge, flat]) => lump([from, to, radii, bones, merge, flat, inBun]));

const LUMPS = [...TRUNK, ...SKULL.map(onSkull), ...FLANKS.flatMap(halfOf), ...BRUSH_TAIL].map(lump);

export const settle = surfaceOf(LUMPS);

export function meltCat(): ReturnType<typeof melt<CatBone>> {
  return melt(LUMPS, [
    rule(-0.095, 0.095, () => 0.004),
    rule(-0.012, 0.44, (y) => (y < 0.034 ? 0.003 : y < 0.28 ? 0.006 : 0.004)),
    rule(-0.53, 0.32, (z) => (z > 0.16 ? 0.004 : z > 0.09 ? 0.0045 : 0.006)),
  ]);
}

export function meltBun(): ReturnType<typeof melt<CatBone>> {
  const marks = [rule(-0.12, 0.12, () => 0.0125), rule(-0.03, 0.23, () => 0.0125), rule(-0.17, 0.16, () => 0.0125)] as const;
  const { points, normals, ...bun } = melt(BUN, marks);
  return {
    ...bun,
    points: points.map(([x, y, z]): Vec => [x, Math.max(BUN_FLOOR, y), z]),
    normals: normals.map((normal, v): Vec => (points[v]![1] < BUN_FLOOR ? [0, -1, 0] : normal)),
    binds: points.map(() => ["bun", "bun", 0]),
  };
}
