import * as THREE from "three";
import { CUTAWAY_GLSL } from "./cutaway.ts";
import { HOUSE_LIGHTS_GLSL } from "./houseLights.ts";
import { BUILDING_LIFT, GROUND_Y } from "./levels.ts";
import { THEME } from "./theme.ts";
import { WAVE_GLSL } from "./wind.ts";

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
  turf: 12,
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

export const NIGHT_OWLS = 0.236;
export const NIGHT = { homely: 0, drowsy: 32, floodlit: 64 } as const;

export const ROOM_DEPTH = 2.8;
export const GLAZING = { sash: 0, french: 1, grid: 2, single: 3, cross: 4 } as const;
export type Glazing = keyof typeof GLAZING;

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
float hash21(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float softNoise(vec2 p) {
  vec2 i = floor(p); vec2 f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash21(i), hash21(i + vec2(1.0, 0.0)), f.x), mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), f.x), f.y);
}
float boxEdge(vec2 p, vec2 h) { vec2 q = abs(p) - h; return max(q.x, q.y); }
float archEdge(vec2 p, vec2 h, float arch) {
  float spring = h.y - h.x;
  float crown = length(vec2(p.x, p.y - spring)) - h.x;
  return mix(boxEdge(p, h), p.y > spring ? crown : boxEdge(p, h), arch);
}
float fill(float d, float px) { return 1.0 - smoothstep(-px, px, d); }

vec3 bricks(vec3 base, float id, vec2 rim, float px) {
  float near = 1.0 - smoothstep(0.02, 0.07, px);
  vec3 tone = base * (0.86 + 0.26 * mix(0.5, id, near)) * mix(vec3(1.0), vec3(0.9, 0.96, 1.06), step(0.82, id) * near);
  float mortar = 1.0 - smoothstep(0.006, 0.006 + px, min(rim.x, rim.y));
  return mix(tone, base * 1.18 + 0.05, mortar * near * 0.7);
}

vec3 masonry(vec3 base, float id, float up, vec2 rim, float px) {
  vec3 tone = base * (0.94 + 0.1 * id);
  tone *= 1.0 + 0.1 * smoothstep(0.03, 0.0, 0.38 - up) - 0.1 * smoothstep(0.03, 0.0, up);
  return tone * (1.0 - 0.3 * (1.0 - smoothstep(0.012, 0.012 + px, min(rim.x, rim.y))));
}

vec3 clapboards(vec3 base, float id, float lap, float px) {
  float near = 1.0 - smoothstep(0.03, 0.12, px);
  return base * (0.97 + 0.05 * id) * mix(0.92, 1.03 - 0.42 * smoothstep(0.86, 1.0, lap) - 0.06 * lap, near);
}

vec3 roomTone(float id) {
  return id < 0.25 ? vec3(0.62, 0.54, 0.42) : id < 0.5 ? vec3(0.42, 0.48, 0.44) : id < 0.75 ? vec3(0.55, 0.44, 0.38) : vec3(0.4, 0.44, 0.54);
}

${WAVE_GLSL}
struct Room { vec3 tone; float glow; };

float during(float from, float to, float change) {
  return smoothstep(from, from + change, uSkyHour) * (1.0 - smoothstep(to, to + change, uSkyHour));
}

vec3 eveningLight(float seed, float share, bool isOwl) {
  float mood = fract(seed * 57.0);
  if (isOwl) mood = mix(0.5, 1.0, mood);
  else if (mood < share) return vec3(0.0);
  float habit = fract(seed * 131.0);
  float bedtime = isOwl ? 0.8 : 0.45 + 0.2 * fract(seed * 73.0);
  float isOn = during(0.215 + 0.1 * fract(seed * 31.0), bedtime, 0.002);
  if (habit > 0.8) isOn = max(isOn, during(0.68 + 0.07 * fract(seed * 19.0), 0.78, 0.002));
  isOn *= smoothstep(0.1, 0.45, uNight);
  if (mood < 0.46) {
    float reel = uWindTime * 1.7 + seed * 90.0;
    float scene = mix(hash21(vec2(floor(reel), seed)), hash21(vec2(floor(reel) + 1.0, seed)), smoothstep(0.75, 1.0, fract(reel)));
    return vec3(0.4, 0.62, 1.0) * (0.3 + 0.75 * scene) * isOn;
  }
  if (mood < 0.6) return vec3(0.52, 0.29, 0.13) * isOn;
  return mix(vec3(1.0, 0.66, 0.32), vec3(1.0, 0.86, 0.64), fract(seed * 23.0)) * (0.8 + 0.7 * fract(seed * 91.0)) * isOn;
}

