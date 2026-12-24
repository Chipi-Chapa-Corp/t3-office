import { type Collider, type Course, createCollider, TOWN_SEAT, WORLD_SCALE } from "@t3-office/protocol";
import * as THREE from "three";
import type { TownSeat } from "../world/seats.ts";
import type { Spot } from "../world/townPlan.ts";
import type { Lather } from "../world/vehicles/coat.ts";
import { LIGHTS } from "../world/vehicles/fleet.ts";
import { blockAt, type MovingBlock } from "./bump.ts";
import { Chassis, leanAt, type Pose, SAG, speedOf } from "./chassis.ts";
import { Follower, plot, Reporter } from "./course.ts";
import { Grime } from "./grime.ts";
import { CALL, isCalling } from "./hire.ts";
import { Mainspring } from "./mainspring.ts";
import { type Model, type MotorHome, MODELS, type Place } from "./models.ts";

const SWAY_SETTLES = 9;
const DOOR_STAYS = 0.5;
const DOOR_RATE = 7;
const STEPS_OUT = 0.5;
const STANDS_BELOW = 0.4;
const BRAKES_FROM = 1.2;
const HOLDS_FROM = 0.15;
const PARKED_AFTER = 3;
const ROOF = 1.25;

const turn = new THREE.Euler(0, 0, 0, "YXZ");
const sway = new THREE.Matrix4();
const spot = new THREE.Vector3();

export function parkedAt({ x, y, z, yaw, pitch, roll }: Pose, clock: number): Course {
  return { clock, at: [x, y, z], turn: [yaw, pitch, roll], heading: 0, speed: 0, gain: 0, bend: 0, spin: 0, steer: 0, lights: 0 };
}

export class Motor {
  readonly home: MotorHome;
  readonly model: Model;
  readonly ground = new THREE.Matrix4();
  readonly body = new THREE.Matrix4();
  readonly doors: number[];
  readonly spring: Mainspring | null;
  readonly berth = new THREE.Matrix4();
  readonly grime = new Grime();
  readonly #follower: Follower;
  #reporter = new Reporter();
  #chassis: Chassis | null = null;
  readonly #doorStays: number[];
  #dip = 0;
  #lean = 0;
  #unlockedAt = -Infinity;
  #isCalling = false;
  #stood = Infinity;
  pose: Pose;
  speed = 0;
  gain = 0;
  slide = 0;
  steer = 0;
  lights = 0;
  isRunning = false;
  isLocked = false;
  lather: Lather | null = null;
  travelled = 0;
  moved: Spot = [0, 0];
  rose = 0;

  constructor(home: MotorHome, at: Pose, now: number) {
    this.home = home;
    this.model = MODELS[home.model];
    this.doors = this.model.doors.map(() => 0);
    this.#doorStays = [...this.doors];
    this.pose = at;
    this.#follower = new Follower(parkedAt(at, now), now);
    this.spring = this.model.clockwork && new Mainspring(this.model.clockwork);
    this.#settle(0);
    this.berth.copy(this.ground);
  }

  get id(): string {
    return this.home.id;
  }

  get slug(): string {
    return this.id.replace(":", "-");
  }

  get grimeNote(): string {
    return `grime-${this.slug}`;
  }

  get chassis(): Chassis | null {
    return this.#chassis;
  }

  get isStanding(): boolean {
    return Math.abs(this.speed) < STANDS_BELOW;
  }

  get isParked(): boolean {
    return this.#stood > PARKED_AFTER;
  }

  get isAudible(): boolean {
    return this.isRunning && !(this.spring && this.isStanding);
  }

  get isUnderCover(): boolean {
    return this.spring !== null && !this.spring.hasKey;
  }

  get keyhole(): THREE.Vector3 {
    const { ahead, up } = this.model.clockwork!.key;
    return new THREE.Vector3(0, up, ahead).applyMatrix4(this.body);
  }

  get block(): MovingBlock {
    const { halfWidth, halfLength, round } = this.model.handling;
    const { x, z, yaw } = this.pose;
    return { ...blockAt(x, z, yaw, halfWidth, halfLength, round), vx: Math.sin(yaw) * this.speed, vz: Math.cos(yaw) * this.speed };
  }

  get collider(): Collider {
    const { halfWidth, halfLength, round } = this.model.handling;
    const { x, z, yaw } = this.pose;
    return createCollider(x / WORLD_SCALE, z / WORLD_SCALE, (halfWidth - round) / WORLD_SCALE, (halfLength - round) / WORLD_SCALE, ROOF, yaw, round / WORLD_SCALE);
  }

