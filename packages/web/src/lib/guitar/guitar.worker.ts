import { renderPhrase } from "./phrase.ts";
import { VOICES, type VoiceName } from "./voices.ts";

export interface PhraseOrder {
  readonly voice: VoiceName;
  readonly chord: number;
}

self.onmessage = ({ data: { voice, chord } }: MessageEvent<PhraseOrder>) => {
  const signal = renderPhrase(VOICES[voice], chord);
  self.postMessage(signal, { transfer: [signal.buffer] });
};
