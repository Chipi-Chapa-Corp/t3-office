import type { Ring } from "../../venue.ts";

export const robinSings: Ring = (ctx, volume) => {
  const out = ctx.createGain();
  out.gain.value = volume * 0.16;
  [[0, 3900, 4700], [0.16, 5200, 4300], [0.3, 4600, 5600], [0.52, 6100, 4900], [0.62, 4900, 6000], [0.78, 5400, 3900]].forEach(([after, from, to]) => {
    const voice = ctx.createOscillator();
    const envelope = ctx.createGain();
    const at = ctx.currentTime + after!;
    voice.frequency.setValueAtTime(from!, at);
    voice.frequency.exponentialRampToValueAtTime(to!, at + 0.1);
    envelope.gain.setValueAtTime(0, ctx.currentTime);
    envelope.gain.setValueAtTime(0, at);
    envelope.gain.linearRampToValueAtTime(1, at + 0.02);
    envelope.gain.linearRampToValueAtTime(0, at + 0.12);
    voice.connect(envelope).connect(out);
    voice.start(at);
    voice.stop(at + 0.13);
  });
  return out;
};
