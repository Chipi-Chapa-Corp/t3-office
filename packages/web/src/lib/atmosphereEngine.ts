import * as THREE from "three";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { OutputPass } from "three/examples/jsm/postprocessing/OutputPass.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { ShaderPass } from "three/examples/jsm/postprocessing/ShaderPass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";

export type AtmospherePreset = "day" | "dusk" | "rain" | "night";

interface SkyDomeSpec {
  readonly zenith: number;
  readonly horizon: number;
  readonly ground: number;
  readonly sunColor: number;
  readonly sunDir: THREE.Vector3;
  readonly sunSize: number;
  readonly sunBoost: number;
  readonly stars: number;
}

const SKY_SPECS: Record<AtmospherePreset, SkyDomeSpec> = {
  day: {
    zenith: 0x3b82f6,
    horizon: 0xdbeafe,
    ground: 0x2d4a35,
    sunColor: 0xfff3d6,
    sunDir: new THREE.Vector3(-0.65, 0.56, 0.52).normalize(),
    sunSize: 0.16,
    sunBoost: 6.0,
    stars: 0,
  },
  dusk: {
    zenith: 0x1e1b4b,
    horizon: 0xf97316,
    ground: 0x1c1420,
    sunColor: 0xffa94d,
    sunDir: new THREE.Vector3(0.75, 0.22, 0.62).normalize(),
    sunSize: 0.22,
    sunBoost: 7.5,
    stars: 0.15,
  },
  rain: {
    zenith: 0x334155,
    horizon: 0x64748b,
    ground: 0x1e293b,
    sunColor: 0xcbd5e1,
    sunDir: new THREE.Vector3(-0.3, 0.72, 0.45).normalize(),
    sunSize: 0.35,
    sunBoost: 1.8,
    stars: 0,
  },
  night: {
    zenith: 0x020617,
    horizon: 0x0f1d3a,
    ground: 0x02040a,
    sunColor: 0x93c5fd,
    sunDir: new THREE.Vector3(-0.62, 0.52, -0.58).normalize(),
    sunSize: 0.14,
    sunBoost: 3.4,
    stars: 1.0,
  },
};

