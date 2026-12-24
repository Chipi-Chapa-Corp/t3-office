import type { Ring } from "../../venue.ts";
import { TAKES } from "./size.ts";

function slide(from: number, to: number): Ring {
  return (ctx, volume) => {
    const [voice, wobble, depth, out] = [ctx.createOscillator(), ctx.createOscillator(), ctx.createGain(), ctx.createGain()];
    const [start, end] = [ctx.currentTime, ctx.currentTime + TAKES];
    voice.type = "triangle";
    voice.frequency.setValueAtTime(from, start);
    voice.frequency.exponentialRampToValueAtTime(to, end);
    wobble.frequency.value = 6.5;
    depth.gain.value = 9;
    out.gain.setValueAtTime(0, start);
    out.gain.linearRampToValueAtTime(volume * 0.16, start + 0.12);
    out.gain.setValueAtTime(volume * 0.16, end - 0.4);
    out.gain.linearRampToValueAtTime(0, end);
    wobble.connect(depth).connect(voice.frequency);
    voice.connect(out);
    for (const each of [voice, wobble]) {
      each.start(start);
      each.stop(end);
    }
    return out;
  };
}

export const shrinking = slide(330, 1180);
export const growing = slide(920, 210);
