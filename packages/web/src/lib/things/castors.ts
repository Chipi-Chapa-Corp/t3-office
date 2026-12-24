import { WORLD_SCALE } from "@t3-office/protocol";
import { turnBetween } from "../gait3d.ts";
import { HEAVY } from "./heavy.ts";
import { type Runner, shove } from "./shoving.ts";
import { CHAIR_TRICKS, signTrick } from "./skateTricks.ts";
import { type Air, FLAT, type Ground, type Pushed, type Rolling, type Terrain, type Wheels } from "./skating.ts";

export const KICKED_SPEED = 6.5;
export const KICK = { every: 0.62, lasts: 0.2, adds: 1.9 } as const;
const DRAG = { still: 0.7, perMetrePerSecond: 0.05 } as const;
const TURNS = 4.5;
const BOUNCE = 0.45;
const STEP_DOWN = 0.25;
const SPIN_SECONDS = 1.5;

export class Castors implements Wheels {
  readonly topSpeed = KICKED_SPEED;
  readonly #runners: () => Iterable<Runner>;
  readonly #onKick: () => void;
  #ground = FLAT;
  #isUp = false;
  #sinceKick: number = KICK.every;
  #spinning = 0;
  #spins = 0;

  constructor(runners: () => Iterable<Runner>, onKick: () => void) {
    this.#runners = runners;
    this.#onKick = onKick;
  }

  get isUp(): boolean {
    return this.#isUp;
  }

  jump(): number | null {
    if (this.#spinning > 0) return null;
    this.#spinning = SPIN_SECONDS;
    this.#spins += 1;
    return signTrick(this.#spins % CHAIR_TRICKS.length, SPIN_SECONDS);
  }

  ride(body: Rolling, heading: number | null, topSpeed: number, air: Air, dt: number, terrain: Terrain): Pushed {
    this.#spinning -= dt;
    this.#sinceKick += dt;
    if (!this.#isUp) {
      this.#roll(body, dt);
      if (!shove(body, this.#runners(), dt) && heading !== null) this.#kick(body, heading, topSpeed, dt);
    }
    const goal = { x: body.x + body.vx * dt, y: body.y + body.vy * dt };
    const { x, y, hitWall } = terrain.move(body, goal, air.airY);
    [body.x, body.y] = [x, y];
    const pushed = { x: x - goal.x, y: y - goal.y, hitWall };
    this.#bounce(body, pushed);
    this.#settle(terrain.groundAt(x, y, air.airY), air, dt);
    return pushed;
  }

  #settle(ground: Ground, air: Air, dt: number): void {
    this.#ground = ground;
    air.prevSurfaceY = ground.surfaceY;
    this.#isUp ||= air.airY - ground.surfaceY > STEP_DOWN;
    if (this.#isUp) {
      air.airVy -= HEAVY * dt;
      air.airY += air.airVy * dt;
      this.#isUp = air.airY > ground.surfaceY;
    }
    if (!this.#isUp) [air.airY, air.airVy] = [ground.surfaceY, 0];
  }

  #roll(body: Rolling, dt: number): void {
    const { slopeWorldX, slopeWorldZ } = this.#ground;
    const downhill = (HEAVY / (1 + slopeWorldX ** 2 + slopeWorldZ ** 2)) * dt;
    const [x, z] = [body.vx * WORLD_SCALE - slopeWorldX * downhill, body.vy * WORLD_SCALE - slopeWorldZ * downhill];
    const speed = Math.hypot(x, z);
    const kept = speed === 0 ? 0 : Math.max(0, 1 - ((DRAG.still + DRAG.perMetrePerSecond * speed) * dt) / speed);
    [body.vx, body.vy] = [(x * kept) / WORLD_SCALE, (z * kept) / WORLD_SCALE];
  }

  #kick(body: Rolling, heading: number, topSpeed: number, dt: number): void {
    body.angle += Math.max(-TURNS * dt, Math.min(TURNS * dt, turnBetween(body.angle, heading)));
    if (this.#sinceKick >= KICK.every && this.#spinning <= 0) {
      this.#sinceKick = 0;
      this.#onKick();
    }
    if (this.#sinceKick >= KICK.lasts) return;
    const [aside, ahead] = [Math.sin(heading), Math.cos(heading)];
    const along = (body.vx * aside + body.vy * ahead) * WORLD_SCALE;
    const push = ((KICK.adds / KICK.lasts) * Math.max(0, 1 - along / topSpeed) * dt) / WORLD_SCALE;
    body.vx += aside * push;
    body.vy += ahead * push;
  }

  #bounce(body: Rolling, pushed: Pushed): void {
    const strength = Math.hypot(pushed.x, pushed.y);
    if (strength === 0) return;
    const [x, y] = [pushed.x / strength, pushed.y / strength];
    const into = -(body.vx * x + body.vy * y);
    if (into <= 0) return;
    body.vx += x * into * (1 + BOUNCE);
    body.vy += y * into * (1 + BOUNCE);
  }
}
