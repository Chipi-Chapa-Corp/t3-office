const NOISE_SECONDS = 0.6;
const IRON = [[310, 0.5, 0.5], [790, 0.3, 0.32], [1630, 0.14, 0.16]] as const;
const SWISH = { pitch: 820, sharpness: 0.8, loudness: 0.16, rises: 0.16, lasts: 0.55 } as const;
const CRACKLE = { pitch: 2600, sharpness: 1.6, loudness: 0.5, rises: 0.002, lasts: 0.045 } as const;

function brush(ctx: BaseAudioContext, volume: number, { pitch, sharpness, loudness, rises, lasts }: Readonly<Record<keyof typeof SWISH, number>>): AudioNode {
  const buffer = ctx.createBuffer(1, NOISE_SECONDS * ctx.sampleRate, ctx.sampleRate);
  const samples = buffer.getChannelData(0);
  for (let i = 0; i < samples.length; i += 1) samples[i] = Math.random() * 2 - 1;
  const [noise, band, envelope] = [ctx.createBufferSource(), ctx.createBiquadFilter(), ctx.createGain()];
  noise.buffer = buffer;
  band.type = "bandpass";
  band.frequency.value = pitch;
  band.Q.value = sharpness;
  envelope.gain.setValueAtTime(0, ctx.currentTime);
  envelope.gain.linearRampToValueAtTime(loudness * volume, ctx.currentTime + rises);
  envelope.gain.linearRampToValueAtTime(0, ctx.currentTime + lasts);
  noise.connect(band).connect(envelope);
  noise.start();
  noise.stop(ctx.currentTime + lasts);
  return envelope;
}

export const swishClay = (ctx: BaseAudioContext, volume: number): AudioNode => brush(ctx, volume, SWISH);
export const crackle = (ctx: BaseAudioContext, volume: number): AudioNode => brush(ctx, volume, CRACKLE);

export function clankIron(ctx: BaseAudioContext, volume: number): AudioNode {
  const out = ctx.createGain();
  out.gain.value = volume;
  for (const [pitch, loudness, rings] of IRON) {
    const [tone, envelope] = [ctx.createOscillator(), ctx.createGain()];
    tone.frequency.value = pitch;
    envelope.gain.setValueAtTime(loudness, ctx.currentTime);
    envelope.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + rings);
    tone.connect(envelope).connect(out);
    tone.start();
    tone.stop(ctx.currentTime + rings);
  }
  return out;
}
