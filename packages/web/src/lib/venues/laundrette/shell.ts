import { Carver } from "../../world/carver.ts";
import { blend } from "../../world/sculptor.ts";
import { INSIDE, ROOM } from "./sizes.ts";
import { PINE, SAGE } from "./palette.ts";

const DADO = { height: 1.36, tile: [0.3, 0.17], raise: 0.004 } as const;

function tiled(a: Carver, width: number, from: number, height: number): void {
  const [w, h] = DADO.tile;
  const columns = Math.round(width / w);
  const rows = Math.round(height / h);
  for (let row = 0; row < rows; row += 1) {
    for (let column = 0; column < columns; column += 1) {
      const tone = blend(SAGE, a.random() < 0.5 ? 0xffffff : 0x5d8a7c, a.random() * 0.22);
      a.quad(width / columns - 0.012, height / rows - 0.012, [((column + 0.5) / columns - 0.5) * width, -DADO.raise, from + ((row + 0.5) / rows) * height], tone);
    }
  }
}

function skirt(a: Carver, width: number): void {
  a.box([width, 0.03, 0.14], [0, -0.015, 0.07], PINE, 0.008);
  a.box([width, 0.035, 0.05], [0, -0.0175, DADO.height + 0.16], PINE, 0.012);
}

function dado(seed: number, width: number): Carver {
  const a = new Carver(seed, 0.5);
  tiled(a, width, 0.14, DADO.height);
  skirt(a, width);
  return a;
}

export const SHELL = {
  tiles_side: () => dado(9001, INSIDE.back - ROOM.front),
  tiles_back: () => dado(9002, INSIDE.side * 2),
} as const;
