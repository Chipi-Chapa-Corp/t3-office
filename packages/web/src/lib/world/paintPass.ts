import * as THREE from "three";
import type { SceneRenderer } from "../render/gl/sceneRenderer.ts";
import { FullScreenQuad, Pass } from "../render/gl/screenPasses.ts";
import { BEAM_GLSL, beamUniforms } from "./beam.ts";
import type { LightField } from "./lightField.ts";
import { type Sky, SKY_GLSL } from "./sky.ts";
import { THEME } from "./theme.ts";

export function enableLitChannel(): () => void {
  const chunk = THREE.ShaderChunk;
  const original = {
    lights_physical_pars_fragment: chunk.lights_physical_pars_fragment,
    lights_lambert_pars_fragment: chunk.lights_lambert_pars_fragment,
    opaque_fragment: chunk.opaque_fragment,
  };
  const luminance = "styleLit += dot( irradiance, vec3( 0.2126, 0.7152, 0.0722 ) );";
  const irradiance = "vec3 irradiance = dotNL * directLight.color;";
  const patch = (source: string, signature: string) =>
    source.replace(signature, `float styleLit = 0.0;\n${signature}`).replace(irradiance, `${irradiance}\n\t${luminance}`);
  chunk.lights_physical_pars_fragment = patch(chunk.lights_physical_pars_fragment, "void RE_Direct_Physical(");
  chunk.lights_lambert_pars_fragment = patch(chunk.lights_lambert_pars_fragment, "void RE_Direct_Lambert(");
  chunk.opaque_fragment = `${chunk.opaque_fragment}
#if defined( OPAQUE ) && ( defined( STANDARD ) || defined( LAMBERT ) )
\tgl_FragColor.a = clamp( styleLit * 0.42, 0.0, 1.0 );
#endif`;
  return () => Object.assign(chunk, original);
}

export const LAMPLIGHT_GLSL = `
const float MOONLIGHT = 0.09;
vec3 lamplight(vec3 col, float bright, vec3 glow, float amber, float lit) {
  return (mix(col, vec3(bright), amber * 0.7) * 5.2 + glow * bright * 0.8 + 0.012) * glow * MOONLIGHT / max(MOONLIGHT, lit);
}
`;

