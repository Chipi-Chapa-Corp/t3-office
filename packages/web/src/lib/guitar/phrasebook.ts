import { SignalStudio } from "../signalStudio.ts";
import type { PhraseOrder } from "./guitar.worker.ts";
import type { Signal } from "./phrase.ts";
import { CHORD_NAMES } from "./tunes.ts";
import type { VoiceName } from "./voices.ts";

const studio = new SignalStudio<PhraseOrder>(() => new Worker(new URL("./guitar.worker.ts", import.meta.url), { type: "module" }));

export function phraseOf(voice: VoiceName, chord: number): Promise<Signal> {
  return studio.record(`${voice}:${chord}`, { voice, chord });
}

export function rehearse(voice: VoiceName): void {
  for (const chord of CHORD_NAMES.keys()) void phraseOf(voice, chord);
}