  takeWheel(): Chassis {
    this.#chassis ??= new Chassis(this.model.handling, this.pose);
    return this.#chassis;
  }

  letGo(): void {
    this.#chassis = null;
    this.#reporter = new Reporter();
  }

  hear(course: Course, now: number): void {
    this.#follower.hear(course, now);
  }

  report(now: number): Course | null {
    return this.#reporter.reportOn(plot(this.#chassis!.body, now, this.lights));
  }

  hearKey(isTaken: boolean, isAtHome: boolean, now: number): void {
    if (this.isLocked && isTaken) this.#unlockedAt = now;
    this.isLocked = isAtHome && !isTaken;
    this.#isCalling = isAtHome && isTaken && (now - this.#unlockedAt < CALL.eagerMs || isCalling(now));
  }

  swing({ door }: Place): void {
    if (door !== null) this.#doorStays[door] = DOOR_STAYS;
  }

  step(now: number, dt: number): void {
    const { x, y, z } = this.pose;
    const body = this.#chassis?.body;
    if (body) {
      this.pose = { x: body.x, y: body.y, z: body.z, yaw: body.yaw, pitch: body.pitch, roll: body.roll };
      [this.speed, this.gain, this.steer, this.slide, this.#dip, this.#lean] = [speedOf(body), body.push, body.steer, body.slide, body.dip, body.lean];
      this.hear(plot(body, now, this.lights), now);
    } else {
      const { course } = this.#follower;
      const { speed, ...pose } = this.#follower.showAt(now);
      const catchUp = 1 - Math.exp(-dt * SWAY_SETTLES);
      const reach = SAG * this.model.handling.softness;
      const isRolling = speed !== 0;
      this.pose = pose;
      this.speed = speed;
      this.gain = isRolling ? course.gain * Math.sign(speed) : 0;
      this.steer += (course.steer - this.steer) * catchUp;
      this.slide = isRolling ? Math.abs(Math.sin(course.heading - pose.yaw)) * course.speed : 0;
      this.lights = course.lights;
      this.#dip += (-this.gain * reach - this.#dip) * catchUp;
      this.#lean += (leanAt(isRolling ? speed * course.spin : 0, this.model.handling) - this.#lean) * catchUp;
    }
    this.moved = [this.pose.x - x, this.pose.z - z];
    this.rose = this.pose.y - y;
    const gone = this.moved[0] * Math.sin(this.pose.yaw) + this.moved[1] * Math.cos(this.pose.yaw);
    this.travelled += gone;
    this.#stood = this.isStanding ? this.#stood + dt : 0;
    this.spring?.step(gone, dt);
    this.#settle(dt);
  }

  get lamps(): number {
    const isBraking = this.gain * Math.sign(this.speed) < -BRAKES_FROM || (Math.abs(this.speed) < HOLDS_FROM && this.#chassis !== null);
    return this.lights + (isBraking ? LIGHTS.brake : 0) + (this.#isCalling ? LIGHTS.left + LIGHTS.right : 0);
  }

  seat(index: number): TownSeat {
    const { ahead, side, hip, posture } = this.model.places[index]!;
    spot.set(side, 0, ahead).applyMatrix4(this.body);
    return { id: this.ticket(index), x: spot.x, z: spot.z, yaw: this.pose.yaw, floor: spot.y, height: hip, posture, moved: this.moved, rose: this.rose };
  }

  ticket(index: number): string {
    return `${TOWN_SEAT}${this.slug}-${index}`;
  }

  beside({ ahead, side }: Place): Spot {
    return this.around(Math.sign(side) * (this.model.handling.halfWidth + STEPS_OUT), ahead + 0.1);
  }

  around(side: number, ahead: number): Spot {
    const { x, z, yaw } = this.pose;
    return [x + Math.cos(yaw) * side + Math.sin(yaw) * ahead, z - Math.sin(yaw) * side + Math.cos(yaw) * ahead];
  }

  #settle(dt: number): void {
    const { x, y, z, yaw, pitch, roll } = this.pose;
    this.ground.makeRotationFromEuler(turn.set(pitch, yaw, roll)).setPosition(x, y, z);
    this.body.multiplyMatrices(this.ground, sway.makeRotationFromEuler(turn.set(this.#dip, 0, this.#lean)));
    for (const [door, ajar] of this.doors.entries()) {
      const stays = this.#doorStays[door]!;
      const wanted = stays > 0 ? 1 : 0;
      this.#doorStays[door] = Math.max(0, stays - dt);
      const open = ajar + (wanted - ajar) * (1 - Math.exp(-dt * DOOR_RATE));
      this.doors[door] = Math.abs(wanted - open) < 0.004 ? wanted : open;
    }
  }
}
