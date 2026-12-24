import * as THREE from "three";
import { describeSimpleLook } from "../render/gl/simpleLook.ts";
import { CUTAWAY_GLSL, cutawayUniforms } from "./cutaway.ts";
import { kitUniforms } from "./kitBatch.ts";

function createGlass(hasMarks: boolean): THREE.MeshStandardMaterial {
  const material = new THREE.MeshStandardMaterial({
    color: 0xe4f3f8,
    transparent: true,
    opacity: 0.1,
    roughness: 0.08,
    metalness: 0,
    depthWrite: false,
    side: hasMarks ? THREE.FrontSide : THREE.DoubleSide,
  });
  const pane = `if ( isCutAway( vPane, 100.0, uPeekStop, 1.0 ) ) discard;
        vec3 toEye = normalize( cameraPosition - vPane );
        float along = vPane.x + vPane.z;
        float grazing = pow( 1.0 - abs( dot( toEye, normalize( vPaneNormal ) ) ), 3.0 );
        float sweep = fract( ( along - vPane.y * 0.9 + ( cameraPosition.x + cameraPosition.z ) * 0.08 ) * 0.17 );
        float streak = smoothstep( 0.0, 0.02, sweep ) * smoothstep( 0.2, 0.18, sweep ) + 0.55 * smoothstep( 0.25, 0.27, sweep ) * smoothstep( 0.33, 0.31, sweep );
        vec2 mark = vec2( fract( along / 0.16 ) - 0.5, ( vPane.y - 1.12 ) / 0.16 );
        float dots = ${hasMarks ? "1.0" : "0.0"} * ( smoothstep( 0.26, 0.2, length( mark ) ) + smoothstep( 0.18, 0.12, length( mark - vec2( 0.0, 0.8 ) ) ) );
        float isFace = step( 0.02, abs( vPaneNormal.x ) + abs( vPaneNormal.z ) );
        outgoingLight = mix( outgoingLight, uSkyTone, 0.35 ) + vec3( 0.1 );
        diffuseColor.a = 0.09 + isFace * ( grazing * 0.3 + streak * 0.1 * ( 1.0 - uNight ) + dots * 0.4 );
        #include <opaque_fragment>`;
  material.customProgramCacheKey = () => `world-glass-${hasMarks}`;
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, kitUniforms, cutawayUniforms);
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vPane;\nvarying vec3 vPaneNormal;")
      .replace(
        "#include <project_vertex>",
        `#include <project_vertex>
        vec4 paneSpot = vec4( transformed, 1.0 );
        vec3 paneNormal = objectNormal;
        #ifdef USE_INSTANCING
          paneSpot = instanceMatrix * paneSpot;
          paneNormal = mat3( instanceMatrix ) * paneNormal;
        #endif
        vPane = ( modelMatrix * paneSpot ).xyz;
        vPaneNormal = normalize( mat3( modelMatrix ) * paneNormal );`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <common>",
        `#include <common>\nvarying vec3 vPane;\nvarying vec3 vPaneNormal;\nuniform vec3 uSkyTone;\nuniform float uNight;\n${CUTAWAY_GLSL}`,
      )
      .replace(
        "#include <opaque_fragment>",
        pane,
      );
  };
  describeSimpleLook(material, { swaps: [[pane, "outgoingLight = uSkyTone;\ndiffuseColor.a = 0.14;\n#include <opaque_fragment>"]] });
  return material;
}

export const partitionGlass = createGlass(true);
export const shopGlass = createGlass(false);
