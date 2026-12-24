import { hiss, type Ring, ringOf, tone } from "../../audio/rings.ts";

export const swishClay = ringOf([], [hiss(820, 0.16, 0.55, { width: 0.8, attack: 0.16 })]);
export const crackle = ringOf([], [hiss(2600, 0.5, 0.045, { width: 1.6 })]);
export const clankIron = ringOf([tone(310, 0.5, 0.5), tone(790, 0.3, 0.32), tone(1630, 0.14, 0.16)]);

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

const sing = ({ wave, octave, loudness, breath, rises, trembles }: Voice) => (hertz: number, seconds: number): Ring => (ctx, volume) => {
  const [out, voice, envelope, tremble, depth] = [ctx.createGain(), ctx.createOscillator(), ctx.createGain(), ctx.createOscillator(), ctx.createGain()];
  const [pitch, ends] = [hertz * octave, ctx.currentTime + seconds + FADES];
  out.gain.value = volume;
  voice.type = wave;
  voice.frequency.value = pitch;
  tremble.frequency.value = TREMBLES_HZ;
  depth.gain.value = pitch * trembles;
  tremble.connect(depth).connect(voice.frequency);
  envelope.gain.setValueAtTime(0, ctx.currentTime);
  envelope.gain.linearRampToValueAtTime(loudness, ctx.currentTime + rises);
  envelope.gain.setValueAtTime(loudness, ctx.currentTime + Math.max(rises, seconds));
  envelope.gain.linearRampToValueAtTime(0, ends);
  voice.connect(envelope).connect(out);
  ringOf([], [hiss(pitch, breath, 0.3, { width: 9, attack: 0.03 })])(ctx, 1).connect(out);
  for (const source of [voice, tremble]) {
    source.start();
    source.stop(ends);
  }
  return out;
};

export const singPot = sing(POT);
export const hum = sing(HUM);
