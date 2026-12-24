import type { Ring } from "../venue.ts";

const LOWEST = 523.25;
const BAR = [[1, 0.055, 1.6], [2.756, 0.022, 0.7], [5.404, 0.01, 0.25]] as const;
const COPPER = [[1, 0.05, 0.9], [1.52, 0.035, 0.7], [2.31, 0.02, 0.4]] as const;
const LANDING = 196;
const ATTACK = 0.002;

function struck(modes: readonly (readonly [ratio: number, loudness: number, seconds: number])[], pitch: number): Ring {
  return (ctx, volume) => {
    const [out, now] = [ctx.createGain(), ctx.currentTime];
    out.gain.value = volume;
    for (const [ratio, loudness, seconds] of modes) {
      const [tone, envelope] = [ctx.createOscillator(), ctx.createGain()];
      tone.frequency.value = pitch * ratio;
      envelope.gain.setValueAtTime(0, now);
      envelope.gain.linearRampToValueAtTime(loudness, now + ATTACK);
      envelope.gain.exponentialRampToValueAtTime(0.0001, now + ATTACK + seconds);
      tone.connect(envelope).connect(out);
      tone.start(now);
      tone.stop(now + ATTACK + seconds);
    }
    return out;
  };
}

export const chime = (note: number): Ring => struck(BAR, LOWEST * 2 ** (note / 12));
export const landInCopper: Ring = struck(COPPER, LANDING);
