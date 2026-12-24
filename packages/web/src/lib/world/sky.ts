import * as THREE from "three";
import type { SceneRenderer } from "../render/gl/sceneRenderer.ts";
import { FullScreenQuad } from "../render/gl/screenPasses.ts";
import { compileScreenMaterials, whenProgramsReady } from "../shaderPrograms.ts";

const NOISE_SIZE = 96;
const DOME = { width: 3072, height: 768 } as const;
const TILES = { columns: 12, rows: 8 } as const;
const TILE_COUNT = TILES.columns * TILES.rows;
const SLICES_PER_FRAME = 4;
const DOMES_SHOWN = 2;
const LOWEST_LIGHT = 0.16;
const DRIFT_KM_PER_SEC = 0.008;
const RAINBOW_LIGHT = 0.2;

const PASS_THROUGH = "varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }";

const NOISE_FRAGMENT = `
uniform float uSlice;
varying vec2 vUv;
vec3 hash33(vec3 p) {
  uvec3 q = uvec3(ivec3(p)) * uvec3(1597334673u, 3812015801u, 2798796415u);
  uint n = q.x ^ q.y ^ q.z;
  return vec3(n * uvec3(1597334673u, 3812015801u, 2798796415u)) * (1.0 / float(0xffffffffu));
}
vec3 wrap(vec3 cell, float period) { return cell - period * (step(period, cell) + step(2.0 * period, cell)); }
float cells(vec3 p, float period) {
  vec3 i = floor(p); vec3 f = fract(p); float nearest = 1.0;
  for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++) for (int z = -1; z <= 1; z++) {
    vec3 o = vec3(x, y, z);
    vec3 r = o + hash33(wrap(i + o + period, period)) - f;
    nearest = min(nearest, dot(r, r));
  }
  return 1.0 - sqrt(nearest);
}
float gradientNoise(vec3 p, float period) {
  vec3 i = floor(p); vec3 f = fract(p); vec3 u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  float sum = 0.0;
  for (int x = 0; x <= 1; x++) for (int y = 0; y <= 1; y++) for (int z = 0; z <= 1; z++) {
    vec3 o = vec3(x, y, z);
    vec3 w = mix(1.0 - u, u, o);
    sum += w.x * w.y * w.z * dot(hash33(wrap(i + o + period, period) + 17.0) * 2.0 - 1.0, f - o);
  }
  return sum * 0.5 + 0.5;
}
struct Octave { float cells; float cellShare; float waves; float waveShare; };
const Octave OCTAVES[6] = Octave[6](
  Octave(4.0, 0.625, 4.0, 0.55), Octave(8.0, 0.25, 8.0, 0.28), Octave(16.0, 0.125, 16.0, 0.17),
  Octave(6.0, 0.625, 3.0, 0.6), Octave(12.0, 0.25, 6.0, 0.4), Octave(24.0, 0.125, 1.0, 0.0)
);
void main() {
  vec3 p = vec3(vUv, uSlice);
  vec2 billows = vec2(0.0);
  vec2 waves = vec2(0.0);
  for (int k = 0; k < 6; k++) {
    Octave octave = OCTAVES[k];
    vec2 layer = k < 3 ? vec2(1.0, 0.0) : vec2(0.0, 1.0);
    billows += layer * cells(p * octave.cells, octave.cells) * octave.cellShare;
    waves += layer * gradientNoise(p * octave.waves + (k == 4 ? 0.5 : 0.0), octave.waves) * octave.waveShare;
  }
  float puffy = clamp((clamp(waves.x * 1.5 - 0.25, 0.0, 1.0) - (billows.x - 1.0)) / (2.0 - billows.x), 0.0, 1.0);
  gl_FragColor = vec4(puffy, billows.y, clamp((waves.y - 0.5) * 1.9 + 0.5, 0.0, 1.0), waves.x);
}
`;

