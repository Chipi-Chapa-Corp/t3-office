import { cellCentre, SHOP, type Shop } from "./shopPlan.ts";

type Stand = (asset: string, x: number, z: number, turn?: number, stretch?: number, up?: number) => void;

export const SCREEN = { width: 4, height: 1.9, foot: 0.62, out: 0.2 } as const;
const ROWS = { first: 2.75, step: 1.05, count: 3, aside: 1.78 } as const;
export const STAGE = 2.2;
const PROJECTOR = { z: SHOP.front - 0.95, drop: 0.42, lens: 0.3 } as const;
const CEILING = SHOP.height - SHOP.floor;
export const LENS = [0, CEILING - PROJECTOR.drop, PROJECTOR.z - PROJECTOR.lens] as const;
const HALL_DEPTH = ROWS.first + ROWS.step * ROWS.count;
const WALL_DEPTH = 0.21;

export function furnishCinema(shop: Shop, stand: Stand): void {
  const { halfWidth, back, door, doorX, cells, bay } = shop;
  stand("cinema_screen", 0, back + 0.02);
  for (let row = 0; row < ROWS.count; row += 1) for (const side of [-1, 1]) stand("cinema_seats", side * ROWS.aside, back + ROWS.first + row * ROWS.step, Math.PI);
  for (const side of [-1, 1]) for (let i = 0; i < 3; i += 1) stand("poster_wall", side * (halfWidth - WALL_DEPTH), back + 1.6 + i * 1.55, (-side * Math.PI) / 2);
  const side = doorX < 0 ? 1 : -1;
  stand("projector", 0, PROJECTOR.z, 0, 1, CEILING);
  stand("snack_counter", side * (halfWidth - 1.4), back + HALL_DEPTH + 0.35);
  for (let cell = 0; cell < cells; cell += 1) {
    const x = cellCentre(shop, cell);
    if (cell !== door) stand(x * side > bay ? "popcorn" : "rope", x, SHOP.front - 0.62);
  }
}
