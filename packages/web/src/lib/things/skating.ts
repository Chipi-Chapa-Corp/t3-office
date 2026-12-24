import { WORLD_SCALE } from "@t3-office/protocol";
import { MathUtils } from "three";
import { turnBetween } from "../gait3d.ts";
import type { MapPoint } from "../playerMotion.ts";
import type { SkateparkSurfaceSample } from "../skatepark3d.ts";
import { HEAVY } from "./heavy.ts";
import { signTrick } from "./skateTricks.ts";

export const PUSHED_SPEED = 14.5;
const STEP = 1 / 120;
const HALVINGS = 8;
const PUSH = 9;
const ROLLING_DRAG = 1.2;
const FOOT_BRAKE = 15;
const WALKING_PACE = 3;
const TIGHTEST_TURN = 0.9;
const GRIP = 16;
const EAGERNESS = 7;
const TOO_STEEP_TO_PUSH = 0.3;
const AGAINST = -0.3;
const POP = 6;
const LOOSE = 0.015;
const BODY_REACH = 0.4;
const TRICK = { longest: 0.92, shortest: 0.3, share: 0.92 } as const;

export type Ground = Pick<SkateparkSurfaceSample, "surfaceY" | "slopeWorldX" | "slopeWorldZ" | "isDeck">;

export interface Rolling {
  x: number;
  y: number;
  vx: number;
  vy: number;
  angle: number;
}

export interface Air {
  airY: number;
  airVy: number;
  prevSurfaceY: number;
}

export interface Terrain {
  groundAt(x: number, y: number, elevation: number): Ground;
  move(from: MapPoint, to: MapPoint, elevation: number): MapPoint & { readonly hitWall: boolean };
}

export interface Pushed {
  x: number;
  y: number;
  hitWall: boolean;
}

export interface Wheels {
  readonly topSpeed: number;
  readonly isUp: boolean;
  jump(): number | null;
  ride(body: Rolling, heading: number | null, topSpeed: number, air: Air, seconds: number, terrain: Terrain): Pushed;
}

const { lerp } = MathUtils;
export const FLAT: Ground = { surfaceY: 0, slopeWorldX: 0, slopeWorldZ: 0, isDeck: false };

const gradeOf = ({ slopeWorldX, slopeWorldZ }: Ground, angle: number) => slopeWorldX * Math.sin(angle) + slopeWorldZ * Math.cos(angle);

export class Skating implements Wheels {
  readonly topSpeed = PUSHED_SPEED;
  readonly #repertoire: number;
  #ground = FLAT;
  #isUp = false;
  #speed = 0;
  #spin = 0;
  #downhill = 0;
  #from = { x: 0, y: 0 };
  #left = 0;
  #busy = 0;
  #isPopping = false;
  #tricks = 0;

  constructor(repertoire: number) {
    this.#repertoire = repertoire;
  }

  get isUp(): boolean {
    return this.#isUp;
  }

