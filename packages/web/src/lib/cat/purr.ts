const BREATHS = [
  { at: 0, lasts: 1.05, pitch: 24, level: 0.8 },
  { at: 1.12, lasts: 1.2, pitch: 27, level: 1 },
] as const;
const DETUNES = [0, 34] as const;
const MUFFLED_ABOVE = 420;
const PEAK = 0.11;
const SWELLS = 0.22;
const HEARD_WITHIN = 2.5;

export const PURR_SECONDS = 2.4;

export const purrLoudness = (distance: number): number => Math.max(0, 1 - distance / HEARD_WITHIN) ** 1.5;

export function purr(ctx: BaseAudioContext, volume: number): AudioNode {
  const out = ctx.createBiquadFilter();
  out.type = "lowpass";
  out.frequency.value = MUFFLED_ABOVE;
  for (const { at, lasts, pitch, level } of BREATHS) {
    const [start, end] = [ctx.currentTime + at, ctx.currentTime + at + lasts];
    const breath = ctx.createGain();
    breath.gain.setValueAtTime(0, start);
    breath.gain.linearRampToValueAtTime(level * volume * PEAK, start + lasts * SWELLS);
    breath.gain.linearRampToValueAtTime(0, end);
    breath.connect(out);
    for (const detune of DETUNES) {
      const throat = ctx.createOscillator();
      throat.type = "sawtooth";
      throat.frequency.value = pitch;
      throat.detune.value = detune;
      throat.connect(breath);
      throat.start(start);
      throat.stop(end);
    }
  }
  return out;
}
