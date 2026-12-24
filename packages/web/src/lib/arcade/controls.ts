import { type GameName, gameOf, GRAB, isMachine, JUMP, LANES } from "@t3-office/protocol";
import type { ArcadeStore } from "./arcadeStore.ts";

const STEERING = { ArrowLeft: LANES.left, KeyA: LANES.left, ArrowDown: LANES.down, KeyS: LANES.down, ArrowUp: LANES.up, KeyW: LANES.up, ArrowRight: LANES.right, KeyD: LANES.right } as const;
const KEYS: Readonly<Record<GameName, Readonly<Record<string, number>>>> = {
  moon_cat: { Space: JUMP, ArrowUp: JUMP, KeyW: JUMP },
  moon_step: STEERING,
  claw: { ...STEERING, Space: GRAB },
};

export class Controls {
  readonly #store: ArcadeStore;
  readonly #prizesIn: (machine: string) => number;
  readonly #down = new Map<string, number>();

  constructor(store: ArcadeStore, prizesIn: (machine: string) => number) {
    this.#store = store;
    this.#prizesIn = prizesIn;
  }

  press({ code, repeat }: Pick<KeyboardEvent, "code" | "repeat">, seat: string | null, selfId: string | null): boolean {
    if (!seat || !selfId || !isMachine(seat)) return false;
    const button = KEYS[gameOf(seat)][code];
    if (button === undefined) return false;
    if (repeat) return true;
    if (this.#store.isReadyToStart && !this.#start(seat, selfId)) return true;
    this.#down.set(code, button);
    this.#tell();
    return true;
  }

  release(code: string): void {
    if (this.#down.delete(code)) this.#tell();
  }

  releaseAll(): void {
    this.#down.clear();
    this.#tell();
  }

  #start(machine: string, selfId: string): boolean {
    const prizes = gameOf(machine) === "claw" ? this.#prizesIn(machine) : null;
    if (prizes === 0) return false;
    this.#store.start(machine, selfId, prizes ?? undefined);
    return true;
  }

  #tell(): void {
    this.#store.press([...this.#down.values()].reduce((buttons, button) => buttons | button, 0));
  }
}
