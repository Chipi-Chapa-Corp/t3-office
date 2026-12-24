const PARTIALS = [
  { ratio: 1, level: 1, ring: 0.9 },
  { ratio: 2.41, level: 0.62, ring: 0.62 },
  { ratio: 3.89, level: 0.4, ring: 0.4 },
  { ratio: 5.37, level: 0.22, ring: 0.24 },
] as const;
const JINGLES = [
  { at: 0, level: 1 },
  { at: 0.11, level: 0.55 },
  { at: 0.2, level: 0.7 },
  { at: 0.34, level: 0.34 },
  { at: 0.45, level: 0.2 },
] as const;
const PITCH = 1870;
const PEAK = 0.05;
const STRIKE_SECONDS = 0.002;

export function ringShopBell(ctx: BaseAudioContext, volume: number): AudioNode {
  const out = ctx.createGain();
  out.gain.value = volume * PEAK;
  for (const jingle of JINGLES) {
    const strike = ctx.currentTime + jingle.at;
    const wobble = 1 + (Math.random() - 0.5) * 0.006;
    for (const { ratio, level, ring } of PARTIALS) {
      const tone = ctx.createOscillator();
      const envelope = ctx.createGain();
      tone.frequency.value = PITCH * ratio * wobble;
      envelope.gain.setValueAtTime(0, strike);
      envelope.gain.linearRampToValueAtTime(level * jingle.level, strike + STRIKE_SECONDS);
      envelope.gain.exponentialRampToValueAtTime(0.0001, strike + ring);
      tone.connect(envelope).connect(out);
      tone.start(strike);
      tone.stop(strike + ring);
    }
  }
  return out;
}
