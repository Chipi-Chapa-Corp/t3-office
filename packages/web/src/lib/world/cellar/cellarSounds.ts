interface Breath {
  readonly seconds: number;
  readonly swell: number;
  readonly from: number;
  readonly to: number;
  readonly sharpness: number;
  readonly level: number;
}

const STEAM: Breath = { seconds: 2.2, swell: 0.05, from: 5200, to: 2600, sharpness: 0.6, level: 0.1 };
const SLOSH: Breath = { seconds: 0.9, swell: 0.4, from: 260, to: 620, sharpness: 1.4, level: 0.16 };

function breathe(ctx: BaseAudioContext, volume: number, { seconds, swell, from, to, sharpness, level }: Breath): AudioNode {
  const air = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * seconds), ctx.sampleRate);
  const samples = air.getChannelData(0);
  for (let i = 0; i < samples.length; i += 1) samples[i] = Math.random() * 2 - 1;
  const [source, band, out] = [ctx.createBufferSource(), ctx.createBiquadFilter(), ctx.createGain()];
  source.buffer = air;
  band.type = "bandpass";
  band.Q.value = sharpness;
  band.frequency.setValueAtTime(from, ctx.currentTime);
  band.frequency.exponentialRampToValueAtTime(to, ctx.currentTime + seconds);
  out.gain.setValueAtTime(0, ctx.currentTime);
  out.gain.linearRampToValueAtTime(volume * level, ctx.currentTime + swell);
  out.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + seconds);
  source.connect(band).connect(out);
  source.start();
  return out;
}

export const hissSteam = (ctx: BaseAudioContext, volume: number): AudioNode => breathe(ctx, volume, STEAM);
export const sloshWater = (ctx: BaseAudioContext, volume: number): AudioNode => breathe(ctx, volume, SLOSH);
