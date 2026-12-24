import { openSheet, type Sheet, sizeOf } from "./sheet.ts";

function translate({ size, layers, channels }: Sheet, pixels: Uint8ClampedArray, packed: Uint8Array, isOpening: boolean): void {
  const line = size * channels;
  let spot = 0;
  for (let channel = 0; channel < channels; channel += 1) {
    for (let row = 0; row < size * layers; row += 1) {
      const hasNorth = row % size > 0;
      let west = 0;
      let corner = 0;
      for (let at = row * line + channel, end = at + line; at < end; at += channels) {
        const north = hasNorth ? pixels[at - line]! : west;
        const low = west < north ? west : north;
        const high = west < north ? north : west;
        const guess = corner >= high ? low : corner <= low ? high : west + north - corner;
        if (isOpening) pixels[at] = (packed[spot]! + guess) & 255;
        else packed[spot] = pixels[at]! - guess;
        spot += 1;
        west = pixels[at]!;
        corner = north;
      }
    }
  }
}

export function packSheet(sheet: Sheet, pixels: Uint8ClampedArray): Uint8Array<ArrayBuffer> {
  const packed = new Uint8Array(sizeOf(sheet));
  translate(sheet, pixels, packed, false);
  return packed;
}

export function unpackSheet(sheet: Sheet, packed: Uint8Array): Uint8ClampedArray<ArrayBuffer> {
  const pixels = openSheet(sheet);
  translate(sheet, pixels, packed, true);
  return pixels;
}
