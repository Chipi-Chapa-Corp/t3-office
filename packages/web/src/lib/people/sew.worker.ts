import { sewFigure } from "./sew.ts";

onmessage = ({ data: lookCode }: MessageEvent<string>) => {
  const figure = sewFigure(lookCode);
  postMessage({ lookCode, figure }, { transfer: Object.values(figure).map(({ buffer }) => buffer as ArrayBuffer) });
};
