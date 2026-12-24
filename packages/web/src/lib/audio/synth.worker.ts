import { renderAmbience, renderRoomEcho } from "./ambience.ts";
import type { Signal } from "./dsp.ts";
import { renderTrack } from "./music.ts";
import { SOUND_NAMES, renderSound } from "./sounds.ts";
import type { SynthOrder, SynthResult } from "./synth.ts";

function deliver(result: SynthResult, signals: readonly Signal[]): void {
  self.postMessage(result, { transfer: signals.map((signal) => signal.buffer) });
}

self.onmessage = ({ data: order }: MessageEvent<SynthOrder>) => {
  if (order.kind === "sounds") {
    const echo = renderRoomEcho();
    deliver({ kind: "echo", channels: echo }, echo);
    for (const name of SOUND_NAMES) {
      const takes = renderSound(name);
      deliver({ kind: "sound", name, takes }, takes);
    }
    return;
  }
  if (order.kind === "ambience") {
    const channels = renderAmbience(order.name);
    deliver({ ...order, channels }, channels);
    return;
  }
  const channels = renderTrack(order.name);
  deliver({ ...order, channels }, channels);
};
