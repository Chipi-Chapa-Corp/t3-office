import * as THREE from "three";

const LOOP_START = "#pragma unroll_loop_start";
const LOOP_END = "#pragma unroll_loop_end";
const POINT_LIGHT_LOOP = `for ( int i = 0; i < NUM_POINT_LIGHTS; i ++ ) {

		pointLight = pointLights[ i ];
		if ( pointLight.color == vec3( 0.0 ) ) continue;
		if ( pointLight.distance != 0.0 && distance( pointLight.position, geometryPosition ) >= pointLight.distance ) continue;
		getPointLightInfo( pointLight, geometryPosition, directLight );
		RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );

	}`;

export function shadeReachedLightsInLoop(): void {
  const chunk = THREE.ShaderChunk.lights_fragment_begin;
  if (chunk.includes(POINT_LIGHT_LOOP)) return;
  const start = chunk.lastIndexOf(LOOP_START, chunk.indexOf("NUM_POINT_LIGHTS; i ++"));
  const end = chunk.indexOf(LOOP_END, start) + LOOP_END.length;
  THREE.ShaderChunk.lights_fragment_begin = chunk.slice(0, start) + POINT_LIGHT_LOOP + chunk.slice(end);
}