const CLOUD_FRAGMENT = `
uniform sampler3D tNoise;
uniform vec3 uSun;
uniform vec2 uDrift;
uniform float uCover;
varying vec2 vUv;
const float EARTH = 42.0;
const float FLOOR = 1.05;
const float CEILING = 3.7;
const int STEPS = 72;

float reach(float up, float height) {
  float b = EARTH * up;
  return sqrt(b * b + 2.0 * EARTH * height + height * height) - b;
}
float altitude(vec3 p) { return length(p + vec3(0.0, EARTH, 0.0)) - EARTH; }
float remap(float v, float low, float high) { return clamp((v - low) / (high - low), 0.0, 1.0); }

float density(vec3 p, bool isFine) {
  float h = (altitude(p) - FLOOR) / (CEILING - FLOOR);
  if (h <= 0.0 || h >= 1.0) return 0.0;
  vec3 q = p + vec3(uDrift.x, 0.0, uDrift.y);
  float broad = texture(tNoise, vec3(q.xz * 0.052, 0.37)).b;
  float cover = smoothstep(0.74 - uCover * 0.5, 1.02 - uCover * 0.42, broad);
  if (cover <= 0.0) return 0.0;
  float crown = mix(0.2, 1.0, cover);
  float body = smoothstep(0.0, 0.05, h) * (1.0 - smoothstep(crown * 0.3, crown, h));
  float puffy = texture(tNoise, q * vec3(0.24, 0.27, 0.24)).r;
  float d = remap(puffy * mix(0.55, 1.0, body) * step(0.001, body), 0.93 - body * cover * 0.62, 1.0);
  if (!isFine || d <= 0.0) return d;
  float lumps = texture(tNoise, q * 0.42).g;
  float crumbs = texture(tNoise, q * 1.35).g;
  return clamp(remap(d, (1.0 - lumps) * 0.42 + (1.0 - crumbs) * 0.16, 0.7), 0.0, 1.0);
}

float lobe(float cosine, float g) { return (1.0 - g * g) / pow(1.0 + g * g - 2.0 * g * cosine, 1.5); }

float cirrus(vec3 dir) {
  vec2 p = (dir * reach(dir.y, 7.5)).xz * 0.05 + uDrift * 0.03;
  p += (vec2(texture(tNoise, vec3(p * 0.5, 0.1)).a, texture(tNoise, vec3(p * 0.5, 0.6)).a) - 0.5) * 1.1;
  float streaks = texture(tNoise, vec3(p.x * 0.5 + p.y * 0.2, p.y * 1.5, 0.8)).a * 0.65 + texture(tNoise, vec3(p.x * 0.9, p.y * 3.1, 0.2)).a * 0.35;
  float patches = smoothstep(0.42, 0.72, texture(tNoise, vec3(p * 0.35, 0.72)).b);
  return smoothstep(0.36, 0.72, streaks) * patches * 0.85;
}

void main() {
  float up = pow(vUv.y, 1.0 / 0.75);
  float angle = (vUv.x - 0.5) * 6.2831853;
  float flat_ = sqrt(max(0.0, 1.0 - up * up));
  vec3 dir = vec3(cos(angle) * flat_, up, sin(angle) * flat_);
  float from = reach(up, FLOOR);
  float to = min(reach(up, CEILING), from + 15.0);
  float stride = (to - from) / float(STEPS);
  float grain = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
  float t = from + stride * mix(0.35, 0.65, grain);
  float cosine = dot(dir, uSun);
  float phase = mix(lobe(cosine, 0.62), lobe(cosine, -0.15), 0.62);
  float clear = 1.0;
  float sunny = 0.0;
  float ambient = 0.0;
  float depth = 0.0;
  for (int i = 0; i < STEPS && clear > 0.01; i++) {
    vec3 p = dir * t;
    float d = density(p, true);
    if (d > 0.0) {
      float shade = 0.0;
      float hop = 0.09;
      float gone = hop * 0.5;
      for (int k = 0; k < 5; k++) {
        shade += density(p + uSun * gone, k < 2) * hop;
        gone += hop * 1.4;
        hop *= 1.75;
      }
      float optical = shade * 9.0;
      float glow = max(exp(-optical), exp(-optical * 0.22) * 0.62) * (1.0 - 0.55 * exp(-d * 9.0));
      float h = clamp((altitude(p) - FLOOR) / (CEILING - FLOOR), 0.0, 1.0);
      float kept = exp(-d * stride * 13.0);
      float share = clear * (1.0 - kept);
      sunny += share * glow * phase;
      ambient += share * mix(0.62, 1.0, smoothstep(0.0, 0.5, h)) * (0.7 + 0.3 * exp(-shade * 3.0));
      depth += share * t;
      clear *= kept;
    }
    t += stride;
  }
  float veil = cirrus(dir) * clear;
  sunny += veil * phase * 0.9;
  ambient += veil * 0.9;
  depth += veil * 7.0;
  clear -= veil;
  float cover = 1.0 - clear;
  float inverse = 1.0 / max(cover, 0.001);
  float away = 1.0 - exp(-max(0.0, depth * inverse - 3.0) * 0.075);
  gl_FragColor = vec4(sqrt(clamp(sunny * inverse * 0.5, 0.0, 1.0)), ambient * inverse, away, cover);
}
`;