float residentShade(vec2 q, float reach, float floorY, vec3 ray, float seed) {
  float beat = uWindTime / (17.0 + 14.0 * fract(seed * 87.0)) + seed * 61.0;
  float walk = fract(beat) * 5.0;
  float whim = hash21(vec2(floor(beat), seed * 97.0));
  if (walk > 1.0 || whim > 0.4) return 0.0;
  float along = (walk * 2.0 - 1.0) * (whim < 0.2 ? -1.0 : 1.0) * (reach + 0.35);
  vec2 body = q + ray.xy / -ray.z * 0.5 - vec2(along, floorY + 0.03 * abs(sin(walk * 14.0)));
  float head = length((body - vec2(0.0, 1.64)) / vec2(0.1, 0.135)) - 1.0;
  float chest = length((body - vec2(0.0, 1.14)) / vec2(0.23, 0.36)) - 1.0;
  float legs = max(abs(body.x) - 0.17, abs(body.y - 0.5) - 0.6);
  return 1.0 - smoothstep(0.0, 0.12, min(min(head, chest), legs));
}

vec3 bookRow(vec2 q, float seed) {
  vec2 shelf = vec2(q.x / 0.055, q.y / 0.36);
  float row = floor(shelf.y);
  float id = hash21(vec2(floor(shelf.x), row + seed * 31.0));
  float isBook = step(fract(shelf.y), 0.55 + 0.35 * id) * step(0.09, fract(shelf.y)) * step(0.1, id);
  vec3 spine = mix(roomTone(fract(id * 7.7)), vec3(0.55, 0.16, 0.12), step(0.78, id)) * (0.7 + 0.7 * fract(id * 13.0));
  return mix(vec3(0.17, 0.1, 0.06), spine, isBook);
}

vec4 standing(vec2 q, float kind, float seed) {
  if (kind < 0.24) {
    float pot = max(abs(q.x) - 0.1 - 0.2 * q.y, abs(q.y - 0.09) - 0.09);
    vec2 c = q - vec2(0.0, 0.34);
    float a = atan(c.x, c.y + 0.12);
    float leaf = length(c) - 0.2 - 0.075 * cos(a * 7.0 + seed * 9.0);
    if (pot < 0.0) return vec4(0.62, 0.3, 0.18, 1.0);
    return vec4(vec3(0.16, 0.32, 0.12) * (1.1 + 0.5 * cos(a * 7.0 + 1.6)), step(leaf, 0.0));
  }
  if (kind < 0.36) {
    float body = length((q - vec2(0.0, 0.13)) / vec2(0.1, 0.15)) - 1.0;
    float head = length(q - vec2(0.03, 0.31)) - 0.068;
    float ears = max(abs(abs(q.x - 0.03) - 0.043) - 0.024 + (q.y - 0.35) * 0.35, abs(q.y - 0.375) - 0.03);
    float tail = abs(length(q - vec2(-0.13, 0.08)) - 0.07) - 0.018;
    return vec4(mix(vec3(0.09, 0.08, 0.09), vec3(0.72, 0.42, 0.18), step(0.5, fract(seed * 17.0))), step(min(min(body, head), min(ears, max(tail, q.y - 0.1))), 0.0));
  }
  if (kind < 0.5) {
    float vase = length((q - vec2(0.0, 0.12)) / vec2(0.085, 0.13)) - 1.0;
    vec2 c = q - vec2(0.0, 0.36);
    float blooms = 1.0;
    for (int i = 0; i < 5; i++) blooms = min(blooms, length(c - 0.11 * vec2(sin(float(i) * 2.4), cos(float(i) * 2.4) * 0.8)) - 0.062);
    if (vase < 0.0) return vec4(0.35, 0.5, 0.6, 1.0);
    return vec4(mix(vec3(0.8, 0.28, 0.3), vec3(0.88, 0.7, 0.3), step(0.5, fract(seed * 23.0))), step(blooms, 0.0));
  }
  return vec4(0.0);
}

