import * as THREE from "three";

let celPatched = false;

export function enableStylizedCelShading(): void {
  if (celPatched) return;
  const chunk = THREE.ShaderChunk.lights_physical_pars_fragment;
  const target = "reflectedLight.directDiffuse += irradiance * diffuseBRDF * ( 1.0 - F );";
  if (!chunk.includes(target)) return;
  THREE.ShaderChunk.lights_physical_pars_fragment = chunk.replace(
    target,
    `float celFw = max( fwidth( dotNL ) * 1.45, 0.025 );
\tfloat celBand = 0.18 + smoothstep( 0.06 - celFw, 0.18 + celFw, dotNL ) * 0.34 + smoothstep( 0.44 - celFw, 0.58 + celFw, dotNL ) * 0.48;
\tvec3 celIrradiance = mix( dotNL, celBand, 0.78 ) * directLight.color;
\t#ifdef USE_SHEEN
\t\tcelIrradiance *= sheenEnergyComp;
\t#endif
\treflectedLight.directDiffuse += celIrradiance * diffuseBRDF * ( 1.0 - F );`,
  );
  celPatched = true;
}

const INK_TRANSFORM = `
#ifdef USE_BATCHING
  mvPosition = batchingMatrix * mvPosition;
  mat3 inkMatrix = mat3( batchingMatrix );
  inkNorm /= vec3( dot( inkMatrix[ 0 ], inkMatrix[ 0 ] ), dot( inkMatrix[ 1 ], inkMatrix[ 1 ] ), dot( inkMatrix[ 2 ], inkMatrix[ 2 ] ) );
  inkNorm = inkMatrix * inkNorm;
#endif
#ifdef USE_INSTANCING
  mvPosition = instanceMatrix * mvPosition;
  inkNorm = mat3( instanceMatrix ) * inkNorm;
#endif
mvPosition = modelViewMatrix * mvPosition;`;

let cachedFrontInkMat: THREE.MeshBasicMaterial | null = null;
let cachedBackInkMat: THREE.MeshBasicMaterial | null = null;

export function createInkOutlineMaterial(): THREE.MeshBasicMaterial {
  const mat = new THREE.MeshBasicMaterial({
    color: 0x222a3a,
    side: THREE.FrontSide,
  });
  mat.customProgramCacheKey = () => "stylized_front_ink_v2";
  mat.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader.replace(
      "#include <project_vertex>",
      `vec4 mvPosition = vec4( transformed, 1.0 );
      vec3 inkNorm = -normal;
      ${INK_TRANSFORM}
      vec3 viewInkNorm = normalMatrix * inkNorm;
      float vnLen = length( viewInkNorm );
      if ( vnLen > 0.0001 ) {
        float camDist = max( 1.0, -mvPosition.z );
        float distBoost = clamp( ( camDist - 15.0 ) * 0.00045, 0.0, 0.015 );
        mvPosition.xyz += ( viewInkNorm / vnLen ) * distBoost;
      }
      gl_Position = projectionMatrix * mvPosition;`,
    );
  };
  return mat;
}

export function getInkOutlineMaterial(): THREE.MeshBasicMaterial {
  cachedFrontInkMat ??= createInkOutlineMaterial();
  return cachedFrontInkMat;
}

export function createBacksideInkOutlineMaterial(): THREE.MeshBasicMaterial {
  const mat = new THREE.MeshBasicMaterial({
    color: 0x222a3a,
    side: THREE.BackSide,
  });
  mat.customProgramCacheKey = () => "stylized_back_ink_v2";
  mat.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace(
        "#include <common>",
        `#include <common>
        attribute float aOutlineThickness;`,
      )
      .replace(
        "#include <project_vertex>",
        `vec4 mvPosition = vec4( transformed, 1.0 );
        vec3 inkNorm = normal;
        ${INK_TRANSFORM}
        vec3 viewInkNorm = normalMatrix * inkNorm;
        float vnLen = length( viewInkNorm );
        if ( vnLen > 0.0001 ) {
          float camDist = max( 1.0, -mvPosition.z );
          float adaptiveThick = clamp(
            aOutlineThickness * ( 0.72 + camDist * 0.032 ),
            aOutlineThickness,
            aOutlineThickness * 2.1
          );
          mvPosition.xyz += ( viewInkNorm / vnLen ) * adaptiveThick;
          mvPosition.z -= 0.003;
        }
        gl_Position = projectionMatrix * mvPosition;`,
      );
  };
  return mat;
}

export function getBacksideInkOutlineMaterial(): THREE.MeshBasicMaterial {
  cachedBackInkMat ??= createBacksideInkOutlineMaterial();
  return cachedBackInkMat;
}

