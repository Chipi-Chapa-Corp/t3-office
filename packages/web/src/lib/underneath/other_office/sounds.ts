import type { Ring } from "../../venues/venue.ts";

function fade(ctx: BaseAudioContext, loudness: number, seconds: number, rise = 0.003): GainNode {
  const envelope = ctx.createGain();
  envelope.gain.setValueAtTime(0, ctx.currentTime);
  envelope.gain.linearRampToValueAtTime(loudness, ctx.currentTime + rise);
  envelope.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + rise + seconds);
  return envelope;
}

type Tone = readonly [hz: number, loudness: number, seconds: number, to?: number];

export const strike = (tones: readonly Tone[], type: OscillatorType = "sine"): Ring => (ctx, volume) => {
  const out = ctx.createGain();
  out.gain.value = volume;
  for (const [hz, loudness, seconds, to = hz] of tones) {
    const tone = ctx.createOscillator();
    tone.type = type;
    tone.frequency.setValueAtTime(hz, ctx.currentTime);
    tone.frequency.exponentialRampToValueAtTime(to, ctx.currentTime + seconds);
    tone.connect(fade(ctx, loudness, seconds)).connect(out);
    tone.start();
    tone.stop(ctx.currentTime + seconds + 0.05);
  }
  return out;
};

const hertz = (midi: number) => 440 * 2 ** ((midi - 69) / 12);

export const chime = (midi: number, isEcho: boolean): Ring => {
  const hz = hertz(midi + (isEcho ? 0 : 12));
  return strike([[hz, 0.16, isEcho ? 2.6 : 1.6], [hz * 2.76, 0.05, 0.5], [hz * 5.4, 0.02, 0.18]]);
};
export const GATE_LIFTS = strike([[74, 0.3, 0.9, 118], [311, 0.05, 0.6, 402], [97, 0.2, 0.7, 131]], "triangle");
export const GATE_FALLS = strike([[63, 0.5, 0.4, 44], [212, 0.16, 0.3], [523, 0.08, 0.5], [1187, 0.04, 0.35]], "triangle");
export const FLAP_TURNS = strike([[1400, 0.09, 0.03], [620, 0.12, 0.05]], "square");
export const POURS = strike([[420, 0.05, 1.4, 980], [610, 0.03, 1.3, 1300]]);
export const CRANK_CLICKS = strike([[930, 0.05, 0.03], [240, 0.09, 0.05]], "square");
export const STEP_OVERHEAD = strike([[58, 0.16, 0.16, 41]]);
export const PLANK_FALLS = strike([[84, 0.6, 0.3, 52], [310, 0.2, 0.12], [170, 0.3, 0.2]], "triangle");
export const LIFT_BELL = strike([[1174.7, 0.12, 1.8], [2349, 0.04, 0.9], [3240, 0.02, 0.4]]);
