import * as THREE from "three";
import { describeSimpleLook } from "../render/gl/simpleLook.ts";
import { kitUniforms } from "./kitBatch.ts";
import { type PackedSurface, SURFACE } from "./surfaceBuilder.ts";
import { windUniforms } from "./wind.ts";

export const surfaceUniforms = { uWet: { value: 0 }, tGlow: { value: new THREE.Texture() }, uGlowArea: { value: new THREE.Vector4() } };

export const NOISE_GLSL = `
float hash21(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float softNoise(vec2 p) {
  vec2 i = floor(p); vec2 f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash21(i), hash21(i + vec2(1.0, 0.0)), f.x), mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), f.x), f.y);
}
vec3 lawnTone(float broad, float patchy) {
  vec3 fresh = mix(vec3(0.125, 0.36, 0.115), vec3(0.27, 0.52, 0.12), broad);
  return mix(fresh, vec3(0.40, 0.58, 0.17), smoothstep(0.5, 0.95, patchy) * 0.55);
}
vec3 lawnTone(vec2 p) { return lawnTone(softNoise(p * 0.11 + 7.0), softNoise(p * 0.42)); }
`;

const FRAGMENT_HEAD = `
varying vec4 vToneKind;
varying vec4 vLocal;
varying vec3 vSpot;
uniform float uWet;
uniform sampler2D tGlow;
uniform vec4 uGlowArea;
uniform float uNight;
uniform float uWindTime;
uniform vec3 uSkyTone;
${NOISE_GLSL}
vec3 lampAbove(vec2 spot, vec2 slope, float height) { return textureLod(tGlow, (spot + slope * height - uGlowArea.xy) * uGlowArea.zw, 1.0).rgb; }
float seam(float d, float width, float px) { return 1.0 - smoothstep(width - px * 0.5, width + px, d); }
vec4 herring(vec2 p, float L) {
  vec2 i = floor(p); vec2 f = fract(p);
  float k = mod(i.x - i.y, 2.0 * L);
  bool isFlat = k < L;
  float along = isFlat ? k + f.x : (2.0 * L - 1.0 - k) + f.y;
  float across = isFlat ? f.y : f.x;
  vec2 id = isFlat ? vec2(i.x - k, i.y) : vec2(i.x, i.y - (2.0 * L - 1.0 - k)) + 0.5;
  float edge = min(min(along, L - along), min(across, 1.0 - across));
  return vec4(hash21(id * 1.7 + 3.1), edge, along, isFlat ? 0.0 : 1.0);
}
const int SPOTS = 7;
float strokeShape(vec2 p, float seed) {
  float a = seed * 6.283; p = mat2(cos(a), -sin(a), sin(a), cos(a)) * p;
  float pick = fract(seed * 7.31);
  if (pick < 0.34) return abs(length(p) - 0.2) - 0.045;
  if (pick < 0.67) return abs(p.y - 0.1 * sin(p.x * 16.0)) + max(0.0, abs(p.x) - 0.34) - 0.045;
  return max(abs(p.x) * 0.87 + p.y * 0.5, -p.y) - 0.15;
}
`;

