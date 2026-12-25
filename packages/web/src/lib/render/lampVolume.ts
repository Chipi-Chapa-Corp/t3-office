import * as THREE from "three";
import type { SceneRenderer } from "./gl/sceneRenderer.ts";

const CELLS = 96;
const LEVELS = 12;
const FINEST_CELL = 0.5;
const RANGES = 3;
const MARGIN = 6;
const LIFT = 1.75;
const UPRIGHTNESS = (CELLS / LEVELS) * 1.35;
const MOST_LAMPS = 256;
const FLOATS = 16;
const ROWS = RANGES * 2;

const cellOf = (range: number) => FINEST_CELL * 2 ** range;
const WIDEST = (cellOf(RANGES - 1) * CELLS) / 2;
const float = (value: number) => value.toFixed(5);

export interface LampRoom {
  readonly x: number;
  readonly z: number;
  readonly rotY: number;
  readonly halfWidth: number;
  readonly halfDepth: number;
  readonly floor: number;
  readonly ceiling: number;
}

const CASTS = { bare: 0, shaded: 1, window: 2, floor: 3, room: 4 } as const;

export interface Lamp {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly color: number;
  readonly reach: number;
  readonly decay: number;
  readonly strength: number;
  readonly room?: LampRoom;
  readonly cast?: keyof typeof CASTS;
}

const OUTDOORS: LampRoom = { x: 0, z: 0, rotY: 0, halfWidth: 1e6, halfDepth: 1e6, floor: -1e6, ceiling: 1e6 };

export const lampVolumeUniforms = {
  uLampVolume: { value: null as THREE.Texture | null },
  uLampFocus: { value: new THREE.Vector3() },
  uLampMiddles: { value: Array.from({ length: RANGES }, () => new THREE.Vector3(0, 1e6, 0)) },
};

export const LAMP_VOLUME_GLSL = `
uniform sampler2D uLampVolume;
uniform vec3 uLampFocus;
uniform vec3 uLampMiddles[ ${RANGES} ];
float beyondLamps( vec3 spot ) { return smoothstep( 38.0, 46.0, distance( spot.xz, uLampFocus.xz ) ); }
struct Lamplight { vec3 color; vec3 towards; float indoors; };
vec4 lampSlice( vec2 across, float level, float row ) {
  return texture( uLampVolume, ( vec2( level, row ) + across ) / vec2( ${float(LEVELS)}, ${float(ROWS)} ) );
}
Lamplight lamplightAt( vec3 spot, vec3 facing, float grain ) {
  vec3 away = abs( spot - uLampFocus );
  float far = max( max( away.x, away.z ), away.y * ${float(UPRIGHTNESS)} ) / ${float((CELLS / 2 - MARGIN) * FINEST_CELL)};
  float range = clamp( ceil( log2( max( far, 0.01 ) ) + 0.12 * grain ), 0.0, ${float(RANGES - 1)} );
  float cell = ${float(FINEST_CELL)} * exp2( range );
  vec3 at = ( spot + facing * cell - uLampMiddles[ int( range ) ] ) / cell;
  vec2 across = clamp( at.xz / ${float(CELLS)} + 0.5, ${float(0.5 / CELLS)}, ${float(1 - 0.5 / CELLS)} );
  float height = clamp( at.y + ${float(LEVELS / 2 - 0.5)}, 0.0, ${float(LEVELS - 1.001)} );
  float level = floor( height );
  float share = height - level;
  vec4 color = mix( lampSlice( across, level, range ), lampSlice( across, level + 1.0, range ), share );
  vec3 towards = mix( lampSlice( across, level, range + ${float(RANGES)} ), lampSlice( across, level + 1.0, range + ${float(RANGES)} ), share ).xyz;
  return Lamplight( color.rgb, towards / max( luminance( color.rgb ), 1e-4 ), saturate( color.a - 1.0 ) );
}
`;

