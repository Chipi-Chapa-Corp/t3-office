import * as THREE from "three";
import type { Stance } from "../world/plan.ts";

const SOFTEST = 0.14;

export interface Panes {
  readonly bay: number;
  readonly cells: number;
  readonly door: number;
  readonly width: number;
  readonly base: number;
  readonly top: number;
  readonly arch: number;
  readonly bars: number;
  readonly rails: readonly [number, number];
  readonly fanlight: readonly [number, number];
  readonly glass: number;
}

export interface SunnyRoom extends Stance {
  readonly halfWidth: number;
  readonly back: number;
  readonly height: number;
  readonly panes: Panes;
}

export const paneSunUniforms = {
  uSunRoom: { value: new THREE.Vector4() },
  uSunRoomShape: { value: new THREE.Vector4(1, 0, 0, 0) },
  uSunRoomDepth: { value: new THREE.Vector4() },
  uPanes: { value: new THREE.Vector4(1, 1, 0, 0) },
  uPaneRise: { value: new THREE.Vector4(0, 0, 0, 1) },
  uPaneRails: { value: new THREE.Vector4() },
};

export const PANE_SUN_GLSL = `
uniform vec4 uSunRoom;
uniform vec4 uSunRoomShape;
uniform vec4 uSunRoomDepth;
uniform vec4 uPanes;
uniform vec4 uPaneRise;
uniform vec4 uPaneRails;
float besideBar( float away, float halfBar, float blur ) {
  return 1.0 - min( 1.0, halfBar / blur ) * ( 1.0 - smoothstep( max( 0.0, halfBar - blur ), halfBar + blur, away ) );
}
float throughPanes( vec2 hit, float blur ) {
  float cell = hit.x / uPanes.x + 0.5 * uPanes.y;
  float x = ( fract( cell ) - 0.5 ) * uPanes.x;
  float isDoor = step( abs( floor( cell ) - uPanes.z ), 0.5 );
  float halfWidth = 0.5 * uPanes.w;
  float share = min( 1.0, abs( x ) / halfWidth );
  vec2 rise = mix( vec2( uPaneRise.x, uPaneRise.y - uPaneRise.z * ( 1.0 - sqrt( 1.0 - share * share ) ) ), uPaneRails.zw, isDoor );
  float barStep = uPanes.w / uPaneRise.w;
  float toBar = barStep * ( 0.5 - abs( fract( ( x + halfWidth ) / barStep ) - 0.5 ) );
  vec2 toRails = abs( hit.y - uPaneRails.xy );
  float bars = besideBar( toBar, 0.023, blur ) * besideBar( min( toRails.x, toRails.y ), 0.028, blur );
  vec3 edges = smoothstep( vec3( - blur ), vec3( blur ), vec3( halfWidth - abs( x ), hit.y - rise.x, rise.y - hit.y ) );
  return edges.x * edges.y * edges.z * mix( bars, 1.0, isDoor ) * step( 0.0, cell ) * step( cell, uPanes.y );
}
vec3 inSunRoom( vec3 way ) {
  return vec3( way.x * uSunRoomShape.x - way.z * uSunRoomShape.y, way.y, way.x * uSunRoomShape.y + way.z * uSunRoomShape.x );
}
`;

const NOWHERE = new THREE.Vector4();

export function letSunInto(room: SunnyRoom | null, share: number): void {
  const { uSunRoom, uSunRoomShape, uSunRoomDepth, uPanes, uPaneRise, uPaneRails } = paneSunUniforms;
  if (!room) return void uSunRoomShape.value.copy(NOWHERE);
  const { x, y, z, rotY, halfWidth, back, height, panes } = room;
  uSunRoom.value.set(x, y, z, share);
  uSunRoomShape.value.set(Math.cos(rotY), Math.sin(rotY), halfWidth + 0.02, back - 0.02);
  uSunRoomDepth.value.set(height + 0.02, panes.glass, SOFTEST, 0);
  uPanes.value.set(panes.bay, panes.cells, panes.door, panes.width);
  uPaneRise.value.set(panes.base, panes.top, panes.arch, panes.bars);
  uPaneRails.value.set(...panes.rails, ...panes.fanlight);
}
