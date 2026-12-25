import * as THREE from "three";
import { CUTAWAY_GLSL } from "./cutaway.ts";
import { HOUSE_LIGHTS_GLSL } from "./houseLights.ts";
import { BUILDING_LIFT, GROUND_Y } from "./levels.ts";
import { SOFT_NOISE_GLSL } from "./noiseShader.ts";
import { type Fabric, fabricsGlsl } from "./patterns/fabrics.ts";
import { WEFTS } from "./patterns/weaves.ts";
import { THEME } from "./theme.ts";
import { WETNESS_GLSL } from "./wetness.ts";
import { WAVE_GLSL } from "./wind.ts";
import { WINDOW_GLSL } from "./windows.ts";

export const FACADE = {
  plain: 0,
  brick: 1,
  stucco: 2,
  stone: 3,
  digit: 4,
  slate: 5,
  gravel: 6,
  sign: 7,
  lamp: 8,
  awning: 9,
  rail: 10,
  clock: 11,
  mural: 13,
  pane: 14,
  clapboard: 15,
  inside: 16,
  planks: 17,
  tiles: 18,
  ivy: 19,
  cloth: 20,
  smoke: 21,
} as const;

export type FacadeKind = keyof typeof FACADE;

const LAMPLIGHT = new THREE.Color(THEME.lamplight).toArray().map((share) => share.toFixed(3)).join(", ");

const METRO = 22;
const FABRICS: ReadonlyMap<number, Fabric> = new Map<number, Fabric>([
  [FACADE.brick, { weave: "brick", seam: { share: 0.7, keeps: 1.18, adds: [0.05, 0.05, 0.05], isMortar: true } }],
  [FACADE.stucco, { weave: "noise", scale: 0.77, tones: [0.95, 1.03], seam: { share: 0.5, keeps: 1.06 } }],
  [FACADE.stone, { weave: "stone", seam: { share: 1, keeps: 0.69, isMortar: true } }],
  [FACADE.slate, { weave: "slate" }],
  [FACADE.gravel, { weave: "noise", scale: 0.071, tones: [0.92, 1.06] }],
  [FACADE.clapboard, { weave: "clapboard", seam: { share: 1, keeps: 0.62, isMortar: true } }],
  [FACADE.planks, { weave: "planks", seam: { share: 1, keeps: 0.62, isMortar: true } }],
  [FACADE.tiles, { weave: "tiles", seam: { share: 1, keeps: 0, adds: [0.8, 0.76, 0.68] } }],
  [FACADE.ivy, { weave: "ivy", tones: [0, 2] }],
  [METRO, { weave: "brick", scale: 0.7, tones: [0.72, 1.18], seam: { share: 1, keeps: 0.92 } }],
]);

export const UPLIGHT_GAP = 2.4;
export const NIGHT = { homely: 0, drowsy: 32, floodlit: 64 } as const;

export const FACADE_HEAD = `
varying vec4 vWall;
flat varying vec4 vStyle;
flat varying vec4 vPlan;
varying vec3 vSpot;
flat varying vec3 vFace;
uniform float uNight;
uniform float uClock;
uniform float uSkyHour;
uniform float uWindTime;
uniform vec3 uSkyTone;
${CUTAWAY_GLSL}
${HOUSE_LIGHTS_GLSL}
uniform sampler2D uSigns;
${SOFT_NOISE_GLSL}
${WETNESS_GLSL}
float boxEdge(vec2 p, vec2 h) { vec2 q = abs(p) - h; return max(q.x, q.y); }
float archEdge(vec2 p, vec2 h, float arch) {
  float spring = h.y - h.x;
  float crown = length(vec2(p.x, p.y - spring)) - h.x;
  return mix(boxEdge(p, h), p.y > spring ? crown : boxEdge(p, h), arch);
}
float fill(float d, float px) { return 1.0 - smoothstep(-px, px, d); }

${WAVE_GLSL}
float during(float from, float to, float change) {
  return smoothstep(from, from + change, uSkyHour) * (1.0 - smoothstep(to, to + change, uSkyHour));
}
${fabricsGlsl(FABRICS)}
${WINDOW_GLSL}
`;

