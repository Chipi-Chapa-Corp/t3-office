import { Body } from "./body.ts";
import { Contacts } from "./contacts.ts";
import { BALL_RADIUS, LANE, PIN, PIN_SPOTS } from "./lane.ts";
import type { Shot, StandingPin } from "./shot.ts";

export const ROLL_STEPS_PER_SECOND = 480;
const DT = 1 / ROLL_STEPS_PER_SECOND;
const GRAVITY = 9.81;
const LONGEST = 16 * ROLL_STEPS_PER_SECOND;
const SETTLES_FOR = 0.35 * ROLL_STEPS_PER_SECOND;
const STILL = 0.004;
const BALL_GYRATION = 0.4;
const NEAR = 0.003;
const STANDS_ABOVE = 0.94;
const GRIP = { oil: 0.04, dry: 0.2, pinOnDeck: 0.26, pinOnPin: 0.16, ballOnPin: 0.14, wall: 0.2, pit: 0.7 } as const;
const BOUNCE = { ballOnPin: 0.67, pinOnPin: 0.62, deck: 0.28, wall: 0.42, cushion: 0.05 } as const;
const DAMPING = 1 - 0.35 * DT;
const PIT_DAMPING = 1 - 5 * DT;
const LOUD_FROM = 0.35;

const BEADS = [0.75, 2.25, 4.5, 6.4, 8.2, 10, 11.9, 13.55].map((inches) => {
  const height = inches * 0.0254;
  const above = PIN.profile.findIndex(([h]) => h > height);
  const [h0, r0] = PIN.profile[above - 1]!;
  const [h1, r1] = PIN.profile[above]!;
  return { along: height - PIN.centre, radius: r0 + ((r1 - r0) * (height - h0)) / (h1 - h0) };
});
const [LOWEST, HIGHEST] = [BEADS[0]!.along, BEADS.at(-1)!.along];
const WIDEST = Math.max(...BEADS.map(({ radius }) => radius));
const RIM = 0.004;
const RIM_REACH = PIN.baseRadius;
const AXIAL_GYRATION = (() => {
  let [fourth, second] = [0, 0];
  for (let i = 1; i < PIN.profile.length; i += 1) {
    const [h0, r0] = PIN.profile[i - 1]!;
    const [h1, r1] = PIN.profile[i]!;
    const squared = ((r0 + r1) / 2) * ((r0 + r1) / 2);
    second += squared * (h1 - h0);
    fourth += squared * squared * (h1 - h0);
  }
  return fourth / second / 2;
})();

export type KnockKind = "land" | "pin" | "clatter" | "gutter" | "wall" | "pit";

export interface Knock {
  readonly kind: KnockKind;
  readonly step: number;
  readonly speed: number;
  readonly x: number;
  readonly z: number;
}

const SLABS = [
  { x0: -LANE.halfWidth, x1: LANE.halfWidth, top: 0 },
  { x0: -LANE.halfReach, x1: -LANE.halfWidth, top: -LANE.gutterDepth },
  { x0: LANE.halfWidth, x1: LANE.halfReach, top: -LANE.gutterDepth },
] as const;

export class Roll {
  readonly ball: Body;
  readonly pins: readonly { readonly spot: number; readonly body: Body }[];
  readonly knocks: Knock[] = [];
  step = 0;
  isOver = false;
  hitAt: number | null = null;
  readonly #contacts = new Contacts();
  readonly #loud = new Map<string, number>();
  #still = 0;

  constructor({ across, slope, speed, hook, mass }: Shot, standing: readonly StandingPin[]) {
    const weight = 1 / mass;
    const turning = weight / (BALL_GYRATION * BALL_RADIUS * BALL_RADIUS);
    const ball = new Body(weight, turning, turning);
    const share = 1 / Math.sqrt(1 + slope * slope);
    ball.x = across;
    ball.y = BALL_RADIUS + 0.03;
    ball.z = 0.1;
    ball.vx = slope * share * speed;
    ball.vz = share * speed;
    ball.spinX = (0.35 * ball.vz) / BALL_RADIUS;
    ball.spinZ = -hook;
    this.ball = ball;
    this.pins = standing.map(({ spot, x, z }) => {
      const body = new Body(1 / PIN.mass, 1 / (PIN.mass * PIN.gyrationSquared), 1 / (PIN.mass * AXIAL_GYRATION));
      body.x = x;
      body.y = PIN.centre;
      body.z = z;
      body.isAwake = false;
      return { spot, body };
    });
  }

  get standing(): StandingPin[] {
    return this.pins.filter(({ body }) => isStanding(body)).map(({ spot, body: { x, z } }) => ({ spot, x: Math.round(x * 1000) / 1000, z: Math.round(z * 1000) / 1000 }));
  }

