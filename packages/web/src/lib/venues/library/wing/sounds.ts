import type { Ring } from "../../venue.ts";

export type Mode = readonly [hertz: number, loudness: number, seconds: number];

const BELL: readonly Mode[] = [[1318.5, 0.5, 1.9], [2637, 0.24, 1.2], [3952, 0.12, 0.7], [5270, 0.05, 0.4]];
const LINKS: readonly Mode[] = [[2950, 0.16, 0.05], [4120, 0.1, 0.04], [1760, 0.12, 0.07]];

export function toll(modes: readonly Mode[], strikes: readonly number[]): Ring {
  return (ctx, volume) => {
    const out = ctx.createGain();
    out.gain.value = volume;
    for (const after of strikes) {
      for (const [hertz, loudness, seconds] of modes) {
        const tone = ctx.createOscillator();
        const envelope = ctx.createGain();
        const from = ctx.currentTime + after;
        tone.frequency.value = hertz;
        envelope.gain.setValueAtTime(0, ctx.currentTime);
        envelope.gain.setValueAtTime(loudness, from);
        envelope.gain.exponentialRampToValueAtTime(0.0001, from + seconds);
        tone.connect(envelope).connect(out);
        tone.start(from);
        tone.stop(from + seconds);
      }
    }
    return out;
  };
}

export const bellRing = toll(BELL, [0]);
export const bookOpens = toll([[587.3, 0.3, 2.4], [1174.7, 0.14, 1.6], [1762, 0.05, 1]], [0, 0.16, 0.32, 0.64]);
export const chainPull = toll(LINKS, [0, 0.05, 0.11]);

export const pageTurn: Ring = (ctx, volume) => {
  const seconds = 0.32;
  const buffer = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * seconds), ctx.sampleRate);
  const data = buffer.getChannelData(0);
  let seed = 7919;
  for (let i = 0; i < data.length; i += 1) {
    seed = (seed * 48271) % 2147483647;
    const share = i / data.length;
    data[i] = ((seed / 2147483647) * 2 - 1) * Math.sin(Math.PI * share) ** 2 * (0.6 + 0.4 * Math.sin(share * 70));
  }
  const paper = ctx.createBufferSource();
  const filter = ctx.createBiquadFilter();
  const out = ctx.createGain();
  filter.type = "bandpass";
  filter.frequency.value = 2400;
  filter.Q.value = 0.6;
  out.gain.value = volume * 0.35;
  paper.buffer = buffer;
  paper.connect(filter).connect(out);
  paper.start();
  return out;
};

const VOWELS: Readonly<Record<string, readonly [number, number]>> = { a: [730, 1090], e: [530, 1840], i: [390, 1990], o: [570, 840], u: [440, 1020] };

export function murmur(word: string): Ring {
  const vowel = [...word.toLowerCase()].find((letter) => letter in VOWELS) ?? "e";
  const lift = (word.length % 4) * 6 - (/[.,]$/.test(word) ? 34 : 0);
  return (ctx, volume) => {
    const [from, seconds] = [ctx.currentTime, 0.16 + Math.min(word.length, 9) * 0.022];
    const [voice, envelope] = [ctx.createOscillator(), ctx.createGain()];
    voice.type = "sawtooth";
    voice.frequency.setValueAtTime(206 + lift, from);
    voice.frequency.linearRampToValueAtTime(190 + lift, from + seconds);
    envelope.gain.setValueAtTime(0.0001, from);
    envelope.gain.exponentialRampToValueAtTime(volume * 0.5, from + 0.05);
    envelope.gain.exponentialRampToValueAtTime(0.0001, from + seconds);
    for (const formant of VOWELS[vowel]!) {
      const mouth = ctx.createBiquadFilter();
      mouth.type = "bandpass";
      mouth.frequency.value = formant;
      mouth.Q.value = 7;
      voice.connect(mouth).connect(envelope);
    }
    voice.start(from);
    voice.stop(from + seconds);
    return envelope;
  };
}
