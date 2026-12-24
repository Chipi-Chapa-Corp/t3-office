import type { Ring } from "../../venues/venue.ts";

const PARTIALS = [[1, 0.5], [2, 0.32], [3, 0.12], [4, 0.1], [6, 0.05]] as const;
const SPEAKS_FOR = 2.6;
const ATTACK = 0.06;

export const pipe = (midi: number, loudness = 0.35): Ring => (ctx, volume) => {
  const out = ctx.createGain();
  const now = ctx.currentTime;
  out.gain.setValueAtTime(0, now);
  out.gain.linearRampToValueAtTime(volume * loudness, now + ATTACK);
  out.gain.setTargetAtTime(0, now + SPEAKS_FOR * 0.5, SPEAKS_FOR * 0.12);
  for (const [ratio, share] of PARTIALS) {
    const [tone, gain] = [ctx.createOscillator(), ctx.createGain()];
    [tone.frequency.value, gain.gain.value] = [440 * 2 ** ((midi - 69) / 12) * ratio, share];
    tone.connect(gain).connect(out);
    tone.start();
    tone.stop(now + SPEAKS_FOR);
  }
  return out;
};
