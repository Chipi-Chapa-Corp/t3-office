import { box, covers, distance, fract, oval, smoothstep } from "./shapes.ts";
import { type Color, type Ink, picture, PICTURES } from "./sheet.ts";

export const CLOTHS = 8;
export const KEEPSAKES = 8;
export const KEEPSAKE_SIZE = 0.6;

const TEXEL = 2.6 / PICTURES.size;
const LINEN: Color = [0.82, 0.76, 0.66];

type Draw = (u: number, v: number, ink: Ink) => void;

function curtain(color: Color): Draw {
  return (u, v, ink) => {
    const inner = 0.34 * smoothstep(0.55, 0, v) + 0.05;
    const gathered = (u - inner) / (1 - inner);
    const fold = 0.5 + 0.5 * Math.sin(gathered * 30 + Math.sin(v * 5) * 0.8);
    const hem = smoothstep(0.03, 0.035, v) * smoothstep(0.05, 0.045, v);
    ink.lay(color, covers(inner - u, 0.03), 0.62 + 0.4 * fold - 0.12 * hem);
  };
}

function blind(u: number, v: number, ink: Ink): void {
  const slat = fract(v * 30);
  ink.lay(LINEN, covers(0.02 - v, 0.008), 0.7 + 0.32 * smoothstep(0.1, 0.5, slat) - 0.2 * covers(Math.abs(u - 0.6) - 0.01, 0.02));
}

function roller(color: Color): Draw {
  return (_u, v, ink) => {
    ink.lay(color, covers(0.02 - v, 0.008), 0.92 + 0.08 * v);
    ink.over(LINEN, 0.7 * covers(Math.abs(v - 0.045) - 0.01, 0.008));
  };
}

const HANGINGS: readonly Draw[] = [curtain(LINEN), curtain([0.62, 0.3, 0.22]), curtain([0.44, 0.56, 0.5]), curtain([0.72, 0.6, 0.34]), curtain([0.9, 0.86, 0.78]), blind, roller([0.72, 0.62, 0.46]), roller([0.46, 0.56, 0.62])];

function plant(leaves: number, seed: number): Draw {
  return (x, y, ink) => {
    const turn = Math.atan2(x, y - 0.22);
    const wave = Math.cos(turn * leaves + seed);
    ink.lay([0.16, 0.32, 0.12], covers(distance(x, y - 0.34) - 0.19 - 0.06 * wave, TEXEL), 1.1 + 0.5 * Math.cos(turn * leaves + seed + 1.6));
    ink.over([0.62, 0.3, 0.18], covers(Math.max(Math.abs(x) - 0.08 - 0.2 * y, Math.abs(y - 0.09) - 0.09), TEXEL));
    ink.over([0.7, 0.36, 0.22], covers(box(x, y - 0.17, 0.125, 0.015), TEXEL));
  };
}

function cat(fur: Color): Draw {
  return (x, y, ink) => {
    const body = oval(x, y - 0.13, 0.1, 0.15);
    const head = distance(x - 0.03, y - 0.31) - 0.068;
    const ears = Math.max(Math.abs(Math.abs(x - 0.03) - 0.043) - 0.024 + (y - 0.35) * 0.35, Math.abs(y - 0.375) - 0.03);
    const tail = Math.max(Math.abs(distance(x + 0.13, y - 0.08) - 0.07) - 0.018, y - 0.1);
    ink.lay(fur, covers(Math.min(body, head, ears, tail), TEXEL), 0.85 + 0.5 * y);
  };
}

function vase(petal: Color): Draw {
  return (x, y, ink) => {
    ink.lay([0.2, 0.34, 0.14], covers(box(x, y - 0.3, 0.05, 0.08), TEXEL));
    for (let i = 0; i < 5; i += 1) {
      const bloom = distance(x - 0.11 * Math.sin(i * 2.4), y - 0.36 - 0.09 * Math.cos(i * 2.4));
      ink.over(petal, covers(bloom - 0.062, TEXEL), 0.85 + 2.5 * bloom);
      ink.over([0.86, 0.68, 0.26], covers(bloom - 0.016, TEXEL));
    }
    ink.over([0.35, 0.5, 0.6], covers(oval(x, y - 0.12, 0.085, 0.13), TEXEL));
  };
}

function booksOnSill(x: number, y: number, ink: Ink): void {
  ink.lay([0.55, 0.16, 0.12], covers(box(x, y - 0.03, 0.17, 0.03), TEXEL));
  ink.over([0.2, 0.32, 0.4], covers(box(x - 0.02, y - 0.09, 0.15, 0.027), TEXEL));
  ink.over([0.74, 0.62, 0.4], covers(box(x + 0.01, y - 0.142, 0.13, 0.022), TEXEL));
}

const THINGS: readonly Draw[] = [plant(7, 0), plant(9, 2), plant(5, 4), cat([0.09, 0.08, 0.09]), cat([0.72, 0.42, 0.18]), vase([0.8, 0.28, 0.3]), vase([0.9, 0.84, 0.7]), booksOnSill];

export function paintDressings(sheet: Uint8ClampedArray): void {
  HANGINGS.forEach((draw, i) => picture(sheet, PICTURES, PICTURES.dressings, { x: i / CLOTHS, y: 0, w: 1 / CLOTHS, h: 0.5 }, draw));
  THINGS.forEach((draw, i) =>
    picture(sheet, PICTURES, PICTURES.dressings, { x: (i % 4) / 4, y: 0.5 + Math.floor(i / 4) / 4, w: 0.25, h: 0.25 }, (u, v, ink) => draw((u - 0.5) * KEEPSAKE_SIZE, v * KEEPSAKE_SIZE, ink)),
  );
}
