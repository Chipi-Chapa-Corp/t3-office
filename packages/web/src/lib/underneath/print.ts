import type { Carver, Finish } from "../world/carver.ts";
import { advanceOf, STROKES } from "../world/lettering.ts";
import type { Vec } from "../world/sculptor.ts";

export function print(a: Carver, text: string, size: number, at: Vec, color: number, turn: Vec, thick: number, finish: Finish = {}): void {
  const total = [...text].reduce((sum, letter) => sum + advanceOf(letter), 0) - 0.22;
  a.at(at, turn, () => {
    let from = -total / 2;
    for (const letter of text) {
      for (const stroke of letter === " " ? [] : STROKES[letter]!) {
        for (let i = 1; i < stroke.length; i += 1) {
          const [[x0, z0], [x1, z1]] = [stroke[i - 1]!, stroke[i]!];
          const [long, high] = [(x1 - x0) * size, (z1 - z0) * size];
          a.quad(Math.hypot(long, high) + thick * 0.8, thick, [(from + (x0 + x1) / 2) * size, 0, ((z0 + z1) / 2 - 0.5) * size], color, { ...finish, turn: [0, -Math.atan2(high, long), 0] });
        }
      }
      from += advanceOf(letter);
    }
  });
}
