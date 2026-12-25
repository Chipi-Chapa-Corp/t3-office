import type { Bearing, Egg, EggFrame, Stage, You } from "../egg.ts";
import { KONAMI_FANFARE } from "../sounds.ts";

const CODE = ["ArrowUp", "ArrowUp", "ArrowDown", "ArrowDown", "ArrowLeft", "ArrowRight", "ArrowLeft", "ArrowRight", "KeyB", "KeyA"] as const;
const LASTS = 30;
const HEAD = 2.15;

export class CodeTracker {
  #index = 0;

  push(code: string): boolean {
    if (code === CODE[this.#index]) this.#index += 1;
    else this.#index = code !== CODE[0] ? 0 : this.#index === 2 ? 2 : 1;
    if (this.#index < CODE.length) return false;
    this.#index = 0;
    return true;
  }
}

export class Cheat implements Egg {
  readonly offers = [];
  readonly #stage: Stage;
  readonly #tracker = new CodeTracker();
  #since = -Infinity;
  #clock = 0;
  #you: You | null = null;

  constructor(stage: Stage) {
    this.#stage = stage;
  }

  get #share(): number {
    return Math.max(0, Math.min(1, (LASTS - (this.#clock - this.#since)) / 1.5));
  }

  get fx(): { readonly chaos: number } {
    return { chaos: this.#share };
  }

  get bearing(): Partial<Bearing> {
    return { head: 1 + this.#share * (HEAD - 1), gravity: 1 - this.#share * 0.45 };
  }

  step({ clock, you }: EggFrame): void {
    [this.#clock, this.#you] = [clock, you];
  }

  type(code: string): void {
    if (!this.#tracker.push(code) || !this.#you) return;
    this.#since = this.#clock;
    this.#stage.play(KONAMI_FANFARE, this.#you);
    this.#stage.burst({ ...this.#you, y: this.#you.y + 1.4 }, 34, [0xff4fd8, 0x3be8ff, 0xffe44d, 0x4dff88]);
    this.#stage.say("CHEAT ACTIVATED", `Big heads and high jumps for ${LASTS} seconds`, "cheat");
  }
}
