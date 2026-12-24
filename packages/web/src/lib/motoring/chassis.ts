import { turnBetween } from "../gait3d.ts";
import { type Block, blockAt, findBumps, isNear, type MovingBlock } from "./bump.ts";

const GRAVITY = 9.81;
const FINEST_STEP = 1 / 120;
const LONGEST_FRAME = 0.1;
const ROLLING_DRAG = 0.35;
const LETS_OFF = 1.5;
const STANDS_BELOW = 0.12;
const STEADY_ABOVE = 0.6;
const SHARPEST_BEND = 4;
const STRONGEST_GAIN = 16;
const PATH_MEMORY = 0.05;
const REVERSE_BELOW = 0.7;
const REVERSE_SPEED = 4.6;
const TIGHTEST = 0.62;
const STEERS_PAST_GRIP = 1.1;
const STEER_RATE = 3.6;
const STRAIGHTENS = 5.5;
const CATCHES_SLIDE = 0.85;
const SLIDES_FROM = 2.5;
const LOCKED_REAR = 0.42;
const HANDBRAKE = 0.3;
const SETTLES_SPIN = 6.4;
const SPINS_FREELY = 1.7;
const SPINNING_REAR = 0.72;
const SPRINGINESS = 0.16;
const SCRAPE = 0.3;
const PASSES = 2;
const INERTIA = 0.42;
export const SAG = 0.0062;
const SWAY_STIFFNESS = 92;
const SWAY_DAMPING = 9.5;
const LONGEST_LEAN = 0.16;
const DEEPEST_LEAN = 0.62;
const HARD_LANDING = 0.35;
const LOOSE = 0.03;
const STEEPEST_CLIMB = 0.5;
export const CLIMBS = 0.16;

export interface Handling {
  readonly halfWidth: number;
  readonly halfLength: number;
  readonly round: number;
  readonly wheelBase: number;
  readonly track: number;
  readonly push: number;
  readonly power: number;
  readonly topSpeed: number;
  readonly brakes: number;
  readonly grip: number;
  readonly softness: number;
  readonly leansIn: boolean;
}

export interface Pedals {
  readonly drive: number;
  readonly steer: number;
  readonly isHandbrakeOn: boolean;
}

export const HANDS_OFF: Pedals = { drive: 0, steer: 0, isHandbrakeOn: false };

export interface Pose {
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch: number;
  roll: number;
}

export interface Body extends Pose {
  vx: number;
  vy: number;
  vz: number;
  spin: number;
  steer: number;
  dip: number;
  lean: number;
  dipRate: number;
  leanRate: number;
  push: number;
  slide: number;
  gain: number;
  bend: number;
  isUp: boolean;
}

export interface Terrain {
  heightAt(x: number, z: number): number;
  gripAt(x: number, z: number): number;
  dragAt(x: number, z: number): number;
  readonly still: readonly Block[];
  readonly moving: readonly MovingBlock[];
}

export const parked = ({ x, y, z, yaw, pitch, roll }: Pose): Body => ({ x, y, z, yaw, pitch, roll, vx: 0, vy: 0, vz: 0, spin: 0, steer: 0, dip: 0, lean: 0, dipRate: 0, leanRate: 0, push: 0, slide: 0, gain: 0, bend: 0, isUp: false });

export function leanAt(sideways: number, { softness, leansIn }: Pick<Handling, "softness" | "leansIn">): number {
  return leansIn ? -Math.atan(sideways / GRAVITY) : sideways * SAG * softness;
}

const clamp = (value: number, most: number) => Math.max(-most, Math.min(most, value));
const towards = (from: number, to: number, most: number) => from + clamp(to - from, most);

export const speedOf = ({ vx, vz, yaw }: Pick<Body, "vx" | "vz" | "yaw">): number => vx * Math.sin(yaw) + vz * Math.cos(yaw);
export const sidewaysOf = ({ vx, vz, yaw }: Pick<Body, "vx" | "vz" | "yaw">): number => vx * Math.cos(yaw) - vz * Math.sin(yaw);

export function restOn(terrain: Pick<Terrain, "heightAt">, { x, z, yaw }: Pick<Pose, "x" | "z" | "yaw">, { wheelBase, track }: Pick<Handling, "wheelBase" | "track">): Pick<Pose, "y" | "pitch" | "roll"> {
  const [sin, cos] = [Math.sin(yaw), Math.cos(yaw)];
  const under = (side: number, ahead: number) => terrain.heightAt(x + (cos * side * track + sin * ahead * wheelBase) / 2, z + (cos * ahead * wheelBase - sin * side * track) / 2);
  const [frontLeft, frontRight, rearLeft, rearRight] = [under(1, 1), under(-1, 1), under(1, -1), under(-1, -1)];
  return {
    y: (frontLeft + frontRight + rearLeft + rearRight) / 4,
    pitch: -Math.atan((frontLeft + frontRight - rearLeft - rearRight) / (2 * wheelBase)),
    roll: Math.atan((frontLeft - frontRight + rearLeft - rearRight) / (2 * track)),
  };
}

