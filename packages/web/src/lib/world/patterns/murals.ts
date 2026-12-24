import { covers, distance, hash, smoothstep } from "./shapes.ts";
import { type Color, type Ink, picture, PICTURES } from "./sheet.ts";

export const LONG_WALL = 10.4;
const WALL_HEIGHT = 2.3;
const FLANK = 9;
const TURN = Math.PI * 2;

const CHALK: Color = [0.8, 0.74, 0.62];
const RIDGES: readonly Color[] = [[0.36, 0.42, 0.42], [0.17, 0.26, 0.32], [0.55, 0.3, 0.2], [0.1, 0.14, 0.2]];
const PETALS: readonly Color[] = [[0.66, 0.09, 0.05], [0.86, 0.72, 0.5], [0.8, 0.4, 0.06], [0.66, 0.09, 0.05], [0.86, 0.72, 0.5]];

function mix(low: Color, high: Color, share: number): Color {
  return [low[0] + (high[0] - low[0]) * share, low[1] + (high[1] - low[1]) * share, low[2] + (high[2] - low[2]) * share];
}

function hills(width: number, height: number, texel: number, ink: Ink, x: number, y: number): void {
  ink.lay(mix([0.62, 0.44, 0.28], [0.24, 0.34, 0.38], smoothstep(0, height, y)));
  const sun = distance(x - width * 0.62, y - height * 0.62) - height * 0.3;
  ink.over([0.8, 0.52, 0.22], covers(sun, texel));
  ink.over(CHALK, covers(Math.abs(sun - 0.05 * height) - 0.012 * height, texel));
  RIDGES.forEach((color, k) => {
    const along = (x / width) * TURN;
    const ridge = height * (0.66 - k * 0.17) + 0.26 * Math.sin(along * (1 + (k % 2)) + k * 2.1) + 0.1 * Math.sin(along * 4 + k * 4);
    ink.over(color, covers(y - ridge, texel));
    ink.over(CHALK, covers(Math.abs(y - ridge) - 0.022, texel));
  });
}

function sprayed(u: number, v: number, ink: Ink): void {
  const [x, y] = [u * LONG_WALL, v * WALL_HEIGHT];
  hills(LONG_WALL, WALL_HEIGHT, 0.014, ink, x, y);
  const tag = ((x + 1.4) % (LONG_WALL / 2)) - LONG_WALL / 4;
  const nearest = Math.min(0.8, Math.max(-0.8, tag));
  ink.over(CHALK, covers(distance(tag - nearest, y - WALL_HEIGHT * 0.34 - 0.16 * Math.sin(tag * 6)) - 0.06, 0.014));
}

function flowers(seed: number): (u: number, v: number, ink: Ink) => void {
  const texel = FLANK / PICTURES.size;
  return (u, v, ink) => {
    const [x, y] = [u * FLANK, v * FLANK];
    ink.lay(mix([0.035, 0.085, 0.115], [0.42, 0.17, 0.1], smoothstep(FLANK * 0.15, FLANK, y)));
    ink.over([0.8, 0.46, 0.14], covers(distance(x - FLANK * 0.68, y - FLANK * 0.74) - FLANK * 0.24, texel));
    PETALS.forEach((petal, k) => {
      const tall = FLANK * (0.42 + 0.36 * hash(k + 1, seed));
      const stem = x - FLANK * (0.12 + 0.19 * k) - 0.22 * (Math.sin(y * 0.8 + k * 2) - Math.sin(tall * 0.8 + k * 2));
      const green = mix([0.05, 0.16, 0.09], [0.2, 0.28, 0.08], (k * 0.37) % 1);
      ink.over(green, covers(Math.max(Math.abs(stem) - 0.045, y - tall), texel));
      const side = stem * ((Math.floor(y / 0.8) % 2) * 2 - 1);
      const leaf = (distance((side - 0.34) / 0.34, ((y % 0.8) - 0.3 - side * 0.7) / 0.13) - 1) * 0.13;
      ink.over(green, covers(Math.max(leaf, y - tall + 0.7), texel));
      const away = distance(stem, y - tall);
      const wide = 0.5 + 0.24 * ((k * 0.61 + seed * 0.3) % 1);
      ink.over(petal, covers(away - wide * (0.8 + 0.24 * Math.cos(Math.atan2(stem, y - tall) * 6)), texel), 0.86 + 0.2 * smoothstep(0, wide, away));
      ink.over([0.05, 0.025, 0.02], covers(away - wide * 0.24, texel));
    });
  };
}

export function paintMurals(sheet: Uint8ClampedArray): void {
  const texel = FLANK / PICTURES.size;
  const walls = [sprayed, (u: number, v: number, ink: Ink) => hills(FLANK, FLANK, texel, ink, u * FLANK, v * FLANK), flowers(1), flowers(2)];
  walls.forEach((draw, i) => picture(sheet, PICTURES.murals + i, { x: 0, y: 0, w: 1, h: 1 }, draw));
}
