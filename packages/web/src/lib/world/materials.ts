import type * as THREE from "three";
import { TEXTURE_NAMES, type Texture } from "./patterns/sheet.ts";

interface Cut {
  readonly texture: Texture;
  readonly metres: readonly [along: number, across: number];
  readonly tones: readonly [low: number, high: number];
  readonly end?: Texture;
}

const cut = (texture: Texture, metres: Cut["metres"], tones: Cut["tones"], end?: Texture): Cut => ({ texture, metres, tones, end });

export const MATERIALS = {
  oak: cut("wood", [1.1, 0.3], [0.5, 1.2], "endGrain"),
  leather: cut("leather", [0.22, 0.22], [0.5, 1.4]),
  felt: cut("felt", [0.3, 0.3], [0.5, 1.5]),
  linen: cut("linen", [0.2, 0.2], [0.4, 1.3]),
  wool: cut("knit", [0.24, 0.3], [0.4, 1.45]),
  wicker: cut("wicker", [0.2, 0.2], [0.3, 1.4]),
  stone: cut("stone", [0.4, 0.4], [0.5, 1.5]),
  terrazzo: cut("terrazzo", [0.4, 0.4], [0.5, 1.5]),
} as const satisfies Record<string, Cut>;

export type Material = keyof typeof MATERIALS;

const AXES = ["x", "y", "z"] as const;
export type Axis = (typeof AXES)[number];
const AS_PACKED: Readonly<Record<Axis, Axis>> = { x: "x", y: "z", z: "y" };

const PLACES = new Map(Object.keys(MATERIALS).map((name, i) => [name as Material, i]));

export function materialCode(material: Material, grain: Axis = "z"): number {
  return 1 + PLACES.get(material)! * AXES.length + AXES.indexOf(AS_PACKED[grain]);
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

float materialAt(int code, vec3 at, vec3 dx, vec3 dy, float seed) {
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
  float tone = textureGrad(uTextures, vec3(spot, cut.z), slope.xy * cut.xy, slope.zw * cut.xy).r;
  return mix(CUTS[material].w, ENDS[material].w, tone);
}
`;