const VERTEX = `
attribute vec4 lamp;
attribute vec4 glow;
attribute vec4 room;
attribute vec4 storey;
uniform vec3 uLampMiddles[ ${RANGES} ];
flat varying float vCell;
flat varying float vIsTowards;
flat varying vec4 vLamp;
flat varying vec4 vGlow;
flat varying vec4 vRoom;
flat varying vec4 vStorey;
varying vec3 vSpot;
void main() {
  vLamp = lamp;
  vGlow = glow;
  vRoom = room;
  vStorey = storey;
  float level = mod( position.z, ${float(LEVELS)} );
  float row = floor( position.z / ${float(LEVELS)} );
  float range = mod( row, ${float(RANGES)} );
  vec3 middle = uLampMiddles[ int( range ) ];
  vCell = ${float(FINEST_CELL)} * exp2( range );
  vIsTowards = step( ${float(RANGES)}, row );
  float height = middle.y + ( level + ${float(0.5 - LEVELS / 2)} ) * vCell;
  float slab = min( 0.5 * vCell, 0.3 ) * ( int( storey.y ) == ${CASTS.room} ? - 1.0 : 1.0 );
  float isTouched = step( abs( lamp.y - height ), lamp.w ) * step( storey.z + slab, height ) * step( height, storey.w - slab );
  vec2 rim = vec2( vCell * ${float(CELLS / 2 - 1)} );
  vec2 low = clamp( lamp.xz - lamp.w - middle.xz, - rim, rim );
  vec2 high = clamp( lamp.xz + lamp.w - middle.xz, - rim, rim );
  vec2 spot = mix( low, high, position.xy * isTouched );
  vSpot = vec3( middle.x + spot.x, height, middle.z + spot.y );
  vec2 across = spot / ( vCell * ${float(CELLS)} ) + 0.5;
  gl_Position = vec4( ( vec2( level, row ) + across ) / vec2( ${float(LEVELS / 2)}, ${float(ROWS / 2)} ) - 1.0, 0.0, 1.0 );
}
`;

const FRAGMENT = `
flat varying float vCell;
flat varying float vIsTowards;
flat varying vec4 vLamp;
flat varying vec4 vGlow;
flat varying vec4 vRoom;
flat varying vec4 vStorey;
varying vec3 vSpot;
bool isCast( int kind ) { return int( vStorey.y ) == kind; }
void main() {
  vec2 across = vec2( cos( vStorey.x ), - sin( vStorey.x ) );
  vec2 inRoom = vSpot.xz - vRoom.xy;
  vec2 aside = vec2( dot( inRoom, across ), dot( inRoom, vec2( - across.y, across.x ) ) );
  vec2 toWall = vRoom.zw - abs( aside );
  float nearest = min( toWall.x, toWall.y );
  float up = saturate( ( vSpot.y - vStorey.z ) / ( vStorey.w - vStorey.z ) );
  if ( isCast( ${CASTS.room} ) ) {
    float skin = min( vCell, ${float(FINEST_CELL)} );
    vec2 fromCorner = mix( vec2( 0.55 ), vec2( 1.0 ), smoothstep( 0.0, 1.3, toWall ) );
    vec3 light = vGlow.rgb * fromCorner.x * fromCorner.y * mix( 1.1, 0.7, up );
    gl_FragColor = vec4( light, 1.0 ) * smoothstep( - 0.9 * skin, - 0.4 * skin, nearest ) * ( 1.0 - vIsTowards );
    return;
  }
  vec3 toLamp = vLamp.xyz - vSpot;
  if ( isCast( ${CASTS.window} ) ) toLamp.xz += across * clamp( aside.x, - 0.8 * vRoom.z, 0.8 * vRoom.z );
  if ( isCast( ${CASTS.floor} ) ) toLamp = vec3( 0.0, vStorey.z - vSpot.y, 0.0 );
  float away = max( length( toLamp ), isCast( ${CASTS.window} ) || isCast( ${CASTS.shaded} ) ? 0.7 : 0.2 );
  float fade = max( 0.0, 1.0 - pow4( away / vLamp.w ) );
  vec3 light = vGlow.rgb * fade * fade * pow( away, - vGlow.w ) * smoothstep( 0.1 * vCell, 0.7 * vCell, nearest );
  if ( isCast( ${CASTS.shaded} ) ) light *= mix( 0.03, 1.0, smoothstep( 0.1, 0.85, toLamp.y / away ) );
  gl_FragColor = vec4( mix( light, toLamp / away * dot( light, vec3( 0.2126, 0.7152, 0.0722 ) ), vIsTowards ), 0.0 );
}
`;

const LAYOUT = [["lamp", 0], ["glow", 4], ["room", 8], ["storey", 12]] as const;
const SCREEN = new THREE.Camera();
const color = new THREE.Color();
const focus = new THREE.Vector3();
const next = new THREE.Vector3();

interface Weighed {
  readonly lamp: Lamp;
  readonly weight: number;
}

export function pickLamps(lamps: readonly Lamp[], { x, y, z }: THREE.Vector3): readonly Lamp[] {
  const weighed = lamps.flatMap((lamp): Weighed[] => {
    const away = Math.max(0, Math.hypot(lamp.x - x, lamp.y - y, lamp.z - z) - lamp.reach);
    return lamp.strength > 0 && away < WIDEST ? [{ lamp, weight: lamp.strength / (1 + away * away * 0.014) }] : [];
  });
  if (weighed.length <= MOST_LAMPS) return weighed.map(({ lamp }) => lamp);
  weighed.sort((a, b) => b.weight - a.weight);
  const weakest = weighed[MOST_LAMPS]!.weight;
  return weighed.slice(0, MOST_LAMPS).map(({ lamp, weight }) => ({ ...lamp, strength: lamp.strength * THREE.MathUtils.smoothstep(weight, weakest, weakest * 1.45) }));
}