const FRAGMENT = `
uniform sampler2D tDiffuse;
uniform sampler2D tDepth;
uniform sampler2D tGlow;
uniform vec3 uBackdrop;
uniform vec4 uGlowArea;
uniform vec2 uTexel;
uniform float uNear;
uniform float uFar;
uniform float uPixelWorld;
uniform float uLine;
uniform mat4 uInvProjection;
uniform mat4 uCameraWorld;
uniform vec3 uInk;
uniform vec3 uShadowTint;
uniform vec3 uLightTint;
uniform float uNight;
uniform float uHazeStart;
uniform float uTime;
uniform vec4 uFx;
varying vec2 vUv;

float depthAt(vec2 uv) { return texture2D(tDepth, uv).x; }
vec3 viewPosition(vec2 uv, float d) {
  vec4 p = uInvProjection * vec4(vec3(uv, d) * 2.0 - 1.0, 1.0);
  return p.xyz / p.w;
}
float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float vnoise(vec2 p) {
  vec2 i = floor(p); vec2 f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
}

${SKY_GLSL}
${BEAM_GLSL}
${LAMPLIGHT_GLSL}
void main() {
  vec4 tex = texture2D(tDiffuse, vUv);
  vec3 col = tex.rgb;
  float d = depthAt(vUv);
  if (d > 0.99999) {
    vec3 sky = skyTowards(normalize(mat3(uCameraWorld) * viewPosition(vUv, 1.0)));
    gl_FragColor = vec4(max(col + (sky - uBackdrop) * (1.0 - tex.a), 0.0), 1.0);
    return;
  }
  float dist = (uNear * uFar) / (uFar - d * (uFar - uNear));
  float px = dist * uPixelWorld;

  vec2 o = uTexel * uLine;
  float dl = depthAt(vUv - vec2(o.x, 0.0));
  float dr = depthAt(vUv + vec2(o.x, 0.0));
  float du = depthAt(vUv + vec2(0.0, o.y));
  float dd = depthAt(vUv - vec2(0.0, o.y));
  float toWorld = dist * dist * (uFar - uNear) / (uFar * uNear);
  float jump = max(abs(dl + dr - 2.0 * d), abs(du + dd - 2.0 * d)) * toWorld;

  vec3 vp = viewPosition(vUv, d);
  vec3 ex = abs(dl - d) < abs(dr - d) ? vp - viewPosition(vUv - vec2(o.x, 0.0), dl) : viewPosition(vUv + vec2(o.x, 0.0), dr) - vp;
  vec3 ey = abs(dd - d) < abs(du - d) ? vp - viewPosition(vUv - vec2(0.0, o.y), dd) : viewPosition(vUv + vec2(0.0, o.y), du) - vp;
  vec3 vn = normalize(cross(ex, ey));
  vec3 wp = (uCameraWorld * vec4(vp, 1.0)).xyz;
  vec3 wn = mat3(uCameraWorld) * vn;

  float occ = 0.0;
  float ign = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) * 6.2831;
  for (int i = 0; i < AO_TAPS; i++) {
    float fi = float(i) + 0.5;
    float a = fi * 2.39996 + ign;
    float r = sqrt(fi / float(AO_TAPS)) * 0.6 / px;
    vec2 suv = vUv + vec2(cos(a), sin(a)) * r * uTexel;
    vec3 sp = viewPosition(suv, depthAt(suv)) - vp;
    float len = length(sp);
    occ += max(0.0, dot(sp, vn) / max(len, 0.001) - 0.16) * smoothstep(1.2, 0.25, len);
  }
  float ao = clamp(occ / float(AO_TAPS) * 1.8, 0.0, 1.0);
  float lit = tex.a;

  vec2 surf = abs(wn.y) > 0.62 ? wp.xz : (abs(wn.x) > abs(wn.z) ? wp.zy : wp.xy);
  float wash = vnoise(surf * 0.9) * 0.6 + vnoise(surf * 3.1) * 0.4;
  float sunny = smoothstep(0.1, 0.55, lit + (wash - 0.5) * 0.16);
  vec3 cool = col * mix(vec3(1.0), uShadowTint * 1.6, 0.4);
  vec3 warm = col * mix(vec3(1.0), uLightTint * 1.04, 0.6);
  col = mix(cool, warm, sunny);
  col *= 0.955 + wash * 0.09;
  col = mix(col, col * vec3(0.46, 0.45, 0.5), ao * 0.8);

  vec2 glowUv = (wp.xz - uGlowArea.xy) * uGlowArea.zw;
  vec3 glow = texture2D(tGlow, glowUv).rgb;
  float amber = max(0.0, 1.0 - glow.b / max(glow.r, 0.001));
  glow *= exp(-max(0.0, wp.y - 0.4) * 0.42) * (0.75 + 0.25 * wn.y);
  glow += beamAt(wp, wn);
  float bright = dot(col, vec3(0.2126, 0.7152, 0.0722));
  float moonlit = uNight * exp(-bright * 9.0 - max(glow.r, glow.b) * 5.0);
  col = mix(col, vec3(0.8, 1.35, 1.9) * bright + col * 0.6, moonlit * 0.75);
  col += lamplight(col, bright, glow, amber, lit) * uNight * (1.0 - ao * 0.5);

  float edge = smoothstep(0.3, 0.85, jump) * (1.0 - smoothstep(48.0, 105.0, dist));
  col = mix(col, col * uInk * 1.9, edge * 0.5);
  float haze = smoothstep(uHazeStart, uHazeStart + 130.0, dist) * 0.72 + smoothstep(170.0, 285.0, dist) * 0.28;
  vec3 sight = wp - uCameraWorld[3].xyz;
  col = mix(col, airTowards(normalize(vec3(sight.x, length(sight.xz) * 0.04, sight.z))), haze);
  if (uFx.x > 0.001) {
    float lum = dot(col, vec3(0.2126, 0.7152, 0.0722));
    float scan = 0.88 + 0.12 * sin(gl_FragCoord.y * 1.6 + uTime * 8.0);
    col = mix(col, vec3(0.06, 1.08, 0.28) * lum * 1.25 * scan, uFx.x * 0.86);
  }
  if (uFx.y > 0.001) {
    float halo = exp(-length(vUv - vec2(0.5)) * 2.1);
    col = mix(col, col * vec3(1.22, 1.04, 0.62) + vec3(0.32, 0.22, 0.03) * halo, uFx.y * 0.85);
  }
  if (uFx.z > 0.001) {
    float gray = dot(col, vec3(0.299, 0.587, 0.114));
    float vig = smoothstep(0.95, 0.25, length(vUv - vec2(0.5)));
    col = mix(col, vec3(gray) * (0.45 + 0.55 * vig), uFx.z * 0.88);
  }
  if (uFx.w > 0.001) {
    vec3 neon = 0.55 + 0.45 * cos(uTime * 3.5 + vUv.xyx * 3.0 + vec3(0.0, 2.0, 4.0));
    col = mix(col, col * (0.85 + neon * 0.45), uFx.w * 0.42);
  }
  gl_FragColor = vec4(max(col, 0.0), 1.0);
}
`;

