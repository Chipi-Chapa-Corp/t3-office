import type { VinylTrackId } from "@t3-office/protocol";
import type { Signal } from "./dsp.ts";

export function pressRecord(trackId: VinylTrackId): Promise<readonly Signal[] | null> {
  return new Promise((resolve) => {
    const worker = new Worker(new URL("./record.worker.ts", import.meta.url), { type: "module" });
    const finish = (channels: readonly Signal[] | null) => {
      worker.terminate();
      resolve(channels);
    };
    worker.onmessage = ({ data }: MessageEvent<readonly Signal[]>) => finish(data);
    worker.onerror = () => finish(null);
    worker.postMessage(trackId);
  });
}
