import * as THREE from "three";
import { kitUniforms } from "./kitBatch.ts";
import { type PackedSurface, SURFACE } from "./surfaceBuilder.ts";
import { windUniforms } from "./wind.ts";

export const surfaceUniforms = { uWet: { value: 0 }, uRain: { value: 0 }, tGlow: { value: new THREE.Texture() }, uGlowArea: { value: new THREE.Vector4() } };

export const NOISE_GLSL = `
float hash21(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float softNoise(vec2 p) {
  vec2 i = floor(p); vec2 f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash21(i), hash21(i + vec2(1.0, 0.0)), f.x), mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), f.x), f.y);
}
vec3 lawnTone(vec2 p) {
  float broad = softNoise(p * 0.11 + 7.0);
  float patchy = softNoise(p * 0.42);
  vec3 fresh = mix(vec3(0.125, 0.36, 0.115), vec3(0.27, 0.52, 0.12), broad);
  return mix(fresh, vec3(0.40, 0.58, 0.17), smoothstep(0.5, 0.95, patchy) * 0.55);
}
`;

const FRAGMENT_HEAD = `
varying vec4 vToneKind;
varying vec4 vLocal;
varying vec3 vSpot;
uniform float uWet;
uniform float uRain;
uniform sampler2D tGlow;
uniform vec4 uGlowArea;
uniform float uNight;
uniform float uWindTime;
uniform vec3 uSkyTone;
${NOISE_GLSL}
vec3 lampAbove(vec2 spot, vec2 slope, float height) { return textureLod(tGlow, (spot + slope * height - uGlowArea.xy) * uGlowArea.zw, 1.0).rgb; }
vec3 lampsAlong(vec2 spot, vec2 slope) { return lampAbove(spot, slope, 0.9) + lampAbove(spot, slope, 1.8) + lampAbove(spot, slope, 2.7); }
float ringsAt(vec2 p) {
  float rings = 0.0;
  for (int i = 0; i < 2; i++) {
    vec2 q = p * (1.0 + 0.6 * float(i)) + float(i) * 5.3;
    vec2 cell = floor(q);
    float beat = uWindTime * 1.2 + hash21(cell + 7.0) * 9.0;
    vec2 hit = 0.3 + 0.4 * vec2(hash21(cell + floor(beat)), hash21(cell.yx + floor(beat) + 3.1));
    float age = fract(beat);
    rings += smoothstep(0.045, 0.0, abs(length(fract(q) - hit) - age * 0.3)) * (1.0 - age);
  }
  return rings;
}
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
if (kind == ${SURFACE.lawn}) {
  tone = lawnTone(w) * (0.84 + 0.3 * softNoise(w * 5.0));
  tone *= mix(0.86 + 0.28 * softNoise(w * vec2(17.0, 9.0)), 1.0, far);
} else if (kind == ${SURFACE.asphalt}) {
  tone *= 0.93 + 0.12 * softNoise(w * 0.7) + mix((hash21(floor(w * 26.0)) - 0.5) * 0.13, 0.0, far);
  shine = 0.4;
} else if (kind == ${SURFACE.pavers}) {
  vec2 p = w / vec2(0.78, 0.52);
  p.x += 0.5 * mod(floor(p.y), 2.0);
  vec2 f = fract(p);
  vec2 e = min(f, 1.0 - f) * vec2(0.78, 0.52);
  float id = hash21(floor(p));
  tone *= 0.9 + 0.16 * id;
    tone *= 1.0 - 0.32 * seam(min(e.x, e.y), 0.018, px);
  shine = 0.35;
} else if (kind == ${SURFACE.herringbone}) {
  vec4 h = herring(w / 0.24, 2.0);
  tone *= 0.8 + 0.34 * h.x;
  tone = mix(tone, vec3(0.72, 0.62, 0.5), step(0.8, h.x) * 0.25);
  tone *= 1.0 - 0.36 * seam(h.y * 0.24, 0.012, px);
  shine = 0.3;
} else if (kind == ${SURFACE.gravel}) {
  float edge = smoothstep(0.0, 0.22, rim.y + (softNoise(w * 3.0) - 0.5) * 0.24);
  vec2 g = w * 7.0; vec2 gi = floor(g); float near = 1.0; float id = 0.0;
  for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
    vec2 c = gi + vec2(float(i), float(j)); vec2 o = vec2(hash21(c), hash21(c + 5.3));
    float d = length(c + o - g); if (d < near) { near = d; id = hash21(c + 9.1); }
  }
  tone *= mix(0.84 + 0.26 * id - 0.22 * smoothstep(0.25, 0.7, near), 0.95, far);
  tone = mix(lawnTone(w) * 0.86, tone, edge);
  shine = 0.6 * uWet * edge;
} else if (kind == ${SURFACE.oak}) {
  vec4 h = herring(w / 0.2, 5.0);
  vec2 g = h.w < 0.5 ? w : w.yx;
  float grain = softNoise(g * vec2(3.2, 34.0) + h.x * 40.0);
  tone *= 0.93 + 0.12 * h.x + (grain - 0.5) * 0.13 * (1.0 - far);
    tone *= 1.0 - 0.34 * seam(h.y * 0.2, 0.0065, px);
  float band = step(0.2, inset) * step(inset, 0.3);
  tone = mix(tone, tone * 0.62, band * 0.7);
  tone *= 1.0 - 0.25 * step(inset, 0.012);
  shine = 0.24;
} else if (kind == ${SURFACE.tile}) {
  vec2 p = w / vec2(1.6, 0.8);
  p.x += 0.5 * mod(floor(p.y), 2.0);
  vec2 f = fract(p);
  vec2 e = min(f, 1.0 - f) * vec2(1.6, 0.8);
  float id = hash21(floor(p));
  float vein = abs(softNoise(w * 0.9 + id * 17.0) + 0.5 * softNoise(w * 2.7 + id * 9.0) - 0.75);
  float cloud = softNoise(w * 1.3 + id * 5.0);
  float chip = step(0.86, hash21(floor(w * 34.0))) * (1.0 - far);
  tone *= 0.965 + 0.05 * id + (cloud - 0.5) * 0.05 - chip * 0.1;
  tone *= 1.0 - 0.07 * (1.0 - smoothstep(0.0, 0.05, vein));
  tone *= 1.0 - 0.17 * seam(min(e.x, e.y), 0.006, px) * (1.0 - far * 0.5);
  tone = mix(tone, vec3(0.055, 0.082, 0.145), step(0.16, inset) * step(inset, 0.26));
  shine = 0.55;
} else if (kind == ${SURFACE.arcade}) {
  vec2 p = w / 0.62; vec2 i = floor(p); vec2 f = fract(p) - 0.5;
  float id = hash21(i + 2.0);
  float d = strokeShape(f, id) * 0.62;
  tone = mix(tone, id < 0.16 ? vec3(0.62, 0.36, 0.12) : base * 1.75 + 0.012, (1.0 - smoothstep(-px, px, d)) * 0.62);
  tone = mix(tone, base * 0.6, step(inset, 0.12));
} else if (kind == ${SURFACE.rug}) {
  float rib = abs(fract(w.y * 11.0 + 0.12 * sin(w.x * 40.0)) - 0.5) * 2.0;
  tone *= mix(0.9 + 0.13 * rib + 0.1 * (hash21(floor(w * 48.0)) - 0.5), 0.965, far);
  vec2 lattice = abs(fract((mat2(0.7071, -0.7071, 0.7071, 0.7071) * lp) / 0.92) - 0.5);
  tone = mix(tone, base * 1.22 + 0.01, seam(min(lattice.x, lattice.y) * 0.92, 0.012, px) * 0.5 * step(0.36, inset));
  tone = mix(tone, base * 1.5 + 0.03, step(0.17, inset) * step(inset, 0.21) * 0.8);
  tone *= 1.0 - 0.28 * step(inset, 0.05);
} else if (kind == ${SURFACE.deck}) {
  float board = w.x / 0.27; float id = hash21(vec2(floor(board), floor(w.y / 2.3 + hash21(vec2(floor(board), 1.0)) * 5.0)));
  float grain = softNoise(vec2(w.x * 30.0, w.y * 2.6) + id * 30.0);
  tone *= 0.82 + 0.3 * id + (grain - 0.5) * 0.16 * (1.0 - far);
  float f = fract(board);
  tone *= 1.0 - 0.5 * seam(min(f, 1.0 - f) * 0.27, 0.012, px);
  tone *= 1.0 - 0.3 * step(inset, 0.09);
} else if (kind == ${SURFACE.water}) {
  float shore = length(lp / vLocal.zw);
  vec2 p = w * 1.5 + vec2(uWindTime * 0.18, uWindTime * 0.07);
  float cells = abs(softNoise(p) - softNoise(p.yx * 1.13 + 4.0));
  float caustic = 1.0 - smoothstep(0.0, 0.07, cells);
  tone = mix(vec3(0.03, 0.27, 0.42), vec3(0.13, 0.58, 0.68), smoothstep(0.25, 0.98, shore));
  tone = mix(tone, uSkyTone, 0.22 + 0.4 * uRain) + (1.0 - 0.7 * uRain) * caustic * vec3(0.2, 0.3, 0.28) * (0.35 + 0.65 * shore);
  float foam = sin(shore * 60.0 - uWindTime * 1.6) * 0.012;
  tone = mix(tone, vec3(0.86, 0.96, 0.95), smoothstep(0.935, 0.95, shore + foam) * 0.8);
  if (uRain * (0.1 + shore) > 0.005) tone += ringsAt(w * 1.7) * uRain * vec3(0.5, 0.56, 0.58);
  tone *= mix(vec3(1.0), vec3(0.22, 0.36, 0.56), uNight);
  shine = 0.75;
  vec3 sight = normalize(vSpot - cameraPosition);
  vec2 slant = sight.xz / max(-sight.y, 0.12);
  vec2 ripple = vec2(softNoise(p * vec2(2.2, 5.0)), softNoise(p.yx * 2.6 + 7.0));
  vec3 lamps = lampsAlong(w, slant + (ripple - 0.5) * 0.9);
  mirrored = lamps * lamps * (0.01 + 0.07 * pow(1.0 + sight.y, 2.0)) * (0.3 + 1.6 * smoothstep(0.42, 0.72, ripple.x)) * uNight;
} else if (kind == ${SURFACE.soil}) {
  tone *= 0.8 + 0.3 * softNoise(w * 2.2) + (hash21(floor(w * 14.0)) - 0.5) * 0.14 * (1.0 - far);
  float track = abs(fract(w.x * 0.34) - 0.5);
  tone *= 1.0 - 0.16 * smoothstep(0.1, 0.04, abs(track - 0.24)) * (0.6 + 0.4 * step(0.5, fract(w.y * 4.0)));
  float edge = smoothstep(0.0, 0.7, inset + (softNoise(w * 1.7) - 0.5) * 0.9);
  tone = mix(lawnTone(w) * 0.9, tone, edge);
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
  tone *= 0.95 + 0.1 * softNoise(w * 1.4);
  tone = mix(tone, vec3(0.95, 0.92, 0.85), max(line, max(arc, key)) * step(0.2, inset));
} else if (kind == ${SURFACE.skate}) {
  vec2 slab = abs(fract(w / 2.4) - 0.5) * 2.4;
  float mottle = softNoise(w * 0.5) * 0.5 + softNoise(w * 2.3) * 0.3 + softNoise(w * 9.0) * 0.2;
  tone *= 0.9 + 0.18 * mottle;
  vec2 q = lp + vec2(0.6 * sin(lp.y * 0.24), 0.0);
  float sweep = length(q - vec2(-3.0, 11.0));
  float band = fract(sweep / 7.6);
  float stripe = floor(sweep / 7.6);
  vec3 paint = mod(stripe, 3.0) < 0.5 ? vec3(0.16, 0.27, 0.30) : mod(stripe, 3.0) < 1.5 ? vec3(0.60, 0.35, 0.16) : vec3(0.30, 0.36, 0.42);
  float worn = smoothstep(0.24, 0.5, softNoise(w * 1.9 + 11.0) * 0.6 + softNoise(w * 6.0) * 0.4);
  float inBand = smoothstep(0.52 - px * 0.13, 0.52 + px * 0.13, band) * (1.0 - smoothstep(0.98 - px * 0.13, 0.98, band));
  tone = mix(tone, paint, inBand * worn * 0.86);
  float outline = 1.0 - smoothstep(0.05, 0.05 + px, abs(band - 0.52) * 7.6);
  tone = mix(tone, vec3(0.78, 0.73, 0.63), outline * worn * 0.8);
  float scuff = smoothstep(0.72, 0.8, softNoise(vec2(w.x * 0.8 + w.y * 2.6, w.y * 0.7 - w.x * 0.3)));
  tone *= 1.0 - 0.12 * scuff;
  tone *= 1.0 - 0.26 * seam(min(slab.x, slab.y), 0.014, px);
  shine = 0.3;
}
float wet = uWet * step(vSpot.y, -0.05) * (0.35 + shine);
float puddle = 0.0;
if (wet > 0.01 && kind != ${SURFACE.water}) {
  vec3 sight = normalize(vSpot - cameraPosition);
  vec2 slant = sight.xz / max(-sight.y, 0.12);
  float paved = step(0.2, shine);
  float shore = paved * smoothstep(0.35, 0.9, uWet) * (softNoise(w * 0.8) + (softNoise(w * 2.9) - 0.5) * 0.2);
  puddle = smoothstep(0.62, 0.68, shore);
  float sheen = paved * wet * 0.3;
  vec3 seen = mix(uSkyTone, vec3(dot(uSkyTone, vec3(0.33))), 0.6);
  if (puddle > 0.01) {
    float rings = ringsAt(w * 2.6) * uRain;
    float rim = puddle * (1.0 - smoothstep(0.68, 0.71, shore));
    seen *= mix(0.3, 1.0, smoothstep(0.35, 0.6, softNoise(w * 0.4 + slant * 1.3))) + rings + rim * 0.5;
    slant += rings * 0.3;
    sheen = mix(sheen, 1.0, puddle);
  }
  tone *= (1.0 - wet * 0.68) * (1.0 - puddle * 0.55);
  vec3 lamps = lampsAlong(w, slant) / 3.0;
  float nearest = max(lamps.r, max(lamps.g, lamps.b));
  mirrored = sheen * (0.12 + 0.62 * pow(1.0 + sight.y, 3.0)) * (seen + lamps * pow(nearest, 3.0) * 9.0 * uNight);
}
diffuseColor.rgb = tone;
`;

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
    .replace("#include <emissivemap_fragment>", "totalEmissiveRadiance += mirrored;")
    .replace("#include <roughnessmap_fragment>", "float roughnessFactor = mix(roughness, 0.42, clamp(shine * 0.45 + wet * 0.5 + puddle, 0.0, 1.0));")
};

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
