import { renderRecord } from "../audio/record.ts";
import type { Score } from "../audio/score.ts";

self.onmessage = ({ data: scores }: MessageEvent<Readonly<Record<string, Score>>>) => {
  for (const [name, score] of Object.entries(scores)) {
    const channels = renderRecord(score);
    self.postMessage([name, ...channels], { transfer: channels.map(({ buffer }) => buffer) });
  }
  self.close();
};
