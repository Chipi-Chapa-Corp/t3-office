import { turnBetween } from "../gait3d.ts";
import type { CameraPose, Viewpoint } from "../world/viewpoint.ts";
import type { Motor } from "./motor.ts";

const BEHIND = { zoom: 0.4, pitch: 0.2 } as const;
const THROUGH_SCREEN = 0.05;
const FREE_LOOK = 1.6;
const TOUCHED = 1e-4;
const ROLLS_FROM = 1.5;
const FOLLOWS = { slow: 1.2, fast: 4.2, inside: 3 } as const;
const LOOKS_INTO_BEND = { outside: 0.16, inside: 0.42 } as const;
const FULL_SPEED = 24;
const WIDENS = { chase: 24, speed: 14 } as const;
const PULLS_BACK = { speed: 0.16, gain: 0.011 } as const;
const EASES = 3;

export class Chase {
  #motor: Motor | null = null;
  #yaw = 0;
  #facing = 0;
  #free = 0;
  #share = 0;
  #stretch = 0;
  #aboard = 0;

  get widens(): number {
    return this.#aboard * (WIDENS.chase + WIDENS.speed * this.#share);
  }

  get stretch(): number {
    return 1 + this.#stretch;
  }

  follow(motor: Motor | null, pose: CameraPose, viewpoint: Viewpoint, dt: number): void {
    const { yaw, zoom } = pose;
    if (motor && motor !== this.#motor) {
      this.#facing = motor.pose.yaw;
      viewpoint.watch(viewpoint.isFirstPerson ? { zoom: zoom.current, pitch: THROUGH_SCREEN } : BEHIND, motor.pose.yaw);
      [this.#yaw, this.#free] = [yaw.current, 0];
    }
    this.#motor = motor;
    const ease = 1 - Math.exp(-dt * EASES);
    this.#aboard += ((motor ? 1 : 0) - this.#aboard) * ease;
    this.#share += ((motor ? Math.min(1, Math.abs(motor.speed) / FULL_SPEED) : 0) - this.#share) * ease;
    this.#stretch += ((motor ? this.#share * PULLS_BACK.speed + motor.gain * PULLS_BACK.gain : 0) - this.#stretch) * ease;
    if (!motor) return;
    this.#free = Math.abs(yaw.current - this.#yaw) > TOUCHED ? FREE_LOOK : Math.max(0, this.#free - dt);
    const { speed, steer, pose: { yaw: facing } } = motor;
    if (viewpoint.isFirstPerson) yaw.current += turnBetween(this.#facing, facing);
    this.#facing = facing;
    if (this.#free === 0 && Math.abs(speed) > ROLLS_FROM) {
      const isInside = viewpoint.isFirstPerson;
      const bend = steer * this.#share * (isInside ? LOOKS_INTO_BEND.inside : LOOKS_INTO_BEND.outside) * Math.sign(speed);
      const rate = isInside ? FOLLOWS.inside : FOLLOWS.slow + (FOLLOWS.fast - FOLLOWS.slow) * this.#share;
      const backwards = speed < 0 && !isInside ? Math.PI : 0;
      yaw.current += turnBetween(yaw.current, facing + Math.PI + backwards + bend) * (1 - Math.exp(-dt * rate));
    }
    this.#yaw = yaw.current;
  }
}