const FRAGMENT_COLOR = `
int kind = int(vToneKind.w + 0.5);
vec3 base = vToneKind.rgb;
vec3 tone = base;
vec2 w = vSpot.xz;
vec2 lp = vLocal.xy;
vec2 rim = vLocal.zw - abs(lp);
float inset = min(rim.x, rim.y);
float px = max(length(fwidth(w)) * 0.7, 0.0008);
float far = smoothstep(0.03, 0.12, px);
float shine = 0.0;
vec3 mirrored = vec3(0.0);
bool isGrown = kind == ${SURFACE.lawn} || kind == ${SURFACE.gravel} || kind == ${SURFACE.soil};
vec2 stream = w * 1.5 + vec2(uWindTime * 0.18, uWindTime * 0.07);

vec4 h = vec4(0.0);
if (kind == ${SURFACE.herringbone}) h = herring(w / 0.24, 2.0);
else if (kind == ${SURFACE.oak}) h = herring(w / 0.2, 5.0);

vec2 laid = w * 14.0;
if (kind == ${SURFACE.pavers}) laid = w / vec2(0.78, 0.52);
else if (kind == ${SURFACE.tile}) laid = w / vec2(1.6, 0.8);
else if (kind == ${SURFACE.asphalt}) laid = w * 26.0;
else if (kind == ${SURFACE.rug}) laid = w * 48.0;
else if (kind == ${SURFACE.arcade}) laid = w / 0.62;
if (kind == ${SURFACE.pavers} || kind == ${SURFACE.tile}) laid.x += 0.5 * mod(floor(laid.y), 2.0);
vec2 cell = floor(laid);
vec2 inCell = laid - cell;
vec2 edges = min(inCell, 1.0 - inCell);
if (kind == ${SURFACE.arcade}) cell += 2.0;
else if (kind == ${SURFACE.deck}) {
  float board = floor(w.x / 0.27);
  cell = vec2(board, floor(w.y / 2.3 + hash21(vec2(board, 1.0)) * 5.0));
}
float id = hash21(cell);

int pebbles = kind == ${SURFACE.gravel} ? 9 : 0;
vec2 pebble = vec2(0.0);
float near = 1.0;
for (int i = 0; i < pebbles; i++) {
  vec2 stone = floor(w * 7.0) + vec2(i % 3, i / 3) - 1.0;
  float gap = length(stone + vec2(hash21(stone), hash21(stone + 5.3)) - w * 7.0);
  if (gap < near) { near = gap; pebble = stone; }
}

vec2 spots[SPOTS];
float noise[SPOTS];
int layers = 1;
spots[0] = w * 0.55;
if (isGrown) {
  layers = kind == ${SURFACE.gravel} ? 4 : 5;
  spots[1] = w * 0.11 + 7.0;
  spots[2] = w * 0.42;
  spots[3] = w * (kind == ${SURFACE.gravel} ? 3.0 : kind == ${SURFACE.soil} ? 2.2 : 5.0);
  spots[4] = w * (kind == ${SURFACE.soil} ? vec2(1.7) : vec2(17.0, 9.0));
} else if (kind == ${SURFACE.asphalt} || kind == ${SURFACE.court}) {
  layers = 2;
  spots[1] = w * (kind == ${SURFACE.asphalt} ? 0.7 : 1.4);
} else if (kind == ${SURFACE.oak}) {
  layers = 2;
  spots[1] = (h.w < 0.5 ? w : w.yx) * vec2(3.2, 34.0) + h.x * 40.0;
} else if (kind == ${SURFACE.deck}) {
  layers = 2;
  spots[1] = vec2(w.x * 30.0, w.y * 2.6) + id * 30.0;
} else if (kind == ${SURFACE.tile}) {
  layers = 4;
  spots[1] = w * 0.9 + id * 17.0;
  spots[2] = w * 2.7 + id * 9.0;
  spots[3] = w * 1.3 + id * 5.0;
} else if (kind == ${SURFACE.water}) {
  layers = 5;
  spots[1] = stream;
  spots[2] = stream.yx * 1.13 + 4.0;
  spots[3] = stream * vec2(2.2, 5.0);
  spots[4] = stream.yx * 2.6 + 7.0;
} else if (kind == ${SURFACE.skate}) {
  layers = 7;
  spots[1] = w * 0.5;
  spots[2] = w * 2.3;
  spots[3] = w * 9.0;
  spots[4] = w * 1.9 + 11.0;
  spots[5] = w * 6.0;
  spots[6] = vec2(w.x * 0.8 + w.y * 2.6, w.y * 0.7 - w.x * 0.3);
}
for (int i = 0; i < layers; i++) noise[i] = softNoise(spots[i]);

if (kind == ${SURFACE.lawn}) {
  tone = lawnTone(noise[1], noise[2]) * (0.84 + 0.3 * noise[3]);
  tone *= mix(0.86 + 0.28 * noise[4], 1.0, far);
} else if (kind == ${SURFACE.asphalt}) {
  tone *= 0.93 + 0.12 * noise[1] + mix((id - 0.5) * 0.13, 0.0, far);
  shine = 0.4;
} else if (kind == ${SURFACE.pavers}) {
  vec2 e = edges * vec2(0.78, 0.52);
  tone *= 0.9 + 0.16 * id;
    tone *= 1.0 - 0.32 * seam(min(e.x, e.y), 0.018, px);
  shine = 0.35;
} else if (kind == ${SURFACE.herringbone}) {
  tone *= 0.8 + 0.34 * h.x;
  tone = mix(tone, vec3(0.72, 0.62, 0.5), step(0.8, h.x) * 0.25);
  tone *= 1.0 - 0.36 * seam(h.y * 0.24, 0.012, px);
  shine = 0.3;
} else if (kind == ${SURFACE.gravel}) {
  float edge = smoothstep(0.0, 0.22, rim.y + (noise[3] - 0.5) * 0.24);
  tone *= mix(0.84 + 0.26 * hash21(pebble + 9.1) - 0.22 * smoothstep(0.25, 0.7, near), 0.95, far);
  tone = mix(lawnTone(noise[1], noise[2]) * 0.86, tone, edge);
} else if (kind == ${SURFACE.oak}) {
  tone *= 0.93 + 0.12 * h.x + (noise[1] - 0.5) * 0.13 * (1.0 - far);
    tone *= 1.0 - 0.34 * seam(h.y * 0.2, 0.0065, px);
  float band = step(0.2, inset) * step(inset, 0.3);
  tone = mix(tone, tone * 0.62, band * 0.7);
  tone *= 1.0 - 0.25 * step(inset, 0.012);
  shine = 0.24;
} else if (kind == ${SURFACE.tile}) {
  vec2 e = edges * vec2(1.6, 0.8);
  float vein = abs(noise[1] + 0.5 * noise[2] - 0.75);
  float chip = step(0.86, hash21(floor(w * 34.0))) * (1.0 - far);
  tone *= 0.965 + 0.05 * id + (noise[3] - 0.5) * 0.05 - chip * 0.1;
  tone *= 1.0 - 0.07 * (1.0 - smoothstep(0.0, 0.05, vein));
  tone *= 1.0 - 0.17 * seam(min(e.x, e.y), 0.006, px) * (1.0 - far * 0.5);
  tone = mix(tone, vec3(0.055, 0.082, 0.145), step(0.16, inset) * step(inset, 0.26));
  shine = 0.55;
} else if (kind == ${SURFACE.arcade}) {
  float d = strokeShape(inCell - 0.5, id) * 0.62;
  tone = mix(tone, id < 0.16 ? vec3(0.62, 0.36, 0.12) : base * 1.75 + 0.012, (1.0 - smoothstep(-px, px, d)) * 0.62);
  tone = mix(tone, base * 0.6, step(inset, 0.12));
} else if (kind == ${SURFACE.rug}) {
  float rib = abs(fract(w.y * 11.0 + 0.12 * sin(w.x * 40.0)) - 0.5) * 2.0;
  tone *= mix(0.9 + 0.13 * rib + 0.1 * (id - 0.5), 0.965, far);
  vec2 lattice = abs(fract((mat2(0.7071, -0.7071, 0.7071, 0.7071) * lp) / 0.92) - 0.5);
  tone = mix(tone, base * 1.22 + 0.01, seam(min(lattice.x, lattice.y) * 0.92, 0.012, px) * 0.5 * step(0.36, inset));
  tone = mix(tone, base * 1.5 + 0.03, step(0.17, inset) * step(inset, 0.21) * 0.8);
  tone *= 1.0 - 0.28 * step(inset, 0.05);
} else if (kind == ${SURFACE.deck}) {
  tone *= 0.82 + 0.3 * id + (noise[1] - 0.5) * 0.16 * (1.0 - far);
  float f = fract(w.x / 0.27);
  tone *= 1.0 - 0.5 * seam(min(f, 1.0 - f) * 0.27, 0.012, px);
  tone *= 1.0 - 0.3 * step(inset, 0.09);
} else if (kind == ${SURFACE.water}) {
  float shore = length(lp / vLocal.zw);
  float cells = abs(noise[1] - noise[2]);
  float caustic = 1.0 - smoothstep(0.0, 0.07, cells);
  tone = mix(vec3(0.03, 0.27, 0.42), vec3(0.13, 0.58, 0.68), smoothstep(0.25, 0.98, shore));
  tone = mix(tone, uSkyTone, 0.22) + caustic * vec3(0.2, 0.3, 0.28) * (0.35 + 0.65 * shore);
  float foam = sin(shore * 60.0 - uWindTime * 1.6) * 0.012;
  tone = mix(tone, vec3(0.86, 0.96, 0.95), smoothstep(0.935, 0.95, shore + foam) * 0.8);
  tone *= mix(vec3(1.0), vec3(0.22, 0.36, 0.56), uNight);
  shine = 0.75;
  vec3 sight = normalize(vSpot - cameraPosition);
  vec2 ripple = vec2(noise[3], noise[4]);
  vec2 slope = sight.xz / max(-sight.y, 0.12) + (ripple - 0.5) * 0.9;
  vec3 lamps = lampAbove(w, slope, 0.9) + lampAbove(w, slope, 1.8) + lampAbove(w, slope, 2.7);
  mirrored = lamps * lamps * (0.01 + 0.07 * pow(1.0 + sight.y, 2.0)) * (0.3 + 1.6 * smoothstep(0.42, 0.72, ripple.x)) * uNight;
} else if (kind == ${SURFACE.soil}) {
  tone *= 0.8 + 0.3 * noise[3] + (id - 0.5) * 0.14 * (1.0 - far);
  float track = abs(fract(w.x * 0.34) - 0.5);
  tone *= 1.0 - 0.16 * smoothstep(0.1, 0.04, abs(track - 0.24)) * (0.6 + 0.4 * step(0.5, fract(w.y * 4.0)));
  float edge = smoothstep(0.0, 0.7, inset + (noise[4] - 0.5) * 0.9);
  tone = mix(lawnTone(noise[1], noise[2]) * 0.9, tone, edge);
} else if (kind == ${SURFACE.checker}) {
  vec2 p = floor(w / 0.42);
  tone = mix(base, base * 0.72, mod(p.x + p.y, 2.0));
  vec2 f = fract(w / 0.42);
  tone *= 1.0 - 0.15 * seam(min(min(f.x, 1.0 - f.x), min(f.y, 1.0 - f.y)) * 0.42, 0.006, px);
  shine = 0.5;
} else if (kind == ${SURFACE.court}) {
  float line = seam(abs(inset - 0.25), 0.035, px);
  float arc = seam(abs(length(lp - vec2(0.0, -vLocal.w + 0.6)) - 2.6), 0.035, px);
  float key = max(seam(abs(abs(lp.x) - 0.95), 0.035, px) * step(lp.y, -vLocal.w + 3.2), seam(abs(lp.y + vLocal.w - 3.2), 0.035, px) * step(abs(lp.x), 0.98));
  tone = mix(tone, vec3(0.05, 0.42, 0.42), step(abs(lp.x), 0.95) * step(lp.y, -vLocal.w + 3.2));
  tone *= 0.95 + 0.1 * noise[1];
  tone = mix(tone, vec3(0.95, 0.92, 0.85), max(line, max(arc, key)) * step(0.2, inset));
} else if (kind == ${SURFACE.skate}) {
  vec2 slab = abs(fract(w / 2.4) - 0.5) * 2.4;
  float mottle = noise[1] * 0.5 + noise[2] * 0.3 + noise[3] * 0.2;
  tone *= 0.9 + 0.18 * mottle;
  vec2 q = lp + vec2(0.6 * sin(lp.y * 0.24), 0.0);
  float sweep = length(q - vec2(-3.0, 11.0));
  float band = fract(sweep / 7.6);
  float stripe = floor(sweep / 7.6);
  vec3 paint = mod(stripe, 3.0) < 0.5 ? vec3(0.16, 0.27, 0.30) : mod(stripe, 3.0) < 1.5 ? vec3(0.60, 0.35, 0.16) : vec3(0.30, 0.36, 0.42);
  float worn = smoothstep(0.24, 0.5, noise[4] * 0.6 + noise[5] * 0.4);
  float inBand = smoothstep(0.52 - px * 0.13, 0.52 + px * 0.13, band) * (1.0 - smoothstep(0.98 - px * 0.13, 0.98, band));
  tone = mix(tone, paint, inBand * worn * 0.86);
  float outline = 1.0 - smoothstep(0.05, 0.05 + px, abs(band - 0.52) * 7.6);
  tone = mix(tone, vec3(0.78, 0.73, 0.63), outline * worn * 0.8);
  float scuff = smoothstep(0.72, 0.8, noise[6]);
  tone *= 1.0 - 0.12 * scuff;
  tone *= 1.0 - 0.26 * seam(min(slab.x, slab.y), 0.014, px);
  shine = 0.3;
}
float isOutside = step(vSpot.y, -0.05);
float wet = uWet * isOutside * (0.35 + shine);
tone *= 1.0 - wet * 0.42;
float puddle = wet * smoothstep(0.52, 0.66, noise[0]) * step(0.2, shine);
tone = mix(tone, uSkyTone * 0.9, puddle * 0.55);
diffuseColor.rgb = tone;
`;

