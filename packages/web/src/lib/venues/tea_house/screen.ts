import { OPENS_FOR } from "../openness.ts";

const RUMBLE = { pitch: 95, wobble: 23, level: 0.05 } as const;
const STOP = { pitch: 210, level: 0.07, ring: 0.09 } as const;

export function slideOnWood(ctx: BaseAudioContext, volume: number): AudioNode {
  const out = ctx.createGain();
  out.gain.value = volume;
  const [start, end] = [ctx.currentTime, ctx.currentTime + OPENS_FOR];
  const [rumble, wobble, depth, envelope] = [ctx.createOscillator(), ctx.createOscillator(), ctx.createGain(), ctx.createGain()];
  rumble.type = "triangle";
  rumble.frequency.value = RUMBLE.pitch;
  wobble.frequency.value = RUMBLE.wobble;
  depth.gain.value = RUMBLE.pitch / 3;
  envelope.gain.setValueAtTime(0, start);
  envelope.gain.linearRampToValueAtTime(RUMBLE.level, start + OPENS_FOR / 2);
  envelope.gain.linearRampToValueAtTime(0, end);
  wobble.connect(depth).connect(rumble.frequency);
  rumble.connect(envelope).connect(out);
  const [knock, fall] = [ctx.createOscillator(), ctx.createGain()];
  knock.frequency.value = STOP.pitch;
  fall.gain.setValueAtTime(0, end - 0.01);
  fall.gain.linearRampToValueAtTime(STOP.level, end);
  fall.gain.exponentialRampToValueAtTime(0.0001, end + STOP.ring);
  knock.connect(fall).connect(out);
  for (const tone of [rumble, wobble, knock]) {
    tone.start(start);
    tone.stop(end + STOP.ring);
  }
  return out;
}