export const FACADE_COLOR = `
int style = int(vStyle.w + 0.5);
int kind = style % ${NIGHT.drowsy};
if (isCutAway(vSpot, -100.0, WALL_STOP, isWallBetween(vSpot, vFace)) || (kind == ${FACADE.pane} && dot(vFace, cameraPosition - vSpot) < 0.0)) discard;
int night = style - kind;
vec3 base = vStyle.rgb;
vec3 tone = base;
vec3 glow = vec3(0.0);
vec3 beam = vec3(0.0);
float warmth = 0.0;
vec2 uv = vWall.xy;
vec2 size = vWall.zw;
float px = max(length(fwidth(uv)) * 0.7, 0.0008);
vec3 across = normalize(cross(vec3(0.0, 1.0, 0.0), vFace + vec3(0.0, 0.0, 1e-5)));
vec3 sightline = normalize(vSpot - cameraPosition);
vec3 ray = vec3(dot(sightline, across), sightline.y, min(dot(sightline, vFace), -0.08));
float seed = vPlan.w;
bool isWall = (kind >= ${FACADE.brick} && kind <= ${FACADE.stone}) || kind == ${FACADE.clapboard};
bool isBricked = kind == ${FACADE.brick} || (kind == ${FACADE.sign} && vPlan.z > 0.5) || (kind == ${FACADE.mural} && seed != 0.0);

int fabric = isBricked ? ${FACADE.brick} : kind == ${FACADE.inside} && vPlan.x > 2.5 ? ${METRO} : kind;
float shift = seed * 31.0 + vPlan.x * 0.54;
vec2 woven = weaveAt(fabric, uv + vec2(shift, 0.0));
float shade = mix(TONES[fabric].x, TONES[fabric].y, woven.r);
vec2 drift = vec2(dot(vSpot, across) * 2.1, vSpot.y * 0.24);
if (kind == ${FACADE.gravel}) drift = uv * 1.1 + seed;
else if (kind == ${FACADE.sign}) drift = uv * 1.7 + seed * 20.0;
else if (kind == ${FACADE.ivy}) drift = uv * 1.9 + seed * 40.0 + vPlan.x;
else if (kind == ${FACADE.smoke}) drift = uv * mix(3.0, 6.5, vWall.z) + vWall.w * 40.0;
vec2 cloud = cloudsAt(drift);

float opening = 0.0;
float stripe = step(0.5, fract(uv.x * (kind == ${FACADE.awning} ? 1.6129 : 3.2) + 0.25));

if (kind == ${FACADE.inside}) {
  float pattern = vPlan.x;
  float wainscot = step(uv.y, 0.95) * step(0.5, pattern) * step(pattern, 2.5);
  tone = base * (pattern == 2.0 ? 0.93 + 0.1 * stripe : 1.0);
  tone = mix(tone, vec3(0.42, 0.29, 0.19) * (1.0 - 0.3 * step(abs(fract(uv.x / 0.42) - 0.5), 0.04)), wainscot);
  tone = mix(tone, vec3(0.7, 0.6, 0.46), step(abs(uv.y - 0.97), 0.03) * step(0.5, pattern));
} else if (kind == ${FACADE.gravel}) {
  tone = base * (0.93 + 0.14 * cloud.r);
  float rim = min(min(uv.x, uv.y), min(size.x - uv.x, size.y - uv.y));
  tone *= 0.72 + 0.28 * smoothstep(0.0, 0.7, rim);
} else if (kind == ${FACADE.sign}) {
  vec2 letter = vec2((uv.x - size.x * 0.5) / (size.y * 8.0) + 0.5, vPlan.x + uv.y / size.y * vPlan.y);
  float ink = textureLod(uSigns, letter, 0.0).r * step(abs(letter.x - 0.5), 0.5);
  vec3 letters = vec3(0.93, 0.87, 0.74);
  if (vPlan.z > 0.5) {
    tone = mix(base, letters * 0.86, ink * smoothstep(0.22, 0.46, 0.6 * cloud.r + 0.4 * cloud.g));
  } else {
  float rim = min(min(uv.x, uv.y), min(size.x - uv.x, size.y - uv.y));
  tone = mix(base, letters * 0.9, fill(abs(rim - 0.05) - 0.012, px));
  tone = mix(tone, letters, ink);
  glow = letters * vec3(1.0, 0.82, 0.55) * ink * uNight * 0.9;
  }
} else if (kind == ${FACADE.digit}) {
  tone = mix(base, vec3(0.9, 0.87, 0.78), textureLod(uSigns, vec2((vPlan.x + uv.x / size.x) * 0.1, uv.y / size.y * vPlan.y), 0.0).r);
} else if (kind == ${FACADE.smoke}) {
  float age = vWall.z;
  if (length(uv - 0.5) + (0.2 + 0.7 * age) * (cloud.r - 0.62) > 0.42 - 0.24 * age) discard;
  tone = mix(base * (0.86 + 0.2 * uv.y) * mix(vec3(1.0), vec3(0.26, 0.29, 0.36), uNight * vPlan.y), uSkyTone * (1.0 - 0.45 * uNight), (0.15 + 0.75 * age) * mix(0.3, 1.0, vPlan.y));
} else if (kind == ${FACADE.cloth}) {
  tone = base * (0.94 + 0.13 * sin(waveOf(vSpot.xz, uWindTime) - 3.0 * vWall.z));
} else if (kind == ${FACADE.lamp}) {
  glow = base * (0.25 + uNight * 1.6);
} else if (kind == ${FACADE.awning}) {
  float scallop = uv.y - 0.12 + 0.12 * abs(cos(uv.x / 0.31 * 1.5708));
  if (vPlan.x > 0.5 && scallop < 0.0) discard;
  tone = mix(base, vec3(0.86, 0.82, 0.74), stripe);
  glow = tone * vec3(1.0, 0.7, 0.4) * uNight * 0.22;
} else if (kind == ${FACADE.rail}) {
  float bars = min(abs(fract(uv.x / 0.13) - 0.5) * 0.13 - 0.013, min(abs(uv.y - size.y + 0.03) - 0.03, abs(uv.y - 0.05) - 0.018));
  if (bars > px * 0.5) discard;
} else if (kind == ${FACADE.clock}) {
  vec2 p = uv - size * 0.5; float r = length(p) / (size.x * 0.5);
  if (r > 1.0) discard;
  float a = atan(p.x, p.y);
  float tick = step(abs(fract(a / 6.2832 * 12.0 + 0.5) - 0.5), 0.07) * step(0.74, r) * step(r, 0.88);
  vec2 turn = uClock * vec2(6.28319 / 60.0, 6.28319 / 720.0);
  vec2 minuteHand = vec2(sin(turn.x), cos(turn.x)); vec2 hourHand = vec2(sin(turn.y), cos(turn.y));
  vec2 n = p / (size.x * 0.5);
  float hands = min(max(abs(n.x * minuteHand.y - n.y * minuteHand.x) - 0.03, max(-dot(n, minuteHand), dot(n, minuteHand) - 0.7)), max(abs(n.x * hourHand.y - n.y * hourHand.x) - 0.045, max(-dot(n, hourHand), dot(n, hourHand) - 0.48)));
  tone = mix(vec3(0.92, 0.88, 0.78), vec3(0.08, 0.1, 0.15), max(max(tick, step(0.92, r)), step(hands, 0.0)));
  glow = tone * vec3(1.0, 0.85, 0.6) * uNight * 0.8;
} else if (kind == ${FACADE.ivy}) {
  vec2 unit = vec2(${WEFTS.ivy.unit.map((side) => side.toFixed(3)).join(", ")});
  vec2 aside = vec2(shift / unit.x + 0.5 * floor(uv.y / unit.y), 0.0);
  vec2 leaf = (floor(uv / unit + aside) + 0.5 - aside) * unit;
  float ground = vSpot.y - uv.y < ${(GROUND_Y + BUILDING_LIFT + 0.5).toFixed(3)} ? 1.0 : leaf.y - 0.08;
  float inset = min(min(min(leaf.x, size.x - leaf.x) - 0.08, (size.y - leaf.y - 0.08) * 0.3), ground * 0.6);
  float edge = inset - 0.2 * smoothstep(0.35, 0.8, cloud.r) * smoothstep(0.7, 1.6, size.x);
  float density = 0.35 + 0.96 * smoothstep(0.0, min(0.2, size.x * 0.25), edge) + 0.6 * (cloud.g - 0.62) - 0.1 * vPlan.x;
  if (inset < 0.0 || woven.g - 0.4 * smoothstep(0.01, 0.05, px) > 0.7 * min(density, 1.3) || shade < 0.4 * min(vPlan.x, 1.0)) discard;
  tone = mix(base * (0.5 + 0.25 * vPlan.x), vec3(0.098, 0.04, 0.013), smoothstep(1.7, 1.85, shade));
  tone = mix(tone, vec3(0.28, 0.17, 0.11), smoothstep(0.45, 0.35, shade));
} else if (kind == ${FACADE.mural}) {
  tone = muralAt(uv, size, seed, px);
}
tone = wovenTone(tone, fabric, woven.g, shade, px);
if (kind >= ${FACADE.inside} && kind <= ${FACADE.tiles}) {
  float corner = min(uv.x, size.x - uv.x);
  float lamplight = 0.62;
  if (kind == ${FACADE.inside} && vPlan.y > 0.0) {
    float bulb = (fract(uv.x / vPlan.y) - 0.5) * vPlan.y;
    float scallop = exp(-bulb * bulb * 1.1 - (uv.y - 1.75) * (uv.y - 1.75) * 0.75);
    lamplight = (0.52 + 0.62 * scallop) * (0.6 + 0.4 * smoothstep(0.0, 0.7, corner));
  } else if (kind != ${FACADE.inside}) {
    vec2 bulb = (fract(uv / vPlan.xy) - 0.5) * vPlan.xy;
    lamplight = (0.5 + 0.7 * exp(-dot(bulb, bulb) * 0.95)) * (0.62 + 0.38 * smoothstep(0.0, 0.8, min(corner, size.y - uv.y)));
  }
  float houseLight = houseLightAt(vSpot.xz);
  glow = tone * vec3(1.0, 0.8, 0.56) * lamplight * 0.5 * houseLight * beyondLamps(vSpot);
  tone *= mix(uUnlitTone, 1.0, houseLight);
  warmth = 0.9 * beyondLamps(vSpot);
}
if (isWall) {
  vec3 trim = kind == ${FACADE.stucco} || kind == ${FACADE.clapboard} ? base * 1.12 + 0.05 : vec3(0.80, 0.74, 0.64);
  float columns = floor(size.x / vPlan.x);
  float bay = size.x / columns;
  float storey = vPlan.y;
  vec2 lot = vec2(uv.x / bay, uv.y / storey);
  vec2 door = floor(lot);
  vec2 p = (fract(lot) - 0.5) * vec2(bay, storey);
  float quoin = min(uv.x, size.x - uv.x);
  float block = step(0.5, fract(uv.y / 0.76));
  if (kind == ${FACADE.brick} && (columns >= 1.0 || vPlan.w > 0.5)) {
    float stoneEdge = quoin - mix(0.2, 0.34, block);
    tone = mix(tone, trim * (0.93 + 0.08 * hash21(vec2(floor(uv.y / 0.38), seed))), fill(stoneEdge, px));
  }
  float course = uv.y - (floor(uv.y / storey + 0.5) * storey);
  tone = mix(tone, trim, fill(abs(course) - 0.055, px));
  tone *= 1.0 - 0.26 * smoothstep(-0.2, -0.055, course) * step(course, -0.055);
  bool isBlank = columns < 1.0 || hash21(door + seed * 13.0) < vPlan.z;
  if (!isBlank) {
    float arch = step(0.62, fract(seed * 3.71)) * step(0.5, float(kind == ${FACADE.brick}));
    vec2 hole = vec2(min(0.52, bay * 0.29), storey * 0.33);
    vec2 q = p - vec2(0.0, -0.02);
    float d = archEdge(q, hole, arch);
    float hood = archEdge(q, hole + 0.1, arch);
    tone *= 1.0 - 0.22 * smoothstep(0.22, 0.0, abs(q.x) - hole.x) * smoothstep(-0.42, 0.0, q.y + hole.y) * step(q.y, -hole.y);
    tone = mix(tone, trim, fill(hood, px));
    tone = mix(tone, trim * 1.1, fill(boxEdge(q - vec2(0.0, hole.y + 0.13), vec2(0.075, 0.13)), px) * arch);
    float sill = boxEdge(q + vec2(0.0, hole.y + 0.09), vec2(hole.x + 0.16, 0.05));
    tone = mix(tone, trim * (1.06 + 0.8 * clamp(q.y + hole.y + 0.09, -0.05, 0.05)), fill(sill, px));
    if (d < px) {
      opening = fill(d, px);
      vec2 at = q + ray.xy / -ray.z * 0.13;
      float e = archEdge(at, hole, arch);
      vec3 joinery = fract(seed * 5.17) < 0.5 ? vec3(0.86, 0.83, 0.76) : vec3(0.09, 0.12, 0.17);
      vec3 pane = e > 0.0 ? trim * (at.y > hole.y - 0.02 ? 0.36 : abs(at.x) > hole.x ? 0.6 : 0.95) : joinery * (0.86 + 0.2 * step(-0.02, e));
      if (e <= -0.055) {
        float roomSeed = hash21(door * 1.7 + floor(seed * 91.0));
        float bars = smoothstep(-px, px, min(abs(at.x) - 0.018, abs(at.y - hole.y * 0.28) - 0.022));
        View view = glimpse(at, hole, ray, roomSeed, pictureLod(px));
        pane = mix(joinery, glassOver(view.inside, uv, ray, fract(roomSeed * 7.0), px), bars) * (1.0 - 0.35 * smoothstep(0.16, 0.0, hole.y - at.y));
        glow = view.glow * bars;
      }
      tone = mix(tone, pane, opening);
    }
  }
  tone *= 1.0 - 0.34 * smoothstep(0.42, 0.0, size.y - uv.y);
  tone *= 1.0 - 0.2 * smoothstep(1.1, 0.0, vSpot.y - ${(GROUND_Y + BUILDING_LIFT).toFixed(3)}) * (0.45 + 0.55 * cloud.g);
  tone *= 1.0 - 0.09 * smoothstep(0.5, 0.85, cloud.r);
} else if (kind == ${FACADE.pane}) {
  vec2 hole = size * 0.5;
  vec2 at = uv - hole;
  View view = lookInside(at, hole, vec2(vPlan.x * 0.5, 1.33), vPlan.z, ray, pictureLod(px));
  float daylight = 1.0 - uNight * 0.8;
  float shadow = smoothstep(0.4, 0.0, hole.y - at.y);
  float frame = paneFrame(at, hole, px);
  vec3 pane = glassOver(view.inside, uv, ray, fract(seed * 7.0), px);
  pane *= (1.0 - 0.4 * paneFrame(at + vec2(-0.02, 0.03), hole, px) * daylight) * (1.0 - 0.36 * shadow * daylight);
  vec3 joinery = base * (0.86 + 0.2 * smoothstep(-0.06, -0.03, paneEdge(at, hole, vJoint.w))) * (1.0 - 0.26 * smoothstep(0.24, 0.0, hole.y - at.y));
  tone = mix(pane, joinery, frame);
  glow = view.glow * (1.0 - frame);
}
if (night == ${NIGHT.floodlit}) {
  float height = smoothstep(2.0, 48.0, vSpot.y);
  float lift = max(0.0, vSpot.y - ${GROUND_Y.toFixed(2)});
  float aside = abs(fract((uv.x - size.x * 0.5) / ${UPLIGHT_GAP.toFixed(1)}) - 0.5) * ${UPLIGHT_GAP.toFixed(1)};
  float pool = mix(1.0, 0.14 + 2.0 * smoothstep(0.3 + 0.42 * lift, 0.0, aside), exp(-0.3 * lift));
  vec3 lamplight = mix(vec3(${LAMPLIGHT}), vec3(1.0, 0.75, 0.5), 0.7 + 0.3 * height) * (0.05 + 0.62 * pow(1.0 - height, 1.2)) * pool;
  glow += mix(tone, vec3(0.6, 0.52, 0.42), 0.45) * lamplight * (1.0 - 0.7 * opening) * (1.0 - 0.85 * max(vFace.y, 0.0)) * uNight * during(0.32, 0.8, 0.012);
}
if (night > 0) beam = glow * uNight;
diffuseColor.rgb = tone;
`;
