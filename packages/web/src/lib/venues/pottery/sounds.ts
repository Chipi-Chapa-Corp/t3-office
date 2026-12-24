import type { Ring } from "../venue.ts";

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

interface Voice {
  readonly wave: OscillatorType;
  readonly octave: number;
  readonly loudness: number;
  readonly breath: number;
  readonly rises: number;
  readonly trembles: number;
}

const POT: Voice = { wave: "sine", octave: 1, loudness: 0.34, breath: 0.12, rises: 0.05, trembles: 0.004 };
const HUM: Voice = { wave: "triangle", octave: 0.5, loudness: 0.12, breath: 0.01, rises: 0.09, trembles: 0.012 };
const FADES = 0.22;
const TREMBLES_HZ = 5.2;
const BREATH = { sharpness: 9, rises: 0.03, lasts: 0.3 } as const;

const sing = ({ wave, octave, loudness, breath, rises, trembles }: Voice) => (hertz: number, seconds: number): Ring => (ctx, volume) => {
  const [out, tone, envelope, tremble, depth] = [ctx.createGain(), ctx.createOscillator(), ctx.createGain(), ctx.createOscillator(), ctx.createGain()];
  const [pitch, ends] = [hertz * octave, ctx.currentTime + seconds + FADES];
  out.gain.value = volume;
  tone.type = wave;
  tone.frequency.value = pitch;
  tremble.frequency.value = TREMBLES_HZ;
  depth.gain.value = pitch * trembles;
  tremble.connect(depth).connect(tone.frequency);
  envelope.gain.setValueAtTime(0, ctx.currentTime);
  envelope.gain.linearRampToValueAtTime(loudness, ctx.currentTime + rises);
  envelope.gain.setValueAtTime(loudness, ctx.currentTime + Math.max(rises, seconds));
  envelope.gain.linearRampToValueAtTime(0, ends);
  tone.connect(envelope).connect(out);
  brush(ctx, breath, { ...BREATH, pitch, loudness: 1 }).connect(out);
  for (const source of [tone, tremble]) {
    source.start();
    source.stop(ends);
  }
  return out;
};

export const singPot = sing(POT);
export const hum = sing(HUM);
