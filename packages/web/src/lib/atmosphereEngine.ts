import * as THREE from "three";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { OutputPass } from "three/examples/jsm/postprocessing/OutputPass.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { ShaderPass } from "three/examples/jsm/postprocessing/ShaderPass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";

function generateArchitecturalSkyEnv(pmrem: THREE.PMREMGenerator): THREE.WebGLRenderTarget {
  const skyScene = new THREE.Scene();
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      uZenith: { value: new THREE.Color(0x6b93c4) },
      uHorizon: { value: new THREE.Color(0xe6f0fa) },
      uGround: { value: new THREE.Color(0x363e47) },
      uSunColor: { value: new THREE.Color(0xfff9f0) },
      uSunDir: { value: new THREE.Vector3(-0.48, 0.68, 0.55).normalize() },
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
      varying vec3 vDir;
      void main() {
        vec3 d = normalize(vDir);
        float up = clamp(d.y, 0.0, 1.0);
        float down = clamp(-d.y, 0.0, 1.0);
        vec3 col = mix(uHorizon, uZenith, pow(up, 0.56));
        col = mix(col, uGround, smoothstep(0.0, 0.36, down));
        float sunDot = max(dot(d, normalize(uSunDir)), 0.0);
        float halo = pow(sunDot, 12.0) * 0.28;
        float core = smoothstep(0.96, 1.0, sunDot) * 2.1;
        col += uSunColor * (halo + core);
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  const dome = new THREE.Mesh(new THREE.SphereGeometry(20, 24, 16), skyMat);
  skyScene.add(dome);
  const rt = pmrem.fromScene(skyScene, 0.04);
  dome.geometry.dispose();
  skyMat.dispose();
  return rt;
}

const CrispGradeShader = {
  uniforms: {
    tDiffuse: { value: null as THREE.Texture | null },
    uShadowTint: { value: new THREE.Color(0xd2e1f5) },
    uHighlightTint: { value: new THREE.Color(0xfffaf0) },
    uContrast: { value: 1.04 },
    uSaturation: { value: 1.05 },
    uVignette: { value: 0.07 },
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

      col = mix(col, col * uShadowTint, shadowMask * 0.26);
      col = mix(col, col * uHighlightTint, highMask * 0.22);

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
  const envTarget = generateArchitecturalSkyEnv(pmrem);
  scene.environment = envTarget.texture;

  const rt = new THREE.WebGLRenderTarget(Math.max(1, width), Math.max(1, height), {
    type: THREE.HalfFloatType,
    samples: 4,
  });
  const composer = new EffectComposer(renderer, rt);
  const renderPass = new RenderPass(scene, camera);
  const bloomPass = new UnrealBloomPass(
    new THREE.Vector2(Math.max(1, width), Math.max(1, height)),
    0.06,
    0.24,
    1.26,
  );
  const gradePass = new ShaderPass(CrispGradeShader);
  const outputPass = new OutputPass();

  composer.addPass(renderPass);
  composer.addPass(bloomPass);
  composer.addPass(gradePass);
  composer.addPass(outputPass);

  const dayShadow = new THREE.Color(0xd2e1f5);
  const duskShadow = new THREE.Color(0x8a97ba);
  const rainShadow = new THREE.Color(0x9cb1c8);
  const nightShadow = new THREE.Color(0x5c75a6);

  const dayHigh = new THREE.Color(0xfffaf0);
  const duskHigh = new THREE.Color(0xffe2be);
  const rainHigh = new THREE.Color(0xe6eff8);
  const nightHigh = new THREE.Color(0xd6e6ff);

  const shadowCol = new THREE.Color();
  const highCol = new THREE.Color();

  return {
    composer,
    apply({ dayFactor, nightFactor, duskFactor, rainFactor }) {
      const nightWeight = nightFactor * nightFactor;
      bloomPass.threshold = 1.26 - nightWeight * 0.12;
      bloomPass.strength = 0.06 + nightWeight * 0.09;
      bloomPass.radius = 0.24 + nightWeight * 0.06;

      shadowCol
        .copy(nightShadow)
        .lerp(dayShadow, dayFactor)
        .lerp(duskShadow, duskFactor * 0.72)
        .lerp(rainShadow, rainFactor * 0.62);
      highCol
        .copy(nightHigh)
        .lerp(dayHigh, dayFactor)
        .lerp(duskHigh, duskFactor * 0.78)
        .lerp(rainHigh, rainFactor * 0.52);

      const u = gradePass.uniforms;
      (u.uShadowTint!.value as THREE.Color).copy(shadowCol);
      (u.uHighlightTint!.value as THREE.Color).copy(highCol);
      u.uContrast!.value = 1.04 + duskFactor * 0.03 + nightWeight * 0.03 - rainFactor * 0.02;
      u.uSaturation!.value = 1.04 + duskFactor * 0.06 + nightWeight * 0.02 - rainFactor * 0.08;
      u.uVignette!.value = 0.07 + duskFactor * 0.03 + nightWeight * 0.06 + rainFactor * 0.03;
      u.uExposure!.value = 1.03 + dayFactor * 0.03 + duskFactor * 0.02;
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
      envTarget.dispose();
      pmrem.dispose();
    },
  };
}
