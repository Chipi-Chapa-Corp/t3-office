import type { PhraseOrder } from "./guitar.worker.ts";
import type { Signal } from "./phrase.ts";
import { CHORD_NAMES } from "./tunes.ts";
import type { VoiceName } from "./voices.ts";

const phrases = new Map<string, Promise<Signal>>();
let player: Worker | null = null;
let last: Promise<unknown> = Promise.resolve();

function order(request: PhraseOrder): Promise<Signal> {
  player ??= new Worker(new URL("./guitar.worker.ts", import.meta.url), { type: "module" });
  const worker = player;
  const phrase = last.then(
    () =>
      new Promise<Signal>((resolve) => {
        worker.onmessage = ({ data }: MessageEvent<Signal>) => resolve(data);
        worker.postMessage(request);
      }),
  );
  last = phrase;
  return phrase;
}

export function phraseOf(voice: VoiceName, chord: number): Promise<Signal> {
  const key = `${voice}:${chord}`;
  const known = phrases.get(key) ?? order({ voice, chord });
  phrases.set(key, known);
  return known;
}

export function rehearse(voice: VoiceName): void {
  for (const chord of CHORD_NAMES.keys()) void phraseOf(voice, chord);
}
