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
}

const SKY_SPECS: Record<AtmospherePreset, SkyDomeSpec> = {
  day: {
    zenith: 0x3b82f6,
    horizon: 0xe0f2fe,
    ground: 0x2d4a35,
    sunColor: 0xfff5e0,
    sunDir: new THREE.Vector3(-0.65, 0.56, 0.52).normalize(),
    sunSize: 0.16,
    sunBoost: 4.5,
  },
  dusk: {
    zenith: 0x1e2554,
    horizon: 0xfb923c,
    ground: 0x1f1924,
    sunColor: 0xffa64d,
    sunDir: new THREE.Vector3(0.75, 0.22, 0.62).normalize(),
    sunSize: 0.2,
    sunBoost: 5.2,
  },
  rain: {
    zenith: 0x334155,
    horizon: 0x64748b,
    ground: 0x1e293b,
    sunColor: 0xcbd5e1,
    sunDir: new THREE.Vector3(-0.3, 0.72, 0.45).normalize(),
    sunSize: 0.35,
    sunBoost: 1.5,
  },
  night: {
    zenith: 0x030712,
    horizon: 0x122242,
    ground: 0x03050a,
    sunColor: 0x93c5fd,
    sunDir: new THREE.Vector3(-0.62, 0.52, -0.58).normalize(),
    sunSize: 0.14,
    sunBoost: 2.6,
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
      varying vec3 vDir;
      void main() {
        vec3 d = normalize(vDir);
        float up = clamp(d.y, 0.0, 1.0);
        float down = clamp(-d.y, 0.0, 1.0);
        vec3 col = mix(uHorizon, uZenith, pow(up, 0.58));
        col = mix(col, uGround, smoothstep(0.0, 0.35, down));
        float sunDot = max(dot(d, normalize(uSunDir)), 0.0);
        float halo = pow(sunDot, 14.0) * 0.35;
        float core = smoothstep(1.0 - uSunSize * 0.08, 1.0, sunDot) * uSunBoost;
        col += uSunColor * (halo + core);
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

const CrispGradeShader = {
  uniforms: {
    tDiffuse: { value: null as THREE.Texture | null },
    uShadowTint: { value: new THREE.Color(0xdbe8ff) },
    uHighlightTint: { value: new THREE.Color(0xfff7e8) },
    uContrast: { value: 1.05 },
    uSaturation: { value: 1.06 },
    uVignette: { value: 0.1 },
    uExposure: { value: 1.02 },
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
    uniform float uContrast;
    uniform float uSaturation;
    uniform float uVignette;
    uniform float uExposure;
    varying vec2 vUv;

    void main() {
      vec4 tex = texture2D(tDiffuse, vUv);
      vec3 col = tex.rgb * uExposure;

      float luma = dot(col, vec3(0.2126, 0.7152, 0.0722));
      float shadowMask = 1.0 - smoothstep(0.02, 0.38, luma);
      float highMask = smoothstep(0.36, 1.1, luma);

      col = mix(col, col * uShadowTint, shadowMask * 0.32);
      col = mix(col, col * uHighlightTint, highMask * 0.24);

      col = max((col - 0.18) * uContrast + 0.18, vec3(0.0));

      float postLuma = dot(col, vec3(0.2126, 0.7152, 0.0722));
      col = mix(vec3(postLuma), col, uSaturation);

      vec2 centered = (vUv - 0.5) * vec2(1.12, 1.0);
      float vig = smoothstep(0.98, 0.42, length(centered));
      col *= mix(1.0 - uVignette, 1.0, vig);

      gl_FragColor = vec4(col, tex.a);
    }
  `,
};

function createLightShaftTexture(): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 128;
  canvas.height = 256;
  const ctx = canvas.getContext("2d")!;
  const img = ctx.createImageData(128, 256);
  for (let y = 0; y < 256; y += 1) {
    const v = y / 255;
    const vFade = Math.pow(Math.sin(v * Math.PI), 1.6) * Math.pow(1 - v * 0.45, 1.3);
    for (let x = 0; x < 128; x += 1) {
      const u = (x / 127) * 2 - 1;
      const uFade = Math.exp(-u * u * 5.2);
      const a = Math.max(0, Math.min(255, Math.round(vFade * uFade * 255)));
      const idx = (y * 128 + x) * 4;
      img.data[idx] = 255;
      img.data[idx + 1] = 255;
      img.data[idx + 2] = 255;
      img.data[idx + 3] = a;
    }
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export interface AtmosphereStateInput {
  readonly dayFactor: number;
  readonly nightFactor: number;
  readonly duskFactor: number;
  readonly rainFactor: number;
  readonly sunDir: THREE.Vector3;
  readonly centerX: number;
  readonly centerZ: number;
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

  const shaftTex = createLightShaftTexture();
  const shaftMat = new THREE.MeshBasicMaterial({
    map: shaftTex,
    color: 0xfff3d4,
    transparent: true,
    opacity: 0.08,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const shaftGroup = new THREE.Group();
  const shaftGeo = new THREE.PlaneGeometry(6.8, 24);
  const shaftOffsets: Array<[number, number, number]> = [
    [-9, -5, 1.0],
    [1, -2, 1.15],
    [9, 4, 0.95],
  ];
  const shaftMeshes: THREE.Group[] = [];
  for (const [ox, oz, scaleW] of shaftOffsets) {
    const holder = new THREE.Group();
    const p1 = new THREE.Mesh(shaftGeo, shaftMat);
    holder.add(p1);
    holder.scale.set(scaleW, 1, scaleW);
    holder.userData.ox = ox;
    holder.userData.oz = oz;
    shaftGroup.add(holder);
    shaftMeshes.push(holder);
  }
  scene.add(shaftGroup);

  const rt = new THREE.WebGLRenderTarget(Math.max(1, width), Math.max(1, height), {
    type: THREE.HalfFloatType,
    samples: 4,
  });
  const composer = new EffectComposer(renderer, rt);
  const renderPass = new RenderPass(scene, camera);
  const bloomPass = new UnrealBloomPass(
    new THREE.Vector2(Math.max(1, width), Math.max(1, height)),
    0.1,
    0.26,
    1.18,
  );
  const gradePass = new ShaderPass(CrispGradeShader);
  const outputPass = new OutputPass();

  composer.addPass(renderPass);
  composer.addPass(bloomPass);
  composer.addPass(gradePass);
  composer.addPass(outputPass);

  const dayShadow = new THREE.Color(0xcbdcf7);
  const duskShadow = new THREE.Color(0x6e5c9e);
  const rainShadow = new THREE.Color(0x889eb8);
  const nightShadow = new THREE.Color(0x3a548a);

  const dayHigh = new THREE.Color(0xfff8eb);
  const duskHigh = new THREE.Color(0xffb56e);
  const rainHigh = new THREE.Color(0xe2ecf7);
  const nightHigh = new THREE.Color(0xc4dbff);

  const shaftDay = new THREE.Color(0xfff1cc);
  const shaftDusk = new THREE.Color(0xff9b4a);
  const shaftMoon = new THREE.Color(0x8bb6ff);

  const shadowCol = new THREE.Color();
  const highCol = new THREE.Color();
  const upVec = new THREE.Vector3(0, 1, 0);
  const dirNorm = new THREE.Vector3();
  const shaftQuat = new THREE.Quaternion();

  return {
    composer,
    apply({ dayFactor, nightFactor, duskFactor, rainFactor, sunDir, centerX, centerZ }) {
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
      bloomPass.threshold = 1.24 - nightWeight * 0.14 - duskFactor * 0.08;
      bloomPass.strength = 0.08 + nightWeight * 0.11 + duskFactor * 0.06;
      bloomPass.radius = 0.24 + nightWeight * 0.08;

      dirNorm.copy(sunDir).normalize();
      shaftQuat.setFromUnitVectors(upVec, dirNorm);
      shaftMat.color
        .copy(shaftMoon)
        .lerp(shaftDay, dayFactor)
        .lerp(shaftDusk, duskFactor * 0.85);
      const shaftStrength =
        (0.042 * dayFactor + 0.085 * duskFactor) * (1 - rainFactor * 0.85) * (1 - nightWeight);
      shaftMat.opacity = shaftStrength;
      shaftGroup.visible = shaftStrength > 0.01;
      if (shaftGroup.visible) {
        for (const holder of shaftMeshes) {
          const ox = holder.userData.ox as number;
          const oz = holder.userData.oz as number;
          holder.position.set(
            centerX + ox + dirNorm.x * 7.5,
            dirNorm.y * 7.5,
            centerZ + oz + dirNorm.z * 7.5,
          );
          holder.quaternion.copy(shaftQuat);
        }
      }

      shadowCol
        .copy(nightShadow)
        .lerp(dayShadow, dayFactor)
        .lerp(duskShadow, duskFactor * 0.72)
        .lerp(rainShadow, rainFactor * 0.68);
      highCol
        .copy(nightHigh)
        .lerp(dayHigh, dayFactor)
        .lerp(duskHigh, duskFactor * 0.78)
        .lerp(rainHigh, rainFactor * 0.55);

      const u = gradePass.uniforms;
      (u.uShadowTint!.value as THREE.Color).copy(shadowCol);
      (u.uHighlightTint!.value as THREE.Color).copy(highCol);
      u.uContrast!.value = 1.06 + duskFactor * 0.05 + nightWeight * 0.06 - rainFactor * 0.02;
      u.uSaturation!.value = 1.07 + duskFactor * 0.09 + nightWeight * 0.05 - rainFactor * 0.1;
      u.uVignette!.value = 0.09 + duskFactor * 0.05 + nightWeight * 0.11 + rainFactor * 0.05;
      u.uExposure!.value = 1.03 + dayFactor * 0.04 + duskFactor * 0.04;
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
      scene.remove(shaftGroup);
      shaftGeo.dispose();
      shaftMat.dispose();
      shaftTex.dispose();
      composer.dispose();
      rt.dispose();
      for (const target of Object.values(envTargets)) {
        target.dispose();
      }
      pmrem.dispose();
    },
  };
}
