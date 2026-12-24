import type { Look } from "@t3-office/protocol";
import { sewFigure } from "./sew.ts";

self.onmessage = ({ data: { order, look, hasHat } }: MessageEvent<{ readonly order: string; readonly look: Look; readonly hasHat: boolean }>) => {
  const figure = sewFigure(look, hasHat);
  postMessage({ order, figure }, { transfer: Object.values(figure).map(({ buffer }) => buffer) });
};
