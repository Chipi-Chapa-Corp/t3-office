import type { Ring } from "../../venue.ts";

export const blowOut: Ring = (ctx, volume) => {
  const seconds = 2.4;
  const buffer = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * seconds), ctx.sampleRate);
  const data = buffer.getChannelData(0);
  let seed = 4241;
  for (let i = 0; i < data.length; i += 1) {
    seed = (seed * 48271) % 2147483647;
    const share = i / data.length;
    data[i] = ((seed / 2147483647) * 2 - 1) * Math.min(1, share * 14) * (1 - share) ** 2.4;
  }
  const breath = ctx.createBufferSource();
  const throat = ctx.createBiquadFilter();
  const out = ctx.createGain();
  throat.type = "bandpass";
  throat.Q.value = 0.8;
  throat.frequency.setValueAtTime(900, ctx.currentTime);
  throat.frequency.exponentialRampToValueAtTime(260, ctx.currentTime + seconds);
  out.gain.value = volume * 0.9;
  breath.buffer = buffer;
  breath.connect(throat).connect(out);
  breath.start();
  return out;
};