export const SKY_GLSL = `
uniform sampler2D tCloudsFrom;
uniform sampler2D tCloudsTo;
uniform float uCloudBlend;
uniform vec3 uSunward;
uniform vec3 uZenith;
uniform vec3 uHorizon;
uniform vec3 uSunGlow;
uniform vec3 uSunOnClouds;
uniform vec3 uSkyOnClouds;
uniform vec3 uSkyMix;
uniform float uRainbow;

vec3 airTowards(vec3 dir) {
  float up = max(dir.y, 0.0);
  float facing = max(dot(normalize(vec3(dir.x, 0.0001, dir.z)), normalize(vec3(uSunward.x, 0.0, uSunward.z))), 0.0);
  float toSun = max(dot(dir, uSunward), 0.0);
  vec3 air = mix(uHorizon, uZenith, 1.0 - pow(1.0 - up, 2.6));
  float band = exp(-up * 5.5) * (0.25 + 0.75 * facing * facing);
  return mix(air, uSunGlow, clamp(band * uSkyMix.y + pow(toSun, 7.0) * (0.16 + 0.3 * uSkyMix.y) * uSkyMix.x, 0.0, 0.84));
}

float starField(vec3 dir) {
  vec3 axis = abs(dir);
  vec2 plane = axis.y > max(axis.x, axis.z) ? dir.xz / axis.y : axis.x > axis.z ? dir.zy / axis.x + 3.0 : dir.xy / axis.z + 7.0;
  float stars = 0.0;
  for (int k = 0; k < 2; k++) {
    vec2 grid = plane * (k == 0 ? 34.0 : 78.0);
    vec2 cell = floor(grid);
    float pick = hash(cell + float(k) * 31.0);
    vec2 spot = 0.25 + 0.5 * vec2(hash(cell + 5.3), hash(cell + 9.1));
    float size = k == 0 ? 0.075 : 0.1;
    float twinkle = 0.7 + 0.3 * sin(uTime * (1.0 + pick * 3.0) + pick * 60.0);
    stars += step(k == 0 ? 0.86 : 0.8, pick) * smoothstep(size, 0.0, length(fract(grid) - spot)) * twinkle * (k == 0 ? 1.7 : 0.7);
  }
  vec3 pole = normalize(vec3(0.62, 0.34, -0.7));
  vec3 east = normalize(cross(pole, vec3(0.0, 1.0, 0.0)));
  float aside = dot(dir, pole);
  vec2 flow = vec2(atan(dot(dir, cross(pole, east)), dot(dir, east)) * 2.0 + 9.0, aside * 3.0);
  float dust = vnoise(flow * 3.0 + 1.7) * 0.5 + vnoise(flow * 7.0) * 0.3 + vnoise(flow * 17.0) * 0.2;
  float lane = exp(-pow((aside + (dust - 0.5) * 0.12) * 4.6, 2.0));
  float river = smoothstep(0.3, 0.75, dust) * (1.0 - 0.6 * exp(-pow((aside + (dust - 0.5) * 0.3) * 16.0, 2.0)));
  return stars * (1.0 + lane) + lane * river * 0.1;
}

vec3 skyTowards(vec3 dir) {
  float up = max(dir.y, 0.0);
  float toSun = dot(dir, uSunward);
  vec3 sky = airTowards(dir);
  float isNight = uSkyMix.z;
  float isDay = uSkyMix.x;

  if (min(isNight - 0.02, max(up, toSun)) > 0.0) {
    sky += vec3(0.78, 0.86, 1.0) * starField(dir) * isNight * smoothstep(0.0, 0.25, up);
    vec3 across = normalize(cross(uSunward, vec3(0.0, 1.0, 0.0)));
    vec2 face = vec2(dot(dir, across), dot(dir, cross(across, uSunward))) / 0.034;
    float disc = smoothstep(1.02, 0.96, length(face)) * step(0.0, toSun);
    float seas = smoothstep(0.38, 0.66, vnoise(face * 1.7 + 11.0) * 0.65 + vnoise(face * 4.1 + 2.0) * 0.35);
    vec3 moon = vec3(1.0, 0.97, 0.88) * (1.12 - 0.34 * seas) * (1.0 - 0.22 * dot(face, face));
    sky = mix(sky, moon, disc * isNight);
    sky += vec3(0.5, 0.62, 0.85) * (pow(max(toSun, 0.0), 260.0) * 0.32 + pow(max(toSun, 0.0), 26.0) * 0.07) * isNight * (1.0 - disc);
  }
  float sun = smoothstep(0.99935, 0.9996, toSun);
  sky += uSunOnClouds * isDay * (sun * 5.0 + pow(max(toSun, 0.0), 1400.0) * 1.1 + pow(max(toSun, 0.0), 90.0) * 0.16);

  float fromBow = -dot(dir, normalize(uSunward * vec3(1.0, 0.3, 1.0)));
  float bow = (degrees(acos(clamp(fromBow, -1.0, 1.0))) - 40.1) / 2.0;
  vec3 bands = clamp(vec3(1.0 - abs(bow - 0.84) * 2.3, 1.0 - abs(bow - 0.52) * 2.6, 1.0 - abs(bow - 0.18) * 2.6), 0.0, 1.0);

  vec2 uv = vec2(atan(dir.z, dir.x) / 6.2831853 + 0.5, pow(up, 0.75));
  vec4 cloud = mix(textureLod(tCloudsFrom, uv, 0.0), textureLod(tCloudsTo, uv, 0.0), uCloudBlend);
  float wisp = vnoise(uv * vec2(900.0, 260.0)) * 0.6 + vnoise(uv * vec2(2100.0, 600.0)) * 0.4;
  float cover = smoothstep(0.0, 1.0, cloud.a + (wisp - 0.5) * 0.06 * cloud.a * (1.0 - cloud.a) * 4.0);
  float lit = cloud.r * cloud.r * (0.98 + wisp * 0.04);
  vec3 body = uSunOnClouds * lit * (3.0 + 0.9 * uSkyMix.y) + uSkyOnClouds * cloud.g;
  body = mix(body, airTowards(vec3(dir.x, 0.02, dir.z)), cloud.b * 0.72);
  vec3 behind = mix(sky, body, cover * smoothstep(0.004, 0.06, up));
  float strongest = max(bands.r, max(bands.g, bands.b));
  return mix(behind, bands / max(strongest, 0.01) + behind * 0.4, smoothstep(0.0, 1.0, strongest) * uRainbow * smoothstep(0.03, 0.42, up) * (1.0 - 0.6 * cover));
}
`;

