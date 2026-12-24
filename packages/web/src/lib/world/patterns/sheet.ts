export type Color = readonly [red: number, green: number, blue: number];

export interface Cell {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}

export interface Sheet {
  readonly size: number;
  readonly layers: number;
  readonly channels: number;
}

export const WEAVES = { size: 512, layers: 8, channels: 2, brick: 0, noise: 1, stone: 2, slate: 3, tiles: 4, clapboard: 5, planks: 6, ivy: 7 } as const;
export const ROOMS = 8;
export const PICTURES = { size: 256, layers: ROOMS + 2, channels: 4, furnishings: ROOMS, dressings: ROOMS + 1 } as const;
export const MURALS = { size: 512, layers: 4, channels: 4 } as const;
export const TEXTURE_NAMES = ["wood", "endGrain", "brushed", "linen", "knit", "fibre", "leather", "wicker", "terrazzo", "speck"] as const;
export type Texture = (typeof TEXTURE_NAMES)[number];
export const TEXTURES = { size: 256, layers: TEXTURE_NAMES.length, channels: 2 } as const;
export const TEXTURE_PACK = "models/textures.bin";
export const SHEETS = { weaves: WEAVES, pictures: PICTURES, murals: MURALS } as const;

export type SheetName = keyof typeof SHEETS;
export const SHEET_NAMES = Object.keys(SHEETS) as SheetName[];
export type Painted = Readonly<Record<SheetName, Uint8ClampedArray<ArrayBuffer>>>;

export function packOf(name: SheetName): string {
  return `models/${name}.bin`;
}

export class Ink {
  red = 0;
  green = 0;
  blue = 0;
  alpha = 0;

  lay(color: Color, alpha = 1, light = 1): void {
    this.red = color[0] * light;
    this.green = color[1] * light;
    this.blue = color[2] * light;
    this.alpha = alpha;
  }

  over(color: Color, share: number, light = 1): void {
    if (share === 0) return;
    this.red += (color[0] * light - this.red) * share;
    this.green += (color[1] * light - this.green) * share;
    this.blue += (color[2] * light - this.blue) * share;
    this.alpha += (1 - this.alpha) * share;
  }

  shade(light: number): void {
    this.red *= light;
    this.green *= light;
    this.blue *= light;
  }
}

export function sizeOf({ size, layers, channels }: Sheet): number {
  return size * size * layers * channels;
}

export function openSheet(sheet: Sheet): Uint8ClampedArray<ArrayBuffer> {
  return new Uint8ClampedArray(sizeOf(sheet));
}

export function weave(sheet: Uint8ClampedArray, { size, channels }: Sheet, layer: number, toneAt: (u: number, v: number) => number, edgeAt: (u: number, v: number) => number): void {
  let at = layer * size * size * channels;
  for (let row = 0; row < size; row += 1) {
    for (let column = 0; column < size; column += 1) {
      const [u, v] = [(column + 0.5) / size, (row + 0.5) / size];
      sheet[at] = toneAt(u, v) * 255;
      sheet[at + 1] = edgeAt(u, v) * 255;
      at += channels;
    }
  }
}

export function picture(sheet: Uint8ClampedArray, { size, channels }: Sheet, layer: number, { x, y, w, h }: Cell, draw: (u: number, v: number, ink: Ink) => void): void {
  const ink = new Ink();
  for (let row = 0; row < h * size; row += 1) {
    let at = ((layer * size + y * size + row) * size + x * size) * channels;
    for (let column = 0; column < w * size; column += 1) {
      draw((column + 0.5) / (w * size), (row + 0.5) / (h * size), ink);
      sheet[at] = Math.sqrt(ink.red) * 255;
      sheet[at + 1] = Math.sqrt(ink.green) * 255;
      sheet[at + 2] = Math.sqrt(ink.blue) * 255;
      sheet[at + 3] = ink.alpha * 255;
      at += channels;
    }
  }
}