  jump(): number | null {
    if (!this.#isUp) {
      this.#isPopping = true;
      return 0;
    }
    const seconds = Math.min(TRICK.longest, this.#left * TRICK.share);
    if (this.#busy > 0 || seconds < TRICK.shortest) return null;
    this.#busy = seconds;
    this.#tricks += 1;
    return signTrick((this.#tricks - 1) % this.#repertoire, seconds);
  }

  ride(body: Rolling, heading: number | null, topSpeed: number, air: Air, seconds: number, terrain: Terrain): Pushed {
    const pushed = { x: 0, y: 0, hitWall: false };
    const steps = Math.ceil(seconds / STEP - 0.01);
    const dt = seconds / steps;
    for (let i = 0; i < steps; i += 1) {
      this.#steer(body, heading, topSpeed, dt);
      const [x, y] = [body.x + body.vx * dt, body.y + body.vy * dt];
      const moved = terrain.move(body, { x, y }, air.airY + this.#clearance);
      pushed.x += moved.x - x;
      pushed.y += moved.y - y;
      pushed.hitWall ||= moved.hitWall;
      [body.x, body.y] = [moved.x, moved.y];
      this.#settle(body, terrain, air, dt);
    }
    return pushed;
  }

  get #clearance(): number {
    return this.#isUp ? 0 : Math.hypot(this.#ground.slopeWorldX, this.#ground.slopeWorldZ) * BODY_REACH;
  }

  #steer(body: Rolling, heading: number | null, topSpeed: number, dt: number): void {
    this.#from = { x: body.x, y: body.y };
    if (this.#isUp) {
      body.angle += this.#spin * dt;
      return;
    }
    const grade = gradeOf(this.#ground, body.angle);
    this.#speed = Math.hypot(body.vx, body.vy) * WORLD_SCALE * Math.hypot(1, grade);
    if (heading === null) this.#speed = Math.max(0, this.#speed - ROLLING_DRAG * dt);
    else this.#carve(body, turnBetween(body.angle, heading), Math.abs(grade), topSpeed, dt);
    this.#roll(body);
  }

  #settle(body: Rolling, terrain: Terrain, air: Air, dt: number): void {
    const ground = terrain.groundAt(body.x, body.y, air.airY);
    this.#busy -= dt;
    if (this.#isUp) this.#fall(body, ground, air, dt);
    else this.#follow(body, ground, terrain, air, dt);
    this.#ground = ground;
    if (this.#speed < 0) this.#turnBack(body);
    if (!this.#isUp) this.#roll(body);
    this.#left = (air.airVy + Math.sqrt(air.airVy ** 2 + 2 * HEAVY * Math.max(0, air.airY - ground.surfaceY))) / HEAVY;
    air.prevSurfaceY = ground.surfaceY;
  }

  #carve(body: Rolling, off: number, steepness: number, topSpeed: number, dt: number): void {
    const isFlat = steepness < TOO_STEEP_TO_PUSH;
    const wanted = Math.max(WALKING_PACE, topSpeed * Math.max(0, Math.cos(off)) ** 2);
    if (isFlat && this.#speed < wanted) this.#speed = Math.min(wanted, this.#speed + PUSH * dt);
    else this.#speed = Math.max(isFlat ? wanted : 0, this.#speed - (isFlat && Math.cos(off) < AGAINST ? FOOT_BRAKE : ROLLING_DRAG) * dt);
    const fastest = Math.min(this.#speed / TIGHTEST_TURN, GRIP / Math.max(0.1, this.#speed));
    body.angle += Math.max(-fastest, Math.min(fastest, off * EAGERNESS)) * dt;
  }

  #turnBack(body: Rolling): void {
    this.#speed = -this.#speed;
    body.angle += Math.PI;
  }

  #roll(body: Rolling): void {
    const across = this.#speed / Math.hypot(1, gradeOf(this.#ground, body.angle)) / WORLD_SCALE;
    body.vx = Math.sin(body.angle) * across;
    body.vy = Math.cos(body.angle) * across;
  }

  #follow(body: Rolling, ground: Ground, terrain: Terrain, air: Air, dt: number): void {
    const rise = this.#riseOn(this.#ground, body.angle);
    if (this.#isPopping) {
      this.#takeOff(air, rise + POP, dt);
      return;
    }
    const flownAt = (seconds: number) => air.airY + rise * seconds - 0.5 * HEAVY * seconds * seconds;
    const isDeckAhead = ground.isDeck && rise > 0;
    const leaves = ({ isDeck, surfaceY }: Ground, seconds: number) => (isDeckAhead ? isDeck : flownAt(seconds) > surfaceY + LOOSE);
    if (!leaves(ground, dt)) {
      this.#climbTo(ground.surfaceY, air);
      return;
    }
    const [from, to] = [this.#from, { x: body.x, y: body.y }];
    let [held, gone] = [0, 1];
    let lip = this.#ground;
    for (let i = 0; i < HALVINGS; i += 1) {
      const share = (held + gone) / 2;
      const there = terrain.groundAt(lerp(from.x, to.x, share), lerp(from.y, to.y, share), air.airY);
      if (leaves(there, share * dt)) gone = share;
      else [held, lip] = [share, there];
    }
    if (held > 0) this.#climbTo(lip.surfaceY, air);
    if (this.#speed <= 0) return;
    const left = (1 - held) * dt;
    if (isDeckAhead) this.#shootUp(body, lip, { x: lerp(from.x, to.x, held), y: lerp(from.y, to.y, held) }, air, left);
    else this.#takeOff(air, this.#riseOn(lip, body.angle), left);
  }

  #riseOn(ground: Ground, angle: number): number {
    const grade = gradeOf(ground, angle);
    return (this.#speed * grade) / Math.hypot(1, grade);
  }

  #climbTo(height: number, air: Air): void {
    const left = this.#speed ** 2 - 2 * HEAVY * (height - air.airY);
    this.#speed = Math.sign(left) * Math.sqrt(Math.abs(left));
    [air.airY, air.airVy] = [height, 0];
  }

  #shootUp(body: Rolling, { slopeWorldX, slopeWorldZ }: Ground, lip: MapPoint, air: Air, dt: number): void {
    const uphill = Math.atan2(slopeWorldX, slopeWorldZ);
    const off = turnBetween(uphill, body.angle);
    const [climb, along] = [this.#speed * Math.cos(off), (this.#speed * Math.sin(off)) / WORLD_SCALE];
    Object.assign(body, lip, { vx: Math.cos(uphill) * along, vy: -Math.sin(uphill) * along });
    this.#takeOff(air, climb, dt);
    const swing = (off < 0 ? -1 : 1) * (Math.PI - 2 * Math.abs(off));
    this.#spin = (swing * HEAVY) / (2 * climb);
    this.#downhill = body.angle + swing;
  }

  #takeOff(air: Air, rise: number, dt: number): void {
    this.#isUp = true;
    this.#isPopping = false;
    this.#spin = 0;
    air.airVy = rise;
    this.#fly(air, dt);
  }

  #fly(air: Air, dt: number): void {
    air.airY += air.airVy * dt - 0.5 * HEAVY * dt * dt;
    air.airVy -= HEAVY * dt;
  }

  #fall(body: Rolling, ground: Ground, air: Air, dt: number): void {
    this.#fly(air, dt);
    if (air.airY > ground.surfaceY) return;
    const across = Math.hypot(body.vx, body.vy) * WORLD_SCALE;
    if (this.#spin !== 0) body.angle = this.#downhill;
    const grade = gradeOf(ground, body.angle);
    this.#speed = this.#spin === 0 ? (across + air.airVy * grade) / Math.hypot(1, grade) : Math.hypot(across, air.airVy);
    this.#climbTo(ground.surfaceY, air);
    this.#isUp = false;
    this.#spin = 0;
  }
}