export class PaintPass extends Pass {
  readonly #camera: THREE.PerspectiveCamera;
  readonly material: THREE.ShaderMaterial;
  readonly #quad: FullScreenQuad;

  constructor(camera: THREE.PerspectiveCamera, light: LightField, sky: Sky, backdrop: THREE.Color) {
    super();
    this.#camera = camera;
    this.material = new THREE.ShaderMaterial({
      defines: { AO_TAPS: 7 },
      uniforms: {
        tDiffuse: { value: null },
        tDepth: { value: null },
        tGlow: { value: light.texture },
        uBackdrop: { value: backdrop },
        uGlowArea: { value: light.area },
        uTexel: { value: new THREE.Vector2() },
        uNear: { value: camera.near },
        uFar: { value: camera.far },
        uPixelWorld: { value: 0 },
        uLine: { value: 1 },
        uInvProjection: { value: camera.projectionMatrixInverse },
        uCameraWorld: { value: camera.matrixWorld },
        uInk: { value: new THREE.Color(THEME.ink) },
        uShadowTint: { value: new THREE.Color(THEME.shadowTint) },
        uLightTint: { value: new THREE.Color(THEME.lightTint) },
        uNight: { value: 0 },
        uHazeStart: { value: 0 },
        uTime: { value: 0 },
        uFx: { value: new THREE.Vector4(0, 0, 0, 0) },
        ...sky.uniforms,
        ...beamUniforms,
      },
      vertexShader: "varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }",
      fragmentShader: FRAGMENT,
      depthTest: false,
      depthWrite: false,
      toneMapped: false,
    });
    this.#quad = new FullScreenQuad(this.material);
  }

  setAir(night: number, hazeStart: number, timeSec: number): void {
    const u = this.material.uniforms;
    u.uNight!.value = night;
    u.uHazeStart!.value = hazeStart;
    u.uTime!.value = timeSec;
  }

  darken(night: number): void {
    this.material.uniforms.uNight!.value = night;
  }

  setFx(matrix: number, golden: number, wasted: number, chaos: number): void {
    (this.material.uniforms.uFx!.value as THREE.Vector4).set(matrix, golden, wasted, chaos);
  }

  override render(renderer: SceneRenderer, writeBuffer: THREE.WebGLRenderTarget, readBuffer: THREE.WebGLRenderTarget): void {
    const u = this.material.uniforms;
    const { width, height } = readBuffer;
    (u.uTexel!.value as THREE.Vector2).set(1 / width, 1 / height);
    u.uPixelWorld!.value = (2 * Math.tan(THREE.MathUtils.degToRad(this.#camera.fov) / 2)) / height;
    u.uNear!.value = this.#camera.near;
    u.uLine!.value = Math.max(1, height / 900);
    u.tDiffuse!.value = readBuffer.texture;
    u.tDepth!.value = readBuffer.depthTexture;
    renderer.setRenderTarget(this.renderToScreen ? null : writeBuffer);
    this.#quad.render(renderer);
  }

  override dispose(): void {
    this.material.dispose();
  }
}