function generateSkyEnvTexture(pmrem: THREE.PMREMGenerator, spec: SkyDomeSpec): THREE.WebGLRenderTarget {
  const skyScene = new THREE.Scene();
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      uZenith: { value: new THREE.Color(spec.zenith) },
      uHorizon: { value: new THREE.Color(spec.horizon) },
      uGround: { value: new THREE.Color(spec.ground) },
      uSunColor: { value: new THREE.Color(spec.sunColor) },
      uSunDir: { value: spec.sunDir.clone() },
      uSunSize: { value: spec.sunSize },
      uSunBoost: { value: spec.sunBoost },
      uStars: { value: spec.stars },
    },
    vertexShader: `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform vec3 uZenith;
      uniform vec3 uHorizon;
      uniform vec3 uGround;
      uniform vec3 uSunColor;
      uniform vec3 uSunDir;
      uniform float uSunSize;
      uniform float uSunBoost;
      uniform float uStars;
      varying vec3 vDir;
      void main() {
        vec3 d = normalize(vDir);
        float up = clamp(d.y, 0.0, 1.0);
        float down = clamp(-d.y, 0.0, 1.0);
        vec3 col = mix(uHorizon, uZenith, pow(up, 0.58));
        col = mix(col, uGround, smoothstep(0.0, 0.35, down));
        float sunDot = max(dot(d, normalize(uSunDir)), 0.0);
        float halo = pow(sunDot, 12.0) * 0.45;
        float core = smoothstep(1.0 - uSunSize * 0.08, 1.0, sunDot) * uSunBoost;
        col += uSunColor * (halo + core);
        if (uStars > 0.01 && d.y > 0.1) {
          vec3 grid = floor(d * 60.0);
          float h = fract(sin(dot(grid, vec3(12.9898, 78.233, 45.164))) * 43758.5453);
          float star = smoothstep(0.992, 0.999, h) * uStars * 1.4;
          col += vec3(0.85, 0.92, 1.0) * star;
        }
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  const dome = new THREE.Mesh(new THREE.SphereGeometry(20, 24, 16), skyMat);
  skyScene.add(dome);
  const rt = pmrem.fromScene(skyScene, 0.035);
  dome.geometry.dispose();
  skyMat.dispose();
  return rt;
}

const CinematicGradeShader = {
  uniforms: {
    tDiffuse: { value: null as THREE.Texture | null },
    uShadowTint: { value: new THREE.Color(0xdbe8ff) },
    uHighlightTint: { value: new THREE.Color(0xfff5e0) },
    uGlowColor: { value: new THREE.Color(0xffe7b8) },
    uGlowStrength: { value: 0.12 },
    uContrast: { value: 1.06 },
    uSaturation: { value: 1.08 },
    uVignette: { value: 0.18 },
    uExposure: { value: 1.0 },
  },
  vertexShader: `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: `
    uniform sampler2D tDiffuse;
    uniform vec3 uShadowTint;
    uniform vec3 uHighlightTint;
    uniform vec3 uGlowColor;
    uniform float uGlowStrength;
    uniform float uContrast;
    uniform float uSaturation;
    uniform float uVignette;
    uniform float uExposure;
    varying vec2 vUv;

    void main() {
      vec4 tex = texture2D(tDiffuse, vUv);
      vec3 col = tex.rgb * uExposure;

      float luma = dot(col, vec3(0.2126, 0.7152, 0.0722));
      float shadowMask = 1.0 - smoothstep(0.02, 0.42, luma);
      float highMask = smoothstep(0.32, 1.15, luma);

      col = mix(col, col * uShadowTint, shadowMask * 0.42);
      col = mix(col, col * uHighlightTint, highMask * 0.34);

      col = max((col - 0.18) * uContrast + 0.18, vec3(0.0));

      float postLuma = dot(col, vec3(0.2126, 0.7152, 0.0722));
      col = mix(vec3(postLuma), col, uSaturation);

      float cornerDist = length((vUv - vec2(0.14, 0.92)) * vec2(1.15, 0.9));
      float cornerGlow = smoothstep(0.95, 0.0, cornerDist) * uGlowStrength;
      col += uGlowColor * cornerGlow;

      vec2 centered = (vUv - 0.5) * vec2(1.18, 1.0);
      float vig = smoothstep(0.92, 0.32, length(centered));
      col *= mix(1.0 - uVignette, 1.0, vig);

      gl_FragColor = vec4(col, tex.a);
    }
  `,
};

export interface AtmosphereStateInput {
  readonly dayFactor: number;
  readonly nightFactor: number;
  readonly duskFactor: number;
  readonly rainFactor: number;
}

export interface ProductionAtmospherePipeline {
  readonly composer: EffectComposer;
  apply(state: AtmosphereStateInput): void;
  resize(width: number, height: number): void;
  render(): void;
  dispose(): void;
}