Room lookInside(vec2 p, vec2 halfRoom, float floorY, vec3 ray, float seed, float isLit) {
  vec3 inv = 1.0 / (abs(ray) + 1e-4);
  float ceilingY = floorY + halfRoom.y * 2.0;
  float tx = (halfRoom.x - p.x * sign(ray.x)) * inv.x;
  float ty = (ray.y > 0.0 ? ceilingY - p.y : p.y - floorY) * inv.y;
  float tz = ${ROOM_DEPTH.toFixed(1)} * inv.z;
  float t = min(tx, min(ty, tz));
  vec3 hit = vec3(p, 0.0) + ray * t;
  float deep = clamp(-hit.z / ${ROOM_DEPTH.toFixed(1)}, 0.0, 1.0);
  float up = hit.y - floorY;
  float kind = fract(seed * 5.31);
  vec3 wall = roomTone(seed) * 1.25;
  vec3 tone;
  float side = t == tx ? hit.z : hit.x;
  float papered = kind < 0.3 ? 0.9 + 0.12 * step(0.5, fract(side * 5.0)) : kind < 0.55 ? 1.0 : 0.94 + 0.1 * step(0.32, length(fract(vec2(side, up) * 4.0) - 0.5));
  tone = mix(wall * papered, vec3(0.72, 0.68, 0.6), step(up, 0.95) * step(0.55, kind));
  tone = mix(tone, vec3(0.8, 0.76, 0.68), step(abs(up - 0.97), 0.03) * step(0.55, kind));
  if (t == ty) {
    float plank = 0.85 + 0.25 * hash21(vec2(floor(hit.x * 7.0), 3.0));
    float rug = boxEdge(vec2(hit.x, hit.z + 1.5), vec2(halfRoom.x * 0.62, 0.7));
    vec3 ground = mix(vec3(0.4, 0.27, 0.17) * plank, mix(roomTone(fract(seed * 3.3)) * 1.2, vec3(0.8, 0.72, 0.6), step(abs(rug + 0.12), 0.03)), step(rug, 0.0));
    tone = ray.y > 0.0 ? vec3(0.82, 0.79, 0.72) : ground;
  } else if (t == tz) {
    vec2 q = vec2(hit.x, up);
    int pictures = kind >= 0.26 && kind < 0.55 ? 3 : 0;
    for (int i = 0; i < pictures; i++) {
      float k = float(i);
      vec2 frame = q - vec2((k - 1.0) * 0.62 + 0.1, 1.72 + 0.16 * sin(k * 2.0 + seed * 40.0));
      vec2 canvasHalf = vec2(0.2 + 0.07 * hash21(vec2(k, seed)), 0.2 + 0.08 * hash21(vec2(seed, k)));
      float e = boxEdge(frame, canvasHalf);
      vec3 art = mix(roomTone(fract(seed * 9.0 + k * 0.37)) * 1.5, vec3(0.78, 0.45, 0.25), step(frame.y, 0.06 * sin(frame.x * 14.0 + k)));
      tone = mix(tone, e > -0.045 ? vec3(0.2, 0.14, 0.1) : e > -0.09 ? vec3(0.88, 0.85, 0.78) : art, step(e, 0.0));
    }
    if (kind < 0.26) tone = mix(tone, bookRow(q, seed), step(q.y, 2.1) * step(abs(q.x - 0.25), 0.95));
    else if (kind >= 0.55 && kind < 0.78) {
      vec3 cupboard = roomTone(fract(seed * 21.0)) * 1.35;
      float seam = min(abs(fract(q.x / 0.5) - 0.5) * 0.5, 1.0);
      float isCupboard = step(q.y, 0.9) + step(1.5, q.y) * step(q.y, 2.25);
      tone = mix(vec3(0.86, 0.84, 0.78) * (0.92 + 0.1 * step(0.06, fract(q.x * 6.0)) * step(0.06, fract(q.y * 6.0))), cupboard * (0.75 + 0.25 * smoothstep(0.0, 0.03, seam)), isCupboard);
      tone = mix(tone, vec3(0.35, 0.24, 0.16), step(abs(q.y - 0.93), 0.035));
    } else if (kind >= 0.78) {
      float window = boxEdge(q - vec2(-0.3, 1.55), vec2(0.42, 0.55));
      tone = mix(tone, mix(vec3(0.9, 0.87, 0.8), uSkyTone * 0.9, step(window, -0.06) * step(0.03, abs(q.x + 0.3))), step(window, 0.0));
    }
  }
  vec3 middle = vec3(p, 0.0) + ray * (1.45 * inv.z);
  vec2 q = vec2(middle.x - halfRoom.x * 0.3 * (fract(seed * 11.0) - 0.5), middle.y - floorY);
  if (t > 1.45 * inv.z) {
    vec3 cloth = mix(roomTone(fract(seed * 13.7)) * 1.35, vec3(0.6, 0.3, 0.22), step(0.6, fract(seed * 19.0)));
    float sofa = min(boxEdge(q - vec2(0.0, 0.5), vec2(0.72, 0.32)) - 0.08, min(boxEdge(q - vec2(-0.82, 0.36), vec2(0.08, 0.28)), boxEdge(q - vec2(0.82, 0.36), vec2(0.08, 0.28))) - 0.05);
    float isSofa = step(sofa, 0.0) * step(kind, 0.55);
    tone = mix(tone, cloth * (0.75 + 0.35 * step(0.45, q.y)), isSofa);
    float board = max(abs(q.y - 0.78) - 0.035, abs(q.x) - 0.75);
    board = min(board, max(abs(abs(q.x) - 0.6) - 0.03, abs(q.y - 0.39) - 0.39));
    tone = mix(tone, vec3(0.42, 0.28, 0.17), step(board, 0.0) * step(0.55, kind));
    vec2 l = q - vec2(1.12, 1.45);
    float pole = max(abs(l.x) - 0.015, abs(q.y - 0.7) - 0.7);
    float shade = max(abs(l.x) - 0.17 + l.y * 0.28, abs(l.y) - 0.14);
    tone = mix(tone, vec3(0.12), step(pole, 0.0) * step(kind, 0.55));
    tone = mix(tone, vec3(1.0, 0.86, 0.6) * (0.8 + isLit), step(shade, 0.0) * step(kind, 0.55));
  }
  vec3 low = vec3(p, 0.0) + ray * (1.45 * inv.z);
  vec2 bulb = vec2(low.x, low.y - floorY - 2.05);
  if (kind >= 0.55 && t > 1.45 * inv.z) {
    float shade = max(abs(bulb.x) - 0.22 + bulb.y * 0.7, abs(bulb.y) - 0.1);
    tone = mix(tone, vec3(0.95, 0.7, 0.36) * (0.7 + isLit), step(shade, 0.0));
    tone = mix(tone, vec3(0.1), step(max(abs(bulb.x) - 0.01, abs(bulb.y - 0.5) - 0.4), 0.0));
  }
  vec2 lampAt = kind < 0.55 ? hit.xy - vec2(1.1, floorY + 1.5) : hit.xy - vec2(0.0, floorY + 1.9);
  float glow = exp(-dot(lampAt, lampAt) * 0.7) * (0.4 + 0.6 * deep);
  return Room(tone * (1.0 - 0.36 * deep), glow);
}

