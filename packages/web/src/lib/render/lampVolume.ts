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

export interface Lamp {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly color: number;
  readonly reach: number;
  readonly decay: number;
  readonly strength: number;
  readonly room?: LampRoom;
}

const OUTDOORS: LampRoom = { x: 0, z: 0, rotY: 0, halfWidth: 1e6, halfDepth: 1e6, floor: -1e6, ceiling: 1e6 };

export const lampVolumeUniforms = {
  uLampVolume: { value: null as THREE.Texture | null },
  uLampFocus: { value: new THREE.Vector3() },
  uLampMiddles: { value: Array.from({ length: RANGES }, () => new THREE.Vector3(0, 1e6, 0)) },
};

export const LAMP_VOLUME_GLSL = `
uniform sampler3D uLampVolume;
uniform vec3 uLampFocus;
uniform vec3 uLampMiddles[ ${RANGES} ];
struct Lamplight { vec3 color; vec3 towards; };
Lamplight lamplightAt( vec3 spot, vec3 facing, float grain ) {
  vec3 away = abs( spot - uLampFocus );
  float far = max( max( away.x, away.z ), away.y * ${float(UPRIGHTNESS)} ) / ${float((CELLS / 2 - MARGIN) * FINEST_CELL)};
  float range = clamp( ceil( log2( max( far, 0.01 ) ) + 0.12 * grain ), 0.0, ${float(RANGES - 1)} );
  float cell = ${float(FINEST_CELL)} * exp2( range );
  vec3 at = ( spot + facing * cell - uLampMiddles[ int( range ) ] ) / cell;
  vec2 across = at.xz / ${float(CELLS)} + 0.5;
  float up = ( clamp( at.y + ${float(LEVELS / 2)}, 0.5, ${float(LEVELS - 0.5)} ) + range * ${float(LEVELS)} ) / ${float(LEVELS * RANGES * 2)};
  vec3 color = texture( uLampVolume, vec3( across, up ) ).rgb;
  return Lamplight( color, texture( uLampVolume, vec3( across, up + 0.5 ) ).xyz / max( luminance( color ), 1e-4 ) );
}
`;

const VERTEX = `
attribute vec4 lamp;
attribute vec4 glow;
attribute vec4 room;
attribute vec4 storey;
uniform vec3 uMiddle;
uniform float uCell;
uniform float uHeight;
flat varying vec4 vLamp;
flat varying vec4 vGlow;
flat varying vec4 vRoom;
flat varying vec2 vTurn;
varying vec3 vSpot;
void main() {
  vLamp = lamp;
  vGlow = glow;
  vRoom = room;
  vTurn = storey.xy;
  float slab = min( 0.5 * uCell, 0.3 );
  float isTouched = step( abs( lamp.y - uHeight ), lamp.w ) * step( storey.z + slab, uHeight ) * step( uHeight, storey.w - slab );
  vec2 low = max( lamp.xz - lamp.w, uMiddle.xz - uCell * ${float(CELLS / 2 - 1)} );
  vec2 high = min( lamp.xz + lamp.w, uMiddle.xz + uCell * ${float(CELLS / 2 - 1)} );
  vec2 spot = mix( low, max( low, high ), position.xy * isTouched );
  vSpot = vec3( spot.x, uHeight, spot.y );
  gl_Position = vec4( ( spot - uMiddle.xz ) / ( uCell * ${float(CELLS / 2)} ), 0.0, 1.0 );
}
`;

const FRAGMENT = `
uniform float uCell;
uniform float uIsTowards;
flat varying vec4 vLamp;
flat varying vec4 vGlow;
flat varying vec4 vRoom;
flat varying vec2 vTurn;
varying vec3 vSpot;
void main() {
  vec3 toLamp = vLamp.xyz - vSpot;
  float away = max( length( toLamp ), 0.2 );
  float fade = max( 0.0, 1.0 - pow4( away / vLamp.w ) );
  vec2 inRoom = vSpot.xz - vRoom.xy;
  vec2 toWall = vRoom.zw - abs( vec2( dot( inRoom, vec2( vTurn.x, - vTurn.y ) ), dot( inRoom, vTurn.yx ) ) );
  vec3 light = vGlow.rgb * fade * fade * pow( away, - vGlow.w ) * smoothstep( 0.0, 0.6 * uCell, min( toWall.x, toWall.y ) );
  gl_FragColor = vec4( mix( light, toLamp / away * dot( light, vec3( 0.2126, 0.7152, 0.0722 ) ), uIsTowards ), 1.0 );
}
`;