export function createProductionAtmospherePipeline(
  renderer: THREE.WebGLRenderer,
  scene: THREE.Scene,
  camera: THREE.Camera,
  width: number,
  height: number,
): ProductionAtmospherePipeline {
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envTargets: Record<AtmospherePreset, THREE.WebGLRenderTarget> = {
    day: generateSkyEnvTexture(pmrem, SKY_SPECS.day),
    dusk: generateSkyEnvTexture(pmrem, SKY_SPECS.dusk),
    rain: generateSkyEnvTexture(pmrem, SKY_SPECS.rain),
    night: generateSkyEnvTexture(pmrem, SKY_SPECS.night),
  };
  let activeEnv: AtmospherePreset = "day";
  scene.environment = envTargets.day.texture;

  const rt = new THREE.WebGLRenderTarget(Math.max(1, width), Math.max(1, height), {
    type: THREE.HalfFloatType,
    samples: 4,
  });
  const composer = new EffectComposer(renderer, rt);
  const renderPass = new RenderPass(scene, camera);
  const bloomPass = new UnrealBloomPass(
    new THREE.Vector2(Math.max(1, width), Math.max(1, height)),
    0.22,
    0.58,
    0.92,
  );
  const gradePass = new ShaderPass(CinematicGradeShader);
  const outputPass = new OutputPass();

  composer.addPass(renderPass);
  composer.addPass(bloomPass);
  composer.addPass(gradePass);
  composer.addPass(outputPass);

  const dayShadow = new THREE.Color(0xc4daf8);
  const duskShadow = new THREE.Color(0x523b8a);
  const rainShadow = new THREE.Color(0x708ba8);
  const nightShadow = new THREE.Color(0x28437a);

  const dayHigh = new THREE.Color(0xfff4dd);
  const duskHigh = new THREE.Color(0xffa95c);
  const rainHigh = new THREE.Color(0xd5e4f5);
  const nightHigh = new THREE.Color(0xb8d4ff);

  const dayGlow = new THREE.Color(0xffe6b3);
  const duskGlow = new THREE.Color(0xff7e33);
  const rainGlow = new THREE.Color(0x6482a3);
  const nightGlow = new THREE.Color(0x3b67b5);

  const shadowCol = new THREE.Color();
  const highCol = new THREE.Color();
  const glowCol = new THREE.Color();

  return {
    composer,
    apply({ dayFactor, nightFactor, duskFactor, rainFactor }) {
      let desiredEnv: AtmospherePreset = "day";
      if (rainFactor > 0.48) {
        desiredEnv = "rain";
      } else if (nightFactor > 0.68) {
        desiredEnv = "night";
      } else if (duskFactor > 0.52) {
        desiredEnv = "dusk";
      }
      if (desiredEnv !== activeEnv) {
        activeEnv = desiredEnv;
        scene.environment = envTargets[desiredEnv].texture;
      }

      const nightWeight = nightFactor * nightFactor;
      bloomPass.threshold = 0.96 - nightWeight * 0.22 - duskFactor * 0.12 - rainFactor * 0.12;
      bloomPass.strength = 0.14 + nightWeight * 0.34 + duskFactor * 0.16 + rainFactor * 0.12;
      bloomPass.radius = 0.46 + nightWeight * 0.22 + duskFactor * 0.1;

      shadowCol
        .copy(nightShadow)
        .lerp(dayShadow, dayFactor)
        .lerp(duskShadow, duskFactor * 0.78)
        .lerp(rainShadow, rainFactor * 0.72);
      highCol
        .copy(nightHigh)
        .lerp(dayHigh, dayFactor)
        .lerp(duskHigh, duskFactor * 0.85)
        .lerp(rainHigh, rainFactor * 0.62);
      glowCol
        .copy(nightGlow)
        .lerp(dayGlow, dayFactor)
        .lerp(duskGlow, duskFactor * 0.88)
        .lerp(rainGlow, rainFactor * 0.65);

      const u = gradePass.uniforms;
      (u.uShadowTint!.value as THREE.Color).copy(shadowCol);
      (u.uHighlightTint!.value as THREE.Color).copy(highCol);
      (u.uGlowColor!.value as THREE.Color).copy(glowCol);
      u.uGlowStrength!.value =
        0.13 * dayFactor * (1 - rainFactor * 0.6) +
        0.24 * duskFactor +
        0.11 * nightWeight +
        0.06 * rainFactor;
      u.uContrast!.value = 1.07 + duskFactor * 0.06 + nightWeight * 0.09 - rainFactor * 0.03;
      u.uSaturation!.value = 1.08 + duskFactor * 0.12 + nightWeight * 0.08 - rainFactor * 0.12;
      u.uVignette!.value = 0.16 + duskFactor * 0.08 + nightWeight * 0.18 + rainFactor * 0.09;
      u.uExposure!.value = 1.02 + dayFactor * 0.04 + duskFactor * 0.05;
    },
    resize(w: number, h: number) {
      const rw = Math.max(1, w);
      const rh = Math.max(1, h);
      composer.setSize(rw, rh);
      bloomPass.resolution.set(rw, rh);
    },
    render() {
      composer.render();
    },
    dispose() {
      composer.dispose();
      rt.dispose();
      for (const target of Object.values(envTargets)) {
        target.dispose();
      }
      pmrem.dispose();
    },
  };
}
