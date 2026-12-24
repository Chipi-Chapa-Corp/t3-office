import { type Clay, RADIUS, RINGS } from "./clay.ts";
import { clayOf, type Form } from "./forms.ts";

const LOWEST_HZ = 146.83;
const SCALE = [0, 2, 4, 7, 9] as const;
const PITCHES = 10;
const OCTAVE = 12;
export const STEP_SECONDS = 0.2;
export const PHRASE_SECONDS = RINGS * STEP_SECONDS;
const MAY_BE_OFF = 5;
const RAISED = 0.85;

export interface Note {
  readonly pitch: number;
  readonly from: number;
  readonly steps: number;
}

export function pitchOf(radius: number): number {
  const share = Math.log(RADIUS.most / radius) / Math.log(RADIUS.most / RADIUS.least);
  return Math.round(share * (PITCHES - 1));
}

export function hertzOf(pitch: number): number {
  return LOWEST_HZ * 2 ** (Math.floor(pitch / SCALE.length) + SCALE[pitch % SCALE.length]! / OCTAVE);
}

export function songOf({ radii }: Clay): Note[] {
  return radii.map(pitchOf).reduce<Note[]>((song, pitch, step) => {
    const last = song.at(-1);
    if (last?.pitch !== pitch) return [...song, { pitch, from: step, steps: 1 }];
    return [...song.slice(0, -1), { ...last, steps: last.steps + 1 }];
  }, []);
}

export class Ear {
  #heard = "";

  catches(name: string, song: readonly Note[], second: number): Note | null {
    const sounding = song.findLast(({ from }) => from * STEP_SECONDS <= second);
    const heard = `${name}:${sounding?.from}`;
    if (!sounding || heard === this.#heard) return null;
    this.#heard = heard;
    return sounding;
  }
}

const OLD_FORMS: readonly Form[] = [
  [[0, 0.05], [0.4, 0.11], [0.75, 0.07], [1, 0.05]],
  [[0, 0.07], [0.3, 0.12], [0.7, 0.045], [1, 0.075]],
  [[0, 0.045], [0.5, 0.075], [0.8, 0.13], [1, 0.12]],
  [[0, 0.06], [0.25, 0.09], [0.55, 0.05], [1, 0.085]],
  [[0, 0.055], [0.35, 0.055], [0.7, 0.1], [1, 0.045]],
  [[0, 0.04], [0.3, 0.1], [0.6, 0.06], [0.85, 0.1], [1, 0.08]],
  [[0, 0.09], [0.35, 0.13], [0.7, 0.09], [1, 0.13]],
];
export const OLD_POTS: readonly Clay[] = OLD_FORMS.map((form) => clayOf(form));
export const MISSING = 3;

export function singsLike(clay: Clay, old: Clay): boolean {
  const off = clay.radii.map((radius, ring) => Math.abs(pitchOf(radius) - pitchOf(old.radii[ring]!)));
  return clay.raised > RAISED && Math.max(...off) <= 1 && off.filter((by) => by > 0).length <= MAY_BE_OFF;
}

const HUMS_EVERY = 64;

export function hummedAt(clock: number): { readonly name: string; readonly song: readonly Note[]; readonly second: number } | null {
  const second = clock % HUMS_EVERY;
  const nth = Math.floor(second / PHRASE_SECONDS);
  const old = OLD_POTS[nth];
  return old && nth !== MISSING ? { name: `${nth}`, song: songOf(old), second: second - nth * PHRASE_SECONDS } : null;
}
