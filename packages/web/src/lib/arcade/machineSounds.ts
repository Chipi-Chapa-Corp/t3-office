import { CAT_EVENTS, type Game, MoonCat, MoonStep } from "@t3-office/protocol";
import type { Signal } from "../guitar/phrase.ts";
import type { OfficeSoundEngine } from "../soundEngine.ts";
import { catCall, danceBar, ROOF_BARS, roofBar, TICKS_PER_BAR } from "./chiptune.ts";

const LATEST_ENTRY = 8;
const VOLUME = { dance: 1, roofs: 0.4, calls: 0.75 } as const;
const CALLS = Object.keys(CAT_EVENTS) as (keyof typeof CAT_EVENTS)[];

export class MachineSounds {
  readonly #id: string;
  #bar = -1;

  constructor(machine: string) {
    this.#id = `arcade:${machine}`;
  }

  play(game: Game | null, events: number, loudness: number, sounds: OfficeSoundEngine): void {
    if (!game || loudness === 0) return this.hush(sounds);
    if (game instanceof MoonStep) this.#follow(game, danceBar, loudness * VOLUME.dance, sounds);
    if (!(game instanceof MoonCat)) return;
    if (game.isDown) this.hush(sounds);
    else this.#follow(game, (bar) => roofBar(bar % ROOF_BARS), loudness * VOLUME.roofs, sounds);
    for (const name of CALLS) if (events & CAT_EVENTS[name]) sounds.playInstrument(`${this.#id}:${name}`, catCall(name), loudness * VOLUME.calls);
  }

  hush(sounds: OfficeSoundEngine): void {
    if (this.#bar === -1) return;
    this.#bar = -1;
    for (const part of [0, 1]) sounds.hushInstrument(this.#partOf(part));
  }

  #follow({ tick, isOver }: Game, barAt: (bar: number) => Promise<Signal>, loudness: number, sounds: OfficeSoundEngine): void {
    if (isOver) return this.hush(sounds);
    for (const part of [0, 1]) sounds.levelInstrument(this.#partOf(part), loudness);
    const bar = Math.floor(tick / TICKS_PER_BAR);
    if (bar === this.#bar || tick % TICKS_PER_BAR > LATEST_ENTRY) return;
    this.#bar = bar;
    sounds.playInstrument(this.#partOf(bar), barAt(bar), loudness);
  }

  #partOf(bar: number): string {
    return `${this.#id}:${bar % 2}`;
  }
}
