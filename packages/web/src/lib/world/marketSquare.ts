import { HIGH_FRONT, LANE_Y, WALK_WIDTH } from "./levels.ts";
import type { Quad } from "./plan.ts";
import { THEME } from "./theme.ts";
import type { TownPlan } from "./townPlan.ts";

export const MARKET_WIDTH = 32;
const PARASOLS = [0xe9605a, 0xf6ae45, 0x3e9f9b] as const;

export function layMarketSquare(town: TownPlan): void {
  const { wi, no, upperSouth } = town.lines;
  const square: Quad = { x0: wi + WALK_WIDTH, x1: wi + MARKET_WIDTH, z0: upperSouth, z1: no - WALK_WIDTH };
  town.surfaces.rect(square, LANE_Y, "herringbone", THEME.brick);
  const x = (square.x0 + square.x1) / 2;
  const z = (square.z0 + square.z1) / 2;
  town.put("fountain", x, z, 0, 1.05);
  town.glows.push({ x, z, radius: 7, color: 0x9fd8ff, strength: 0.6 });
  for (let k = 0; k < 8; k += 1) {
    const a = ((k + 0.5) / 8) * Math.PI * 2;
    const [cos, sin] = [Math.cos(a), Math.sin(a)];
    if (k % 2 === 0) town.put("bench", x + cos * 4.4, z + sin * 4.4, Math.atan2(-cos, -sin));
    else town.put("topiary", x + cos * 4.3, z + sin * 4.3);
  }

  const alley = square.z0 + 4.4;
  for (const [i, asset] of ["stall_fruit", "stall_bread", "stall_craft"].entries()) town.put(asset, square.x0 + 4.4 + i * 3.55, alley - 2.5, (i - 1) * 0.04);
  for (const [i, asset] of ["stall_flowers", "stall_fruit", "stall_craft"].entries()) town.put(asset, square.x0 + 4.4 + i * 3.55, alley + 2.5, Math.PI - (i - 1) * 0.04);
  town.put("balloon_stand", square.x0 + 14.7, alley + 0.4);
  town.park("car_baker", square.x0 + 15.6, upperSouth - 1.3, Math.PI / 2);
  town.put("food_truck", square.x1 - 6.2, square.z1 - 2.8, Math.PI + 0.06);
  town.glows.push({ x: square.x0 + 8.6, z: alley, radius: 7.5, color: THEME.lamplight, strength: 1 }, { x: square.x1 - 6.2, z: square.z1 - 5, radius: 5, color: THEME.lamplight, strength: 1 });

  const front = square.x1 + 0.35;
  town.furnish(town.row([front, upperSouth], [front, no - HIGH_FRONT], ["canal:TEA HOUSE", "painted:GELATO", "timber:CAFÉ"]), 0.6, ["pavement_menu"]);
  for (let i = 0; i < 5; i += 1) {
    const at = square.z0 + 3.4 + i * 2.7;
    town.put("cafe_set", front - 3.4, at, Math.PI / 2 + (i - 2) * 0.12);
    town.put("cafe_set", front - 5.8, at + 1.1, i * 0.5);
    if (i % 2 === 0) town.put("parasol", front - 4.5, at + 0.5, i, 1, { tint: PARASOLS[i / 2]! });
  }
  town.plant(front - 4.4, square.z0 + 1.2, 0);
  town.glows.push({ x: front - 3.6, z: square.z0 + 9.6, radius: 7.5, color: THEME.lamplight, strength: 0.9 });
  town.put("litter_bin", square.x1 - 9.1, square.z1 - 3.9);
  town.put("litter_bin", square.x0 + 12.6, alley + 4.6);
  town.put("poster_column", square.x0 + 8.8, square.z1 - 3.4, 0.2);

  for (const [i, dz] of [4.6, 10.6, 16.6].entries()) town.tree("robinia", square.x0 + 1.9, square.z0 + dz + 1, i * 2.1, 0.92);
  for (const [i, [asset, dx]] of ([["robinia", 4.4], ["cherry", 10.2], ["cherry", 20.4]] as const).entries()) town.tree(asset, square.x0 + dx, square.z1 - 1.6, i * 1.7 + 1, 0.92);
  for (const [i, dx] of [1.6, 20.6].entries()) town.tree("plane", square.x0 + dx, square.z0 + 1.2, i * 2.3, 0.9);
  for (const dx of [1.2, 7.3, 12.4, 18.2, 28.4]) town.lamp(square.x0 + dx, square.z1 - 0.7);
  town.parkBikes("market", square.x0 + 2.2, square.z0 + 19.9, Math.PI / 2);
}
