export const ROUND = 9;
const [TIPS, POURS, RETURNS] = [7.4, 7.9, 8.5] as const;
export const KNOCK_AT = 8.75;
const RESTING = -0.32;
const NEARLY_FULL = -0.22;
const TIPPED = 0.5;
const STRIKE = 0.004;
const TONES = [[540, 0.5, 0.09], [1240, 0.3, 0.05], [2310, 0.16, 0.025]] as const;

const ease = (share: number) => share * share;
const between = (from: number, to: number, share: number) => from + (to - from) * share;

export function secondOf(clock: number): number {
  return clock % ROUND;
}

export function tiltAt(second: number): number {
  if (second < TIPS) return between(RESTING, NEARLY_FULL, second / TIPS);
  if (second < POURS) return between(NEARLY_FULL, TIPPED, ease((second - TIPS) / (POURS - TIPS)));
  if (second < RETURNS) return TIPPED;
  return between(TIPPED, RESTING, ease(Math.min(1, (second - RETURNS) / (KNOCK_AT - RETURNS))));
}

export function knockOnBamboo(ctx: BaseAudioContext, volume: number): AudioNode {
  const out = ctx.createGain();
  out.gain.value = volume;
  for (const [pitch, loudness, ring] of TONES) {
    const [tone, envelope] = [ctx.createOscillator(), ctx.createGain()];
    tone.frequency.setValueAtTime(pitch * 1.3, ctx.currentTime);
    tone.frequency.exponentialRampToValueAtTime(pitch, ctx.currentTime + 0.03);
    envelope.gain.setValueAtTime(0, ctx.currentTime);
    envelope.gain.linearRampToValueAtTime(loudness, ctx.currentTime + STRIKE);
    envelope.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + STRIKE + ring);
    tone.connect(envelope).connect(out);
    tone.start();
    tone.stop(ctx.currentTime + STRIKE + ring);
  }
  return out;
}
