import type * as THREE from "three";
import { TEXTURE_NAMES, type Texture } from "./patterns/sheet.ts";

interface Cut {
  readonly texture: Texture;
  readonly metres: readonly [along: number, across: number];
  readonly tones: readonly [low: number, high: number];
  readonly end?: Texture;
}

interface Answer {
  readonly roughness: number;
  readonly strength: number;
  readonly ownColour: number;
  readonly clothRim: number;
}

const cut = (texture: Texture, metres: Cut["metres"], tones: Cut["tones"], end?: Texture): Cut => ({ texture, metres, tones, end });
const answer = (roughness: number, strength: number, ownColour = 0, clothRim = 0): Answer => ({ roughness, strength, ownColour, clothRim });

export const MATERIALS = {
  oak: { ...cut("wood", [1.1, 0.3], [0.5, 1.2], "endGrain"), ...answer(0.55, 0.3, 0.2) },
  varnish: { ...cut("wood", [1.4, 0.34], [0.6, 1.15], "endGrain"), ...answer(0.15, 0.75, 0.1) },
  paintedWood: { ...cut("brushed", [0.7, 0.2], [0.9, 1.1]), ...answer(0.4, 0.45) },
  brass: { ...cut("brushed", [0.3, 0.12], [0.9, 1.1]), ...answer(0.3, 1, 1) },
  brushedSteel: { ...cut("brushed", [0.3, 0.1], [0.75, 1.25]), ...answer(0.38, 0.9, 0.6) },
  castIron: { ...cut("speck", [0.14, 0.14], [0.7, 1.3]), ...answer(0.6, 0.45, 0.2) },
  enamel: { ...cut("speck", [0.9, 0.9], [0.96, 1.04]), ...answer(0.18, 0.8) },
  ceramic: { ...cut("speck", [0.5, 0.5], [0.93, 1.07]), ...answer(0.1, 0.9) },
  plastic: { ...cut("speck", [0.08, 0.08], [0.96, 1.04]), ...answer(0.45, 0.35) },
  rubber: { ...cut("speck", [0.12, 0.12], [0.88, 1.12]), ...answer(0.7, 0.2) },
  leather: { ...cut("leather", [0.16, 0.16], [0.6, 1.35]), ...answer(0.5, 0.4, 0.1) },
  felt: { ...cut("fibre", [0.12, 0.12], [0.75, 1.25]), ...answer(1, 0, 0, 0.5) },
  velvet: { ...cut("fibre", [0.2, 0.08], [0.85, 1.15]), ...answer(1, 0, 0, 1) },
  linen: { ...cut("linen", [0.11, 0.11], [0.6, 1.25]), ...answer(0.9, 0.05, 0, 0.2) },
  wool: { ...cut("knit", [0.16, 0.2], [0.45, 1.5]), ...answer(1, 0, 0, 0.6) },
  wicker: { ...cut("wicker", [0.2, 0.2], [0.3, 1.4]), ...answer(0.7, 0.2, 0.2) },
  paper: { ...cut("fibre", [0.2, 0.2], [0.95, 1.05]), ...answer(0.95, 0.03) },
  card: { ...cut("fibre", [0.25, 0.25], [0.85, 1.15]), ...answer(0.95, 0.03) },
  stone: { ...cut("speck", [0.35, 0.35], [0.8, 1.2]), ...answer(0.8, 0.15) },
  terrazzo: { ...cut("terrazzo", [0.4, 0.4], [0.5, 1.5]), ...answer(0.22, 0.5) },
  plaster: { ...cut("speck", [0.8, 0.8], [0.93, 1.07]), ...answer(1, 0) },
} as const satisfies Record<string, Cut & Answer>;

export type Material = keyof typeof MATERIALS;

const AXES = ["x", "y", "z"] as const;
export type Axis = (typeof AXES)[number];

const PLACES = new Map(Object.keys(MATERIALS).map((name, i) => [name as Material, i]));

export function materialCode(material: Material, grain: Axis = "z"): number {
  return 1 + PLACES.get(material)! * AXES.length + AXES.indexOf(grain);
}

export function longestSide(points: ArrayLike<number>, count: number): Axis {
  const spans = AXES.map((_, axis) => {
    let [low, high] = [Infinity, -Infinity];
    for (let at = axis; at < count * 3; at += 3) {
      low = Math.min(low, points[at]!);
      high = Math.max(high, points[at]!);
    }
    return high - low;
  });
  return AXES[spans.indexOf(Math.max(...spans))]!;
}

export function turnedAxis(axis: Axis, { elements }: THREE.Matrix4): Axis {
  const from = AXES.indexOf(axis) * 4;
  const shares = AXES.map((_, i) => Math.abs(elements[from + i]!));
  return AXES[shares.indexOf(Math.max(...shares))]!;
}

const END_METRES = 0.3;
const cuts: readonly Cut[] = Object.values(MATERIALS);
const vec4 = (...numbers: readonly number[]) => `vec4(${numbers.map((number) => number.toFixed(4)).join(", ")})`;
const table = (name: string, rows: readonly string[]) => `const vec4 ${name}[${rows.length}] = vec4[${rows.length}](${rows.join(", ")});`;

export const MATERIAL_GLSL = `
uniform sampler2DArray uTextures;
${table("CUTS", cuts.map(({ texture, metres, tones }) => vec4(1 / metres[0], 1 / metres[1], TEXTURE_NAMES.indexOf(texture), tones[0])))}
${table("ENDS", cuts.map(({ texture, metres, tones, end }) => vec4(1 / (end ? END_METRES : metres[1]), 1 / (end ? END_METRES : metres[1]), TEXTURE_NAMES.indexOf(end ?? texture), tones[1])))}

vec2 materialAt(int code, vec3 at, vec3 dx, vec3 dy, float seed) {
  int material = code / ${AXES.length};
  int grain = code % ${AXES.length};
  if (grain == 1) { at = at.yzx; dx = dx.yzx; dy = dy.yzx; }
  else if (grain == 2) { at = at.zxy; dx = dx.zxy; dy = dy.zxy; }
  vec3 side = abs(cross(dx, dy));
  bool isEnd = side.x > max(side.y, side.z);
  bool isFlat = side.z > side.y;
  vec3 cut = isEnd ? ENDS[material].xyz : CUTS[material].xyz;
  vec4 slope = isEnd ? vec4(dx.yz, dy.yz) : isFlat ? vec4(dx.xy, dy.xy) : vec4(dx.xz, dy.xz);
  vec2 spot = (isEnd ? at.yz : isFlat ? at.xy : at.xz) * cut.xy + seed * vec2(7.0, 3.0);
  vec2 woven = textureGrad(uTextures, vec3(spot, cut.z), slope.xy * cut.xy, slope.zw * cut.xy).rg;
  return vec2(mix(CUTS[material].w, ENDS[material].w, woven.r), woven.g);
}
`;
