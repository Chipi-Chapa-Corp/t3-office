import { type GameName, gameOf, isMachine, JUMP, LANES } from "@t3-office/protocol";
import type { View } from "../world/viewpoint.ts";
import type { ArcadeStore } from "./arcadeStore.ts";

const KEYS: Readonly<Record<GameName, Readonly<Record<string, number>>>> = {
  moon_cat: { Space: JUMP, ArrowUp: JUMP, KeyW: JUMP },
  moon_step: { ArrowLeft: LANES.left, KeyA: LANES.left, ArrowDown: LANES.down, KeyS: LANES.down, ArrowUp: LANES.up, KeyW: LANES.up, ArrowRight: LANES.right, KeyD: LANES.right },
};

export const VIEWS: Readonly<Record<GameName, View>> = { moon_cat: { zoom: 0.13, pitch: 0.36 }, moon_step: { zoom: 0.27, pitch: 0.14 } };

export class Controls {
  readonly #store: ArcadeStore;
  readonly #down = new Map<string, number>();

  constructor(store: ArcadeStore) {
    this.#store = store;
  }

  press({ code, repeat }: Pick<KeyboardEvent, "code" | "repeat">, seat: string | null, selfId: string | null): boolean {
    if (!seat || !selfId || !isMachine(seat)) return false;
    const button = KEYS[gameOf(seat)][code];
    if (button === undefined) return false;
    if (repeat) return true;
    if (this.#store.isReadyToStart) this.#store.start(seat, selfId);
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

  #tell(): void {
    this.#store.press([...this.#down.values()].reduce((buttons, button) => buttons | button, 0));
  }
}
