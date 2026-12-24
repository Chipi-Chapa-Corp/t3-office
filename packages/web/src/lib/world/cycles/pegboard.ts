import type { Carver } from "../carver.ts";
import { blend } from "../sculptor.ts";
import { plank, SIDES, WALNUT, WHITE } from "../shopJoinery.ts";

const [PEGBOARD, HOLE, BEECH] = [0xd2b98b, 0x8f7650, 0xa97a4c];

export function pegboard(a: Carver): void {
  a.box([1.3, 0.024, 1.16], [0, 0.168, 1.52], PEGBOARD, 0.004);
  for (const side of SIDES) {
    a.box([0.03, 0.036, 1.18], [side * 0.635, 0.16, 1.52], WALNUT, 0.005);
    a.box([1.3, 0.036, 0.03], [0, 0.16, 1.52 + side * 0.58], WALNUT, 0.005);
  }
  for (let row = 0; row < 10; row += 1) for (let i = 0; i < 12; i += 1) a.box([0.008, 0.003, 0.008], [-0.55 + i * 0.1, 0.1555, 1.06 + row * 0.103], HOLE);
}

export function benchTop(a: Carver): void {
  for (const [i, y] of [-0.128, 0, 0.128].entries()) plank(a, [1.3, 0.126, 0.05], [0, y, 0.865], blend(BEECH, i % 2 ? WHITE : WALNUT, 0.08));
}

export function legs(a: Carver, x: number): void {
  for (const y of [-0.13, 0.14]) a.box([0.05, 0.05, 0.84], [x, y, 0.42], WALNUT, 0.007);
}