  advance(): void {
    if (this.isOver) return;
    this.step += 1;
    const { ball, pins } = this;
    const contacts = this.#contacts;
    contacts.clear();
    if (ball.isAwake) ball.vy -= GRAVITY * DT;
    for (const { body } of pins) if (body.isAwake) body.vy -= GRAVITY * DT;
    if (ball.isAwake) this.#layBall();
    for (let i = 0; i < pins.length; i += 1) {
      const { body } = pins[i]!;
      if (ball.isAwake) this.#ballOnPin(body, i);
      for (let k = 0; k < i; k += 1) if (body.isAwake || pins[k]!.body.isAwake) this.#pinOnPin(body, pins[k]!.body, i * 10 + k);
      if (body.isAwake) this.#layPin(body, i);
    }
    contacts.settle();
    let isMoving = false;
    if (ball.isAwake) {
      ball.travel(DT);
      if (ball.z > LANE.deckEnd && ball.y < BALL_RADIUS) slow(ball, PIT_DAMPING);
      if (ball.z > LANE.deckEnd + 0.2 && ball.energy < 0.05) ball.isAwake = false;
      isMoving = ball.z < LANE.deckEnd;
    }
    for (const { body } of pins) {
      if (!body.isAwake) continue;
      body.travel(DT);
      slow(body, body.z > LANE.deckEnd && body.y < 0 ? PIT_DAMPING : DAMPING);
      if (body.energy > STILL) isMoving = true;
    }
    this.#still = isMoving ? 0 : this.#still + 1;
    this.isOver = this.#still > SETTLES_FOR || this.step >= LONGEST;
  }

