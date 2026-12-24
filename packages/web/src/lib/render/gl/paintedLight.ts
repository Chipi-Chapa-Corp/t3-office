import { LAMP_VOLUME_GLSL } from "../lampVolume.ts";

const SHADOW_TAPS = Array.from({ length: 5 }, (_, tap) => {
  const angle = tap * Math.PI * (3 - Math.sqrt(5));
  const reach = Math.sqrt((tap + 0.5) / 5);
  return `lit += texture( shadowMap, vec3( spot.xy + turn * vec2( ${(Math.cos(angle) * reach).toFixed(5)}, ${(Math.sin(angle) * reach).toFixed(5)} ), spot.z ) );`;
}).join("\n  ");

export const SHADOW_CHUNKS = {
  shadowmap_pars_vertex: `#if NUM_DIR_LIGHT_SHADOWS > 0
varying vec4 vDirectionalShadowCoord[ NUM_DIR_LIGHT_SHADOWS ];
#ifndef receiveShadow
uniform bool receiveShadow;
#endif
#endif`,

  shadowmap_vertex: `#if NUM_DIR_LIGHT_SHADOWS > 0
#ifdef HAS_NORMAL
vec3 shadowWorldNormal = transformNormalByInverseViewMatrix( transformedNormal, viewMatrix );
#else
vec3 shadowWorldNormal = vec3( 0.0 );
#endif
const vec4 OUTSIDE_SHADOW = vec4( - 1.0, 0.0, 0.0, 1.0 );
#pragma unroll_loop_start
for ( int i = 0; i < NUM_DIR_LIGHT_SHADOWS; i ++ ) {
  vDirectionalShadowCoord[ i ] = mix( OUTSIDE_SHADOW, directionalShadowMatrix[ i ] * ( worldPosition + vec4( shadowWorldNormal * directionalLightShadows[ i ].shadowNormalBias, 0.0 ) ), float( receiveShadow ) );
}
#pragma unroll_loop_end
#endif`,

  shadowmap_pars_fragment: `uniform sampler2DShadow directionalShadowMap[ NUM_DIR_LIGHT_SHADOWS ];
varying vec4 vDirectionalShadowCoord[ NUM_DIR_LIGHT_SHADOWS ];
float grainOf( vec2 pixel ) {
  return fract( 52.9829189 * fract( dot( pixel, vec2( 0.06711056, 0.00583715 ) ) ) );
}
float getShadow( sampler2DShadow shadowMap, DirectionalLightShadow light, vec4 shadowCoord ) {
  vec3 spot = shadowCoord.xyz / shadowCoord.w;
  spot.z += light.shadowBias;
  if ( spot.x < 0.0 || spot.x > 1.0 || spot.y < 0.0 || spot.y > 1.0 || spot.z > 1.0 ) return 1.0;
  float angle = PI2 * grainOf( gl_FragCoord.xy );
  mat2 turn = mat2( cos( angle ), sin( angle ), - sin( angle ), cos( angle ) ) * light.shadowRadius / light.shadowMapSize.x;
  float lit = 0.0;
  ${SHADOW_TAPS}
  return mix( 1.0, lit * 0.2, light.shadowIntensity );
}`,
} as const;

const LIGHT = `
#ifndef FACING_LIGHT
#define FACING_LIGHT( slope, toLight ) saturate( slope )
#endif
#ifndef GLOSS_SHARE
#define GLOSS_SHARE 1.0
#endif
#ifndef BANDING
#define BANDING 0.78
#endif
float styleLit = 0.0;
vec3 skyLight( vec3 facing ) {
  float towardsSun = max( dot( facing, vec3( -0.4811, 0.6815, 0.5512 ) ), 0.0 );
  vec3 ramp = vec3( 0.3273, 0.5334, 0.6895 ) + facing.y * ( vec3( -0.0279, 0.0980, 0.3501 ) - facing.y * vec3( 0.0790, 0.0780, 0.0593 ) );
  return ( ramp + towardsSun * vec3( 0.1180, 0.1127, 0.1026 ) ) * envMapIntensity;
}
float inBands( float slope ) {
  return mix( slope, 0.18 + smoothstep( 0.035, 0.205, slope ) * 0.34 + smoothstep( 0.415, 0.605, slope ) * 0.48, BANDING );
}
float glintFrom( vec3 toLight, vec3 mirrored, float sharpness ) {
  return 0.08 * sharpness * exp2( ( dot( mirrored, toLight ) - 1.0 ) * 1.25 * sharpness );
}
${LAMP_VOLUME_GLSL}
`;

