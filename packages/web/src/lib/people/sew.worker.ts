import type { Look } from "@t3-office/protocol";
import { sewFigure } from "./sew.ts";

self.onmessage = ({ data: { lookCode, look } }: MessageEvent<{ readonly lookCode: string; readonly look: Look }>) => {
  const figure = sewFigure(look);
  postMessage({ lookCode, figure }, { transfer: Object.values(figure).map(({ buffer }) => buffer) });
};
