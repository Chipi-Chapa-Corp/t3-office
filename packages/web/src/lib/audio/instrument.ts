import { type Random, SAMPLE_RATE } from "./dsp.ts";
import type { Orchestra, Overtone, Tape } from "./orchestra.ts";
import type { PlayedNote } from "./perform.ts";
import type { Instrument } from "./score.ts";

const HIGHEST_HZ = SAMPLE_RATE * 0.46;
const PLUCK_RATIOS = [4.6, 8.3, 11.2] as const;

export function playNote(
  orchestra: Orchestra,
  out: Tape,
  instrument: Instrument,
  note: PlayedNote,
  { seconds, slideFrom, breath }: { readonly seconds: number; readonly slideFrom: number; readonly breath: Tape },
  random: Random,
): number {
  const { low, high, attack, release, damp, ring, pluck, detune, isSynced = false, phase = 0, cents = 0, stretch = 0, air, filter, vibrato, glide } = instrument;
  const share = Math.min(1, Math.max(0, (note.midi - low.midi) / (high.midi - low.midi)));
  const decay = low.decay ** (1 - share) * high.decay ** share;
  const hz = 440 * 2 ** ((note.midi - 69 + cents / 100) / 12);
  const swayPhase = random();
  const motion = {
    held: seconds,
    vibrato: vibrato && { ...vibrato, phase: swayPhase },
    slide: glide === undefined ? undefined : { cents: (slideFrom - note.midi) * 100, seconds: glide },
    filter: filter && { resonance: 0.5, ...filter },
  };
  const body = low.partials.flatMap((lowGain, index): Overtone[] => {
    const overtoneHz = hz * (index + 1) * Math.sqrt(1 + stretch * (index + 1) ** 2);
    if (overtoneHz > HIGHEST_HZ) return [];
    const gain = note.gain * 10 ** ((lowGain * (1 - share) + high.partials[index]! * share) / 20);
    const overtone = { hz: overtoneHz, gain, attack, decay: decay / (1 + damp * index), release };
    if (!detune) return [{ ...overtone, phase: isSynced || index === 0 ? phase : random() }];
    const flatPhase = isSynced ? phase : random();
    const sharpPhase = isSynced ? phase : random();
    const [flat, sharp] = [2 ** (-detune / 1200), 2 ** (detune / 1200)];
    return [
      {
        ...overtone,
        hz: (overtoneHz * (sharp + flat)) / 2,
        gain: gain * Math.SQRT2,
        phase: (sharpPhase + flatPhase) / 2,
        beatHz: (overtoneHz * (sharp - flat)) / 2,
        beatPhase: (sharpPhase - flatPhase) / 2,
      },
    ];
  });
  const strike: Overtone[] = [];
  if (ring) strike.push({ hz: hz * ring.ratio, gain: note.gain * ring.gain, attack, decay: ring.decay, release, phase: 0 });
  if (pluck) strike.push(...PLUCK_RATIOS.map((ratio) => ({ hz: hz * ratio, gain: note.gain * pluck, attack: 0.0006, decay: 0.012, release, phase: 0 })));
  const end = Math.max(
    orchestra.addNote(out, body, motion),
    orchestra.addNote(out, strike.filter((overtone) => overtone.hz <= HIGHEST_HZ), { held: seconds }),
  );
  if (!air) return end;
  const hold = air.decay ? 0 : Math.max(0, seconds - attack);
  const from = Math.floor(random() * breath.frames);
  return Math.max(end, orchestra.addBreath(out, breath, { attack, hold, decay: air.decay ?? release, gain: air.gain * note.gain, from }));
}
