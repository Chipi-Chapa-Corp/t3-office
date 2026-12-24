import type { VinylTrackId } from "@t3-office/protocol";
import { type Signal, SAMPLE_RATE } from "./dsp.ts";

export function pressRecord(trackId: VinylTrackId): Promise<AudioBuffer | null> {
  return new Promise((resolve) => {
    const worker = new Worker(new URL("./record.worker.ts", import.meta.url), { type: "module" });
    const finish = (record: AudioBuffer | null) => {
      worker.terminate();
      resolve(record);
    };
    worker.onmessage = ({ data: [left, right] }: MessageEvent<readonly [Signal, Signal]>) => {
      const record = new AudioBuffer({ length: left.length, numberOfChannels: 2, sampleRate: SAMPLE_RATE });
      record.copyToChannel(left, 0);
      record.copyToChannel(right, 1);
      finish(record);
    };
    worker.onerror = () => finish(null);
    worker.postMessage(trackId);
  });
}
