import { LIGHTS } from "../world/vehicles/fleet.ts";
import type { Pedals } from "./chassis.ts";

export const HORN = 16;
const LIT_FROM = { dark: 0.35, rain: 0.4 } as const;
const TURNED = 0.16;
const STRAIGHT = 0.03;
const AHEAD = ["KeyW", "ArrowUp"] as const;
const BACK = ["KeyS", "ArrowDown"] as const;
const LEFT = ["KeyA", "ArrowLeft"] as const;
const RIGHT = ["KeyD", "ArrowRight"] as const;
const HANDBRAKE = "Space";
const HOOTS = "KeyH";
const HELD: ReadonlySet<string> = new Set([...AHEAD, ...BACK, ...LEFT, ...RIGHT, HANDBRAKE, HOOTS]);

type Side = "left" | "right";

export class Controls {
  readonly #keys = new Set<string>();
  #side: Side | null = null;
  #hasTurned = false;
  #isLit: boolean | null = null;

  get pedals(): Pedals {
    const isHeld = (keys: readonly string[]) => (keys.some((key) => this.#keys.has(key)) ? 1 : 0);
    return { drive: isHeld(AHEAD) - isHeld(BACK), steer: isHeld(LEFT) - isHeld(RIGHT), isHandbrakeOn: this.#keys.has(HANDBRAKE) };
  }

  press(code: string): boolean {
    if (HELD.has(code)) this.#keys.add(code);
    else if (code === "KeyZ") this.#signal("left");
    else if (code === "KeyX") this.#signal("right");
    else if (code === "KeyL") this.#isLit = !this.#isLit;
    else return false;
    return true;
  }

  release(code: string): void {
    this.#keys.delete(code);
  }

  releaseAll(): void {
    this.#keys.clear();
  }

  letGo(): void {
    this.releaseAll();
    [this.#side, this.#isLit] = [null, null];
  }

  lights({ dark, rain, steer }: { readonly dark: number; readonly rain: number; readonly steer: number }): number {
    this.#isLit ??= dark > LIT_FROM.dark || rain > LIT_FROM.rain;
    const towards = this.#side === "left" ? steer : -steer;
    if (this.#side && towards > TURNED) this.#hasTurned = true;
    if (this.#hasTurned && towards < STRAIGHT) [this.#side, this.#hasTurned] = [null, false];
    return (this.#isLit ? LIGHTS.on : 0) + (this.#side ? LIGHTS[this.#side] : 0) + (this.#keys.has(HOOTS) ? HORN : 0);
  }

  #signal(side: Side): void {
    this.#side = this.#side === side ? null : side;
    this.#hasTurned = false;
  }
}
