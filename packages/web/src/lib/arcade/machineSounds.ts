import { CAT_EVENTS, type Game, type GameName, MoonCat } from "@t3-office/protocol";
import type { OfficeSoundEngine } from "../soundEngine.ts";
import { type CatCall, catCall, TICKS_PER_BAR } from "./chiptune.ts";
import { barOf } from "./songbook.ts";

const LATEST_ENTRY = 8;
const MUSIC: Readonly<Record<GameName, number>> = { moon_step: 1, moon_cat: 0.4 };
const CALL_VOLUME = 0.75;
const CALLS = Object.keys(CAT_EVENTS) as CatCall[];

export class MachineSounds {
  readonly #id: string;
  readonly #name: GameName;
  #bar = -1;

  constructor(machine: string, game: GameName) {
    this.#id = `arcade:${machine}`;
    this.#name = game;
  }

  play(game: Game | null, events: number, loudness: number, sounds: OfficeSoundEngine): void {
    if (loudness === 0) return this.hush(sounds);
    if (!game || game.isOver) {
      void barOf(this.#name, 0);
      return this.hush(sounds);
    }
    if (game instanceof MoonCat) for (const name of CALLS) if (events & CAT_EVENTS[name]) sounds.playInstrument(`${this.#id}:${name}`, catCall(name), loudness * CALL_VOLUME);
    if (game instanceof MoonCat && game.isDown) this.hush(sounds);
    else this.#follow(game.tick, loudness * MUSIC[this.#name], sounds);
  }

  hush(sounds: OfficeSoundEngine): void {
    if (this.#bar === -1) return;
    this.#bar = -1;
    for (const part of [0, 1]) sounds.hushInstrument(this.#partOf(part));
  }

  #follow(tick: number, loudness: number, sounds: OfficeSoundEngine): void {
    for (const part of [0, 1]) sounds.levelInstrument(this.#partOf(part), loudness);
    const bar = Math.floor(tick / TICKS_PER_BAR);
    if (bar === this.#bar || tick % TICKS_PER_BAR > LATEST_ENTRY) return;
    this.#bar = bar;
    sounds.playInstrument(this.#partOf(bar), barOf(this.#name, bar), loudness);
    void barOf(this.#name, bar + 1);
  }

  #partOf(bar: number): string {
    return `${this.#id}:${bar % 2}`;
  }
}
