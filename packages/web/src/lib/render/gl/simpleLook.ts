import * as THREE from "three";
import type { RawShader } from "./shaderSource.ts";

export interface SimpleLook {
  readonly isHidden?: boolean;
  readonly swaps?: readonly (readonly [detailed: string, simple: string])[];
}

export function describeSimpleLook(material: THREE.Material, look: SimpleLook): void {
  material.userData.simpleLook = look;
}

export function simpleLookOf(material: THREE.Material): SimpleLook {
  return (material.userData.simpleLook as SimpleLook | undefined) ?? {};
}

const LIGHT = `
float simpleSun = saturate( dot( normal, directionalLights[ 0 ].direction ) );
vec3 simpleLight = ambientLightColor + directionalLights[ 0 ].color * simpleSun * 0.82 + vec3( 0.62, 0.7, 0.82 ) * PI * envMapIntensity;
#if NUM_HEMI_LIGHTS > 0
simpleLight += mix( hemisphereLights[ 0 ].groundColor, hemisphereLights[ 0 ].skyColor, 0.5 * dot( normal, hemisphereLights[ 0 ].direction ) + 0.5 );
#endif
float styleLit = dot( directionalLights[ 0 ].color, vec3( 0.2126, 0.7152, 0.0722 ) ) * simpleSun;
vec3 simpleDiffuse = diffuseColor.rgb * RECIPROCAL_PI * simpleLight;
`;

const LIGHTING = {
  physical: {
    from: /#include <lights_physical_fragment>|PhysicalMaterial material;/,
    to: /vec3 totalSpecular = [^;]*;/,
    result: "vec3 totalDiffuse = simpleDiffuse;\nvec3 totalSpecular = vec3( 0.0 );",
  },
  lambert: {
    from: /#include <lights_lambert_fragment>/,
    to: /vec3 outgoingLight = [^;]*;/,
    result: "vec3 outgoingLight = simpleDiffuse + totalEmissiveRadiance;",
  },
} as const;

const UNUSED = /struct PhysicalMaterial \{[\s\S]*?float computeSpecularOcclusion\([^)]*\) \{[^}]*\}|#include <(?:lights_physical_pars|lights_lambert_pars|iridescence|iridescence_pars|envmap_physical_pars|transmission_pars|shadowmap_pars|clearcoat_pars|bsdfs|lights_pars_begin)(?:_fragment)?>/g;

function swapAll(source: string, swaps: NonNullable<SimpleLook["swaps"]>): string {
  return swaps.reduce((shader, [detailed, simple]) => {
    if (!shader.includes(detailed)) throw new Error(`The simple look does not know this shader: ${detailed.slice(0, 80)}`);
    return shader.replace(detailed, () => simple);
  }, source);
}

export function simplify({ vertexShader, fragmentShader }: RawShader, material: THREE.Material): RawShader {
  const shader = swapAll(fragmentShader, simpleLookOf(material).swaps ?? []).replaceAll(UNUSED, "");
  const { from, to, result } = LIGHTING[material instanceof THREE.MeshLambertMaterial ? "lambert" : "physical"];
  const start = shader.search(from);
  const rest = shader.slice(start);
  const end = rest.match(to)!;
  return { vertexShader, fragmentShader: `${shader.slice(0, start)}${LIGHT}${result}${rest.slice(end.index! + end[0].length)}` };
}
