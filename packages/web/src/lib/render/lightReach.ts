import * as THREE from "three";

const READ_LIGHT = "getPointLightInfo( pointLight, geometryPosition, directLight );";
const SHADE = "RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );";
const IS_REACHED =
  "pointLight.color != vec3( 0.0 ) && ( pointLight.distance == 0.0 || distance( pointLight.position, geometryPosition ) < pointLight.distance )";

export function skipUnreachedLights(): void {
  const chunk = THREE.ShaderChunk.lights_fragment_begin;
  if (chunk.includes(IS_REACHED)) return;
  const start = chunk.indexOf(READ_LIGHT);
  const end = chunk.indexOf(SHADE, start) + SHADE.length;
  THREE.ShaderChunk.lights_fragment_begin =
    `${chunk.slice(0, start)}if ( ${IS_REACHED} ) {\n${chunk.slice(start, end)}\n}${chunk.slice(end)}`;
}
