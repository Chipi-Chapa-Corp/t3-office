const BLADES = [{ at: 0, pitch: 5200 }, { at: 0.07, pitch: 4300 }, { at: 0.2, pitch: 5600 }, { at: 0.27, pitch: 4500 }] as const;
const SECONDS = 0.045;
const PEAK = 0.05;

export function snipHair(ctx: BaseAudioContext, volume: number): AudioNode {
  const out = ctx.createGain();
  out.gain.value = volume * PEAK;
  for (const { at, pitch } of BLADES) {
    const start = ctx.currentTime + at;
    const [blade, envelope] = [ctx.createOscillator(), ctx.createGain()];
    blade.type = "sawtooth";
    blade.frequency.setValueAtTime(pitch * 0.6, start);
    blade.frequency.exponentialRampToValueAtTime(pitch, start + SECONDS);
    envelope.gain.setValueAtTime(1, start);
    envelope.gain.exponentialRampToValueAtTime(0.001, start + SECONDS);
    blade.connect(envelope).connect(out);
    blade.start(start);
    blade.stop(start + SECONDS);
  }
  return out;
}
