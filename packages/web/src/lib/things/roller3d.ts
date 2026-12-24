import * as THREE from "three";
import { turnBetween } from "../gait3d.ts";
import type { BearerBody } from "./bearerBody.ts";
import { HEAVY } from "./heavy.ts";
import type { Rider, RideStep } from "./rider.ts";
import { type Trick, trickAt } from "./skateTricks.ts";
import { AT_REST, type ThingMotion } from "./thing.ts";

const DEEPEST_LEAN = 0.5;
const SETTLE = 9;
const SLOWEST = 0.4;
const COASTING = -0.8;
const TOO_STEEP_TO_PUSH = 0.3;
const PUSH_BLENDS = 5;
const LANDING = 0.03;
const NOSE = { perMetrePerSecond: -0.06, steepest: 0.5 } as const;
export const DEEPEST_CROUCH = 0.3;

export abstract class Roller implements Rider {
  readonly matrix = new THREE.Matrix4();
  protected readonly body: BearerBody;
  protected speed = 0;
  protected pushing = 0;
  protected pushed = 0;
  protected lean = 0;
  protected pitch = 0;
  protected squash = 0;
  protected isAloft = false;
  protected trick = trickAt(null, []);
  protected yaw: number;
  readonly #tricks: readonly Trick[];
  readonly #pushSeconds: number;
  #travel = 0;
  #push = 0;
  #height: number;
  #climb = 0;
  #hasLanded = false;

  constructor(body: BearerBody, yaw: number, tricks: readonly Trick[], pushSeconds: number) {
    this.body = body;
    this.yaw = yaw;
    this.#tricks = tricks;
    this.#pushSeconds = pushSeconds;
    this.#height = body.gait.root.position.y;
  }

  abstract pose(): void;

  get motion(): ThingMotion {
    return { ...AT_REST, travel: this.#travel, steer: this.lean };
  }

  get hasLanded(): boolean {
    return this.#hasLanded;
  }

  step({ distance, yaw, slope, isAloft, signal, dt }: RideStep): void {
    const catchUp = 1 - Math.exp(-dt * SETTLE);
    const { y } = this.body.gait.root.position;
    const speed = distance / dt;
    const turning = turnBetween(this.yaw, yaw) / dt;
    const climb = (y - this.#height) / dt;
    this.#hasLanded = this.isAloft && !isAloft;
    if (this.#hasLanded) this.squash = Math.min(DEEPEST_CROUCH, -this.#climb * LANDING);
    this.isAloft = isAloft;
    this.#climb = isAloft ? climb : 0;
    this.#height = y;
    this.yaw = yaw;
    this.#push += ((speed - this.speed) / dt - this.#push) * catchUp;
    this.speed += (speed - this.speed) * catchUp;
    this.squash *= 1 - catchUp;
    const lean = isAloft ? 0 : THREE.MathUtils.clamp(Math.atan((this.speed * turning) / HEAVY), -DEEPEST_LEAN, DEEPEST_LEAN);
    this.lean += (lean - this.lean) * catchUp;
    const nose = THREE.MathUtils.clamp(climb * NOSE.perMetrePerSecond, -NOSE.steepest, NOSE.steepest);
    this.pitch += ((isAloft ? nose : slope) - this.pitch) * (1 - Math.exp(-dt * SETTLE * 2));
    const isPushing = !isAloft && this.speed > SLOWEST && this.#push > COASTING && Math.abs(slope) < TOO_STEEP_TO_PUSH;
    this.pushing += (Number(isPushing) - this.pushing) * (1 - Math.exp(-dt * PUSH_BLENDS));
    this.pushed = (this.pushed + dt / this.#pushSeconds) % 1;
    if (!isAloft) this.#travel += distance;
    this.trick = trickAt(signal, this.#tricks);
  }
}
