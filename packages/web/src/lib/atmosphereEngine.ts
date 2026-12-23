import * as THREE from "three";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { FullScreenQuad, Pass } from "three/examples/jsm/postprocessing/Pass.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { ShaderPass } from "three/examples/jsm/postprocessing/ShaderPass.js";

function generateArchitecturalSkyEnv(pmrem: THREE.PMREMGenerator): THREE.WebGLRenderTarget {
  const skyScene = new THREE.Scene();
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      uZenith: { value: new THREE.Color(0x52b2fa) },
      uHorizon: { value: new THREE.Color(0xd2f0ff) },
      uGround: { value: new THREE.Color(0x889984) },
      uSunColor: { value: new THREE.Color(0xfffaf0) },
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

class FastBloomPass extends Pass {
  threshold: number;
  strength: number;
  radius: number;

  readonly #nMips = 2;
  readonly #brightRT: THREE.WebGLRenderTarget;
  readonly #hRTs: THREE.WebGLRenderTarget[] = [];
  readonly #vRTs: THREE.WebGLRenderTarget[] = [];
  readonly #highPassMat: THREE.ShaderMaterial;
  readonly #blurMats: THREE.ShaderMaterial[] = [];
  readonly #compositeMat: THREE.ShaderMaterial;
  readonly #fsQuad: FullScreenQuad;

  constructor(width: number, height: number, strength: number, radius: number, threshold: number) {
    super();
    this.strength = strength;
    this.radius = radius;
    this.threshold = threshold;
    this.needsSwap = false;

    const rtOpts: THREE.RenderTargetOptions = {
      type: THREE.HalfFloatType,
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      depthBuffer: false,
      stencilBuffer: false,
    };

    let resX = Math.max(1, Math.floor(width * 0.25));
    let resY = Math.max(1, Math.floor(height * 0.25));
    this.#brightRT = new THREE.WebGLRenderTarget(resX, resY, rtOpts);

    const kernelConfigs = [
      { radius: 5, sigma: 1.8 },
      { radius: 7, sigma: 2.6 },
    ] as const;
    for (let i = 0; i < this.#nMips; i += 1) {
      const rth = new THREE.WebGLRenderTarget(resX, resY, rtOpts);
      const rtv = new THREE.WebGLRenderTarget(resX, resY, rtOpts);
      this.#hRTs.push(rth);
      this.#vRTs.push(rtv);
      const cfg = kernelConfigs[i]!;
      this.#blurMats.push(this.#createBlurMaterial(cfg.radius, cfg.sigma, resX, resY));
      resX = Math.max(1, Math.floor(resX * 0.5));
      resY = Math.max(1, Math.floor(resY * 0.5));
    }

    this.#highPassMat = new THREE.ShaderMaterial({
      uniforms: {
        tDiffuse: { value: null as THREE.Texture | null },
        uInvSrcSize: { value: new THREE.Vector2(1 / Math.max(1, width), 1 / Math.max(1, height)) },
        uThreshold: { value: threshold },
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
        uniform vec2 uInvSrcSize;
        uniform float uThreshold;
        varying vec2 vUv;
        vec3 sampleSafe(vec2 uv) {
          vec3 c = clamp(texture2D(tDiffuse, uv).rgb, vec3(0.0), vec3(16.0));
          float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
          if (!(l > 0.0)) return vec3(0.0);
          float cap = min(l, 3.5) / l;
          return c * cap;
        }
        void main() {
          vec2 o = uInvSrcSize;
          vec3 rgb = 0.25 * (
            sampleSafe(vUv + vec2(-o.x, -o.y)) +
            sampleSafe(vUv + vec2( o.x, -o.y)) +
            sampleSafe(vUv + vec2(-o.x,  o.y)) +
            sampleSafe(vUv + vec2( o.x,  o.y))
          );
          float luma = dot(rgb, vec3(0.2126, 0.7152, 0.0722));
          float alpha = smoothstep(uThreshold, uThreshold + 0.18, luma);
          gl_FragColor = vec4(rgb * alpha, 1.0);
        }
      `,
      depthTest: false,
      depthWrite: false,
    });

    this.#compositeMat = new THREE.ShaderMaterial({
      uniforms: {
        tBlur0: { value: this.#vRTs[0]!.texture },
        tBlur1: { value: this.#vRTs[1]!.texture },
        uStrength: { value: strength },
        uRadius: { value: radius },
      },
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform sampler2D tBlur0;
        uniform sampler2D tBlur1;
        uniform float uStrength;
        uniform float uRadius;
        varying vec2 vUv;
        void main() {
          float f0 = mix(1.0, 0.48, uRadius);
          float f1 = mix(0.55, 1.0, uRadius);
          vec3 bloom = texture2D(tBlur0, vUv).rgb * f0
                     + texture2D(tBlur1, vUv).rgb * f1;
          gl_FragColor = vec4(bloom * uStrength, 1.0);
        }
      `,
      blending: THREE.AdditiveBlending,
      transparent: true,
      depthTest: false,
      depthWrite: false,
    });

    this.#fsQuad = new FullScreenQuad(this.#highPassMat);
  }

  #createBlurMaterial(
    kernelRadius: number,
    sigma: number,
    width: number,
    height: number,
  ): THREE.ShaderMaterial {
    return new THREE.ShaderMaterial({
      defines: {
        KERNEL_RADIUS: kernelRadius,
      },
      uniforms: {
        tDiffuse: { value: null as THREE.Texture | null },
        uSigma: { value: sigma },
        uInvSize: { value: new THREE.Vector2(1 / width, 1 / height) },
        uDirection: { value: new THREE.Vector2(1, 0) },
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
        uniform float uSigma;
        uniform vec2 uInvSize;
        uniform vec2 uDirection;
        varying vec2 vUv;
        float gaussianPdf(float x, float sigma) {
          return 0.39894 * exp(-0.5 * x * x / (sigma * sigma)) / sigma;
        }
        void main() {
          float weightSum = gaussianPdf(0.0, uSigma);
          vec3 diffuseSum = texture2D(tDiffuse, vUv).rgb * weightSum;
          for (int i = 1; i < KERNEL_RADIUS; i++) {
            float x = float(i);
            float w = gaussianPdf(x, uSigma);
            vec2 uvOffset = uDirection * uInvSize * x;
            vec3 s1 = texture2D(tDiffuse, vUv + uvOffset).rgb;
            vec3 s2 = texture2D(tDiffuse, vUv - uvOffset).rgb;
            diffuseSum += (s1 + s2) * w;
            weightSum += 2.0 * w;
          }
          gl_FragColor = vec4(diffuseSum / weightSum, 1.0);
        }
      `,
      depthTest: false,
      depthWrite: false,
    });
  }

  override setSize(width: number, height: number): void {
    (this.#highPassMat.uniforms.uInvSrcSize!.value as THREE.Vector2).set(
      1 / Math.max(1, width),
      1 / Math.max(1, height),
    );
    let resX = Math.max(1, Math.floor(width * 0.25));
    let resY = Math.max(1, Math.floor(height * 0.25));
    this.#brightRT.setSize(resX, resY);
    for (let i = 0; i < this.#nMips; i += 1) {
      this.#hRTs[i]!.setSize(resX, resY);
      this.#vRTs[i]!.setSize(resX, resY);
      (this.#blurMats[i]!.uniforms.uInvSize!.value as THREE.Vector2).set(1 / resX, 1 / resY);
      resX = Math.max(1, Math.floor(resX * 0.5));
      resY = Math.max(1, Math.floor(resY * 0.5));
    }
  }

  override render(
    renderer: THREE.WebGLRenderer,
    _writeBuffer: THREE.WebGLRenderTarget,
    readBuffer: THREE.WebGLRenderTarget,
  ): void {
    if (this.strength < 0.015) return;
    const oldAutoClear = renderer.autoClear;
    renderer.autoClear = false;

    this.#highPassMat.uniforms.tDiffuse!.value = readBuffer.texture;
    this.#highPassMat.uniforms.uThreshold!.value = this.threshold;
    this.#fsQuad.material = this.#highPassMat;
    renderer.setRenderTarget(this.#brightRT);
    renderer.clear();
    this.#fsQuad.render(renderer);

    let inputTex: THREE.Texture = this.#brightRT.texture;
    for (let i = 0; i < this.#nMips; i += 1) {
      const mat = this.#blurMats[i]!;
      this.#fsQuad.material = mat;

      mat.uniforms.tDiffuse!.value = inputTex;
      (mat.uniforms.uDirection!.value as THREE.Vector2).set(1, 0);
      renderer.setRenderTarget(this.#hRTs[i]!);
      renderer.clear();
      this.#fsQuad.render(renderer);

      mat.uniforms.tDiffuse!.value = this.#hRTs[i]!.texture;
      (mat.uniforms.uDirection!.value as THREE.Vector2).set(0, 1);
      renderer.setRenderTarget(this.#vRTs[i]!);
      renderer.clear();
      this.#fsQuad.render(renderer);

      inputTex = this.#vRTs[i]!.texture;
    }

    this.#compositeMat.uniforms.uStrength!.value = this.strength;
    this.#compositeMat.uniforms.uRadius!.value = this.radius;
    this.#fsQuad.material = this.#compositeMat;
    renderer.setRenderTarget(readBuffer);
    this.#fsQuad.render(renderer);

    renderer.autoClear = oldAutoClear;
  }

  override dispose(): void {
    this.#brightRT.dispose();
    for (let i = 0; i < this.#nMips; i += 1) {
      this.#hRTs[i]!.dispose();
      this.#vRTs[i]!.dispose();
      this.#blurMats[i]!.dispose();
    }
    this.#highPassMat.dispose();
    this.#compositeMat.dispose();
    this.#fsQuad.dispose();
  }
}

const CrispOutputShader = {
  uniforms: {
    tDiffuse: { value: null as THREE.Texture | null },
    uInvResolution: { value: new THREE.Vector2(1 / 1280, 1 / 720) },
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
    uniform vec2 uInvResolution;
    uniform vec3 uShadowTint;
    uniform vec3 uHighlightTint;
    uniform float uContrast;
    uniform float uSaturation;
    uniform float uVignette;
    uniform float uExposure;
    varying vec2 vUv;

    float perceptualLuma(vec3 rgb) {
      return sqrt(max(dot(rgb, vec3(0.299, 0.587, 0.114)), 0.0));
    }

    vec3 sampleFxaa(vec2 uv) {
      vec3 rgbM = texture2D(tDiffuse, uv).rgb;
      vec2 off = uInvResolution;
      vec3 rgbNW = texture2D(tDiffuse, uv + vec2(-off.x, -off.y)).rgb;
      vec3 rgbNE = texture2D(tDiffuse, uv + vec2(off.x, -off.y)).rgb;
      vec3 rgbSW = texture2D(tDiffuse, uv + vec2(-off.x, off.y)).rgb;
      vec3 rgbSE = texture2D(tDiffuse, uv + vec2(off.x, off.y)).rgb;

      float lumaNW = perceptualLuma(rgbNW);
      float lumaNE = perceptualLuma(rgbNE);
      float lumaSW = perceptualLuma(rgbSW);
      float lumaSE = perceptualLuma(rgbSE);
      float lumaM = perceptualLuma(rgbM);

      float lumaMin = min(lumaM, min(min(lumaNW, lumaNE), min(lumaSW, lumaSE)));
      float lumaMax = max(lumaM, max(max(lumaNW, lumaNE), max(lumaSW, lumaSE)));
      float range = lumaMax - lumaMin;
      if (range < max(0.035, lumaMax * 0.09)) {
        return rgbM;
      }

      vec2 dir;
      dir.x = -((lumaNW + lumaNE) - (lumaSW + lumaSE));
      dir.y = ((lumaNW + lumaSW) - (lumaNE + lumaSE));
      float dirReduce = max((lumaNW + lumaNE + lumaSW + lumaSE) * 0.03125, 0.0078125);
      float rcpDirMin = 1.0 / (min(abs(dir.x), abs(dir.y)) + dirReduce);
      dir = clamp(dir * rcpDirMin, vec2(-4.0), vec2(4.0)) * off;

      vec3 rgbA = 0.5 * (
        texture2D(tDiffuse, uv + dir * (1.0 / 3.0 - 0.5)).rgb +
        texture2D(tDiffuse, uv + dir * (2.0 / 3.0 - 0.5)).rgb
      );
      vec3 rgbB = rgbA * 0.5 + 0.25 * (
        texture2D(tDiffuse, uv + dir * -0.5).rgb +
        texture2D(tDiffuse, uv + dir * 0.5).rgb
      );
      float lumaB = perceptualLuma(rgbB);
      return (lumaB < lumaMin || lumaB > lumaMax) ? rgbA : rgbB;
    }

    void main() {
      vec4 tex = texture2D(tDiffuse, vUv);
      vec3 col = sampleFxaa(vUv) * uExposure;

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
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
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
  setQualityTier(tier: 0 | 1 | 2): void;
  resize(width: number, height: number): void;
  render(): void;
  dispose(): void;
}

export function detectSoftwareWebGL(renderer: THREE.WebGLRenderer): boolean {
  try {
    const gl = renderer.getContext();
    const ext = gl.getExtension("WEBGL_debug_renderer_info");
    const name = String(
      ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER),
    ).toLowerCase();
    return (
      name.includes("swiftshader") ||
      name.includes("llvmpipe") ||
      name.includes("software") ||
      name.includes("basic render")
    );
  } catch {
    return false;
  }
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

  const initW = Math.max(1, width);
  const initH = Math.max(1, height);
  const pr = renderer.getPixelRatio();
  const rtW = Math.max(1, Math.floor(initW * pr));
  const rtH = Math.max(1, Math.floor(initH * pr));
  const isSoftwareGpu = detectSoftwareWebGL(renderer);

  const rt = new THREE.WebGLRenderTarget(rtW, rtH, {
    type: isSoftwareGpu ? THREE.UnsignedByteType : THREE.HalfFloatType,
    samples: isSoftwareGpu ? 0 : 4,
  });
  const composer = new EffectComposer(renderer, rt);
  composer.setPixelRatio(pr);
  composer.setSize(initW, initH);

  const renderPass = new RenderPass(scene, camera);
  const bloomPass = new FastBloomPass(
    rtW,
    rtH,
    0.06,
    0.24,
    1.26,
  );
  bloomPass.enabled = !isSoftwareGpu;

  const outputGradePass = new ShaderPass(CrispOutputShader);
  outputGradePass.material.toneMapped = true;
  (outputGradePass.uniforms.uInvResolution!.value as THREE.Vector2).set(
    1 / Math.max(1, rtW),
    1 / Math.max(1, rtH),
  );

  composer.addPass(renderPass);
  composer.addPass(bloomPass);
  composer.addPass(outputGradePass);

  const dayShadow = new THREE.Color(0xe5ebf5);
  const duskShadow = new THREE.Color(0x8a97ba);
  const rainShadow = new THREE.Color(0x9cb1c8);
  const nightShadow = new THREE.Color(0x5c75a6);

  const dayHigh = new THREE.Color(0xfffbf0);
  const duskHigh = new THREE.Color(0xffe2be);
  const rainHigh = new THREE.Color(0xe6eff8);
  const nightHigh = new THREE.Color(0xd6e6ff);

  const shadowCol = new THREE.Color();
  const highCol = new THREE.Color();
  const directRenderMode = isSoftwareGpu;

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

      const u = outputGradePass.uniforms;
      (u.uShadowTint!.value as THREE.Color).copy(shadowCol);
      (u.uHighlightTint!.value as THREE.Color).copy(highCol);
      u.uContrast!.value = 1.06 + duskFactor * 0.03 + nightWeight * 0.03 - rainFactor * 0.02;
      u.uSaturation!.value = 1.14 + duskFactor * 0.05 + nightWeight * 0.02 - rainFactor * 0.10;
      u.uVignette!.value = 0.035 + duskFactor * 0.03 + nightWeight * 0.06 + rainFactor * 0.03;
      u.uExposure!.value = 1.05 + dayFactor * 0.04 + duskFactor * 0.02;
    },
    setQualityTier(tier) {
      bloomPass.enabled = !isSoftwareGpu && tier === 0;
    },
    resize(w: number, h: number) {
      const rw = Math.max(1, w);
      const rh = Math.max(1, h);
      const nextPr = renderer.getPixelRatio();
      composer.setPixelRatio(nextPr);
      composer.setSize(rw, rh);
      (outputGradePass.uniforms.uInvResolution!.value as THREE.Vector2).set(
        1 / Math.max(1, Math.floor(rw * nextPr)),
        1 / Math.max(1, Math.floor(rh * nextPr)),
      );
      if (bloomPass.enabled) {
        bloomPass.setSize(
          Math.max(1, Math.floor(rw * nextPr)),
          Math.max(1, Math.floor(rh * nextPr)),
        );
      }
    },
    render() {
      if (directRenderMode) {
        renderer.setRenderTarget(null);
        renderer.render(scene, camera);
        return;
      }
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
