import { turnBetween } from "../gait3d.ts";
import type { Stance } from "./plan.ts";

export interface KeeperPose {
  readonly yaw: number;
  readonly headYaw: number;
  readonly headPitch: number;
  readonly isWaving: boolean;
  readonly right: readonly [forward: number, outward: number, elbow: number];
  readonly left: readonly [forward: number, elbow: number];
}

interface Guest {
  readonly x: number;
  readonly z: number;
}

export const KEEPER_GIRTH = 0.26;

const WELCOME_SECONDS = 3.4;
const WAVE = { from: 0.35, seconds: 1.7 } as const;
const AT_THE_COUNTER = 2.4;
const GLANCE = { every: 9, seconds: 1.8 } as const;
const HEAD_SHARE = 0.65;
const FURTHEST_HEAD = 1.1;
const FURTHEST_BODY = 0.7;
const EASE = 7;

const clamp = (value: number, limit: number) => Math.max(-limit, Math.min(limit, value));
const mix = (from: number, to: number, share: number) => from + (to - from) * share;

export class Keeper {
  readonly #post: Stance;
  readonly #phase: number;
  #known: ReadonlySet<Guest> = new Set();
  #welcomed: Guest | null = null;
  #sinceWelcome = Infinity;
  #attention = 0;
  #gaze = 0;
  #wave = 0;

  constructor(post: Stance, phase: number) {
    this.#post = post;
    this.#phase = phase;
  }

  step(guests: readonly Guest[], seconds: number, dt: number): KeeperPose {
    const time = seconds + this.#phase;
    const arrival = guests.find((guest) => !this.#known.has(guest));
    this.#known = new Set(guests);
    this.#sinceWelcome += dt;
    if (arrival) [this.#welcomed, this.#sinceWelcome] = [arrival, 0];
    const isWelcoming = this.#sinceWelcome < WELCOME_SECONDS && this.#welcomed !== null && this.#known.has(this.#welcomed);
    const watched = isWelcoming ? this.#welcomed : this.#whoToWatch(guests, time);
    const ease = Math.min(1, dt * EASE);
    this.#attention = mix(this.#attention, watched ? 1 : 0, ease);
    this.#gaze = mix(this.#gaze, watched ? turnBetween(this.#post.rotY, Math.atan2(watched.x - this.#post.x, watched.z - this.#post.z)) : 0, ease);
    const isWaving = isWelcoming && this.#sinceWelcome > WAVE.from && this.#sinceWelcome < WAVE.from + WAVE.seconds;
    this.#wave = mix(this.#wave, isWaving ? 1 : 0, ease);
    const work = Math.sin(time * 1.7) * 0.5 + Math.sin(time * 0.63) * 0.5;
    const nod = isWelcoming ? 0.16 * Math.sin(Math.min(1, this.#sinceWelcome / 0.7) * Math.PI) : 0;
    return {
      isWaving,
      yaw: this.#post.rotY + clamp(this.#gaze * (1 - HEAD_SHARE), FURTHEST_BODY),
      headYaw: clamp(this.#gaze * HEAD_SHARE + (1 - this.#attention) * work * 0.12, FURTHEST_HEAD),
      headPitch: mix(0.4 + work * 0.05, 0.02, this.#attention) + nod,
      right: [mix(-0.62 + work * 0.1, -2.55, this.#wave), mix(0.04, 0.24 + Math.sin(time * 11) * 0.22, this.#wave), mix(-0.72 - work * 0.12, -0.35, this.#wave)],
      left: [-0.6 - work * 0.07, -0.74 + work * 0.1],
    };
  }

  #whoToWatch(guests: readonly Guest[], time: number): Guest | null {
    const away = ({ x, z }: Guest) => Math.hypot(x - this.#post.x, z - this.#post.z);
    const nearest = guests.reduce<Guest | null>((best, guest) => (best && away(best) <= away(guest) ? best : guest), null);
    return nearest && (away(nearest) < AT_THE_COUNTER || time % GLANCE.every < GLANCE.seconds) ? nearest : null;
  }
}
