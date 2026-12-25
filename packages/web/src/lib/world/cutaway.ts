import * as THREE from "three";
import { neighboursOf } from "./houses/neighbours.ts";
import { type Building, type Room, toLocalSpot } from "./plan.ts";
import { SHOP } from "./shopPlan.ts";

const PEEK_RADIUS = { outside: 2.1, inside: 0.75 } as const;
const PEEK_OFF = 0.01;
const PEEK_STOPS = { onFoot: { around: 1.1, overhead: 0.3 }, inBasket: { around: 2.2, overhead: 2.2 }, inCar: { around: 3.6, overhead: 3.6 } } as const;
const WALL_STOP = 0.2;
const FADE_PER_SECOND = 5;
export const CLOSE_UP = 3.5;
const UNDER_THE_CEILING = SHOP.height - (SHOP.cut - SHOP.floor);
const CAP = 0.01;
const ABOVE_THE_DOORSTEP = 0.5;
const DOORWAY = 0.22;
const BEHIND_THE_ROOM = 0.35 + SHOP.wall;
const PARTY_WALL = SHOP.wall + 0.06;
const OVERHANG = 0.4;
const HIGHEST_WALLS = 3.2;

export const WHOLE = { unit: 16, steps: 15 } as const;

export type Peek = keyof typeof PEEK_STOPS | "shut";

export const cutawayUniforms = {
  uPeek: { value: new THREE.Vector4() },
  uPeekStop: { value: new THREE.Vector2(PEEK_STOPS.onFoot.around, PEEK_STOPS.onFoot.overhead) },
  uIsHidden: { value: 0 },
  uRoomAt: { value: new THREE.Vector4() },
  uRoomTurn: { value: new THREE.Vector2(1, 0) },
  uCut: { value: new THREE.Vector2(1, 0) },
  uRoomSize: { value: new THREE.Vector3(1, 1, 1) },
  uRoomSides: { value: new THREE.Vector2(1, 1) },
  uRoomReach: { value: 0 },
};

export const isPeeking = (): boolean => cutawayUniforms.uPeek.value.w > PEEK_OFF;

export const CUTAWAY_GLSL = `
uniform vec4 uPeek;
uniform vec2 uPeekStop;
uniform float uIsHidden;
uniform vec4 uRoomAt;
uniform vec2 uRoomTurn;
uniform vec2 uCut;
uniform vec3 uRoomSize;
uniform vec2 uRoomSides;
uniform float uRoomReach;
const float OPEN_SKY = 40.0;
const float WALL_STOP = ${WALL_STOP.toFixed(1)};
const float HALF_OPEN = 0.81;
const float DEEPEST_INSIDE = 1.6;
const float HEADROOM = 0.85;
const vec3 CUT_SHADE = vec3(0.42, 0.43, 0.5);
vec3 inRoom(vec3 spot) {
  vec3 d = spot - uRoomAt.xyz;
  return vec3(d.x * uRoomTurn.x - d.z * uRoomTurn.y, d.y, d.x * uRoomTurn.y + d.z * uRoomTurn.x);
}
float hidesRoom(vec3 spot) {
  vec3 p = inRoom(spot);
  vec3 eye = inRoom(cameraPosition);
  vec3 ray = p - eye;
  ray += (1.0 - step(vec3(1e-5), abs(ray))) * 1e-5;
  float isShell = step(-uRoomSides.x, p.x) * step(p.x, uRoomSides.y) * step(p.z, uCut.y) * step(-uRoomSize.z, p.z);
  float isAbove = isShell * max(step(uCut.x + ${CAP.toFixed(2)}, p.y), step(0.02, p.z) * step(${ABOVE_THE_DOORSTEP.toFixed(1)}, p.y));
  float isStub = isShell * step(p.y, 0.16);
  vec3 a = (vec3(-uRoomSize.x, 0.0, uRoomSize.y) - eye) / ray;
  vec3 b = (vec3(uRoomSize.x, mix(OPEN_SKY, uCut.x, isShell), ${(SHOP.front - DOORWAY).toFixed(3)}) - eye) / ray;
  vec3 near = min(a, b);
  vec3 far = max(a, b);
  float enter = max(near.x, max(near.y, near.z));
  float leave = min(far.x, min(far.y, far.z));
  float reach = length(ray);
  float isBefore = step(0.0, enter) * step(0.08, (leave - enter) * reach) * step(reach * (1.0 - enter), 0.03);
  return max(isAbove, isBefore * (1.0 - isStub));
}
float peekGrain() { return fract(52.9829189 * fract(dot(floor(gl_FragCoord.xy), vec2(0.06711056, 0.00583715)))); }
float isWallBetween(vec3 spot, vec3 face) { return uIsHidden * step(dot(face, cameraPosition - spot) * dot(face, uPeek.xyz - spot), 0.0); }
vec2 besideSight(vec3 spot) {
  vec3 toFocus = uPeek.xyz - cameraPosition;
  float reach = length(toFocus);
  vec3 sight = toFocus / reach;
  vec3 offset = spot - cameraPosition;
  float along = dot(offset, sight);
  return vec2(length(offset - sight * along), reach - along);
}
float stopAt(vec3 spot) {
  vec3 toEye = cameraPosition - uPeek.xyz;
  float above = spot.y - uPeek.y;
  return above > HEADROOM ? min(uPeekStop.x, uPeekStop.y + above * toEye.y / length(toEye)) : uPeekStop.x;
}
bool isCutAway(vec3 spot, float peekFrom, float stop, float isBetween) {
  vec2 beside = besideSight(spot);
  float open = (1.0 - smoothstep(uPeek.w * 0.62, uPeek.w, beside.x)) * smoothstep(stop - 0.5, stop + 0.2, beside.y) * smoothstep(peekFrom - 0.35, peekFrom + 0.35, spot.y) * isBetween;
  float faded = 0.0;
  if (distance(spot.xz, uRoomAt.xz) < uRoomReach) faded = hidesRoom(spot) * uRoomAt.w;
  return open > 0.5 || faded > 0.02 + peekGrain() * 0.97;
}
float wholeness(float state) { return mod(floor(max(state, 0.0) / ${WHOLE.unit}.0), ${2 * (WHOLE.steps + 1)}.0); }
float shareGone(float whole) { return max(0.0, whole - 1.0) / ${WHOLE.steps}.0; }
float isSeenThroughCut(vec3 spot) {
  vec2 beside = besideSight(spot);
  float away = distance(cameraPosition, uPeek.xyz) - beside.y;
  return step(beside.x * max(0.0, away - DEEPEST_INSIDE), uPeek.w * HALF_OPEN * away) * step(stopAt(spot) - DEEPEST_INSIDE, beside.y);
}
`;