export class Chassis {
  readonly body: Body;
  readonly handling: Handling;
  readonly #inertia: number;
  #hit = 0;
  #step = FINEST_STEP;

  constructor(handling: Handling, pose: Pose) {
    this.handling = handling;
    this.body = parked(pose);
    this.#inertia = INERTIA * handling.halfLength ** 2;
  }

  get block(): Block {
    const { halfWidth, halfLength, round } = this.handling;
    const { x, z, yaw } = this.body;
    return blockAt(x, z, yaw, halfWidth, halfLength, round);
  }

  takeHit(): number {
    const hit = this.#hit;
    this.#hit = 0;
    return hit;
  }

  drive(pedals: Pedals, terrain: Terrain, dt: number): void {
    const steps = Math.ceil(Math.min(LONGEST_FRAME, dt) / FINEST_STEP);
    this.#step = Math.min(LONGEST_FRAME, dt) / steps;
    const { vx, vz } = this.body;
    for (let i = 0; i < steps; i += 1) {
      this.#turnWheel(pedals, terrain);
      this.#roll(pedals, terrain);
      this.#bump(terrain);
      this.#ride(terrain);
    }
    this.#feelPath(vx, vz, this.#step * steps);
  }

  #feelPath(fromX: number, fromZ: number, dt: number): void {
    const { body } = this;
    const [before, speed] = [Math.hypot(fromX, fromZ), Math.hypot(body.vx, body.vz)];
    const isRolling = Math.min(before, speed) > STEADY_ABOVE;
    const bend = isRolling ? clamp(turnBetween(Math.atan2(fromX, fromZ), Math.atan2(body.vx, body.vz)) / dt, SHARPEST_BEND) : 0;
    const share = Math.min(1, dt / PATH_MEMORY);
    body.gain += (clamp((speed - before) / dt, STRONGEST_GAIN) - body.gain) * share;
    body.bend = isRolling ? body.bend + (bend - body.bend) * share : 0;
  }

  #turnWheel({ steer }: Pedals, terrain: Terrain): void {
    const { body, handling } = this;
    const speed = speedOf(body);
    const grip = terrain.gripAt(body.x, body.z) * handling.grip * GRAVITY;
    const widest = Math.min(TIGHTEST, Math.atan((handling.wheelBase * grip * STEERS_PAST_GRIP) / Math.max(1, speed * speed)) + 0.02);
    const drift = speed > SLIDES_FROM ? Math.atan2(sidewaysOf(body) - (body.spin * handling.wheelBase) / 2, speed) : 0;
    const wanted = clamp(steer * widest + drift * CATCHES_SLIDE, TIGHTEST);
    body.steer = towards(body.steer, wanted, (steer === 0 ? STRAIGHTENS : STEER_RATE) * this.#step);
  }

  #roll({ drive, isHandbrakeOn }: Pedals, terrain: Terrain): void {
    const { body, handling } = this;
    if (body.isUp) {
      body.slide = 0;
      return;
    }
    const { wheelBase, push, power, topSpeed, brakes } = handling;
    const grip = terrain.gripAt(body.x, body.z) * handling.grip * GRAVITY;
    const [sin, cos] = [Math.sin(body.yaw), Math.cos(body.yaw)];
    const speed = speedOf(body);
    const isBraking = drive !== 0 && Math.sign(drive) !== Math.sign(speed) && Math.abs(speed) > REVERSE_BELOW;
    const top = drive > 0 ? topSpeed : REVERSE_SPEED;
    const fading = Math.max(0, 1 - (Math.abs(speed) / top) ** 3);
    let force = isBraking ? drive * brakes : drive * Math.min(push, power / Math.max(1, Math.abs(speed))) * (Math.sign(drive) === Math.sign(speed) ? fading : 1);
    force = clamp(force, grip);
    const resisting = ROLLING_DRAG + terrain.dragAt(body.x, body.z) * (1 + Math.abs(speed) * 0.6) + (drive === 0 ? LETS_OFF : 0) + (isHandbrakeOn ? grip * HANDBRAKE : 0);
    const slope = Math.sin(body.pitch) * GRAVITY;
    let after = speed + (force + slope) * this.#step;
    after = towards(after, 0, resisting * this.#step);
    if (drive === 0 && Math.abs(after) < STANDS_BELOW && Math.abs(slope) < resisting) after = 0;
    const gained = after - speed;
    body.push = gained / this.#step;
    body.vx += sin * gained;
    body.vz += cos * gained;

    const transfer = clamp((body.push / GRAVITY) * 0.32, 0.3);
    const rearShare = isHandbrakeOn ? LOCKED_REAR : 1 - (1 - SPINNING_REAR) * Math.min(1, Math.abs(force) / grip);
    const most = [(0.5 - transfer) * grip, (0.5 + transfer) * grip * rearShare] as const;
    let slide = 0;
    ([[wheelBase / 2, body.steer], [-wheelBase / 2, 0]] as const).forEach(([ahead, turned], axle) => {
      const facing = body.yaw + turned;
      const [acrossX, acrossZ] = [Math.cos(facing), -Math.sin(facing)];
      const slip = (body.vx + cos * ahead * body.spin) * acrossX + (body.vz - sin * ahead * body.spin) * acrossZ;
      const lever = ahead * Math.cos(turned);
      const firm = 1 / (1 + (lever * lever) / this.#inertia);
      const wanted = -slip * firm;
      const held = clamp(wanted, most[axle]! * this.#step);
      slide = Math.max(slide, Math.abs(wanted - held) / firm);
      body.vx += acrossX * held;
      body.vz += acrossZ * held;
      body.spin += (held * lever) / this.#inertia;
    });
    body.spin -= Math.sign(body.spin) * Math.max(0, Math.abs(body.spin) - SPINS_FREELY) * SETTLES_SPIN * this.#step;
    body.slide = Math.max(slide, isHandbrakeOn ? Math.abs(speed) : 0);
    if (after === 0 && Math.abs(sidewaysOf(body)) < STANDS_BELOW) body.vx = body.vz = body.spin = 0;
  }

  #bump({ still, moving }: Terrain): void {
    const { body } = this;
    body.x += body.vx * this.#step;
    body.z += body.vz * this.#step;
    body.yaw += body.spin * this.#step;
    for (let pass = 0; pass < PASSES; pass += 1) {
      for (const other of still) this.#press(other, 0, 0);
      for (const other of moving) this.#press(other, other.vx, other.vz);
    }
  }

  #press(other: Block, theirX: number, theirZ: number): void {
    const { body } = this;
    if (!isNear(this.block, other)) return;
    for (const { atX, atZ, awayX, awayZ, depth } of findBumps(this.block, other)) {
      const [armX, armZ] = [atX - body.x, atZ - body.z];
      const [vx, vz] = [body.vx + armZ * body.spin - theirX, body.vz - armX * body.spin - theirZ];
      const closing = vx * awayX + vz * awayZ;
      const [alongX, alongZ] = [awayZ, -awayX];
      const kick = (dirX: number, dirZ: number, amount: number) => {
        body.vx += dirX * amount;
        body.vz += dirZ * amount;
        body.spin += ((armZ * dirX - armX * dirZ) * amount) / this.#inertia;
      };
      const firmness = (dirX: number, dirZ: number) => 1 / (1 + (armZ * dirX - armX * dirZ) ** 2 / this.#inertia);
      body.x += awayX * depth;
      body.z += awayZ * depth;
      if (closing >= 0) continue;
      this.#hit = Math.max(this.#hit, -closing);
      const pressed = -closing * (1 + SPRINGINESS) * firmness(awayX, awayZ);
      const along = vx * alongX + vz * alongZ;
      kick(awayX, awayZ, pressed);
      kick(alongX, alongZ, clamp(-along * firmness(alongX, alongZ), pressed * SCRAPE));
    }
  }

  #ride(terrain: Terrain): void {
    const { body, handling } = this;
    const rest = restOn(terrain, body, handling);
    if (body.isUp) {
      body.vy -= GRAVITY * this.#step;
      body.y += body.vy * this.#step;
      if (body.y <= rest.y) {
        this.#hit = Math.max(this.#hit, -body.vy * HARD_LANDING);
        body.dipRate += clamp(body.vy * 0.12, 1);
        [body.y, body.vy, body.isUp] = [rest.y, 0, false];
      }
    } else {
      const climb = clamp((rest.y - body.y) / this.#step, Math.max(1.4, Math.hypot(body.vx, body.vz) * STEEPEST_CLIMB));
      if (body.y + (body.vy - GRAVITY * this.#step) * this.#step > rest.y + LOOSE) body.isUp = true;
      else [body.y, body.vy] = [body.y + climb * this.#step, climb];
    }
    const settling = body.isUp ? 0.6 * this.#step : 14 * this.#step;
    body.pitch += (rest.pitch - body.pitch) * settling;
    body.roll += (rest.roll - body.roll) * settling;
    const sideways = body.isUp ? 0 : body.spin * speedOf(body);
    const [dip, lean] = [-body.push * SAG * handling.softness, leanAt(sideways, handling)];
    body.dipRate += ((dip - body.dip) * SWAY_STIFFNESS - body.dipRate * SWAY_DAMPING) * this.#step;
    body.leanRate += ((lean - body.lean) * SWAY_STIFFNESS - body.leanRate * SWAY_DAMPING) * this.#step;
    body.dip = clamp(body.dip + body.dipRate * this.#step, LONGEST_LEAN);
    body.lean = clamp(body.lean + body.leanRate * this.#step, handling.leansIn ? DEEPEST_LEAN : LONGEST_LEAN);
    body.yaw = turnBetween(0, body.yaw);
  }
}