export interface SkyState {
  readonly sunward: THREE.Vector3;
  readonly day: number;
  readonly rain: number;
  readonly rainbow: number;
  readonly timeSec: number;
  readonly isSeen: boolean;
}

interface Hue {
  readonly zenith: THREE.Color;
  readonly horizon: THREE.Color;
  readonly glow: THREE.Color;
  readonly sun: THREE.Color;
  readonly ambient: THREE.Color;
}

const hue = (zenith: number, horizon: number, glow: number, sun: number, ambient: number): Hue => ({
  zenith: new THREE.Color(zenith),
  horizon: new THREE.Color(horizon),
  glow: new THREE.Color(glow),
  sun: new THREE.Color(sun),
  ambient: new THREE.Color(ambient),
});
const NOON = hue(0x2f86e6, 0xc4e6f8, 0xfff1d2, 0xfff8ea, 0x86b1ec);
const DUSK = hue(0x3f5fb4, 0xf2b9a0, 0xff9a52, 0xffa468, 0x8f86bd);
const NIGHT = hue(0x0a1432, 0x24365f, 0x3c5788, 0x7f9bd0, 0x1b2748);
const STORM = hue(0x757c85, 0xb0b6ba, 0xc6cacc, 0xcdd1d3, 0x90979e);

function volume(): THREE.WebGL3DRenderTarget {
  const target = new THREE.WebGL3DRenderTarget(NOISE_SIZE, NOISE_SIZE, NOISE_SIZE, { depthBuffer: false });
  const { texture } = target;
  texture.minFilter = texture.magFilter = THREE.LinearFilter;
  texture.wrapS = texture.wrapT = texture.wrapR = THREE.RepeatWrapping;
  return target;
}