vec4 dressing(vec2 q, vec2 hole, vec3 ray, float seed) {
  float kind = fract(seed * 3.17);
  float drawn = step(fract(seed * 83.0), 0.5) * during(0.25 + 0.17 * fract(seed * 47.0), 0.74 + 0.05 * fract(seed * 59.0), 0.006);
  vec2 cloth = q + ray.xy / -ray.z * 0.08;
  if (kind < 0.42) {
    float edge = abs(cloth.x) - hole.x * (0.42 + 0.18 * smoothstep(-0.2, -hole.y, cloth.y)) * (1.0 - drawn);
    float fold = 0.8 + 0.2 * sin(cloth.x * 52.0 + sin(cloth.y * 3.0));
    return vec4(mix(vec3(0.82, 0.76, 0.66), roomTone(fract(seed * 29.0)) * 1.5, step(0.5, fract(seed * 41.0))) * fold, step(0.0, edge));
  }
  if (kind < 0.54) {
    float drop = mix(hole.y * (1.0 - 1.5 * fract(seed * 7.9)), -hole.y, drawn);
    float slat = 0.72 + 0.28 * smoothstep(0.1, 0.5, fract(cloth.y / 0.055));
    return vec4(vec3(0.84, 0.8, 0.72) * slat, step(drop, cloth.y));
  }
  if (kind < 0.7) {
    float drop = mix(hole.y * (0.72 - 0.9 * fract(seed * 7.9)), -hole.y, drawn);
    float hem = step(abs(cloth.y - drop - 0.05), 0.012);
    return vec4(mix(roomTone(fract(seed * 17.0)) * 1.5, vec3(0.85, 0.8, 0.7), 0.4 + hem * 0.6), step(drop, cloth.y));
  }
  return vec4(0.0);
}

float glazingBars(vec2 q, vec2 hole, float kind) {
  float cross = min(abs(q.x) - 0.02, abs(q.y - hole.y * 0.36) - 0.025);
  if (kind > 3.5) return min(cross, abs(q.y + hole.y * 0.32) - 0.014);
  if (kind > 2.5) return abs(q.y - hole.y * 0.42) - 0.022;
  if (kind > 1.5) {
    vec2 step2 = hole * 2.0 / max(vec2(1.0), floor(hole * 2.0 / vec2(0.42, 0.46)));
    vec2 cell = abs(fract((q + hole) / step2 + 0.5) - 0.5) * step2;
    return min(cell.x, cell.y) - 0.016;
  }
  if (kind > 0.5) return min(abs(q.x) - 0.03, abs(fract((q.y + hole.y) / 0.62) - 0.5) * 0.62 - 0.012);
  vec2 cell = abs(fract((q + hole) / vec2(hole.x * 2.0 / 3.0, hole.y * 0.5) + 0.5) - 0.5) * vec2(hole.x * 2.0 / 3.0, hole.y * 0.5);
  return min(min(cell.x, cell.y) - 0.011, abs(q.y) - 0.03);
}

float paneEdge(vec2 q, vec2 hole, float arch) {
  if (q.y <= hole.y - arch) return boxEdge(q, hole);
  return length(vec2(q.x / hole.x, (q.y - hole.y + arch) / max(arch, 0.001))) * hole.x - hole.x;
}

float paneFrame(vec2 q, vec2 hole, float arch, float glazing, float px) {
  float bars = max(fill(-paneEdge(q, hole, arch) - 0.06, px), fill(glazingBars(q, hole, glazing), px));
  return glazing == 1.0 ? max(bars, fill(q.y + hole.y - 0.42, px)) : bars;
}

