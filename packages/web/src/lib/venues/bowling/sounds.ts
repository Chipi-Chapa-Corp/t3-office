import type { Knock } from "@t3-office/protocol/bowling";

type Ring = (ctx: BaseAudioContext, volume: number) => AudioNode;

const MAPLE = [[1180, 0.5, 0.055], [1960, 0.34, 0.035], [3240, 0.2, 0.02], [640, 0.3, 0.07]] as const;
const LANDS = [[92, 0.9, 0.16], [168, 0.4, 0.09], [410, 0.16, 0.04]] as const;
const CUSHION = [[64, 0.8, 0.2], [118, 0.3, 0.12]] as const;
const FANFARE = [[523.25, 0], [659.25, 0.09], [783.99, 0.18], [1046.5, 0.27], [1318.5, 0.36]] as const;
const noises = new WeakMap<BaseAudioContext, AudioBuffer>();

function noiseIn(ctx: BaseAudioContext): AudioBuffer {
  const known = noises.get(ctx);
  if (known) return known;
  const buffer = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  let seed = 7919;
  for (let i = 0; i < data.length; i += 1) {
    seed = (seed * 48271) % 2147483647;
    data[i] = (seed / 2147483647) * 2 - 1;
  }
  noises.set(ctx, buffer);
  return buffer;
}

function fade(ctx: BaseAudioContext, loudness: number, seconds: number, after = 0): GainNode {
  const envelope = ctx.createGain();
  const from = ctx.currentTime + after;
  envelope.gain.setValueAtTime(0, from);
  envelope.gain.linearRampToValueAtTime(loudness, from + 0.0015);
  envelope.gain.exponentialRampToValueAtTime(0.0001, from + 0.0015 + seconds);
  return envelope;
}

function strike(modes: readonly (readonly [number, number, number])[], pitch: number, click: number): Ring {
  return (ctx, volume) => {
    const out = ctx.createGain();
    out.gain.value = volume;
    for (const [frequency, loudness, seconds] of modes) {
      const tone = ctx.createOscillator();
      tone.frequency.value = frequency * pitch;
      tone.connect(fade(ctx, loudness, seconds)).connect(out);
      tone.start();
      tone.stop(ctx.currentTime + seconds + 0.02);
    }
    if (click > 0) {
      const burst = ctx.createBufferSource();
      const filter = ctx.createBiquadFilter();
      filter.type = "bandpass";
      filter.frequency.value = 2600 * pitch;
      filter.Q.value = 0.7;
      burst.buffer = noiseIn(ctx);
      burst.connect(filter).connect(fade(ctx, click, 0.02)).connect(out);
      burst.start(0, (frequencyOf(modes) * pitch) % 0.9, 0.05);
    }
    return out;
  };
}

function frequencyOf(modes: readonly (readonly [number, number, number])[]): number {
  return modes[0]![0] / 977;
}

export function soundOf({ kind, speed, step }: Knock): { readonly ring: Ring; readonly loudness: number } {
  const pitch = 0.9 + ((step * 48271) % 211) / 1000;
  const loudness = Math.min(1, speed / 6);
  if (kind === "land") return { ring: strike(LANDS, pitch, 0.1), loudness };
  if (kind === "gutter" || kind === "wall") return { ring: strike(LANDS, pitch * 1.4, 0.2), loudness };
  if (kind === "pit") return { ring: strike(CUSHION, pitch, 0), loudness: loudness * 0.8 };
  return { ring: strike(MAPLE, kind === "pin" ? pitch * 0.86 : pitch, 0.6), loudness: loudness ** 0.7 };
}

export function rumble(seconds: number, speed: number): Ring {
  return (ctx, volume) => {
    const [source, low, body, out] = [ctx.createBufferSource(), ctx.createBiquadFilter(), ctx.createBiquadFilter(), ctx.createGain()];
    source.buffer = noiseIn(ctx);
    source.loop = true;
    source.playbackRate.value = 0.5;
    low.type = "lowpass";
    low.frequency.value = 130 + speed * 22;
    body.type = "peaking";
    body.frequency.value = 86 + speed * 5;
    body.gain.value = 9;
    out.gain.setValueAtTime(0, ctx.currentTime);
    out.gain.linearRampToValueAtTime(volume, ctx.currentTime + 0.05);
    out.gain.setValueAtTime(volume, ctx.currentTime + seconds);
    out.gain.linearRampToValueAtTime(0, ctx.currentTime + seconds + 0.12);
    source.connect(low).connect(body).connect(out);
    source.start();
    source.stop(ctx.currentTime + seconds + 0.15);
    return out;
  };
}

export const fanfare: Ring = (ctx, volume) => {
  const out = ctx.createGain();
  out.gain.value = volume;
  for (const [frequency, after] of FANFARE) {
    const tone = ctx.createOscillator();
    tone.type = "triangle";
    tone.frequency.value = frequency;
    tone.connect(fade(ctx, 0.3, 0.55, after)).connect(out);
    tone.start(ctx.currentTime + after);
    tone.stop(ctx.currentTime + after + 0.6);
  }
  return out;
};
