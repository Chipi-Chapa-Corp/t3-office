import type { Game } from "./game.ts";
import { TICKS_PER_SECOND } from "./game.ts";
import { LANES } from "./moonStep.ts";

export const GRAB = 16;
export const CLAW_EVENTS = { dropped: 1, gripped: 2, slipped: 4, won: 8, missed: 16 } as const;
export const PRIZE_SPOTS: readonly (readonly [x: number, z: number])[] = [[-26, -20], [-9, -21], [9, -20], [26, -21], [-10, -3], [8, -2], [25, -4], [18, 15]];
export const CHUTE = [-24, 16] as const;

const BOUNDS = { x: 29, z: 21 } as const;
const PACE = 0.34;
const PICK_UP = 0.13;
const SWING = { pull: 0.012, drag: 0.982, kick: 1.5 } as const;
const SETTLING = 0.94;
const PATIENCE = 20 * TICKS_PER_SECOND;
const REACH = 6.5;
const FIRM = 3;
const PHASES = { lower: 45, grip: 60, lift: 110, carry: 170, open: 185, end: 215 } as const;
const LIFT_TICKS = PHASES.lift - PHASES.grip;

const clamp = (value: number, limit: number) => Math.max(-limit, Math.min(limit, value));
const share = (value: number, from: number, to: number) => Math.max(0, Math.min(1, (value - from) / (to - from)));

export class Claw implements Game {
  readonly score = 0;
  tick = 0;
  events = 0;
  readonly carriage: { x: number; z: number } = { x: CHUTE[0], z: CHUTE[1] };
  held: number | null = null;
  won: number | null = null;
  readonly #prizes: number;
  readonly #pace = { x: 0, z: 0 };
  readonly #swing = { x: 0, z: 0 };
  readonly #sway = { x: 0, z: 0 };
  #droppedAt: number | null = null;
  #droppedFrom = { x: 0, z: 0 };
  #slipsAt = Infinity;

  constructor(prizes: number) {
    this.#prizes = prizes;
  }

  get x(): number {
    return this.carriage.x + this.#swing.x;
  }

  get z(): number {
    return this.carriage.z + this.#swing.z;
  }

  get isOver(): boolean {
    return this.#sinceDrop >= PHASES.end;
  }

  get depth(): number {
    return share(this.#sinceDrop, 0, PHASES.lower) - share(this.#sinceDrop, PHASES.grip, PHASES.lift);
  }

  get isShut(): boolean {
    return this.#sinceDrop >= PHASES.lower && this.#sinceDrop < PHASES.carry;
  }

  get #sinceDrop(): number {
    return this.#droppedAt === null ? -1 : this.tick - this.#droppedAt;
  }

  step(buttons: number): void {
    if (this.isOver) return;
    this.tick += 1;
    this.events = 0;
    if (this.#droppedAt !== null) return this.#fetch(this.#sinceDrop);
    this.#steer("x", (buttons & LANES.right ? 1 : 0) - (buttons & LANES.left ? 1 : 0));
    this.#steer("z", (buttons & LANES.down ? 1 : 0) - (buttons & LANES.up ? 1 : 0));
    if (!(buttons & GRAB) && this.tick < PATIENCE) return;
    this.#droppedAt = this.tick;
    this.#droppedFrom = { ...this.carriage };
    this.events |= CLAW_EVENTS.dropped;
  }

  #steer(axis: "x" | "z", way: number): void {
    const before = this.#pace[axis];
    const pace = clamp(this.carriage[axis] + before + (way * PACE - before) * PICK_UP, BOUNDS[axis]) - this.carriage[axis];
    this.#pace[axis] = pace;
    this.carriage[axis] += pace;
    this.#sway[axis] = (this.#sway[axis] - this.#swing[axis] * SWING.pull - (pace - before) * SWING.kick) * SWING.drag;
    this.#swing[axis] += this.#sway[axis];
  }

  #fetch(since: number): void {
    if (since === PHASES.lower) this.#grip();
    if (since === this.#slipsAt) {
      this.held = null;
      this.events |= CLAW_EVENTS.slipped;
    }
    const way = share(since, PHASES.lift, PHASES.carry);
    this.carriage.x = this.#droppedFrom.x + (CHUTE[0] - this.#droppedFrom.x) * way;
    this.carriage.z = this.#droppedFrom.z + (CHUTE[1] - this.#droppedFrom.z) * way;
    for (const axis of ["x", "z"] as const) this.#swing[axis] *= since < PHASES.lower ? 1 : SETTLING;
    if (since !== PHASES.carry || this.held === null) return;
    [this.won, this.held] = [this.held, null];
    this.events |= CLAW_EVENTS.won;
  }

  #grip(): void {
    const offBy = PRIZE_SPOTS.map(([x, z], i) => ((this.#prizes >> i) & 1 ? Math.hypot(x - this.x, z - this.z) : Infinity));
    const least = Math.min(...offBy);
    if (least > REACH) {
      this.events |= CLAW_EVENTS.missed;
      return;
    }
    this.held = offBy.indexOf(least);
    this.events |= CLAW_EVENTS.gripped;
    if (least > FIRM) this.#slipsAt = PHASES.grip + Math.round(LIFT_TICKS * (1 - share(least, FIRM, REACH))) + 1;
  }
}
