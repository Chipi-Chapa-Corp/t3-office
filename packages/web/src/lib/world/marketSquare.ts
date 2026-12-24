import { BLOCK_Y, FRONT, LANE_Y, WALK_WIDTH } from "./levels.ts";
import type { Quad } from "./plan.ts";
import { THEME } from "./theme.ts";
import { LAMP_GLOW, type Town } from "./town.ts";

export const MARKET_WIDTH = 32;

export function layMarketSquare(town: Town): void {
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

  const market = square.z0 + 3.4;
  for (const [i, asset] of ["stall_fruit", "stall_craft", "stall_fruit"].entries()) town.put(asset, square.x0 + 4 + i * 3.7, market, Math.PI + (i - 1) * 0.05);
  for (const [i, asset] of ["stall_craft", "stall_fruit", "stall_craft"].entries()) town.put(asset, square.x0 + 4 + i * 3.7, market + 5.4, (i - 1) * 0.06);
  town.put("car_van", square.x0 + 17.4, market - 0.6, Math.PI / 2 + 0.05, 1, { tint: 0xfff6e6 });
  town.put("food_truck", square.x1 - 9, square.z1 - 2.6, Math.PI + 0.06);
  town.glows.push({ x: square.x0 + 7.7, z: market + 2.7, radius: 7, color: LAMP_GLOW, strength: 0.9 }, { x: square.x1 - 9, z: square.z1 - 4, radius: 5, color: LAMP_GLOW, strength: 1 });

  const terrace = square.x1 - 2.6;
  for (const [i, dz] of [6.2, 9.2, 12.2, 15.2].entries()) {
    town.put("picnic_table", terrace - (i % 2) * 0.5, square.z0 + dz, Math.PI / 2 + (i - 1.5) * 0.05, 0.92);
  }
  for (const dz of [4.4, 17]) {
    town.put("planter", terrace, square.z0 + dz);
    for (const dx of [-0.6, 0.6]) town.put("bush_a", terrace + dx, square.z0 + dz, dx * 3, 0.62, { y: BLOCK_Y + 0.4 });
  }
  town.glows.push({ x: terrace, z: square.z0 + 10.7, radius: 7, color: LAMP_GLOW, strength: 0.8 });

  for (const [i, dz] of [4.6, 10.6, 16.6].entries()) town.put("cherry", square.x0 + 1.9, square.z0 + dz + 1, i * 2.1, 0.92);
  for (const [i, dx] of [6, 12, 18].entries()) town.put("cherry", square.x0 + dx - 1.5, square.z1 - 1.6, i * 1.7 + 1, 0.92);
  for (const dx of [2.2, 9, 15, 29]) town.lamp(square.x0 + dx - 1.2, square.z1 - 0.7);
  town.put("bike_rack", square.x1 - 2.4, square.z1 - 1.4, 0);

  const east = square.x1 + 0.35;
  town.row([east, upperSouth], [east, no - FRONT], ["canal:TEA HOUSE", "painted:GELATO", "timber:CAFÉ"]);
}
