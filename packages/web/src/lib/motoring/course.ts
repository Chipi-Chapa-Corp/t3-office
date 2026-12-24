import type { Course } from "@t3-office/protocol";
import { turnBetween } from "../gait3d.ts";
import type { Body, Pose } from "./chassis.ts";

const FORESEES = 0.7;
const FADES = 0.5;
const SETTLES = 9;
const JUMPS_OVER = 6;
const STRAIGHT = 1e-3;
const NOTICEABLE = { distance: 0.07, turn: 0.02 } as const;
const SOONEST_MS = 60;
const LATEST_MS = 1000;

export interface Shown extends Pose {
  speed: number;
}

export function plot(body: Body, clock: number, lights: number): Course {
  const round = (value: number, digits: number) => Number(value.toFixed(digits));
  const speed = Math.hypot(body.vx, body.vz);
  return {
    clock: Math.round(clock),
    at: [round(body.x, 2), round(body.y, 2), round(body.z, 2)],
    turn: [round(body.yaw, 3), round(body.pitch, 3), round(body.roll, 3)],
    heading: speed === 0 ? 0 : round(Math.atan2(body.vx, body.vz), 3),
    speed: round(speed, 2),
    gain: round(body.gain, 1),
    bend: round(body.bend, 2),
    spin: round(body.spin, 2),
    steer: round(body.steer, 2),
    lights,
  };
}

const reachOf = (seconds: number) => (seconds < FORESEES ? seconds : FORESEES + FADES * (1 - Math.exp((FORESEES - seconds) / FADES)));

export function foresee({ clock, at: [x, y, z], turn: [yaw, pitch, roll], heading, speed, gain, bend, spin }: Course, now: number): Shown {
  const since = Math.max(0, now - clock) / 1000;
  const seconds = reachOf(since);
  const stopsAfter = gain < 0 ? -speed / gain : Infinity;
  const rolling = Math.min(seconds, stopsAfter);
  const pushed = Math.min(rolling, FORESEES);
  const length = speed * pushed + (gain * pushed * pushed) / 2 + (speed + gain * pushed) * (rolling - pushed);
  const turned = bend * rolling;
  const middle = heading + turned / 2;
  const chord = Math.abs(turned) < STRAIGHT ? length : (length * Math.sin(turned / 2)) / (turned / 2);
  const going = seconds === rolling ? (speed + gain * pushed) * (since < FORESEES ? 1 : Math.exp((FORESEES - since) / FADES)) : 0;
  const facing = yaw + spin * rolling;
  return { x: x + Math.sin(middle) * chord, y, z: z + Math.cos(middle) * chord, yaw: facing, pitch, roll, speed: going * Math.cos(heading + turned - facing) };
}

export class Reporter {
  #told: Course | null = null;

  reportOn(course: Course): Course | null {
    const told = this.#told;
    if (told && !this.#isNews(told, course)) return null;
    this.#told = course;
    return course;
  }

  #isNews(told: Course, course: Course): boolean {
    const waited = course.clock - told.clock;
    if (waited < SOONEST_MS) return false;
    if (waited > LATEST_MS || told.lights !== course.lights) return true;
    const { x, z, yaw } = foresee(told, course.clock);
    return Math.hypot(x - course.at[0], z - course.at[2]) > NOTICEABLE.distance || Math.abs(turnBetween(yaw, course.turn[0])) > NOTICEABLE.turn;
  }
}

const AXES = ["x", "y", "z", "yaw", "pitch", "roll"] as const;
const NOWHERE: Pose = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0, roll: 0 };

const poseOf = (value: (axis: keyof Pose) => number): Pose => ({ x: value("x"), y: value("y"), z: value("z"), yaw: value("yaw"), pitch: value("pitch"), roll: value("roll") });

function paceOf(course: Course, now: number): Pose {
  const [from, to] = [foresee(course, now), foresee(course, now + 1)];
  return poseOf((axis) => (to[axis] - from[axis]) * 1000);
}

export class Follower {
  #course: Course;
  #off = NOWHERE;
  #drift = NOWHERE;
  #settledAt: number;

  constructor(course: Course, now: number) {
    this.#course = course;
    this.#settledAt = now;
  }

  get course(): Course {
    return this.#course;
  }

  hear(course: Course, now: number): void {
    if (course.clock === this.#course.clock) return;
    const [shown, pace] = [this.showAt(now), paceOf(this.#course, now)];
    const [next, nextPace] = [foresee(course, now), paceOf(course, now)];
    const drift = this.#drift;
    this.#course = course;
    const isFar = Math.hypot(shown.x - next.x, shown.z - next.z) > JUMPS_OVER;
    this.#off = isFar ? NOWHERE : poseOf((axis) => (axis === "yaw" ? turnBetween(next.yaw, shown.yaw) : shown[axis] - next[axis]));
    this.#drift = isFar ? NOWHERE : poseOf((axis) => pace[axis] + drift[axis] - nextPace[axis]);
  }

  showAt(now: number): Shown {
    this.#settle(Math.max(0, now - this.#settledAt) / 1000);
    this.#settledAt = now;
    const next = foresee(this.#course, now);
    for (const axis of AXES) next[axis] += this.#off[axis];
    return next;
  }

  #settle(seconds: number): void {
    const [off, drift, share] = [this.#off, this.#drift, Math.exp(-seconds * SETTLES)];
    const urge = poseOf((axis) => drift[axis] + SETTLES * off[axis]);
    this.#off = poseOf((axis) => (off[axis] + urge[axis] * seconds) * share);
    this.#drift = poseOf((axis) => (drift[axis] - SETTLES * urge[axis] * seconds) * share);
  }
}
