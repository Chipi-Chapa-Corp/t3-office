import { CLAW_EVENTS } from "@t3-office/protocol";
import type { Ring } from "../audio/rings.ts";

type Tone = readonly [at: number, seconds: number, from: number, to: number, volume: number];

const TONES: Readonly<Record<keyof typeof CLAW_EVENTS, readonly Tone[]>> = {
  dropped: [[0, 0.7, 330, 180, 0.05]],
  gripped: [[0, 0.06, 1400, 900, 0.08], [0.08, 0.05, 1700, 1300, 0.07]],
  slipped: [[0, 0.4, 520, 140, 0.09]],
  missed: [[0.1, 0.18, 300, 260, 0.08], [0.32, 0.34, 220, 170, 0.08]],
  won: [[0, 0.12, 523, 523, 0.09], [0.11, 0.12, 659, 659, 0.09], [0.22, 0.12, 784, 784, 0.09], [0.33, 0.4, 1047, 1047, 0.1]],
};
const NAMES = Object.keys(CLAW_EVENTS) as (keyof typeof CLAW_EVENTS)[];

export const clawOf = (events: number): Ring => (ctx, volume) => {
  const out = ctx.createGain();
  out.gain.value = volume;
  for (const [at, seconds, from, to, loudness] of NAMES.filter((name) => events & CLAW_EVENTS[name]).flatMap((name) => TONES[name])) {
    const start = ctx.currentTime + at;
    const [tone, envelope] = [ctx.createOscillator(), ctx.createGain()];
    tone.type = "triangle";
    tone.frequency.setValueAtTime(from, start);
    tone.frequency.linearRampToValueAtTime(to, start + seconds);
    envelope.gain.setValueAtTime(loudness, start);
    envelope.gain.linearRampToValueAtTime(0, start + seconds);
    tone.connect(envelope).connect(out);
    tone.start(start);
    tone.stop(start + seconds);
  }
  return out;
};
