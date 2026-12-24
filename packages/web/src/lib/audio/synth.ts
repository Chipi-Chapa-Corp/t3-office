import type { VinylTrackId } from "@t3-office/protocol";
import type { AmbienceName } from "./ambience.ts";
import type { Signal } from "./dsp.ts";
import type { SoundName } from "./sounds.ts";
import type { TensionLayerName } from "./tension.ts";

export type RecordLayer = "record" | TensionLayerName;

export type SynthOrder =
  | { readonly kind: "sounds" }
  | { readonly kind: "ambience"; readonly name: AmbienceName }
  | { readonly kind: "track"; readonly name: VinylTrackId; readonly layer: RecordLayer };

export type SynthResult =
  | { readonly kind: "echo"; readonly channels: readonly Signal[] }
  | { readonly kind: "sound"; readonly name: SoundName; readonly takes: readonly Signal[] }
  | { readonly kind: "ambience"; readonly name: AmbienceName; readonly channels: readonly Signal[] }
  | {
      readonly kind: "track";
      readonly name: VinylTrackId;
      readonly layer: RecordLayer;
      readonly channels: readonly Signal[];
    };

export interface Synth {
  order(order: SynthOrder): void;
  dispose(): void;
}

export type StartSynth = (deliver: (result: SynthResult) => void) => Synth;

export const startWorkerSynth: StartSynth = (deliver) => {
  const worker = new Worker(new URL("./synth.worker.ts", import.meta.url), { type: "module" });
  worker.onmessage = ({ data }: MessageEvent<SynthResult>) => deliver(data);
  return {
    order: (order) => worker.postMessage(order),
    dispose: () => worker.terminate(),
  };
};
