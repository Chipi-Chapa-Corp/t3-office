import { WORLD_SCALE } from "@t3-office/protocol";
import * as THREE from "three";
import type { ColliderField } from "../colliderField.ts";
import type { Block } from "../elsewhere/elsewhere.ts";
import { resolveCircleCollisions } from "../collisions.ts";
import { isEditableElement } from "../keyboardShortcuts.ts";
import { ANY_PITCH } from "./cellar/cellarPlan.ts";
import { LooseMouse } from "./looseMouse.ts";
import { heightOf } from "./site.ts";
import type { Vault } from "./halls.ts";
import type { Scope } from "./lookout.ts";
import { type Building, type Room, toLocalSpot } from "./plan.ts";

const ZOOM = { closest: 0.13, firstPersonBelow: 0.16, steppedBack: 0.24, farthest: 3.3 } as const;
const ZOOM_PER_WHEEL = 0.0012;
const ORBIT_PITCH = { lowest: -0.6, highest: 1.5 } as const;
const LOOK_PITCH = 1.5;
const LOOK_AHEAD = 0.04;
const TURN_PER_PIXEL = 0.0022;
const STEEPEST_TILT = 2;
const LOOKS_AROUND = "looks-around";
export const ORBIT_FOV = 34;
const EYE_FOV = 62;
const WIDENS_INSIDE = 0.35;
const SCOPE_FOV = { closest: 7, opening: 24, widest: 40 } as const;
const SCOPE_PITCH = { lowest: -0.35, opening: 0.16, highest: 0.7 } as const;
const SCOPE_SIGHT = 45;
const ABOVE_FLOOR = 0.4;
const CHEST = 1.5;
const LOWEST_CAMERA = 1.1;
const MIDRIFF = 0.7;
const SHOULDER = 0.3;
const CAMERA_RADIUS = 0.3;
const ARM_STEP = 0.3;
const SHORTEST_ARM = 1.4;
const BUILDING_GAP = 0.8;
const DEEPEST_CELLAR = 4;
const BLEND_SPEED = 9;
const ARM_SPEED = 12;
const LEAN_SPEED = 9;
const STROLL = 0.52;
const TURN_SPEED = 7;
const REACH = 5.5;
const ARM = 2.6;
const AHEAD = Math.cos(0.85);
const UNDER_FOOT = 0.4;
const SEEN = { aside: 0.35, above: 0.35, below: 1.3 } as const;
const FRAME = { side: 0.8, below: -0.72, above: 0.74, nearest: -0.2 } as const;
const CAPTION = { ahead: 3, below: 0.75, belowDials: 1.6, overhead: 3.3 } as const;
const THROW_ANGLE = 0.62;
const THROW_ABOVE_LOOK = 0.24;
const UPRIGHT = new THREE.Vector3();
const UP = new THREE.Vector3(0, 1, 0);
const MIDDLE = new THREE.Vector2();
const caster = new THREE.Raycaster();
const framed = new THREE.Vector3();
const FACE_AHEAD = new THREE.Matrix4().makeRotationY(Math.PI);

export interface Held<T> {
  current: T;
}

export interface CameraPose {
  readonly yaw: Held<number>;
  readonly pitch: Held<number>;
  readonly zoom: Held<number>;
}

export interface View {
  readonly zoom: number;
  readonly pitch: number;
}

export interface PointerAim {
  readonly button: number;
  readonly clientX: number;
  readonly clientY: number;
  readonly pointerId: number;
  readonly shiftKey: boolean;
  preventDefault(): void;
}

export type MouseMode = "orbit" | "free" | "held" | "loose";

export interface ViewFrame {
  readonly focus: THREE.Vector3;
  readonly head: THREE.Object3D | null;
  readonly ridingBody: THREE.Object3D | null;
  readonly distance: number;
  readonly buildings: readonly Building[];
  readonly solids: ColliderField;
  readonly floorAt: (x: number, z: number, below: number) => number;
  readonly room: Room | null;
  readonly space: Block | null;
  readonly vault: Vault | null;
  readonly leastPitchAt: (focus: THREE.Vector3, yaw: number) => number;
  readonly rose: number;
  readonly eye: THREE.Vector3 | null;
  readonly widens: number;
  readonly dt: number;
}

const direction = new THREE.Vector3();
const headAt = new THREE.Vector3();
const bodyAt = new THREE.Vector3();
const leaning = new THREE.Vector3();
const midriff = new THREE.Vector3();
const toCamera = new THREE.Vector3();