const cutOf = (room: Room, focus: THREE.Vector3) => Math.min(room.height, focus.y - room.y + HIGHEST_WALLS) - UNDER_THE_CEILING;

function isWithin(room: Room, { x, y, z }: THREE.Vector3, focus: THREE.Vector3): boolean {
  const { across, out } = toLocalSpot(room, x, z);
  return Math.abs(across) < room.halfWidth && out < SHOP.front && out > room.back && y - room.y < cutOf(room, focus);
}

export class Cutaway {
  #room: Room | null = null;
  readonly #sides = new THREE.Vector2();
  #open = 0;
  #hidden = 0;

  get opened(): Building | null {
    return this.#open > 0 ? this.#room!.building : null;
  }

  shareOf(room: Room): number {
    return this.#room === room ? this.#open : 0;
  }

  update(camera: THREE.Vector3, focus: THREE.Vector3, isHidden: boolean, room: Room | null, buildings: readonly Building[], peek: Peek, dt: number): void {
    const isShut = peek === "shut" || camera.distanceTo(focus) < CLOSE_UP;
    const wanted = room && !isWithin(room, camera, focus) && Math.hypot(camera.x - focus.x, camera.z - focus.z) > 0.3 ? room : null;
    if (wanted && wanted !== this.#room) {
      if (wanted.building !== this.#room?.building) this.#open = 0;
      this.#room = wanted;
      const { left, right } = neighboursOf(wanted.building, buildings);
      this.#sides.set(Math.min(OVERHANG, Math.max(0, left.gap) / 2), Math.min(OVERHANG, Math.max(0, right.gap) / 2)).addScalar(Math.max(wanted.halfWidth + PARTY_WALL, wanted.building.w / 2));
    }
    this.#open = THREE.MathUtils.clamp(this.#open + (wanted ? 1 : -1) * FADE_PER_SECOND * dt, 0, 1);
    this.#hidden = THREE.MathUtils.clamp(this.#hidden + (isHidden ? 1 : -1) * FADE_PER_SECOND * dt, 0, 1);
    const { uPeek, uPeekStop, uIsHidden, uRoomAt, uRoomTurn, uCut, uRoomSize, uRoomSides, uRoomReach } = cutawayUniforms;
    uPeek.value.set(focus.x, focus.y + 0.7, focus.z, isShut ? PEEK_OFF : room ? PEEK_RADIUS.inside : PEEK_RADIUS.outside);
    if (peek !== "shut") uPeekStop.value.set(PEEK_STOPS[peek].around, PEEK_STOPS[peek].overhead);
    uIsHidden.value = this.#hidden;
    uRoomAt.value.w = this.#open;
    uRoomReach.value = 0;
    if (!this.#room) return;
    const { x, y, z, rotY, halfWidth, back, canopy } = this.#room;
    uRoomAt.value.set(x, y, z, this.#open);
    uRoomTurn.value.set(Math.cos(rotY), Math.sin(rotY));
    uCut.value.set(cutOf(this.#room, focus), canopy);
    const deep = BEHIND_THE_ROOM - back;
    uRoomSize.value.set(halfWidth, back, deep);
    uRoomSides.value.copy(this.#sides);
    const shell = Math.hypot(Math.max(this.#sides.x, this.#sides.y), Math.max(deep, canopy));
    if (this.#open > 0) uRoomReach.value = Math.max(shell, Math.hypot(camera.x - x, camera.z - z)) + CAP;
  }
}
