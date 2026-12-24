import { CEL_GLSL } from "../../stylizedToon.ts";

const SHADE = `#ifdef STANDARD
  addLampLight( lampLight, lampView, geometryNormal, directLight.direction, directLight.color );
  #ifdef USE_CLEARCOAT
  clearcoatSpecularDirect += saturate( dot( geometryClearcoatNormal, directLight.direction ) ) * directLight.color * BRDF_GGX_Clearcoat( directLight.direction, geometryViewDir, geometryClearcoatNormal, material );
  #endif
  #else
  RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
  #endif`;

export const LIGHT_CHUNKS = {
  shadowmap_pars_vertex: `#if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0
varying vec4 vDirectionalShadowCoord[ NUM_DIR_LIGHT_SHADOWS ];
#ifndef receiveShadow
uniform bool receiveShadow;
#endif
#endif`,

  shadowmap_vertex: `#if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0
#ifdef HAS_NORMAL
vec3 shadowWorldNormal = transformNormalByInverseViewMatrix( transformedNormal, viewMatrix );
#else
vec3 shadowWorldNormal = vec3( 0.0 );
#endif
const vec4 OUTSIDE_SHADOW = vec4( - 1.0, 0.0, 0.0, 1.0 );
vec4 shadowWorldPosition;
#pragma unroll_loop_start
for ( int i = 0; i < NUM_DIR_LIGHT_SHADOWS; i ++ ) {
  shadowWorldPosition = worldPosition + vec4( shadowWorldNormal * directionalLightShadows[ i ].shadowNormalBias, 0.0 );
  vDirectionalShadowCoord[ i ] = mix( OUTSIDE_SHADOW, directionalShadowMatrix[ i ] * shadowWorldPosition, float( receiveShadow ) );
}
#pragma unroll_loop_end
#endif`,

  shadowmap_pars_fragment: `#if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0
uniform sampler2DShadow directionalShadowMap[ NUM_DIR_LIGHT_SHADOWS ];
varying vec4 vDirectionalShadowCoord[ NUM_DIR_LIGHT_SHADOWS ];
float getShadow( sampler2DShadow shadowMap, DirectionalLightShadow light, vec4 shadowCoord ) {
  vec3 spot = shadowCoord.xyz / shadowCoord.w;
  spot.z += light.shadowBias;
  if ( spot.x < 0.0 || spot.x > 1.0 || spot.y < 0.0 || spot.y > 1.0 || spot.z > 1.0 ) return 1.0;
  float turn = PI2 * fract( 52.9829189 * fract( dot( gl_FragCoord.xy, vec2( 0.06711056, 0.00583715 ) ) ) );
  vec2 radius = light.shadowRadius / light.shadowMapSize;
  float lit = 0.0;
  for ( int tap = 0; tap < 5; tap ++ ) {
    float angle = float( tap ) * 2.399963229728653 + turn;
    vec2 offset = vec2( cos( angle ), sin( angle ) ) * sqrt( ( float( tap ) + 0.5 ) / 5.0 );
    lit += texture( shadowMap, vec3( spot.xy + offset * radius, spot.z ) );
  }
  return mix( 1.0, lit * 0.2, light.shadowIntensity );
}
#endif`,

  lights_pars_begin: `vec3 getAmbientLightIrradiance( const in vec3 ambientLightColor ) {
  return ambientLightColor;
}
vec3 getHemisphereLightIrradiance( const in HemisphereLight light, const in vec3 normal ) {
  return mix( light.groundColor, light.skyColor, 0.5 * dot( normal, light.direction ) + 0.5 );
}
float getDistanceAttenuation( const in float lightDistance, const in float cutoffDistance, const in float decayExponent ) {
  float falloff = 1.0 / max( pow( lightDistance, decayExponent ), 0.01 );
  return cutoffDistance > 0.0 ? falloff * pow2( saturate( 1.0 - pow4( lightDistance / cutoffDistance ) ) ) : falloff;
}
#ifndef FACING_LIGHT
#define FACING_LIGHT( slope, toLight ) saturate( slope )
#endif
#ifndef GLINT_SHARE
#define GLINT_SHARE 1.0
#endif
struct LampView { vec3 toEye; float slope; float alpha2; float mask; };
struct LampLight { vec3 matt; vec3 mattEdge; vec3 glint; vec3 glintEdge; float lit; };
LampView describeLampView( const in vec3 normal, const in vec3 toEye, const in float roughness ) {
  float slope = saturate( dot( normal, toEye ) );
  float alpha2 = pow4( max( roughness, 0.045 ) );
  return LampView( toEye, slope, alpha2, sqrt( alpha2 + ( 1.0 - alpha2 ) * pow2( slope ) ) );
}
void addLampLight( inout LampLight lampLight, const in LampView lampView, const in vec3 normal, const in vec3 toLight, const in vec3 color ) {
  float slope = dot( normal, toLight );
  float dotNL = FACING_LIGHT( slope, toLight );
  ${CEL_GLSL}
  vec3 halfway = normalize( toLight + lampView.toEye );
  float edge = saturate( dot( lampView.toEye, halfway ) );
  edge = exp2( ( - 5.55473 * edge - 6.98316 ) * edge );
  float hidden = 0.5 / max( saturate( slope ) * lampView.mask + lampView.slope * sqrt( lampView.alpha2 + ( 1.0 - lampView.alpha2 ) * pow2( saturate( slope ) ) ), EPSILON );
  float spread = RECIPROCAL_PI * lampView.alpha2 / pow2( pow2( saturate( dot( normal, halfway ) ) ) * ( lampView.alpha2 - 1.0 ) + 1.0 );
  vec3 matt = celLight * color;
  vec3 glint = dotNL * hidden * spread * color;
  lampLight.matt += matt;
  lampLight.mattEdge += matt * edge;
  lampLight.glint += glint;
  lampLight.glintEdge += glint * edge;
  lampLight.lit += dotNL * luminance( color );
}`,

  lights_fragment_begin: `vec3 geometryPosition = - vViewPosition;
vec3 geometryNormal = normal;
vec3 geometryViewDir = isOrthographic ? vec3( 0.0, 0.0, 1.0 ) : normalize( vViewPosition );
vec3 geometryClearcoatNormal = vec3( 0.0 );
#ifdef USE_CLEARCOAT
geometryClearcoatNormal = clearcoatNormal;
#endif
#ifdef STANDARD
material.dfg = texture2D( dfgLUT, vec2( material.roughness, saturate( dot( geometryNormal, geometryViewDir ) ) ) ).rg;
material.multiScatteringCompensation = 1.0 + material.specularColorBlended * ( 1.0 / ( material.dfg.x + material.dfg.y ) - 1.0 );
LampView lampView = describeLampView( geometryNormal, geometryViewDir, material.roughness );
LampLight lampLight = LampLight( vec3( 0.0 ), vec3( 0.0 ), vec3( 0.0 ), vec3( 0.0 ), 0.0 );
#endif
IncidentLight directLight;
directLight.visible = true;
#if NUM_POINT_LIGHTS > 0
for ( int lamp = 0; lamp < NUM_POINT_LIGHTS; lamp ++ ) {
  PointLight pointLight = pointLights[ lamp ];
  vec3 toLight = pointLight.position - geometryPosition;
  float lightDistance = length( toLight );
  if ( pointLight.color != vec3( 0.0 ) && ( pointLight.distance == 0.0 || lightDistance < pointLight.distance ) ) {
    directLight.direction = toLight / lightDistance;
    directLight.color = pointLight.color * getDistanceAttenuation( lightDistance, pointLight.distance, pointLight.decay );
    ${SHADE}
  }
}
#endif
#pragma unroll_loop_start
for ( int i = 0; i < NUM_DIR_LIGHTS; i ++ ) {
  directLight.direction = directionalLights[ i ].direction;
  directLight.color = directionalLights[ i ].color;
  #if defined( USE_SHADOWMAP ) && UNROLLED_LOOP_INDEX < NUM_DIR_LIGHT_SHADOWS
  directLight.color *= getShadow( directionalShadowMap[ i ], directionalLightShadows[ i ], vDirectionalShadowCoord[ i ] );
  #endif
  ${SHADE}
}
#pragma unroll_loop_end
#ifdef STANDARD
reflectedLight.directDiffuse += BRDF_Lambert( material.diffuseContribution ) * ( lampLight.matt - material.specularColor * ( lampLight.matt - lampLight.mattEdge ) - material.specularF90 * lampLight.mattEdge );
reflectedLight.directSpecular += GLINT_SHARE * material.multiScatteringCompensation * ( material.specularColorBlended * ( lampLight.glint - lampLight.glintEdge ) + material.specularF90 * lampLight.glintEdge );
styleLit += lampLight.lit;
#endif
vec3 iblIrradiance = vec3( 0.0 );
vec3 irradiance = getAmbientLightIrradiance( ambientLightColor );
#pragma unroll_loop_start
for ( int i = 0; i < NUM_HEMI_LIGHTS; i ++ ) {
  irradiance += getHemisphereLightIrradiance( hemisphereLights[ i ], geometryNormal );
}
#pragma unroll_loop_end
#ifdef RE_IndirectSpecular
vec3 radiance = vec3( 0.0 );
vec3 clearcoatRadiance = vec3( 0.0 );
#endif`,
} as const;
