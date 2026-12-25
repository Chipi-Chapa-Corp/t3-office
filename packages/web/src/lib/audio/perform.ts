import { type Random, between, createRandom } from "./dsp.ts";

export interface Note {
  readonly beat: number;
  readonly midi: number;
  readonly beats: number;
  readonly gain: number;
}

export interface Touch {
  readonly timing: number;
  readonly dynamics: number;
  readonly strum: number;
  readonly lazy: number;
  readonly skip: number;
}

export interface PlayedNote extends Note {
  readonly late: number;
}

const DRIFT_MEMORIES = [0, 0.6, 0.9, 0.975] as const;
const QUIET_NOTE = 0.3;

export function createDrift(random: Random): () => number {
  const layers = DRIFT_MEMORIES.map((memory) => ({ memory, value: gauss(random) }));
  return () => {
    let sum = 0;
    for (const layer of layers) {
      layer.value = layer.memory * layer.value + Math.sqrt(1 - layer.memory ** 2) * gauss(random);
      sum += layer.value;
    }
    return sum / Math.sqrt(layers.length);
  };
}

function gauss(random: Random): number {
  return Math.sqrt(-2 * Math.log(1 - random())) * Math.cos(2 * Math.PI * random());
}

function groupChords(notes: readonly Note[]): Note[][] {
  const chords: Note[][] = [];
  for (const note of [...notes].sort((a, b) => a.beat - b.beat || a.midi - b.midi)) {
    const chord = chords.at(-1);
    if (chord?.[0]!.beat === note.beat) chord.push(note);
    else chords.push([note]);
  }
  return chords;
}

export function perform(notes: readonly Note[], touch: Touch, seed: number): PlayedNote[] {
  const random = createRandom(seed);
  const pulse = createDrift(random);
  const force = createDrift(random);
  const loudest = notes.reduce((peak, { gain }) => Math.max(peak, gain), 0);
  return groupChords(notes).flatMap((chord) => {
    const late = pulse() * touch.timing;
    const push = force() * touch.dynamics;
    const roll = random() ** 2 * touch.strum;
    const lingers = chord.length > 2 && random() < touch.lazy;
    return chord.flatMap((note, voice) => {
      if (note.gain < loudest * QUIET_NOTE && random() < touch.skip) return [];
      const isTop = voice === chord.length - 1;
      const decibels = push + gauss(random) * touch.dynamics * 0.8;
      return [
        {
          ...note,
          gain: note.gain * 10 ** (decibels / 20),
          late: late + voice * roll + (lingers && isTop ? between(random, 0.07, 0.19) : 0),
        },
      ];
    });
  });
}
