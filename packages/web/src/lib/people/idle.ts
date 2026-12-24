import * as THREE from "three";
import { type Look, decodeLook, randomOf } from "@t3-office/protocol";
import type { Posture } from "../bodySway3d.ts";
import type { BearerBody } from "../things/bearerBody.ts";
import { reachTo } from "../things/holding.ts";
import type { Vec } from "../world/sculptor.ts";
import { type Body, EYE_HEIGHT, SIDES, type Side, shapeBody } from "./anatomy.ts";
import { smooth } from "./form.ts";

type Habit = "lookAround" | "shiftWeight" | "pockets" | "straps" | "glasses" | "hat" | "stretch";

export interface Moment {
  readonly habit: Habit;
  readonly side: Side;
  readonly since: number;
}

export interface Idling extends Posture {
  readonly turn: number;
  readonly tilt: number;
}

interface Spot {
  readonly on: "spine" | "head";
  readonly at: Vec;
  readonly elbowsOut: number;
}

const PERIOD = { shortest: 22, spread: 11 } as const;
const LATEST_START = 6;
const STILL_BEFORE = 2;
const STRETCH = { share: 0.12, after: 60 } as const;
const MOVE_SECONDS = 0.6;
const LASTS: Readonly<Record<Habit, number>> = { lookAround: 4.2, shiftWeight: 10, pockets: 10, straps: 8, glasses: 1.7, hat: 1.9, stretch: 3.4 };

function habitsOf({ bag, glasses, hat, outer }: Look): readonly Habit[] {
  return [
    "lookAround",
    "shiftWeight",
    ...(outer === "apron" ? [] : (["pockets"] as const)),
    ...(bag === "backpack" ? (["straps"] as const) : []),
    ...(glasses === "none" ? [] : (["glasses"] as const)),
    ...(hat === "none" ? [] : (["hat"] as const)),
  ];
}

export function momentOf(identity: string, look: Look, seconds: number): Moment | null {
  const person = randomOf(identity);
  const period = PERIOD.shortest + person() * PERIOD.spread;
  const time = seconds + person() * period;
  const turn = Math.floor(time / period);
  const chance = randomOf(`${identity} ${turn}`);
  const since = time - turn * period - chance() * LATEST_START;
  const habits = habitsOf(look);
  const usual = habits[Math.floor(chance() * habits.length)]!;
  const habit = chance() < STRETCH.share ? "stretch" : usual;
  return since < 0 || since > LASTS[habit] ? null : { habit, side: chance() < 0.5 ? -1 : 1, since };
}

function handSpot({ habit, side, since }: Moment, body: Body, hand: Side): Spot | null {
  const { look } = body;
  const cloth = look.outer === "none" ? 0.02 : 0.034;
  if (habit === "pockets") return { on: "spine", at: body.torso(0.905, cloth - 0.028, hand * 0.72), elbowsOut: 0.35 };
  if (habit === "straps") return { on: "spine", at: body.torso(1.13, cloth + 0.03, hand * 0.62), elbowsOut: 0.35 };
  if (habit === "stretch") return { on: "spine", at: [hand * 0.13, 1.86, -0.05], elbowsOut: 0.35 };
  if (hand !== side) return null;
  const nudge = 0.008 * Math.sin(since * 7);
  if (habit === "glasses") return { on: "head", at: [hand * 0.135, EYE_HEIGHT - 0.03 + nudge, 0.12], elbowsOut: 1.1 };
  if (habit === "hat") return { on: "head", at: [hand * 0.135, 0.165 + nudge, 0.13], elbowsOut: 1.1 };
  return null;
}

const AT_REST: Idling = { aside: 0, arch: 0, turn: 0, tilt: 0 };
const spot = new THREE.Vector3();

export class Idle {
  readonly #identity: string;
  #lookCode: string;
  #body: Body;
  #busyAt = Infinity;
  #progress = 0;
  #moment: Moment | null = null;
  #idling = AT_REST;

  constructor(identity: string, lookCode: string) {
    this.#identity = identity;
    this.#lookCode = lookCode;
    this.#body = shapeBody(decodeLook(lookCode));
  }

  step(lookCode: string, seconds: number, isAtEase: boolean, dt: number): void {
    if (lookCode !== this.#lookCode) [this.#lookCode, this.#body] = [lookCode, shapeBody(decodeLook(lookCode))];
    if (!isAtEase || this.#busyAt > seconds) this.#busyAt = seconds;
    const moment = momentOf(this.#identity, this.#body.look, seconds);
    const isDue = moment !== null && seconds - this.#busyAt > moment.since + (moment.habit === "stretch" ? STRETCH.after : STILL_BEFORE);
    if (isDue) this.#moment = moment;
    const wanted = isDue && moment.since < LASTS[moment.habit] - MOVE_SECONDS ? 1 : -1;
    this.#progress = Math.min(1, Math.max(0, this.#progress + (wanted * dt) / MOVE_SECONDS));
    if (this.#progress === 0) this.#moment = null;
    this.#idling = this.#moment ? this.#pose(this.#moment) : AT_REST;
  }

  get #share(): number {
    return smooth(0, 1, this.#progress);
  }

  get idling(): Idling {
    return this.#idling;
  }

  #pose({ habit, side, since }: Moment): Idling {
    return {
      aside: habit === "shiftWeight" ? side * this.#share : 0,
      arch: habit === "stretch" ? this.#share : 0,
      turn: habit === "lookAround" ? side * Math.sin((since / LASTS.lookAround) * Math.PI * 2) * 0.85 * this.#share : 0,
      tilt: habit === "stretch" ? -0.3 * this.#share : 0,
    };
  }

  reach({ arms, gait }: BearerBody): void {
    if (!this.#moment) return;
    for (const [i, side] of SIDES.entries()) {
      const target = handSpot(this.#moment, this.#body, side);
      if (!target) continue;
      const joint = gait[target.on];
      joint.updateWorldMatrix(true, false);
      reachTo(arms[i]!, joint.localToWorld(spot.set(...target.at)), this.#share, side, target.elbowsOut);
    }
  }
}