const SIMPLE_COLOR = `diffuseColor.rgb = int(vToneKind.w + 0.5) == ${SURFACE.lawn} ? vec3(0.21, 0.45, 0.12) : vToneKind.rgb;`;
const MIRRORED = "totalEmissiveRadiance += mirrored;";
const ROUGHNESS = "float roughnessFactor = mix(roughness, 0.42, clamp(shine * 0.45 + wet * 0.5 + puddle, 0.0, 1.0));";

export const surfaceMaterial = new THREE.MeshStandardMaterial({ roughness: 0.8, metalness: 0 });
surfaceMaterial.customProgramCacheKey = () => "world-surface";
surfaceMaterial.onBeforeCompile = (shader) => {
  Object.assign(shader.uniforms, surfaceUniforms, windUniforms, { uNight: kitUniforms.uNight, uSkyTone: kitUniforms.uSkyTone });
  shader.vertexShader = shader.vertexShader
    .replace("#include <common>", "#include <common>\nattribute vec4 tone;\nattribute vec4 local;\nvarying vec4 vToneKind;\nvarying vec4 vLocal;\nvarying vec3 vSpot;")
    .replace("#include <begin_vertex>", "#include <begin_vertex>\nvToneKind = tone;\nvLocal = local;\nvSpot = position;");
  shader.fragmentShader = shader.fragmentShader
    .replace("#include <common>", `#include <common>\n${FRAGMENT_HEAD}`)
    .replace("#include <color_fragment>", FRAGMENT_COLOR)
    .replace("#include <emissivemap_fragment>", MIRRORED)
    .replace("#include <roughnessmap_fragment>", ROUGHNESS)
};
describeSimpleLook(surfaceMaterial, { swaps: [[FRAGMENT_COLOR, SIMPLE_COLOR], [MIRRORED, ""], [ROUGHNESS, ""]] });

export function laySurface({ position, normal, tone, local, index, drawOrder }: PackedSurface): THREE.Mesh {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(position, 3));
  geometry.setAttribute("normal", new THREE.BufferAttribute(normal, 3));
  geometry.setAttribute("tone", new THREE.BufferAttribute(tone, 4));
  geometry.setAttribute("local", new THREE.BufferAttribute(local, 4));
  geometry.setIndex(new THREE.BufferAttribute(index, 1));
  const mesh = new THREE.Mesh(geometry, surfaceMaterial);
  mesh.renderOrder = drawOrder;
  mesh.receiveShadow = true;
  mesh.userData.sharedMaterial = true;
  return mesh;
}