type Crossing = readonly [enter: number, leave: number];

function crossBuilding(from: THREE.Vector3, along: THREE.Vector3, length: number, building: Building, gap: number): Crossing | null {
  const reach = length + building.w / 2 + building.d + gap * 2;
  if (Math.abs(from.x - building.x) > reach || Math.abs(from.z - building.z) > reach) return null;
  const start = toLocalSpot(building, from.x, from.z);
  const step = toLocalSpot({ x: 0, z: 0, rotY: building.rotY }, along.x, along.z);
  const spans = [
    { start: start.across, step: step.across, low: -building.w / 2 - gap, high: building.w / 2 + gap },
    { start: from.y, step: along.y, low: -DEEPEST_CELLAR, high: heightOf(building) + gap },
    { start: start.out, step: step.out, low: -building.d - gap, high: gap },
  ];
  let enter = 0;
  let leave = length;
  for (const { start: at, step: pace, low, high } of spans) {
    const [near, far] = [(low - at) / pace, (high - at) / pace];
    enter = Math.max(enter, Math.min(near, far));
    leave = Math.min(leave, Math.max(near, far));
  }
  return enter < leave ? [enter, leave] : null;
}

export function clearArm(from: THREE.Vector3, along: THREE.Vector3, length: number, buildings: readonly Building[]): number {
  let clear = length;
  for (const building of buildings) clear = crossBuilding(from, along, clear, building, BUILDING_GAP)?.[0] || clear;
  return clear;
}

export function clearSpace(from: THREE.Vector3, along: THREE.Vector3, length: number, { from: low, to: high }: Block): number {
  const [start, step] = [from.toArray(), along.toArray()];
  return start.reduce((clear, at, axis) => {
    const wall = step[axis]! > 0 ? high[axis]! - CAMERA_RADIUS : low[axis]! + CAMERA_RADIUS;
    return step[axis] === 0 ? clear : Math.min(clear, Math.max(0, (wall - at) / step[axis]!));
  }, length);
}

export function clearSeat(from: THREE.Vector3, along: THREE.Vector3, length: number, buildings: readonly Building[], home: Building): number {
  const crossings = buildings.flatMap((building) => (building === home ? [] : [crossBuilding(from, along, length, building, 0)])).filter((crossing) => crossing !== null);
  return crossings.toSorted((a, b) => b[1] - a[1]).reduce((clear, [enter, leave]) => (enter < clear && clear <= leave ? enter : clear), length);
}

export function isBehindBuilding(focus: THREE.Vector3, camera: THREE.Vector3, buildings: readonly Building[]): boolean {
  midriff.copy(focus).setY(focus.y + MIDRIFF);
  toCamera.copy(camera).sub(midriff);
  const away = toCamera.length();
  toCamera.divideScalar(away);
  return buildings.some((building) => crossBuilding(midriff, toCamera, away, building, SHOULDER) !== null);
}

function isInside(spot: THREE.Vector3, solids: ColliderField): boolean {
  const [x, y] = [spot.x / WORLD_SCALE, spot.z / WORLD_SCALE];
  const free = resolveCircleCollisions(x, y, CAMERA_RADIUS / WORLD_SCALE, solids.around(x, y), spot.y);
  return free.x !== x || free.y !== y;
}

function isForbidden(refusal: unknown): boolean {
  return refusal instanceof DOMException && refusal.name === "SecurityError" && !refusal.message.includes("exited the lock");
}

interface Peering {
  readonly scope: Scope;
  readonly yawBefore: number;
  readonly pitchBefore: number;
  fov: number;
}

export interface Gaze {
  readonly missOf: (at: readonly [number, number, number]) => number;
}

export class Viewpoint implements Gaze {
  readonly position = new THREE.Vector3();
  readonly look = new THREE.Vector3();
  readonly frame = new THREE.Matrix4();
  readonly caption: [number, number, number] = [0, 0, 0];
  readonly reach = REACH;
  readonly arm = ARM;
  readonly #canvas: HTMLCanvasElement;
  readonly #camera: THREE.Camera;
  readonly #pose: CameraPose;
  readonly #report: (mode: MouseMode) => void;
  readonly #isMouseLent: () => boolean;
  readonly #listeners = new AbortController();
  readonly #eye = new THREE.Vector3();
  readonly #lean = new THREE.Vector3();
  #fov = ORBIT_FOV;
  #near = 0.5;
  #closeness: number;
  #arm = 0;
  #leastPitch = ANY_PITCH;
  #otherPitch: number;
  #isRunning = false;
  #isConfined = false;
  #loose: LooseMouse | null = null;
  #isLockForbidden = false;
  #pointed: THREE.Vector2 | null = null;
  #isByTouch = false;
  #before: View | null = null;
  #stillToTurn = 0;
  #peering: Peering | null = null;

