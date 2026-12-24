export type Ring = (ctx: BaseAudioContext, volume: number) => AudioNode;

interface Bend {
  readonly to: number;
  readonly after: number;
}

interface Stroke {
  readonly pitch: number;
  readonly to: number;
  readonly bend: Bend | null;
  readonly level: number;
  readonly attack: number;
  readonly after: number;
  readonly lasts: number;
}

interface Tone extends Stroke {
  readonly shape: OscillatorType;
}

interface Hiss extends Stroke {
  readonly width: number;
  readonly band: "bandpass" | "lowpass" | "highpass";
  readonly grain: "white" | "brown";
}

const ATTACK = 0.005;
const LONGEST_ATTACK = 0.45;
const SILENCE = 0.0001;
const NOISE_SECONDS = 2;
const BROWN = { drag: 1.04, push: 0.04, level: 2.4 } as const;

const white = (): number => Math.random() * 2 - 1;

function createBrown(): () => number {
  let last = 0;
  return () => {
    last = (last + BROWN.push * white()) / BROWN.drag;
    return last * BROWN.level;
  };
}

const noises = { white: new WeakMap<BaseAudioContext, AudioBuffer>(), brown: new WeakMap<BaseAudioContext, AudioBuffer>() };

function noiseIn(ctx: BaseAudioContext, grain: Hiss["grain"]): AudioBuffer {
  const known = noises[grain].get(ctx);
  if (known) return known;
  const buffer = ctx.createBuffer(1, ctx.sampleRate * NOISE_SECONDS, ctx.sampleRate);
  const samples = buffer.getChannelData(0);
  const next = grain === "white" ? white : createBrown();
  for (let i = 0; i < samples.length; i += 1) samples[i] = next();
  noises[grain].set(ctx, buffer);
  return buffer;
}

function swell(ctx: BaseAudioContext, { level, attack, after, lasts }: Stroke): GainNode {
  const envelope = ctx.createGain();
  const start = ctx.currentTime + after;
  envelope.gain.setValueAtTime(0, start);
  envelope.gain.linearRampToValueAtTime(level, start + Math.min(attack, lasts * LONGEST_ATTACK));
  envelope.gain.exponentialRampToValueAtTime(SILENCE, start + lasts);
  return envelope;
}

function glide(frequency: AudioParam, start: number, { pitch, to, bend, lasts }: Stroke): void {
  frequency.setValueAtTime(pitch, start);
  if (bend) frequency.exponentialRampToValueAtTime(bend.to, start + bend.after);
  frequency.exponentialRampToValueAtTime(to, start + lasts);
}

const stroke = (pitch: number, level: number, lasts: number): Stroke => ({ pitch, to: pitch, bend: null, level, lasts, after: 0, attack: ATTACK });

export const tone = (pitch: number, level: number, lasts: number, rest: Partial<Tone> = {}): Tone => ({ ...stroke(pitch, level, lasts), shape: "sine", ...rest });
export const hiss = (pitch: number, level: number, lasts: number, rest: Partial<Hiss> = {}): Hiss => ({ ...stroke(pitch, level, lasts), width: 1, band: "bandpass", grain: "white", ...rest });

export function ringOf(tones: readonly Tone[], hisses: readonly Hiss[] = []): Ring {
  return (ctx, volume) => {
    const out = ctx.createGain();
    out.gain.value = volume;
    for (const part of tones) {
      const [voice, start] = [ctx.createOscillator(), ctx.currentTime + part.after];
      voice.type = part.shape;
      glide(voice.frequency, start, part);
      voice.connect(swell(ctx, part)).connect(out);
      voice.start(start);
      voice.stop(start + part.lasts);
    }
    for (const part of hisses) {
      const [source, band, start] = [ctx.createBufferSource(), ctx.createBiquadFilter(), ctx.currentTime + part.after];
      source.buffer = noiseIn(ctx, part.grain);
      source.loop = true;
      band.type = part.band;
      glide(band.frequency, start, part);
      band.Q.value = part.width;
      source.connect(band).connect(swell(ctx, part)).connect(out);
      source.start(start, Math.random() * NOISE_SECONDS);
      source.stop(start + part.lasts);
    }
    return out;
  };
}

export const varied = (make: () => Ring): Ring => (ctx, volume) => make()(ctx, volume);