const OUTLINE_SKIP_MAT_KEYWORDS = [
  "inkoutline",
  "skin",
  "hair",
  "eye",
  "glint",
  "mouth",
  "ear",
  "cord",
  "aglet",
  "zipper",
  "tee",
  "cuff",
  "sock",
  "sole",
  "glass",
  "water",
  "screen",
  "glow",
  "bulb",
  "neon",
  "marquee",
  "foliagecard",
];

function shouldSkipAutoOutline(mesh: THREE.Mesh): boolean {
  if (mesh.name.toLowerCase().includes("outline") || mesh.name.toLowerCase().includes("mouth")) {
    return true;
  }
  const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
  for (const mat of mats) {
    if (!mat) return true;
    if (mat.transparent || mat.opacity < 0.95) return true;
    const lower = mat.name.toLowerCase();
    for (let i = 0; i < OUTLINE_SKIP_MAT_KEYWORDS.length; i += 1) {
      if (lower.includes(OUTLINE_SKIP_MAT_KEYWORDS[i]!)) return true;
    }
    if (mat instanceof THREE.MeshStandardMaterial) {
      if (
        mat.emissiveIntensity > 0.25 &&
        (mat.emissive.r > 0.05 || mat.emissive.g > 0.05 || mat.emissive.b > 0.05)
      ) {
        return true;
      }
    }
  }
  return false;
}

function buildWeldedOutlineGeometry(
  source: THREE.BufferGeometry,
  thickness: number,
): THREE.BufferGeometry | null {
  const posAttr = source.attributes.position;
  const normAttr = source.attributes.normal;
  if (!posAttr || !normAttr || posAttr.count < 3) return null;

  const count = posAttr.count;
  const accum = new Map<string, [number, number, number]>();
  const keys = new Array<string>(count);

  for (let i = 0; i < count; i += 1) {
    const px = posAttr.getX(i);
    const py = posAttr.getY(i);
    const pz = posAttr.getZ(i);
    const key = `${Math.round(px * 250)},${Math.round(py * 250)},${Math.round(pz * 250)}`;
    keys[i] = key;
    const nx = normAttr.getX(i);
    const ny = normAttr.getY(i);
    const nz = normAttr.getZ(i);
    const entry = accum.get(key);
    if (entry) {
      entry[0] += nx;
      entry[1] += ny;
      entry[2] += nz;
    } else {
      accum.set(key, [nx, ny, nz]);
    }
  }

  const outPos = new Float32Array(count * 3);
  const outNorm = new Float32Array(count * 3);
  const outThick = new Float32Array(count);
  for (let i = 0; i < count; i += 1) {
    const entry = accum.get(keys[i]!)!;
    const len = Math.hypot(entry[0], entry[1], entry[2]);
    const inv = len > 1e-5 ? 1 / len : 0;
    outPos[i * 3] = posAttr.getX(i);
    outPos[i * 3 + 1] = posAttr.getY(i);
    outPos[i * 3 + 2] = posAttr.getZ(i);
    outNorm[i * 3] = entry[0] * inv;
    outNorm[i * 3 + 1] = entry[1] * inv;
    outNorm[i * 3 + 2] = entry[2] * inv;
    outThick[i] = thickness;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(outPos, 3));
  geo.setAttribute("normal", new THREE.BufferAttribute(outNorm, 3));
  geo.setAttribute("aOutlineThickness", new THREE.BufferAttribute(outThick, 1));
  if (source.index) {
    geo.setIndex(source.index.clone());
  }
  geo.computeBoundingSphere();
  if (geo.boundingSphere) {
    geo.boundingSphere.radius += thickness * 2.5;
  }
  return geo;
}

export function attachAutoInkOutlines(root: THREE.Object3D, thickness: number): void {
  const targets: THREE.Mesh[] = [];
  let hasExistingInk = false;

  root.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh) || obj instanceof THREE.SkinnedMesh) return;
    const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
    for (const m of mats) {
      if (m && m.name.toLowerCase().includes("inkoutline")) {
        hasExistingInk = true;
      }
    }
    if (!shouldSkipAutoOutline(obj)) {
      targets.push(obj);
    }
  });

  if (hasExistingInk || targets.length === 0) return;

  const outlineMat = getBacksideInkOutlineMaterial();
  for (let i = 0; i < targets.length; i += 1) {
    const src = targets[i]!;
    if (!src.parent) continue;
    const geo = buildWeldedOutlineGeometry(src.geometry, thickness);
    if (!geo) continue;
    const shell = new THREE.Mesh(geo, outlineMat);
    shell.name = `${src.name || "Mesh"}_AutoInkOutline`;
    shell.position.copy(src.position);
    shell.quaternion.copy(src.quaternion);
    shell.scale.copy(src.scale);
    shell.castShadow = false;
    shell.receiveShadow = false;
    shell.userData.sharedGeometry = true;
    shell.userData.sharedMaterial = true;
    shell.userData.isInkOutline = true;
    src.parent.add(shell);
  }
}