vec3 glassOver(vec3 inside, vec2 uv, vec3 ray, float seed) {
  float fresnel = 0.1 + 0.5 * pow(1.0 - clamp(-ray.z, 0.0, 1.0), 3.0);
  float cloud = softNoise(uv * 0.7 + seed * 30.0 + ray.xy * 1.4);
  vec3 mirror = mix(uSkyTone * 0.62, uSkyTone * 0.5 + 0.42, smoothstep(0.42, 0.72, cloud));
  float slant = fract((uv.x + uv.y * 0.7) * 0.28 + seed);
  fresnel += 0.1 * smoothstep(0.1, 0.12, slant) * smoothstep(0.3, 0.28, slant);
  return mix(inside, mirror, clamp(fresnel, 0.0, 1.0) * (1.0 - uNight * 0.75));
}
`;

export const FACADE_COLOR = `
if (isCutAway(vSpot, -100.0)) discard;
int style = int(vStyle.w + 0.5);
int kind = style % ${NIGHT.drowsy};
int night = style - kind;
float unlit = night == ${NIGHT.drowsy} ? 0.78 : 0.34;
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
bool isBloom = kind == ${FACADE.mural} && seed > 0.7;
bool isBricked = kind == ${FACADE.brick} || (kind == ${FACADE.sign} && vPlan.z > 0.5) || (kind == ${FACADE.mural} && seed != 0.0);
int drawn = isBloom ? 5 : kind == ${FACADE.mural} ? 4 : 0;

vec2 grid = vec2(0.26, 0.085);
vec2 shift = vec2(0.0);
float bond = 0.5;
if (kind == ${FACADE.stone}) grid = vec2(0.86, 0.38);
else if (kind == ${FACADE.slate}) { grid = vec2(0.32, 0.22); }
else if (kind == ${FACADE.ivy}) { grid = vec2(0.125, 0.1); shift = vPlan.x * vec2(0.037, 0.061); }
else if (kind == ${FACADE.tiles}) { grid = vec2(0.4); bond = 0.0; }
else if (kind == ${FACADE.gravel}) { grid = vec2(1.0 / 14.0); bond = 0.0; }
else if (kind == ${FACADE.turf}) { grid = vec2(1.0 / 18.0); bond = 0.0; }
vec2 laid = (uv + shift) / grid;
laid.x += bond * mod(floor(laid.y), 2.0);
vec2 cell = floor(laid);
vec2 inCell = laid - cell;
vec2 rim = min(inCell, 1.0 - inCell) * grid;
float lap = 0.0;
if (kind == ${FACADE.clapboard} || kind == ${FACADE.planks}) {
  vec2 board = kind == ${FACADE.planks} ? uv / vec2(0.19, 1.7) : uv.yx / vec2(0.17, 2.3);
  lap = fract(board.x);
  cell = floor(vec2(board.x, board.y + hash21(vec2(floor(board.x), kind == ${FACADE.planks} ? 2.0 : 1.0))));
}
float id = hash21(kind == ${FACADE.ivy} ? cell + vPlan.x * 17.0 + seed * 50.0 : kind == ${FACADE.slate} ? cell + seed : cell);

vec4 rough = vec4(0.0);
vec2 spot = uv - (inCell - 0.5) * grid;
vec4 spots = vec4(uv * 2.3, dot(vSpot, across) * 2.1, vSpot.y * 0.24);
int layers = kind == ${FACADE.stucco} ? 4 : isWall || kind == ${FACADE.ivy} || kind == ${FACADE.sign} ? 2 : kind == ${FACADE.gravel} || kind == ${FACADE.turf} || kind == ${FACADE.mural} || kind == ${FACADE.smoke} ? 1 : 0;
if (kind == ${FACADE.gravel}) spots.xy = uv * 1.1 + seed;
else if (kind == ${FACADE.sign}) spots = vec4(uv * 1.7 + seed * 20.0, uv * 7.0);
else if (kind == ${FACADE.turf}) spots.xy = uv * 2.4;
else if (kind == ${FACADE.ivy}) spots = vec4(spot * 1.9 + seed * 40.0, spot * 1.2 + seed * 70.0);
else if (kind == ${FACADE.smoke}) spots.xy = uv * mix(3.0, 6.5, vWall.z) + vWall.w * 40.0;
else if (kind == ${FACADE.mural}) spots.xy = uv * 3.0;
for (int i = 0; i < layers; i++) rough[i] = softNoise(i == 0 ? spots.xy : i == 1 ? spots.zw : i == 2 ? uv * 1.3 + seed : uv * 9.0);

bool isWindow = kind == ${FACADE.pane};
vec2 hole = size * 0.5;
vec2 at = uv - hole;
vec2 halfRoom = vec2(vPlan.x * 0.5, 1.33);
float floorY = -hole.y - vPlan.z;
float roomSeed = seed;
float glassSeed = fract(seed * 7.0);
bool isOwl = seed > ${1 - NIGHT_OWLS};
vec4 shares = vec4(0.58, 0.14, 0.66, 0.55);
float opening = 0.0;
float bars = 1.0;
vec3 joinery = base;
vec3 pane = vec3(0.0);

