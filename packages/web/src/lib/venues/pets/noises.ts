import type { Ring } from "../venue.ts";
import { PITCHES } from "./professor.ts";

interface Tone {
  readonly hz: number;
  readonly to?: number;
  readonly loud: number;
  readonly from?: number;
  readonly lasts: number;
  readonly shape?: OscillatorType;
}

const ATTACK = 0.008;

const sound = (tones: readonly Tone[]): Ring => (ctx, volume) => {
  const out = ctx.createGain();
  out.gain.value = volume;
  for (const { hz, to = hz, loud, from = 0, lasts, shape = "sine" } of tones) {
    const [tone, envelope, start] = [ctx.createOscillator(), ctx.createGain(), ctx.currentTime + from];
    tone.type = shape;
    tone.frequency.setValueAtTime(hz, start);
    tone.frequency.exponentialRampToValueAtTime(to, start + lasts);
    envelope.gain.setValueAtTime(0, start);
    envelope.gain.linearRampToValueAtTime(loud, start + ATTACK);
    envelope.gain.exponentialRampToValueAtTime(0.0001, start + lasts);
    tone.connect(envelope).connect(out);
    tone.start(start);
    tone.stop(start + lasts);
  }
  return out;
};

const row = (count: number, every: number, tone: (i: number) => Omit<Tone, "from">): Tone[] => Array.from({ length: count }, (_, i) => ({ ...tone(i), from: i * every }));

export const whistleNote = (pitch: number): Ring => sound([{ hz: PITCHES[pitch]! * 0.94, to: PITCHES[pitch]!, loud: 0.2, lasts: 0.24 }, { hz: PITCHES[pitch]! * 2, loud: 0.03, lasts: 0.16 }]);
export const squawkNote = (pitch: number): Ring => sound([{ hz: PITCHES[pitch]! * 0.82, to: PITCHES[pitch]!, loud: 0.1, lasts: 0.2, shape: "sawtooth" }, { hz: PITCHES[pitch]!, loud: 0.14, lasts: 0.22, shape: "triangle" }]);
export const wheek: Ring = sound(row(3, 0.26, (i) => ({ hz: 820 + i * 90, to: 2300 + i * 160, loud: 0.13, lasts: 0.24, shape: "triangle" })));
export const munch: Ring = sound(row(5, 0.17, (i) => ({ hz: 300 - i * 12, to: 130, loud: 0.12, lasts: 0.05, shape: "square" })));
export const chirp: Ring = sound(row(4, 0.09, (i) => ({ hz: 3300 + (i % 2) * 700, to: 4200 - (i % 2) * 500, loud: 0.05, lasts: 0.07 })));
export const thump: Ring = sound([{ hz: 120, to: 46, loud: 0.8, lasts: 0.16 }, { hz: 120, to: 46, loud: 0.6, from: 0.34, lasts: 0.16 }]);
export const tapOnGlass: Ring = sound(row(2, 0.13, () => ({ hz: 1900, to: 1500, loud: 0.16, lasts: 0.06 })));
export const plop: Ring = sound(row(4, 0.12, (i) => ({ hz: 420 + i * 70, to: 980, loud: 0.12, lasts: 0.08 })));
export const rustle: Ring = sound(row(6, 0.055, (i) => ({ hz: 2100 + ((i * 7) % 5) * 480, to: 900, loud: 0.035, lasts: 0.05, shape: "sawtooth" })));
export const squeak: Ring = sound([{ hz: 2600, to: 3900, loud: 0.12, lasts: 0.09 }, { hz: 3100, to: 2300, loud: 0.1, from: 0.12, lasts: 0.1 }]);
export const latch: Ring = sound([{ hz: 1500, to: 700, loud: 0.16, lasts: 0.05, shape: "square" }, { hz: 240, to: 150, loud: 0.3, from: 0.07, lasts: 0.09 }]);
export const ringBell: Ring = sound([{ hz: 1318, loud: 0.24, lasts: 0.9 }, { hz: 2637, loud: 0.12, lasts: 0.6 }, { hz: 3951, loud: 0.05, lasts: 0.3 }]);
export const knockBar: Ring = sound([{ hz: 640, to: 420, loud: 0.3, lasts: 0.07, shape: "triangle" }, { hz: 520, to: 330, loud: 0.2, from: 0.16, lasts: 0.06, shape: "triangle" }]);
export const click: Ring = sound([{ hz: 1700, to: 900, loud: 0.2, lasts: 0.03, shape: "square" }]);
export const brushing: Ring = sound(row(3, 0.16, () => ({ hz: 5200, to: 2600, loud: 0.02, lasts: 0.14, shape: "sawtooth" })));
export const hum: Ring = sound([{ hz: 196, to: 220, loud: 0.2, lasts: 1.5 }, { hz: 294, to: 330, loud: 0.12, from: 0.25, lasts: 1.4 }, { hz: 588, to: 660, loud: 0.05, from: 0.5, lasts: 1.2 }]);
export const chime: Ring = sound([784, 988, 1175, 1568].map((hz, i) => ({ hz, loud: 0.16, from: i * 0.12, lasts: 0.8 })));
