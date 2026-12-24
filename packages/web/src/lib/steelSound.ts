const PARTIALS = [
  { hertz: 148, level: 1, ring: 0.16 },
  { hertz: 412, level: 0.5, ring: 0.11 },
  { hertz: 967, level: 0.34, ring: 0.19 },
  { hertz: 1583, level: 0.16, ring: 0.13 },
] as const;
const KNOCKS = [
  { at: 0, level: 0.35 },
  { at: 0.15, level: 1 },
] as const;
const THUMP = { from: 118, to: 46, seconds: 0.13, level: 1.6 } as const;
const PEAK = 0.085;
const STRIKE_SECONDS = 0.0015;

export const strikeSteel = (pitch: number) => (ctx: BaseAudioContext, volume: number): AudioNode => {
  const out = ctx.createGain();
  out.gain.value = volume * PEAK;
  const ring = (at: number, level: number, seconds: number, hertz: number, falls: number) => {
    const [tone, envelope] = [ctx.createOscillator(), ctx.createGain()];
    tone.frequency.setValueAtTime(hertz, at);
    tone.frequency.exponentialRampToValueAtTime(falls, at + seconds);
    envelope.gain.setValueAtTime(0, at);
    envelope.gain.linearRampToValueAtTime(level, at + STRIKE_SECONDS);
    envelope.gain.exponentialRampToValueAtTime(0.0001, at + seconds);
    tone.connect(envelope).connect(out);
    tone.start(at);
    tone.stop(at + seconds);
  };
  for (const knock of KNOCKS) {
    const at = ctx.currentTime + knock.at;
    ring(at, THUMP.level * knock.level, THUMP.seconds, THUMP.from * pitch, THUMP.to * pitch);
    for (const { hertz, level, ring: seconds } of PARTIALS) ring(at, level * knock.level, seconds, hertz * pitch, hertz * pitch * 0.985);
  }
  return out;
};