if (kind >= ${FACADE.inside} && kind <= ${FACADE.tiles}) {
  if (kind == ${FACADE.planks}) {
    tone = base * (0.8 + 0.34 * id) * (1.0 - 0.35 * step(lap, 0.06));
  } else if (kind == ${FACADE.tiles}) {
    tone = mix(base, vec3(0.82, 0.78, 0.7), mod(cell.x + cell.y, 2.0)) * (0.92 + 0.12 * id);
  } else {
    float pattern = vPlan.x;
    if (pattern > 2.5) tone = base * (0.92 + 0.12 * step(0.07, fract(uv.x * 5.5 + 0.5 * mod(floor(uv.y * 11.0), 2.0))) * step(0.09, fract(uv.y * 11.0)));
    else if (pattern > 1.5) tone = base * (0.93 + 0.1 * step(0.5, fract(uv.x * 3.2)));
    float wainscot = step(uv.y, 0.95) * step(0.5, pattern);
    tone = mix(tone, vec3(0.42, 0.29, 0.19) * (1.0 - 0.3 * step(abs(fract(uv.x / 0.42) - 0.5), 0.04)), wainscot * step(pattern, 2.5));
    tone = mix(tone, vec3(0.7, 0.6, 0.46), step(abs(uv.y - 0.97), 0.03) * step(0.5, pattern));
  }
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
  glow = tone * vec3(1.0, 0.8, 0.56) * lamplight * mix(0.52, 0.46, uNight) * houseLight;
  tone *= mix(UNLIT_TONE, 1.0, houseLight);
  warmth = 0.9;
} else if (kind == ${FACADE.slate}) {
  float near = 1.0 - smoothstep(0.03, 0.1, px);
  float scale = length(vec2(inCell.x - 0.5, max(0.0, 0.42 - inCell.y) * 1.2)) - 0.48;
  tone = base * (0.86 + 0.24 * mix(0.5, id, near));
  tone *= 1.0 - 0.32 * near * max(smoothstep(0.0, 0.08, scale), smoothstep(0.16, 0.0, inCell.y));
} else if (kind == ${FACADE.gravel}) {
  tone = base * (0.9 + 0.14 * rough.x + 0.1 * (id - 0.5));
  float rim = min(min(uv.x, uv.y), min(size.x - uv.x, size.y - uv.y));
  tone *= 0.72 + 0.28 * smoothstep(0.0, 0.7, rim);
} else if (kind == ${FACADE.sign}) {
  vec2 letter = vec2((uv.x - size.x * 0.5) / (size.y * 8.0) + 0.5, vPlan.x + uv.y / size.y * vPlan.y);
  float ink = textureLod(uSigns, letter, 0.0).r * step(abs(letter.x - 0.5), 0.5);
  vec3 letters = vec3(0.93, 0.87, 0.74);
  if (vPlan.z > 0.5) {
    tone = mix(base, letters * 0.86, ink * smoothstep(0.22, 0.46, 0.6 * rough.x + 0.4 * rough.y));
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
  if (length(uv - 0.5) + (0.2 + 0.7 * age) * (rough.x - 0.62) > 0.42 - 0.24 * age) discard;
  tone = mix(base * (0.86 + 0.2 * uv.y) * mix(vec3(1.0), vec3(0.26, 0.29, 0.36), uNight), uSkyTone * (1.0 - 0.45 * uNight), 0.15 + 0.75 * age);
} else if (kind == ${FACADE.cloth}) {
  tone = base * (0.94 + 0.13 * sin(waveOf(vSpot.xz, uWindTime) - 3.0 * vWall.z));
} else if (kind == ${FACADE.lamp}) {
  glow = base * (0.25 + uNight * 1.6);
} else if (kind == ${FACADE.awning}) {
  float stripe = step(0.5, fract(uv.x / 0.62 + 0.25));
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
} else if (kind == ${FACADE.turf}) {
  tone = mix(vec3(0.16, 0.3, 0.09), vec3(0.3, 0.44, 0.13), rough.x) * (0.85 + 0.3 * id);
} else if (kind == ${FACADE.ivy}) {
  vec2 f = inCell - 0.5 + 0.3 * (vec2(fract(id * 7.0), fract(id * 11.0)) - 0.5);
  float ground = vSpot.y - uv.y < ${(GROUND_Y + BUILDING_LIFT + 0.5).toFixed(3)} ? 1.0 : spot.y - 0.08;
  float inset = min(min(min(spot.x, size.x - spot.x) - 0.08, (size.y - spot.y - 0.08) * 0.3), ground * 0.6);
  float edge = inset - 0.2 * smoothstep(0.35, 0.8, rough.y) * smoothstep(0.7, 1.6, size.x);
  float density = inset < 0.0 ? 0.0 : 0.35 + 0.96 * smoothstep(0.0, min(0.2, size.x * 0.25), edge) + 0.6 * (rough.x - 0.62) - 0.1 * vPlan.x;
  float leaf = length(vec2(f.x * (1.3 + 0.9 * f.y), f.y)) - 0.44;
  float stem = abs(fract((uv.x + 0.07 * sin(uv.y * 2.6 + seed * 40.0) + 0.03 * sin(uv.y * 6.7)) / 0.36) - 0.5) * 0.36 - 0.011;
  bool isStem = vPlan.x == 0.0 && stem < 0.0 && min(min(uv.x, size.x - uv.x), size.y - uv.y - 0.2) > 0.06 && ground > 0.0;
  bool isLeaf = id <= density && leaf <= px * 4.0;
  if (!isStem && !isLeaf) discard;
  tone = base * (0.5 + 0.55 * fract(id * 5.0)) * (0.5 + 0.25 * vPlan.x);
  tone = mix(tone, vec3(0.2, 0.05, 0.02), step(0.92, fract(id * 13.0)) * 0.7);
  if (!isLeaf) tone = vec3(0.09, 0.055, 0.035);
  tone *= 1.0 + 0.3 * smoothstep(-0.3, 0.4, f.y) + 0.2 * smoothstep(0.05, 0.02, abs(f.x)) * (1.0 - smoothstep(0.004, 0.012, px));
} else if (kind == ${FACADE.mural} && seed > 0.7) {
  tone = mix(vec3(0.035, 0.085, 0.115), vec3(0.42, 0.17, 0.1), smoothstep(size.y * 0.15, size.y, uv.y));
  tone = mix(tone, vec3(0.8, 0.46, 0.14), fill(length(uv - size * vec2(0.68, 0.74)) - size.x * 0.24, px));
  for (int i = 0; i < drawn; i++) {
    float k = float(i);
    float tall = size.y * (0.42 + 0.36 * hash21(vec2(k, seed * 9.0)));
    vec2 q = uv - vec2(size.x * (0.12 + 0.19 * k) + 0.22 * sin(uv.y * 0.8 + k * 2.0) - 0.22 * sin(tall * 0.8 + k * 2.0), 0.0);
    vec3 green = mix(vec3(0.05, 0.16, 0.09), vec3(0.2, 0.28, 0.08), fract(k * 0.37));
    tone = mix(tone, green, fill(max(abs(q.x) - 0.045, uv.y - tall), px));
    float turn = mod(floor(uv.y / 0.8), 2.0) * 2.0 - 1.0;
    vec2 blade = vec2(q.x * turn - 0.34, fract(uv.y / 0.8) * 0.8 - 0.3 - q.x * turn * 0.7);
    tone = mix(tone, green, fill(max(length(blade / vec2(0.34, 0.13)) - 1.0, (uv.y - tall + 0.7)) * 0.13, px));
    vec2 bloom = q - vec2(0.0, tall);
    float wide = 0.42 + 0.2 * fract(k * 0.61 + seed);
    float petals = length(bloom) - wide * (0.8 + 0.24 * cos(atan(bloom.x, bloom.y) * 6.0));
    vec3 paint = i == 1 || i == 4 ? vec3(0.86, 0.72, 0.5) : i == 2 ? vec3(0.8, 0.4, 0.06) : vec3(0.66, 0.09, 0.05);
    tone = mix(tone, paint * (0.86 + 0.2 * smoothstep(0.0, wide, length(bloom))), fill(petals, px));
    tone = mix(tone, vec3(0.05, 0.025, 0.02), fill(length(bloom) - wide * 0.24, px));
  }
  tone *= 0.94;
} else if (kind == ${FACADE.mural}) {
  vec2 p = uv;
  tone = mix(vec3(0.62, 0.44, 0.28), vec3(0.24, 0.34, 0.38), smoothstep(0.0, size.y, p.y));
  float sun = length(p - vec2(size.x * 0.62, size.y * 0.62)) - size.y * 0.3;
  tone = mix(tone, vec3(0.80, 0.52, 0.22), fill(sun, px));
  tone = mix(tone, vec3(0.80, 0.74, 0.62), fill(abs(sun - 0.12) - 0.025, px));
  for (int i = 0; i < drawn; i++) {
    float k = float(i);
    float ridge = size.y * (0.66 - k * 0.17) + 0.26 * sin(p.x * (0.62 + k * 0.17) + k * 2.1) + 0.1 * sin(p.x * 2.3 + k * 4.0);
    vec3 ink = i == 0 ? vec3(0.36, 0.42, 0.42) : i == 1 ? vec3(0.17, 0.26, 0.32) : i == 2 ? vec3(0.55, 0.30, 0.20) : vec3(0.10, 0.14, 0.20);
    tone = mix(tone, ink, fill(p.y - ridge, px));
    tone = mix(tone, vec3(0.80, 0.74, 0.62), fill(abs(p.y - ridge) - 0.022, px));
  }
  if (!isBricked) {
  vec2 tag = vec2(mod(p.x + 1.4, 5.2) - 2.6, p.y - size.y * 0.34);
  float squiggle = abs(length(tag - vec2(clamp(tag.x, -0.8, 0.8), 0.16 * sin(tag.x * 6.0))) - 0.01) - 0.05;
  tone = mix(tone, vec3(0.84, 0.78, 0.66), fill(squiggle, px));
  } else tone *= 0.94;
}
if (isBricked) tone = bricks(tone, id, rim, px);
if (kind == ${FACADE.mural} && !isBloom) tone *= 0.9 + 0.12 * rough.x;
if (isWall) {
  vec3 trim = kind == ${FACADE.stucco} || kind == ${FACADE.clapboard} ? base * 1.12 + 0.05 : vec3(0.80, 0.74, 0.64);
  if (kind == ${FACADE.stone}) tone = masonry(base, id, inCell.y * grid.y, rim, px);
  else if (kind == ${FACADE.clapboard}) tone = clapboards(base, id, lap, px);
  else if (kind == ${FACADE.stucco}) tone = base * (0.95 + 0.08 * rough.z + 0.04 * rough.w);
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
    hole = vec2(min(0.52, bay * 0.29), storey * 0.33);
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
      at = q + ray.xy / -ray.z * 0.13;
      float e = archEdge(at, hole, arch);
      joinery = fract(seed * 5.17) < 0.5 ? vec3(0.86, 0.83, 0.76) : vec3(0.09, 0.12, 0.17);
      pane = e > 0.0 ? trim * (at.y > hole.y - 0.02 ? 0.36 : abs(at.x) > hole.x ? 0.6 : 0.95) : joinery * (0.86 + 0.2 * step(-0.02, e));
      isWindow = e <= -0.055;
      bars = smoothstep(-px, px, min(abs(at.x) - 0.018, abs(at.y - hole.y * 0.28) - 0.022));
      roomSeed = hash21(door * 1.7 + floor(seed * 91.0));
      glassSeed = fract(seed + roomSeed);
      isOwl = fract(dot(door, vec2(0.7549, 0.5698)) + seed) < ${NIGHT_OWLS};
      halfRoom = vec2(bay, storey) * 0.5;
      floorY = -halfRoom.y;
      shares = vec4(0.5, 0.12, 0.62, 0.5);
    }
  }
}
if (isWindow) {
  vec3 light = eveningLight(roomSeed, unlit, isOwl);
  Room room = lookInside(at, halfRoom, floorY, ray, roomSeed, light.r);
  vec3 inside = room.tone * mix(shares.x, shares.y, uNight);
  glow = (room.tone * shares.w + room.glow * 0.7) * light * 1.2;
  if (!isWall) {
    vec2 onSill = at + ray.xy / -ray.z * 0.24;
    vec4 thing = standing(vec2(onSill.x - hole.x * (fract(seed * 43.0) - 0.5), onSill.y + hole.y), fract(seed * 71.0), seed) * step(vPlan.z, 1.2) * step(0.1, vPlan.z);
    inside = mix(inside, thing.rgb * mix(0.7, 0.1, uNight), thing.a);
    glow = mix(glow, thing.rgb * light * 0.12, thing.a);
  }
  vec4 cloth = dressing(at, hole, ray, roomSeed);
  inside = mix(inside, cloth.rgb * mix(shares.z, 0.18, uNight), cloth.a);
  glow = mix(glow, cloth.rgb * light * (isWall ? 0.48 : 0.45), cloth.a);
  pane = glassOver(inside, uv, ray, glassSeed);
  if (isWall) {
    pane = mix(joinery, pane, bars) * (1.0 - 0.35 * smoothstep(0.16, 0.0, hole.y - at.y));
    glow *= bars;
  } else {
    float glazing = floor(vPlan.y);
    float arch = fract(vPlan.y) * 10.0 * hole.x;
    float daylight = 1.0 - uNight * 0.8;
    float frame = paneFrame(at, hole, arch, glazing, px);
    glow *= (1.0 - 0.8 * residentShade(at, vPlan.x * 0.4, floorY, ray, seed)) * (1.0 - frame);
    pane *= 1.0 - 0.4 * paneFrame(at + vec2(-0.02, 0.03), hole, arch, glazing, px) * daylight;
    pane *= 1.0 - 0.36 * smoothstep(0.4, 0.0, hole.y - at.y) * daylight;
    joinery *= (0.86 + 0.2 * smoothstep(-0.06, -0.03, paneEdge(at, hole, arch))) * (1.0 - 0.26 * smoothstep(0.24, 0.0, hole.y - at.y));
    tone = mix(pane, joinery, frame);
  }
}
if (isWall) {
  tone = mix(tone, pane, opening);
  tone *= 1.0 - 0.34 * smoothstep(0.42, 0.0, size.y - uv.y);
  tone *= 1.0 - 0.2 * smoothstep(1.1, 0.0, vSpot.y - ${(GROUND_Y + BUILDING_LIFT).toFixed(3)}) * (0.45 + 0.55 * rough.x);
  tone *= 1.0 - 0.09 * smoothstep(0.5, 0.85, rough.y);
}
if (night == ${NIGHT.floodlit}) {
  float height = smoothstep(2.0, 48.0, vSpot.y);
  vec3 lamplight = mix(vec3(${LAMPLIGHT}), vec3(1.0, 0.75, 0.5), 0.7 + 0.3 * height) * (0.05 + 1.25 * pow(1.0 - height, 1.9));
  glow += mix(tone, vec3(0.6, 0.52, 0.42), 0.45) * lamplight * (1.0 - 0.85 * max(vFace.y, 0.0)) * uNight * during(0.32, 0.8, 0.012);
}
if (night > 0) beam = glow * uNight;
diffuseColor.rgb = tone;
`;