  constructor(canvas: HTMLCanvasElement, camera: THREE.Camera, pose: CameraPose, report: (mode: MouseMode) => void, isMouseLent: () => boolean) {
    this.#canvas = canvas;
    this.#camera = camera;
    this.#pose = pose;
    this.#report = report;
    this.#isMouseLent = isMouseLent;
    this.#closeness = this.isFirstPerson ? 1 : 0;
    this.#otherPitch = this.isFirstPerson ? Math.PI / 5 : LOOK_AHEAD;
    const { signal } = this.#listeners;
    document.addEventListener(
      "pointerlockchange",
      () => {
        if (this.#isLocked) this.#follow(null);
        else this.#tell();
      },
      { signal },
    );
    document.addEventListener("focusin", ({ target }) => isEditableElement(target) && this.release(), { signal });
    window.addEventListener("keydown", ({ key }) => key === "Shift" && (this.#isRunning = true), { signal });
    window.addEventListener("keyup", ({ key }) => key === "Shift" && (this.#isRunning = false), { signal });
    window.addEventListener(
      "keydown",
      (event) => {
        if (event.key !== "Escape" || !this.#loose) return;
        event.stopPropagation();
        this.release();
      },
      { signal, capture: true },
    );
    window.addEventListener(
      "blur",
      () => {
        this.#isRunning = false;
        this.release();
      },
      { signal },
    );
    canvas.addEventListener("pointermove", (event) => this.#turn(event), { signal });
    canvas.addEventListener("pointerleave", () => this.#loose?.leave(), { signal });
    for (const move of ["pointermove", "pointerdown"] as const) canvas.addEventListener(move, (event) => this.#point(event), { signal });
    canvas.addEventListener("pointerup", ({ pointerType }) => pointerType === "touch" && this.forgetPointer(), { signal });
    this.#tell();
  }

  get isFirstPerson(): boolean {
    return this.#isConfined || this.#pose.zoom.current < ZOOM.firstPersonBelow;
  }

  get isHoldingMouse(): boolean {
    return this.#isLocked || this.#loose !== null;
  }

  get isInsideHead(): boolean {
    return this.#closeness > 0.55 && !this.isPeering;
  }

  get isPeering(): boolean {
    return this.#peering !== null;
  }

  get steadiness(): number {
    return this.#peering ? this.#peering.fov / EYE_FOV : 1;
  }

  get throwAngle(): number {
    return this.isFirstPerson ? THROW_ABOVE_LOOK - this.#pose.pitch.current : THROW_ANGLE;
  }

  get pace(): number {
    return this.isFirstPerson && !this.#isRunning ? STROLL : 1;
  }

  limitPitch(pitch: number): number {
    const { lowest, highest } = this.isPeering ? SCOPE_PITCH : this.isFirstPerson ? { lowest: -LOOK_PITCH, highest: LOOK_PITCH } : ORBIT_PITCH;
    return THREE.MathUtils.clamp(pitch, lowest, highest);
  }

  peer(scope: Scope): void {
    const { yaw, pitch } = this.#pose;
    this.#peering = { scope, yawBefore: yaw.current, pitchBefore: pitch.current, fov: SCOPE_FOV.opening };
    [yaw.current, pitch.current] = [scope.yaw, SCOPE_PITCH.opening];
  }

  stopPeering(): void {
    if (!this.#peering) return;
    [this.#pose.yaw.current, this.#pose.pitch.current] = [this.#peering.yawBefore, this.#peering.pitchBefore];
    this.#peering = null;
  }

  aimFocus(focus: THREE.Vector3): boolean {
    if (!this.#peering) return false;
    const { x, z } = this.#peering.scope;
    const yaw = this.#pose.yaw.current;
    focus.set(x - Math.sin(yaw) * SCOPE_SIGHT, 0, z - Math.cos(yaw) * SCOPE_SIGHT);
    return true;
  }

  zoomBy(wheel: number): void {
    if (this.#peering) {
      this.#peering.fov = THREE.MathUtils.clamp(this.#peering.fov * Math.exp(wheel * ZOOM_PER_WHEEL), SCOPE_FOV.closest, SCOPE_FOV.widest);
      return;
    }
    if (this.#isConfined) return;
    const { zoom } = this.#pose;
    const wasFirstPerson = this.isFirstPerson;
    zoom.current = THREE.MathUtils.clamp(zoom.current * Math.exp(wheel * ZOOM_PER_WHEEL), ZOOM.closest, ZOOM.farthest);
    if (this.isFirstPerson === wasFirstPerson) return;
    if (!this.isFirstPerson) zoom.current = ZOOM.steppedBack;
    this.#changeEyes();
  }

  #confine(isConfined: boolean): void {
    const wasFirstPerson = this.isFirstPerson;
    this.#isConfined = isConfined;
    if (this.isFirstPerson !== wasFirstPerson) this.#changeEyes();
  }

  turnTo(facing: number): void {
    const { yaw } = this.#pose;
    if (this.isFirstPerson) this.#stillToTurn = Math.atan2(Math.sin(facing + Math.PI - yaw.current), Math.cos(facing + Math.PI - yaw.current));
  }

  watch(view: View, facing: number): void {
    this.#stillToTurn = 0;
    const { yaw, zoom, pitch } = this.#pose;
    this.#before = { zoom: zoom.current, pitch: pitch.current };
    yaw.current = facing - Math.PI;
    this.#take(view);
  }

  lookAway(): void {
    if (this.#before) this.#take(this.#before);
    this.#before = null;
  }

  takesPress(button: number): boolean {
    if (!this.isFirstPerson || this.#isLocked || this.#isByTouch || this.#isMouseLent() || button !== 0) return false;
    if (this.#loose && this.#isLockForbidden) return false;
    const isTaken = !this.#loose;
    void this.#hold(true);
    return isTaken;
  }

  release(): void {
    if (this.#isLocked) document.exitPointerLock();
    if (this.#loose) this.#follow(null);
  }

  resume(): void {
    if (this.isFirstPerson) void this.#hold(false);
  }

  get sight(): THREE.Ray | null {
    const spot = this.isHoldingMouse ? MIDDLE : (this.#pointed ?? (this.isFirstPerson ? MIDDLE : null));
    if (!spot) return null;
    caster.setFromCamera(spot, this.#camera);
    return caster.ray;
  }

  isAhead({ x, z }: { readonly x: number; readonly z: number }): boolean {
    if (!this.isFirstPerson) return true;
    const yaw = this.#pose.yaw.current;
    const [dx, dz] = [x - this.position.x, z - this.position.z];
    const away = Math.hypot(dx, dz);
    return away < UNDER_FOOT || -dx * Math.sin(yaw) - dz * Math.cos(yaw) > away * AHEAD;
  }

  readonly missOf: Gaze["missOf"] = ([x, y, z]) => {
    const sight = this.isFirstPerson ? this.sight : null;
    if (!sight) return Infinity;
    const { origin, direction } = sight;
    const [dx, dz, level] = [x - origin.x, z - origin.z, Math.hypot(direction.x, direction.z)];
    const along = (dx * direction.x + dz * direction.z) / level ** 2;
    const aside = Math.abs(dx * direction.z - dz * direction.x) / level;
    const above = origin.y + direction.y * along - y;
    return along > 0 && aside < SEEN.aside && above < SEEN.above && above > -SEEN.below ? aside : Infinity;
  };

  keepInSight(at: readonly [number, number, number]): readonly [number, number, number] {
    if (!this.isFirstPerson) return at;
    framed.set(...at).applyMatrix4(this.#camera.matrixWorldInverse);
    framed.setZ(Math.min(framed.z, FRAME.nearest)).applyMatrix4(this.#camera.projectionMatrix);
    framed.setX(THREE.MathUtils.clamp(framed.x, -FRAME.side, FRAME.side)).setY(THREE.MathUtils.clamp(framed.y, FRAME.below, FRAME.above));
    return framed.unproject(this.#camera).toArray();
  }

  get isByTouch(): boolean {
    return this.#isByTouch;
  }

  forgetPointer(): void {
    this.#pointed = null;
  }

  aim(event: PointerEvent): PointerAim {
    return this.isHoldingMouse ? this.aimAhead(event.button, event) : event;
  }

  aimAhead(button: number, { shiftKey, pointerId = 0 }: { readonly shiftKey: boolean; readonly pointerId?: number }): PointerAim {
    const { left, top, width, height } = this.#canvas.getBoundingClientRect();
    return { button, shiftKey, pointerId, clientX: left + width / 2, clientY: top + height / 2, preventDefault() {} };
  }

  update({ focus, head, ridingBody, distance, buildings, solids, floorAt, room, space, vault, leastPitchAt, rose, eye, widens, dt }: ViewFrame): void {
    this.#confine(vault !== null);
    if (this.#loose) this.#pose.yaw.current -= this.#loose.spin(dt) * this.steadiness;
    const turned = this.#stillToTurn * Math.min(1, dt * TURN_SPEED);
    this.#stillToTurn -= turned;
    this.#pose.yaw.current += turned;
    if (this.#peering) {
      this.#peer(this.#peering);
      return;
    }
    const target = this.isFirstPerson && head ? 1 : 0;
    this.#closeness += (target - this.#closeness) * Math.min(1, dt * BLEND_SPEED);
    if (Math.abs(target - this.#closeness) < 0.002) this.#closeness = target;
    const closeness = this.#closeness;
    const pitch = this.#pose.pitch.current;
    const [orbitPitch, eyePitch] = this.isFirstPerson ? [this.#otherPitch, pitch] : [pitch, this.#otherPitch];
    const yaw = this.#pose.yaw.current;
    const leastPitch = leastPitchAt(focus, yaw);
    this.#leastPitch += (leastPitch - this.#leastPitch) * Math.min(1, dt * ARM_SPEED);
    const shown = THREE.MathUtils.lerp(Math.max(orbitPitch, this.#leastPitch), eyePitch, closeness);
    direction.set(Math.sin(yaw) * Math.cos(shown), Math.sin(shown), Math.cos(yaw) * Math.cos(shown));

    const chest = CHEST * Math.max(THREE.MathUtils.smoothstep(-shown, -0.6, -0.1), 1 - THREE.MathUtils.smoothstep(distance, 5, 13));
    this.look.set(focus.x, focus.y + chest, focus.z);
    const aboveGround = direction.y < 0 ? Math.max(SHORTEST_ARM, (this.look.y - LOWEST_CAMERA) / -direction.y) : distance;
    const longest = Math.min(distance, aboveGround);
    let arm = room ? clearSeat(this.look, direction, longest, buildings, room.building) : clearArm(this.look, direction, longest, buildings);
    if (space) arm = clearSpace(this.look, direction, arm, space);
    const reachOut = () => this.position.copy(this.look).addScaledVector(direction, arm);
    const isBuried = ({ x, y, z }: THREE.Vector3) => y < floorAt(x, z, y) + ABOVE_FLOOR;
    while (arm > SHORTEST_ARM && (space ? isInside(reachOut(), solids) : leastPitch < 0 && (isInside(reachOut(), solids) || isBuried(this.position)))) arm -= ARM_STEP;
    this.#arm += (arm - this.#arm) * (this.#arm === 0 ? 1 : Math.min(1, dt * ARM_SPEED));
    arm = this.#arm;
    reachOut();
    if (head) {
      head.updateWorldMatrix(true, false);
      head.localToWorld(headAt.set(0, 0.2, 0.06));
      if (ridingBody) leaning.copy(headAt).sub(bodyAt.setFromMatrixPosition(ridingBody.matrixWorld));
      this.#lean.lerp(ridingBody ? leaning : UPRIGHT, Math.min(1, dt * LEAN_SPEED));
      this.#eye.x = focus.x + this.#lean.x;
      this.#eye.z = focus.z + this.#lean.z;
      this.#eye.y += rose;
      this.#eye.y += (headAt.y + rose - this.#eye.y) * (closeness === 0 ? 1 : Math.min(1, dt * 14));
      if (eye) this.#eye.copy(eye);
      if (vault) vault(this.#eye);
      this.position.lerp(this.#eye, closeness);
    }
    this.look.copy(this.position).sub(direction);
    this.frame.lookAt(this.position, this.look, UP).multiply(FACE_AHEAD).setPosition(this.position);
    const { x, y, z } = this.position;
    if (this.isInsideHead) [this.caption[0], this.caption[1], this.caption[2]] = [x - direction.x * CAPTION.ahead, y - direction.y * CAPTION.ahead - (eye ? CAPTION.belowDials : CAPTION.below), z - direction.z * CAPTION.ahead];
    else [this.caption[0], this.caption[1], this.caption[2]] = [focus.x, focus.y + CAPTION.overhead, focus.z];
    this.#fov = THREE.MathUtils.lerp(ORBIT_FOV + widens, EYE_FOV + widens * WIDENS_INSIDE, Math.max(closeness, space ? 1 - THREE.MathUtils.smoothstep(arm, 4, 14) : 0));
    this.#near = THREE.MathUtils.clamp(arm * (1 - closeness) * 0.06, 0.08, 0.5);
  }

  shift(by: THREE.Vector3): void {
    for (const spot of [this.#eye, this.position, this.look]) spot.add(by);
  }

  applyLens(camera: THREE.PerspectiveCamera, share: number): void {
    const fov = THREE.MathUtils.lerp(ORBIT_FOV, this.#fov, share);
    if (camera.fov === fov && camera.near === this.#near) return;
    camera.fov = fov;
    camera.near = this.#near;
    camera.updateProjectionMatrix();
  }

  dispose(): void {
    this.release();
    this.#listeners.abort();
  }

  #changeEyes(): void {
    const { pitch } = this.#pose;
    const pitchBefore = pitch.current;
    pitch.current = this.isFirstPerson ? LOOK_AHEAD : this.#otherPitch;
    this.#otherPitch = pitchBefore;
    if (this.isFirstPerson) this.resume();
    else this.release();
    this.#tell();
  }

  #take(view: View): void {
    const { zoom, pitch } = this.#pose;
    const wasFirstPerson = this.isFirstPerson;
    const pitchBefore = pitch.current;
    [zoom.current, pitch.current] = [view.zoom, view.pitch];
    if (this.isFirstPerson === wasFirstPerson) return;
    this.#otherPitch = pitchBefore;
    if (this.isFirstPerson) this.resume();
    else this.release();
    this.#tell();
  }

  #peer({ scope, fov }: Peering): void {
    const [yaw, pitch] = [this.#pose.yaw.current, this.#pose.pitch.current];
    direction.set(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch));
    this.position.set(scope.x, scope.y, scope.z);
    this.look.copy(this.position).sub(direction);
    this.frame.lookAt(this.position, this.look, UP).multiply(FACE_AHEAD).setPosition(this.position);
    [this.#fov, this.#near] = [fov, 0.5];
  }

  get #isLocked(): boolean {
    return document.pointerLockElement === this.#canvas;
  }

  #turn({ movementX, movementY, clientX, clientY }: PointerEvent): void {
    const { yaw, pitch } = this.#pose;
    if (this.#loose) {
      const { left, top, width, height } = this.#canvas.getBoundingClientRect();
      const { right, down, room } = this.#loose.moveTo(clientX - left, clientY - top, width, height);
      const toLimit = Math.abs(this.limitPitch(down > 0 ? Math.PI : -Math.PI) - pitch.current);
      const tilt = THREE.MathUtils.clamp(toLimit / Math.max(1, room), TURN_PER_PIXEL, TURN_PER_PIXEL * STEEPEST_TILT);
      yaw.current -= right * TURN_PER_PIXEL * this.steadiness;
      pitch.current = this.limitPitch(pitch.current + down * tilt * this.steadiness);
    } else if (this.#isLocked) {
      yaw.current -= movementX * TURN_PER_PIXEL * this.steadiness;
      pitch.current = this.limitPitch(pitch.current + movementY * TURN_PER_PIXEL * this.steadiness);
    }
  }

  #point({ clientX, clientY, pointerType }: PointerEvent): void {
    this.#isByTouch = pointerType === "touch";
    if (this.#isByTouch && this.#loose) this.release();
    const { left, top, width, height } = this.#canvas.getBoundingClientRect();
    this.#pointed = new THREE.Vector2(((clientX - left) / width) * 2 - 1, 1 - ((clientY - top) / height) * 2);
  }

  async #hold(isPressed: boolean): Promise<void> {
    if (this.#isMouseLent()) return;
    try {
      await this.#canvas.requestPointerLock();
      this.#isLockForbidden = false;
    } catch (refusal) {
      this.#isLockForbidden = isForbidden(refusal);
      const isWanted = (isPressed || this.#isLockForbidden) && this.isFirstPerson && !this.#isMouseLent();
      if (isWanted && !this.isHoldingMouse) this.#follow(new LooseMouse());
    }
  }

  #follow(loose: LooseMouse | null): void {
    this.#loose = loose;
    document.body.classList.toggle(LOOKS_AROUND, loose !== null);
    this.#tell();
  }

  #tell(): void {
    this.#report(!this.isFirstPerson ? "orbit" : this.#loose ? "loose" : this.#isLocked ? "held" : "free");
  }
}
