import type { VinylTrackId } from "@t3-office/protocol";
import { SCORES } from "./music.ts";
import { renderRecord } from "./record.ts";
import { readScore } from "./score.ts";

self.onmessage = ({ data }: MessageEvent<VinylTrackId>) => {
  const channels = renderRecord(readScore(SCORES[data]));
  self.postMessage(channels, { transfer: channels.map(({ buffer }) => buffer) });
};
