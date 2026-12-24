import { WEAVES } from "./sheet.ts";
import { EDGE_RAMP, NOISE_CELLS, spanOf, TONE_RANGE, WEFTS, type Weave } from "./weaves.ts";

export interface Fabric {
  readonly weave: Weave | "noise";
  readonly scale?: number;
  readonly tones?: readonly [low: number, high: number];
  readonly seam?: { readonly share: number; readonly keeps: number; readonly adds?: readonly [red: number, green: number, blue: number]; readonly isMortar?: true };
}

const BARE: Fabric = { weave: "noise", tones: [1, 1] };
const SOFT = 1000;

const vec4 = (...numbers: readonly number[]) => `vec4(${numbers.map((number) => number.toFixed(6)).join(", ")})`;

function rowsOf({ weave, scale = 1, tones = [0, TONE_RANGE], seam = { share: 0, keeps: 1 } }: Fabric): readonly [thread: string, tones: string, seam: string] {
  const [width, height] = weave === "noise" ? [NOISE_CELLS, NOISE_CELLS] : spanOf(WEFTS[weave]);
  const crispness = weave === "noise" ? SOFT : ((2 / EDGE_RAMP) * WEAVES.size) / (width * scale);
  return [
    vec4(1 / (width * scale), 1 / (height * scale), WEAVES[weave], crispness),
    vec4(...tones, seam.share, seam.isMortar ? crispness / 4 : 0),
    vec4(...(seam.adds ?? [0, 0, 0]), seam.keeps),
  ];
}

export function fabricsGlsl(fabrics: ReadonlyMap<number, Fabric>): string {
  const rows = Array.from({ length: Math.max(...fabrics.keys()) + 1 }, (_, kind) => rowsOf(fabrics.get(kind) ?? BARE));
  const table = (name: string, column: 0 | 1 | 2) => `const vec4 ${name}[${rows.length}] = vec4[${rows.length}](${rows.map((row) => row[column]).join(", ")});`;
  return `
uniform sampler2DArray uWeaves;
${table("THREADS", 0)}
${table("TONES", 1)}
${table("SEAMS", 2)}

vec2 weaveAt(int fabric, vec2 at) { return texture(uWeaves, vec3(at * THREADS[fabric].xy, THREADS[fabric].z), -1.0).rg; }
vec2 cloudsAt(vec2 p) { return texture(uWeaves, vec3(p / ${NOISE_CELLS}.0, ${WEAVES.noise}.0)).rg; }
float cloudAt(vec2 p, float lod) { return textureLod(uWeaves, vec3(p / ${NOISE_CELLS}.0, ${WEAVES.noise}.0), lod).r; }

vec3 wovenTone(vec3 base, int fabric, float edge, float shade, float px) {
  vec4 seam = SEAMS[fabric];
  float widened = edge + px * TONES[fabric].w * (1.0 - smoothstep(0.02, 0.07, px));
  float share = TONES[fabric].z * clamp((widened - 0.5) * max(1.0, 1.0 / (px * THREADS[fabric].w)) + 0.5, 0.0, 1.0);
  vec3 piece = base * shade * mix(vec3(1.0), vec3(0.9, 0.96, 1.06), smoothstep(1.06, 1.08, shade));
  return mix(piece, base * seam.w + seam.rgb, share);
}
`;
}
