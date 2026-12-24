import * as THREE from "three";

export const CEL_GLSL = `float celFw = max( fwidth( dotNL ) * 1.45, 0.025 );
\tfloat celBand = 0.18 + smoothstep( 0.06 - celFw, 0.18 + celFw, dotNL ) * 0.34 + smoothstep( 0.44 - celFw, 0.58 + celFw, dotNL ) * 0.48;
\tfloat celLight = mix( dotNL, celBand, 0.78 );`;

let celPatched = false;

export function enableStylizedCelShading(): void {
  if (celPatched) return;
  const chunk = THREE.ShaderChunk.lights_physical_pars_fragment;
  const target = "reflectedLight.directDiffuse += irradiance * diffuseBRDF * ( 1.0 - F );";
  if (!chunk.includes(target)) return;
  THREE.ShaderChunk.lights_physical_pars_fragment = chunk.replace(
    target,
    `${CEL_GLSL}
\tvec3 celIrradiance = celLight * directLight.color;
\t#ifdef USE_SHEEN
\t\tcelIrradiance *= sheenEnergyComp;
\t#endif
\treflectedLight.directDiffuse += celIrradiance * diffuseBRDF * ( 1.0 - F );`,
  );
  celPatched = true;
}