const LAYOUT = [["lamp", 0], ["glow", 4], ["room", 8], ["storey", 12]] as const;
const SCREEN = new THREE.Camera();
const color = new THREE.Color();
const focus = new THREE.Vector3();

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
  readonly #target = new THREE.WebGL3DRenderTarget(CELLS, CELLS, LEVELS * RANGES * 2, {
    type: THREE.HalfFloatType,
    minFilter: THREE.LinearFilter,
    magFilter: THREE.LinearFilter,
    depthBuffer: false,
  });
  readonly #uniforms = { uMiddle: { value: new THREE.Vector3() }, uCell: { value: 0 }, uHeight: { value: 0 }, uIsTowards: { value: 0 } };
  readonly #lamps = new THREE.InstancedInterleavedBuffer(new Float32Array(MOST_LAMPS * FLOATS), FLOATS);
  readonly #mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;
  readonly #painted = Array.from({ length: RANGES }, () => ({ middle: new THREE.Vector3(0, 1e6, 0), lamps: new Float32Array(MOST_LAMPS * FLOATS), count: 0 }));
  readonly #shining: Lamp[] = [];
  #count = 0;
  #outer = 1;

  constructor() {
    const geometry = new THREE.InstancedBufferGeometry();
    geometry.setAttribute("position", new THREE.Float32BufferAttribute([0, 0, 0, 1, 0, 0, 0, 1, 0, 1, 1, 0], 3));
    geometry.setIndex([0, 1, 2, 2, 1, 3]);
    for (const [name, offset] of LAYOUT) geometry.setAttribute(name, new THREE.InterleavedBufferAttribute(this.#lamps, 4, offset));
    this.#lamps.setUsage(THREE.DynamicDrawUsage);
    this.#mesh = new THREE.Mesh(
      geometry,
      new THREE.ShaderMaterial({
        uniforms: this.#uniforms,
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
    this.#load(pickLamps(this.#shining, focus));
    this.#paintRange(renderer, 0);
    this.#paintRange(renderer, this.#outer);
    this.#outer = this.#outer + 1 < RANGES ? this.#outer + 1 : 1;
    renderer.setRenderTarget(null);
    lampVolumeUniforms.uLampFocus.value.copy(focus);
    lampVolumeUniforms.uLampVolume.value = this.#target.texture;
  }

  dispose(): void {
    this.#mesh.geometry.dispose();
    this.#mesh.material.dispose();
    this.#target.dispose();
  }

  #load(lamps: readonly Lamp[]): void {
    lamps.forEach(({ x, y, z, color: hex, reach, decay, strength, room = OUTDOORS }, i) => {
      color.setHex(hex).multiplyScalar(strength);
      const { halfWidth, halfDepth, rotY, floor, ceiling } = room;
      this.#lamps.set(
        [x, y, z, reach, color.r, color.g, color.b, decay, room.x, room.z, halfWidth, halfDepth, Math.cos(rotY), Math.sin(rotY), floor, ceiling],
        i * FLOATS,
      );
    });
    this.#count = lamps.length;
    this.#mesh.geometry.instanceCount = lamps.length;
    this.#lamps.needsUpdate = true;
  }

  #paintRange(renderer: SceneRenderer, range: number): void {
    const { uMiddle, uCell, uHeight, uIsTowards } = this.#uniforms;
    const cell = cellOf(range);
    const step = cellOf(RANGES - 1);
    uMiddle.value.set(Math.round(focus.x / step) * step, Math.round(focus.y / cell) * cell, Math.round(focus.z / step) * step);
    const painted = this.#painted[range]!;
    const lamps = this.#lamps.array.subarray(0, this.#count * FLOATS) as Float32Array;
    if (painted.count === this.#count && painted.middle.equals(uMiddle.value) && lamps.every((value, i) => value === painted.lamps[i])) return;
    painted.middle.copy(uMiddle.value);
    painted.lamps.set(lamps);
    painted.count = this.#count;
    lampVolumeUniforms.uLampMiddles.value[range]!.copy(uMiddle.value);
    uCell.value = cell;
    for (let level = 0; level < LEVELS * 2; level += 1) {
      const isTowards = level >= LEVELS;
      uIsTowards.value = Number(isTowards);
      uHeight.value = uMiddle.value.y + ((level % LEVELS) + 0.5 - LEVELS / 2) * cell;
      renderer.setRenderTarget(this.#target, (range + (isTowards ? RANGES : 0)) * LEVELS + (level % LEVELS));
      renderer.clear(true, false);
      if (this.#count > 0) renderer.render(this.#mesh, SCREEN);
    }
  }
}
