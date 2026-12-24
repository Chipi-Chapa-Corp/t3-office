import type { Look } from "@t3-office/protocol";
import { sewFigure } from "./sew.ts";

self.onmessage = ({ data: { order, look, hasHat, isShoeless, isOnDuty } }: MessageEvent<{ readonly order: string; readonly look: Look; readonly hasHat: boolean; readonly isShoeless: boolean; readonly isOnDuty: boolean }>) => {
  const figure = sewFigure(look, hasHat, isShoeless, isOnDuty);
  postMessage({ order, figure }, { transfer: Object.values(figure).map(({ buffer }) => buffer) });
};