const LIGHTING = `
ReflectedLight lightUp( vec3 color, vec3 normal, float roughness, float metalness ) {
  mat3 viewToWorld = transpose( mat3( viewMatrix ) );
  vec3 facing = viewToWorld * normal;
  vec3 toEye = normalize( vViewPosition );
  vec3 sunward = directionalLights[ 0 ].direction;
  vec3 sun = directionalLights[ 0 ].color * getShadow( directionalShadowMap[ 0 ], directionalLightShadows[ 0 ], vDirectionalShadowCoord[ 0 ] );
  vec3 rim = directionalLights[ 1 ].color;
  Lamplight lamplight = lamplightAt( cameraPosition - viewToWorld * vViewPosition, facing, grainOf( gl_FragCoord.yx ) );
  float sunSlope = FACING_LIGHT( dot( normal, sunward ), sunward );
  float rimSlope = saturate( dot( normal, directionalLights[ 1 ].direction ) );
  float lampSlope = saturate( dot( facing, lamplight.towards ) + 0.25 * ( 1.0 - length( lamplight.towards ) ) );
  styleLit += sunSlope * luminance( sun ) + rimSlope * luminance( rim ) + lampSlope * luminance( lamplight.color );
  vec3 matt = color * ( 0.96 - 0.96 * metalness );
  ReflectedLight reflectedLight;
  reflectedLight.indirectDiffuse = matt * ( skyLight( facing ) + RECIPROCAL_PI * mix( hemisphereLights[ 0 ].groundColor, hemisphereLights[ 0 ].skyColor, 0.5 * facing.y + 0.5 ) );
  reflectedLight.directDiffuse = RECIPROCAL_PI * matt * ( sun * inBands( sunSlope ) + rim * inBands( rimSlope ) + lamplight.color * inBands( lampSlope ) );
  float polish = 1.0 - roughness;
  float sharpness = 1.0 / pow4( max( roughness, 0.2 ) );
  vec3 mirrored = reflect( - toEye, normal );
  vec3 mirroredWorld = viewToWorld * mirrored;
  vec3 gloss = mix( vec3( 0.04 ), color, metalness );
  gloss += ( 1.0 - gloss ) * polish * polish * pow4( 1.0 - saturate( dot( normal, toEye ) ) );
  vec3 mirroredLight = skyLight( mirroredWorld )
    + sun * saturate( sunSlope * 4.0 ) * glintFrom( sunward, mirrored, sharpness )
    + lamplight.color * saturate( lampSlope * 4.0 ) * glintFrom( lamplight.towards, mirroredWorld, sharpness );
  reflectedLight.directSpecular = GLOSS_SHARE * gloss * mirroredLight;
  return reflectedLight;
}
`;

export const PAINTED_FRAGMENT = `
uniform vec3 diffuse;
uniform vec3 emissive;
uniform float roughness;
uniform float metalness;
uniform float opacity;
varying vec3 vViewPosition;
#include <common>
#include <dithering_pars_fragment>
#include <color_pars_fragment>
#include <uv_pars_fragment>
#include <map_pars_fragment>
#include <alphamap_pars_fragment>
#include <alphatest_pars_fragment>
#include <emissivemap_pars_fragment>
#include <fog_pars_fragment>
#include <shadowmap_pars_fragment>
${LIGHT}
#include <normal_pars_fragment>
#include <normalmap_pars_fragment>
#include <roughnessmap_pars_fragment>
#include <metalnessmap_pars_fragment>
${LIGHTING}
void main() {
  vec4 diffuseColor = vec4( diffuse, opacity );
  vec3 totalEmissiveRadiance = emissive;
  #include <map_fragment>
  #include <color_fragment>
  #include <alphamap_fragment>
  #include <alphatest_fragment>
  #include <roughnessmap_fragment>
  #include <metalnessmap_fragment>
  #include <normal_fragment_begin>
  #include <normal_fragment_maps>
  #include <emissivemap_fragment>
  ReflectedLight reflectedLight = lightUp( diffuseColor.rgb, normal, roughnessFactor, metalnessFactor );
  #include <aomap_fragment>
  vec3 outgoingLight = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse + reflectedLight.directSpecular + totalEmissiveRadiance;
  #include <opaque_fragment>
  #ifdef OPAQUE
  gl_FragColor.a = saturate( styleLit * 0.42 );
  #endif
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  #include <fog_fragment>
  #include <premultiplied_alpha_fragment>
  #include <dithering_fragment>
}
`;
