import type { Ring } from "../../venue.ts";

export const splash: Ring = (ctx, volume) => {
  const seconds = 0.7;
  const buffer = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * seconds), ctx.sampleRate);
  const data = buffer.getChannelData(0);
  let seed = 991;
  for (let i = 0; i < data.length; i += 1) {
    seed = (seed * 48271) % 2147483647;
    const share = i / data.length;
    data[i] = ((seed / 2147483647) * 2 - 1) * Math.min(1, share * 40) * (1 - share) ** 3;
  }
  const drops = ctx.createBufferSource();
  const water = ctx.createBiquadFilter();
  const out = ctx.createGain();
  water.type = "bandpass";
  water.Q.value = 1.4;
  water.frequency.setValueAtTime(700, ctx.currentTime);
  water.frequency.exponentialRampToValueAtTime(1900, ctx.currentTime + seconds);
  out.gain.value = volume * 0.6;
  drops.buffer = buffer;
  drops.connect(water).connect(out);
  drops.start();
  return out;
};
