export interface Tone {
  readonly hertz: number;
  readonly isLow: boolean;
}

export interface Song {
  readonly steps: readonly (number | null)[];
  readonly beat: number;
  readonly root: number;
  readonly bar: number;
  readonly bass: readonly number[];
}

export function tonesBetween({ steps, beat, root, bar, bass }: Song, before: number, now: number, seconds: number): readonly Tone[] {
  const hertzOf = (step: number) => root * 2 ** (step / 12);
  const [first, last] = [Math.max(0, Math.floor(before / beat) + 1), Math.min(Math.floor(now / beat), Math.ceil(seconds / beat) - 1)];
  return Array.from({ length: Math.max(0, last - first + 1) }, (_, i) => first + i).flatMap((at) => {
    const step = steps[at % steps.length]!;
    const low = at % bar === 0 && bass.length > 0 ? [{ hertz: hertzOf(bass[(at / bar) % bass.length]!), isLow: true }] : [];
    return [...(step === null ? [] : [{ hertz: hertzOf(step), isLow: false }]), ...low];
  });
}
