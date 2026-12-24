const LOUDEST = 0.05;

export function bubble(ctx: BaseAudioContext, volume: number): AudioNode {
  const [tone, envelope] = [ctx.createOscillator(), ctx.createGain()];
  const [now, pitch, seconds] = [ctx.currentTime, 170 + Math.random() * 260, 0.05 + Math.random() * 0.07];
  tone.frequency.setValueAtTime(pitch, now);
  tone.frequency.exponentialRampToValueAtTime(pitch * 2.1, now + seconds);
  envelope.gain.setValueAtTime(0, now);
  envelope.gain.linearRampToValueAtTime(volume * LOUDEST, now + 0.008);
  envelope.gain.exponentialRampToValueAtTime(0.0001, now + seconds);
  tone.connect(envelope);
  tone.start(now);
  tone.stop(now + seconds);
  return envelope;
}

interface Gust {
  readonly seconds: number;
  readonly pitch: readonly [from: number, to: number];
  readonly narrow: number;
  readonly loud: number;
  readonly rise: number;
  shape(second: number): number;
}

function gust(ctx: BaseAudioContext, volume: number, { seconds, pitch, narrow, loud, rise, shape }: Gust): AudioNode {
  const breath = ctx.createBuffer(1, Math.ceil(seconds * ctx.sampleRate), ctx.sampleRate);
  const samples = breath.getChannelData(0);
  for (let i = 0; i < samples.length; i += 1) samples[i] = (Math.random() * 2 - 1) * shape(i / ctx.sampleRate);
  const [source, throat, envelope] = [ctx.createBufferSource(), ctx.createBiquadFilter(), ctx.createGain()];
  source.buffer = breath;
  throat.type = "bandpass";
  throat.Q.value = narrow;
  throat.frequency.setValueAtTime(pitch[0], ctx.currentTime);
  throat.frequency.exponentialRampToValueAtTime(pitch[1], ctx.currentTime + seconds);
  envelope.gain.setValueAtTime(0, ctx.currentTime);
  envelope.gain.linearRampToValueAtTime(volume * loud, ctx.currentTime + rise);
  envelope.gain.linearRampToValueAtTime(0, ctx.currentTime + seconds);
  source.connect(throat).connect(envelope);
  source.start();
  return envelope;
}

export const slurp = (ctx: BaseAudioContext, volume: number): AudioNode =>
  gust(ctx, volume, { seconds: 0.5 + Math.random() * 0.12, pitch: [700, 2900], narrow: 3.2, loud: 0.3, rise: 0.05, shape: (second) => 0.55 + 0.45 * Math.sin(second * 190) });
export const swish = (ctx: BaseAudioContext, volume: number): AudioNode => gust(ctx, volume, { seconds: 0.42, pitch: [420, 1500], narrow: 1.6, loud: 0.22, rise: 0.16, shape: () => 1 });
export const slap = (ctx: BaseAudioContext, volume: number): AudioNode => gust(ctx, volume, { seconds: 0.13, pitch: [900, 240], narrow: 0.9, loud: 0.7, rise: 0.004, shape: () => 1 });
export const scrape = (ctx: BaseAudioContext, volume: number): AudioNode => gust(ctx, volume, { seconds: 0.36, pitch: [1900, 2600], narrow: 2.4, loud: 0.16, rise: 0.03, shape: (second) => 0.6 + 0.4 * Math.sin(second * 420) });
export const crunch = (ctx: BaseAudioContext, volume: number): AudioNode => gust(ctx, volume, { seconds: 0.3, pitch: [2400, 1500], narrow: 1.1, loud: 0.45, rise: 0.005, shape: () => (Math.random() < 0.03 ? 6 : 0.12) });

export const pluck = (hertz: number, isLow: boolean) =>
  function pluck(ctx: BaseAudioContext, volume: number): AudioNode {
    const [seconds, envelope] = [isLow ? 3.2 : 1.6, ctx.createGain()];
    for (const [partial, share] of [[1, 1], [2.01, 0.32], [3.98, 0.1]] as const) {
      const [tone, body] = [ctx.createOscillator(), ctx.createGain()];
      tone.type = "triangle";
      tone.frequency.value = hertz * partial;
      body.gain.setValueAtTime(share, ctx.currentTime);
      body.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + seconds / partial);
      tone.connect(body).connect(envelope);
      tone.start();
      tone.stop(ctx.currentTime + seconds);
    }
    envelope.gain.value = volume * (isLow ? 0.16 : 0.12);
    return envelope;
  };
