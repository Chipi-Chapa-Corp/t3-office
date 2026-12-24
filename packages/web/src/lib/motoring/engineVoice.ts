import { seeded } from "../world/random.ts";

export const SAMPLED_AT = 1500;
const CYCLES = 12;
const UNEVEN = 0.16;
const CRANK_PER_CYCLE = 2;
const PULSE = { rise: 0.06, fall: 0.34 } as const;
const PIPE = [{ hertz: 88, ring: 0.03, level: 1 }, { hertz: 176, ring: 0.02, level: 0.55 }, { hertz: 420, ring: 0.007, level: 0.4 }, { hertz: 1150, ring: 0.0022, level: 0.22 }] as const;
const RASP = 0.1;

export function synthesizeEngine(sampleRate: number, cylinders: number): Float32Array<ArrayBuffer> {
  const rnd = seeded(cylinders * 101);
  const perCycle = Math.round((sampleRate * CRANK_PER_CYCLE * 60) / SAMPLED_AT);
  const length = perCycle * CYCLES;
  const sound = new Float32Array(length);
  for (let cycle = 0; cycle < CYCLES; cycle += 1) {
    for (let cylinder = 0; cylinder < cylinders; cylinder += 1) {
      const start = Math.round((cycle + cylinder / cylinders + (rnd() - 0.5) * 0.006) * perCycle);
      const level = 1 + (rnd() - 0.5) * UNEVEN + (cylinder % 2 === 0 ? 0.09 : -0.09);
      const span = Math.round(perCycle * 0.9);
      for (let i = 0; i < span; i += 1) {
        const [t, phase] = [i / sampleRate, i / (perCycle / cylinders)];
        const puff = phase < PULSE.rise ? phase / PULSE.rise : Math.exp((PULSE.rise - phase) / PULSE.fall);
        const ringing = PIPE.reduce((sum, { hertz, ring, level: loud }) => sum + Math.sin(Math.PI * 2 * hertz * t) * Math.exp(-t / ring) * loud, 0);
        sound[(start + i + length) % length]! += level * (ringing + puff * (0.35 + (rnd() - 0.5) * RASP));
      }
    }
  }
  const mean = sound.reduce((sum, value) => sum + value, 0) / length;
  const peak = sound.reduce((most, value) => Math.max(most, Math.abs(value - mean)), 0);
  return sound.map((value) => Math.tanh(((value - mean) / peak) * 1.7));
}