export class LampVolume {
  readonly #target = new THREE.WebGLRenderTarget(CELLS * LEVELS, CELLS * ROWS, {
    type: THREE.HalfFloatType,
    minFilter: THREE.LinearFilter,
    magFilter: THREE.LinearFilter,
    depthBuffer: false,
  });
  readonly #lamps = new THREE.InstancedInterleavedBuffer(new Float32Array(MOST_LAMPS * FLOATS), FLOATS);
  readonly #mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;
  readonly #painted = new Float32Array(MOST_LAMPS * FLOATS);
  readonly #shining: Lamp[] = [];
  #count = -1;

  constructor() {
    const geometry = new THREE.InstancedBufferGeometry();
    const slices = Array.from({ length: LEVELS * ROWS }, (_, slice) => slice);
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(slices.flatMap((slice) => [0, 0, slice, 1, 0, slice, 0, 1, slice, 1, 1, slice]), 3));
    geometry.setIndex(slices.flatMap((slice) => [0, 1, 2, 2, 1, 3].map((corner) => slice * 4 + corner)));
    for (const [name, offset] of LAYOUT) geometry.setAttribute(name, new THREE.InterleavedBufferAttribute(this.#lamps, 4, offset));
    this.#lamps.setUsage(THREE.DynamicDrawUsage);
    this.#mesh = new THREE.Mesh(
      geometry,
      new THREE.ShaderMaterial({
        uniforms: lampVolumeUniforms,
        vertexShader: VERTEX,
        fragmentShader: `#include <common>\n${FRAGMENT}`,
        side: THREE.DoubleSide,
        transparent: true,
        blending: THREE.CustomBlending,
        blendSrc: THREE.OneFactor,
        blendDst: THREE.OneFactor,
        depthTest: false,
        depthWrite: false,
      }),
    );
    this.#mesh.frustumCulled = false;
  }

  compile(renderer: SceneRenderer): void {
    renderer.setRenderTarget(this.#target);
    renderer.compile(this.#mesh, SCREEN);
    renderer.setRenderTarget(null);
  }

  darken(): void {
    this.#shining.length = 0;
  }

  shine(lamp: Lamp): void {
    this.#shining.push(lamp);
  }

  paint(renderer: SceneRenderer, visitor: THREE.Vector3): void {
    focus.copy(visitor).setY(visitor.y + LIFT);
    lampVolumeUniforms.uLampFocus.value.copy(focus);
    const hasMoved = this.#moveRanges();
    if (!this.#load(pickLamps(this.#shining, focus)) && !hasMoved) return;
    renderer.setRenderTarget(this.#target);
    renderer.clear(true, false);
    if (this.#count > 0) renderer.render(this.#mesh, SCREEN);
    renderer.setRenderTarget(null);
    lampVolumeUniforms.uLampVolume.value = this.#target.texture;
  }

  dispose(): void {
    this.#mesh.geometry.dispose();
    this.#mesh.material.dispose();
    this.#target.dispose();
  }

  #load(lamps: readonly Lamp[]): boolean {
    lamps.forEach(({ x, y, z, color: hex, reach, decay, strength, room = OUTDOORS, cast = "bare" }, i) => {
      color.setHex(hex).multiplyScalar(strength);
      const { halfWidth, halfDepth, rotY, floor, ceiling } = room;
      this.#lamps.set(
        [x, y, z, reach, color.r, color.g, color.b, decay, room.x, room.z, halfWidth, halfDepth, rotY, CASTS[cast], floor, ceiling],
        i * FLOATS,
      );
    });
    const loaded = this.#lamps.array;
    const end = lamps.length * FLOATS;
    let same = lamps.length === this.#count ? 0 : end + 1;
    while (same < end && loaded[same] === this.#painted[same]) same += 1;
    if (same === end) return false;
    this.#painted.set(loaded);
    this.#count = lamps.length;
    this.#mesh.geometry.instanceCount = lamps.length;
    this.#lamps.needsUpdate = true;
    return true;
  }

  #moveRanges(): boolean {
    const step = cellOf(RANGES - 1);
    return lampVolumeUniforms.uLampMiddles.value.reduce((hasMoved, middle, range) => {
      const cell = cellOf(range);
      next.set(Math.round(focus.x / step) * step, Math.round(focus.y / cell) * cell, Math.round(focus.z / step) * step);
      if (middle.equals(next)) return hasMoved;
      middle.copy(next);
      return true;
    }, false);
  }
}
