import { phraseOf } from "../guitar/phrasebook.ts";
import { BAR } from "../guitar/tunes.ts";
import type { VoiceName } from "../guitar/voices.ts";
import type { OfficeSoundEngine } from "../soundEngine.ts";
import { FILM_SECONDS } from "./cinemaFilm.ts";

type Part = readonly [voice: VoiceName, bars: readonly (number | null)[]];

const [G, EM, C, D, AM, BM, CADD9, DSUS4] = [0, 1, 2, 3, 4, 5, 6, 7];
const REST = null;
const PARTS: readonly Part[] = [
  ["ukulele", [REST, G, D, G, EM, C, D, G, D, REST, REST, REST, REST, REST, REST, REST, REST, REST, REST, REST, REST, REST]],
  ["bass", [REST, REST, REST, G, EM, C, D, G, D, AM, EM, C, DSUS4, REST, REST, REST, REST, REST, REST, REST, REST, REST]],
  ["hollow", [REST, REST, REST, REST, REST, REST, REST, REST, REST, AM, EM, CADD9, DSUS4, REST, REST, REST, REST, REST, REST, REST, REST, REST]],
  ["classical", [REST, REST, REST, REST, REST, REST, REST, REST, REST, REST, REST, REST, REST, G, BM, CADD9, D, EM, C, D, G, REST]],
];
const LATEST_ENTRY = 0.2;
const idOf = (voice: VoiceName) => `film:${voice}`;

export class CinemaScore {
  #bar = -1;

  play(sounds: OfficeSoundEngine, time: number, loudness: number): void {
    const bar = time < FILM_SECONDS ? Math.floor(time / BAR) : -1;
    if (loudness === 0) return this.hush(sounds);
    for (const [voice] of PARTS) sounds.levelInstrument(idOf(voice), loudness);
    if (bar === this.#bar || time % BAR > LATEST_ENTRY) return;
    this.#bar = bar;
    for (const [voice, bars] of PARTS) {
      const [chord, next] = [bars[bar] ?? REST, bars[bar + 1] ?? REST];
      if (chord !== REST) sounds.playInstrument(idOf(voice), phraseOf(voice, chord), loudness);
      if (next !== REST) void phraseOf(voice, next);
    }
  }

  hush(sounds: OfficeSoundEngine): void {
    if (this.#bar === -1) return;
    this.#bar = -1;
    for (const [voice] of PARTS) sounds.hushInstrument(idOf(voice));
  }
}