export class Sky {
  readonly uniforms = {
    tCloudsFrom: { value: null as THREE.Texture | null },
    tCloudsTo: { value: null as THREE.Texture | null },
    uCloudBlend: { value: 0 },
    uSunward: { value: new THREE.Vector3(0, 1, 0) },
    uZenith: { value: new THREE.Color() },
    uHorizon: { value: new THREE.Color() },
    uSunGlow: { value: new THREE.Color() },
    uSunOnClouds: { value: new THREE.Color() },
    uSkyOnClouds: { value: new THREE.Color() },
    uSkyMix: { value: new THREE.Vector3() },
    uRainbow: { value: 0 },
  };
  readonly #noise = volume();
  readonly #noiseMaterial = new THREE.ShaderMaterial({ uniforms: { uSlice: { value: 0 } }, vertexShader: PASS_THROUGH, fragmentShader: NOISE_FRAGMENT });
  readonly #domes: THREE.WebGLRenderTarget[];
  readonly #material: THREE.ShaderMaterial;
  readonly #quad: FullScreenQuad;
  #isOpen = false;
  #slice = 0;
  #tile = 0;
  #domesPainted = 0;

  constructor() {
    this.#domes = Array.from({ length: 3 }, () => {
      const dome = new THREE.WebGLRenderTarget(DOME.width, DOME.height, { depthBuffer: false });
      dome.texture.wrapS = THREE.RepeatWrapping;
      dome.scissorTest = true;
      return dome;
    });
    this.#material = new THREE.ShaderMaterial({
      uniforms: {
        tNoise: { value: this.#noise.texture },
        uSun: { value: new THREE.Vector3() },
        uDrift: { value: new THREE.Vector2() },
        uCover: { value: 0 },
      },
      vertexShader: PASS_THROUGH,
      fragmentShader: CLOUD_FRAGMENT,
      depthTest: false,
      depthWrite: false,
    });
    this.#quad = new FullScreenQuad(this.#material);
    this.#showDomes();
  }

  async open(renderer: SceneRenderer): Promise<void> {
    compileScreenMaterials(renderer, this.#domes[0]!, [this.#noiseMaterial, this.#material]);
    await whenProgramsReady(renderer);
    this.#isOpen = true;
  }

  update(renderer: SceneRenderer, state: SkyState): void {
    this.#mix(state);
    if (!this.#isOpen || (!state.isSeen && this.#domesPainted >= DOMES_SHOWN)) return;
    if (this.#slice < NOISE_SIZE) {
      this.#stirNoise(renderer);
      return;
    }
    if (this.#tile === 0) this.#look(state);
    const width = DOME.width / TILES.columns;
    const height = DOME.height / TILES.rows;
    this.#bake(renderer, this.#domes[2]!, (this.#tile % TILES.columns) * width, Math.floor(this.#tile / TILES.columns) * height, width, height);
    this.#tile = (this.#tile + 1) % TILE_COUNT;
    if (this.#tile === 0) {
      this.#domes.push(this.#domes.shift()!);
      this.#domesPainted += 1;
      this.#showDomes();
    }
    this.uniforms.uCloudBlend.value = this.#tile / TILE_COUNT;
  }

  shroud(color: THREE.Color, share: number): void {
    const { uZenith, uHorizon, uSunGlow, uSunOnClouds, uSkyOnClouds, uSkyMix } = this.uniforms;
    for (const { value } of [uZenith, uHorizon, uSunGlow, uSunOnClouds, uSkyOnClouds]) value.lerp(color, share);
    uSkyMix.value.multiplyScalar(1 - share);
  }

  dispose(): void {
    this.#noise.dispose();
    for (const dome of this.#domes) dome.dispose();
    this.#noiseMaterial.dispose();
    this.#material.dispose();
  }

  #showDomes(): void {
    this.uniforms.tCloudsFrom.value = this.#domes[0]!.texture;
    this.uniforms.tCloudsTo.value = this.#domes[1]!.texture;
  }

  #stirNoise(renderer: SceneRenderer): void {
    const before = renderer.getRenderTarget();
    this.#quad.material = this.#noiseMaterial;
    for (const last = this.#slice + SLICES_PER_FRAME; this.#slice < last; this.#slice += 1) {
      this.#noiseMaterial.uniforms.uSlice!.value = (this.#slice + 0.5) / NOISE_SIZE;
      renderer.setRenderTarget(this.#noise, this.#slice);
      this.#quad.render(renderer);
    }
    this.#quad.material = this.#material;
    renderer.setRenderTarget(before);
  }

  #look({ sunward, rain, timeSec }: SkyState): void {
    const { uSun, uDrift, uCover } = this.#material.uniforms;
    const sun = (uSun!.value as THREE.Vector3).copy(sunward);
    sun.y = Math.max(LOWEST_LIGHT, sun.y);
    sun.normalize();
    (uDrift!.value as THREE.Vector2).set(timeSec * DRIFT_KM_PER_SEC, timeSec * DRIFT_KM_PER_SEC * 0.35);
    uCover!.value = 0.74 + rain * 0.34;
  }

  #bake(renderer: SceneRenderer, dome: THREE.WebGLRenderTarget, x: number, y: number, width: number, height: number): void {
    const before = renderer.getRenderTarget();
    dome.scissor.set(x, y, width, height);
    renderer.setRenderTarget(dome);
    this.#quad.render(renderer);
    renderer.setRenderTarget(before);
  }

  #mix({ sunward, day, rain, rainbow }: SkyState): void {
    const u = this.uniforms;
    const dusk = THREE.MathUtils.smoothstep(day, 0.14, 0.42) * (1 - THREE.MathUtils.smoothstep(day, 0.5, 0.86));
    const storm = rain * (0.35 + day * 0.5);
    const blend = (into: THREE.Color, part: keyof Hue) =>
      into.copy(NIGHT[part]).lerp(NOON[part], THREE.MathUtils.smoothstep(day, 0.1, 0.8)).lerp(DUSK[part], dusk * 0.9).lerp(STORM[part], storm);
    blend(u.uZenith.value, "zenith");
    blend(u.uHorizon.value, "horizon");
    blend(u.uSunGlow.value, "glow");
    blend(u.uSunOnClouds.value, "sun");
    blend(u.uSkyOnClouds.value, "ambient");
    u.uSunward.value.copy(sunward);
    u.uSkyMix.value.set(
      THREE.MathUtils.smoothstep(day, 0.2, 0.45) * (1 - rain * 0.95),
      dusk * (1 - rain * 0.8),
      1 - THREE.MathUtils.smoothstep(day, 0.08, 0.36),
    );
    u.uRainbow.value = rainbow * RAINBOW_LIGHT * THREE.MathUtils.smoothstep(day, 0.4, 0.7);
  }
}