  #layBall(): void {
    const { ball } = this;
    const { x, z } = ball;
    const isOnBoards = Math.abs(x) <= LANE.halfWidth && z < LANE.deckEnd;
    const grip = z > LANE.deckEnd ? GRIP.pit : isOnBoards && z < LANE.dryFrom ? GRIP.oil : GRIP.dry;
    this.#layBead(ball, ball.x, ball.y, ball.z, BALL_RADIUS, grip, BOUNCE.deck, "ball", isOnBoards ? "land" : z > LANE.deckEnd ? "pit" : "gutter");
  }

  #layPin(pin: Body, index: number): void {
    const { axisX, axisY, axisZ } = pin;
    const name = `pin${index}`;
    if (pin.y > PIN.height + 0.02 && Math.abs(pin.x) < LANE.halfReach - PIN.height && pin.z < LANE.cushion - PIN.height) return;
    if (axisY < 0.995) {
      for (const { along, radius } of BEADS) {
        this.#layBead(pin, pin.x + axisX * along, pin.y + axisY * along, pin.z + axisZ * along, radius, GRIP.pinOnDeck, BOUNCE.deck, name, "clatter");
      }
    }
    if (axisY > 0) this.#layRim(pin, name);
  }

  #layRim(pin: Body, name: string): void {
    const { axisX, axisY, axisZ } = pin;
    let dx = axisX * axisY;
    let dy = axisY * axisY - 1;
    let dz = axisZ * axisY;
    const lean = Math.sqrt(dx * dx + dy * dy + dz * dz);
    if (lean > 1e-3) {
      dx /= lean;
      dy /= lean;
      dz /= lean;
    } else {
      dx = axisY;
      dy = -axisX;
      dz = 0;
    }
    const ex = axisY * dz - axisZ * dy;
    const ey = axisZ * dx - axisX * dz;
    const ez = axisX * dy - axisY * dx;
    const foot = RIM - PIN.centre;
    for (const [down, aside] of [[1, 0], [-0.5, 0.8660254], [-0.5, -0.8660254]] as const) {
      const rx = pin.x + axisX * foot + (dx * down + ex * aside) * RIM_REACH;
      const ry = pin.y + axisY * foot + (dy * down + ey * aside) * RIM_REACH;
      const rz = pin.z + axisZ * foot + (dz * down + ez * aside) * RIM_REACH;
      this.#layBead(pin, rx, ry, rz, RIM, GRIP.pinOnDeck, BOUNCE.deck, name, "clatter");
    }
  }

  #layBead(body: Body, x: number, y: number, z: number, radius: number, grip: number, bounce: number, name: string, kind: KnockKind): void {
    const contacts = this.#contacts;
    for (const { x0, x1, top } of SLABS) {
      const nearX = Math.max(x0, Math.min(x1, x));
      const nearY = Math.min(top, y);
      const nearZ = Math.min(LANE.deckEnd, z);
      const [dx, dy, dz] = [x - nearX, y - nearY, z - nearZ];
      const gap = Math.sqrt(dx * dx + dy * dy + dz * dz);
      if (gap >= radius + NEAR) continue;
      if (gap > 1e-6) this.#hear(name, kind, contacts.touch(body, null, nearX, nearY, nearZ, dx / gap, dy / gap, dz / gap, radius - gap, grip, bounce, DT), x, z);
      else if (z > LANE.deckEnd - 0.04) contacts.touch(body, null, x, y, LANE.deckEnd, 0, 0, 1, radius + LANE.deckEnd - z, grip, 0, DT);
      else this.#hear(name, kind, contacts.touch(body, null, x, top, z, 0, 1, 0, radius + top - y, grip, bounce, DT), x, z);
    }
    const aside = Math.abs(x) + radius - LANE.halfReach;
    if (aside > -NEAR) {
      const side = x > 0 ? 1 : -1;
      this.#hear(name, "wall", contacts.touch(body, null, side * LANE.halfReach, y, z, -side, 0, 0, aside, GRIP.wall, BOUNCE.wall, DT), x, z);
    }
    if (z < LANE.deckEnd) return;
    const deep = LANE.pitFloor + radius - y;
    if (deep > -NEAR) this.#hear(name, "pit", contacts.touch(body, null, x, LANE.pitFloor, z, 0, 1, 0, deep, GRIP.pit, 0, DT), x, z);
    const far = z + radius - LANE.cushion;
    if (far > -NEAR) this.#hear(name, "pit", contacts.touch(body, null, x, y, LANE.cushion, 0, 0, -1, far, GRIP.pit, BOUNCE.cushion, DT), x, z);
  }

  #ballOnPin(pin: Body, index: number): void {
    const { ball } = this;
    const [ox, oy, oz] = [pin.x - ball.x, pin.y - ball.y, pin.z - ball.z];
    if (ox * ox + oy * oy + oz * oz > 0.13) return;
    let deepest = -NEAR;
    let [nx, ny, nz] = [0, 0, 0];
    for (const { along, radius } of BEADS) {
      const dx = ox + pin.axisX * along;
      const dy = oy + pin.axisY * along;
      const dz = oz + pin.axisZ * along;
      const gap = Math.sqrt(dx * dx + dy * dy + dz * dz);
      const depth = BALL_RADIUS + radius - gap;
      if (depth <= deepest) continue;
      deepest = depth;
      nx = dx / gap;
      ny = dy / gap;
      nz = dz / gap;
    }
    if (deepest <= -NEAR) return;
    const reach = BALL_RADIUS - deepest / 2;
    const closing = this.#contacts.touch(pin, ball, ball.x + nx * reach, ball.y + ny * reach, ball.z + nz * reach, nx, ny, nz, deepest, GRIP.ballOnPin, BOUNCE.ballOnPin, DT);
    if (deepest < 0) return;
    pin.isAwake = true;
    this.hitAt ??= this.step;
    this.#hear(`ball${index}`, "pin", closing, pin.x, pin.z);
  }

  #pinOnPin(one: Body, other: Body, pair: number): void {
    const [ox, oy, oz] = [one.x - other.x, one.y - other.y, one.z - other.z];
    if (ox * ox + oy * oy + oz * oz > 0.2) return;
    let deepest = -NEAR;
    let reach = 0;
    let [nx, ny, nz, px, py, pz] = [0, 0, 0, 0, 0, 0];
    for (const a of BEADS) {
      const ax = ox + one.axisX * a.along;
      const ay = oy + one.axisY * a.along;
      const az = oz + one.axisZ * a.along;
      const beside = Math.max(LOWEST, Math.min(HIGHEST, ax * other.axisX + ay * other.axisY + az * other.axisZ));
      const [cx, cy, cz] = [ax - other.axisX * beside, ay - other.axisY * beside, az - other.axisZ * beside];
      const within = a.radius + WIDEST - deepest;
      if (cx * cx + cy * cy + cz * cz > within * within) continue;
      for (const b of BEADS) {
        const dx = ax - other.axisX * b.along;
        const dy = ay - other.axisY * b.along;
        const dz = az - other.axisZ * b.along;
        const squared = dx * dx + dy * dy + dz * dz;
        const both = a.radius + b.radius - deepest;
        if (squared >= both * both) continue;
        const gap = Math.sqrt(squared);
        deepest = a.radius + b.radius - gap;
        nx = dx / gap;
        ny = dy / gap;
        nz = dz / gap;
        reach = b.radius - deepest / 2;
        px = other.x + other.axisX * b.along;
        py = other.y + other.axisY * b.along;
        pz = other.z + other.axisZ * b.along;
      }
    }
    if (deepest <= -NEAR) return;
    const closing = this.#contacts.touch(one, other, px + nx * reach, py + ny * reach, pz + nz * reach, nx, ny, nz, deepest, GRIP.pinOnPin, BOUNCE.pinOnPin, DT);
    if (deepest < 0) return;
    one.isAwake = true;
    other.isAwake = true;
    this.#hear(`pair${pair}`, "clatter", closing, one.x, one.z);
  }

  #hear(name: string, kind: KnockKind, speed: number, x: number, z: number): void {
    if (speed < LOUD_FROM || this.step < (this.#loud.get(name) ?? 0)) return;
    this.#loud.set(name, this.step + ROLL_STEPS_PER_SECOND * 0.06);
    this.knocks.push({ kind, step: this.step, speed, x, z });
  }
}

function slow(body: Body, share: number): void {
  body.spinX *= share;
  body.spinY *= share;
  body.spinZ *= share;
  body.vx *= share;
  body.vz *= share;
}

export function isStanding({ isAwake, axisY, y, z }: Body): boolean {
  return !isAwake || (axisY > STANDS_ABOVE && Math.abs(y - PIN.centre) < 0.02 && z < LANE.deckEnd);
}

export const FULL_RACK: readonly StandingPin[] = PIN_SPOTS.map(([x, z], spot) => ({ spot, x, z }));
