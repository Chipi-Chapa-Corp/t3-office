import { BOARDS } from "../houseRow.ts";
import type { Masonry } from "../masonry.ts";
import { type Building, toLocalSpot } from "../plan.ts";
import { seeded } from "../random.ts";
import { cellCentre, planShop } from "../shopPlan.ts";
import type { Site } from "../site.ts";
import { IRON } from "./ornaments.ts";

const WISP = 0xd9d6d0;
const PUFFS = 9;
const SPARK = 0.04;
const SHAFT = 0x1a1c20;
const HOT_KITCHENS: ReadonlySet<string | undefined> = new Set(["BAKERY", "RAMEN", "PIZZA"]);
const LOUVRE = { w: 0.8, h: 0.21, out: 0.14, slats: 4, clear: 1.6 } as const;

interface Vapour {
  readonly size: number;
  readonly soot: number;
}

export const CHIMNEY: Vapour = { size: 1, soot: 1 };
const KITCHEN: Vapour = { size: 0.5, soot: 0 };

export function puffs(stone: Masonry, x: number, y: number, z: number, hearth: number, { size, soot }: Vapour): void {
  for (let i = 0; i < PUFFS; i += 1) stone.quad([x - SPARK, y, z + SPARK], [x + SPARK, y, z + SPARK], [x + SPARK, y, z - SPARK], [x - SPARK, y, z - SPARK], "smoke", WISP, [size, soot, i / PUFFS, hearth]);
}

function hasKitchen({ sign }: Building): boolean {
  return HOT_KITCHENS.has(BOARDS[sign]);
}

function louvreAcross(building: Building): number {
  const shop = planShop(building);
  return cellCentre(shop, shop.door === 0 ? shop.cells - 1 : 0);
}

export function isAtLouvre(building: Building, x: number, z: number): boolean {
  if (!hasKitchen(building)) return false;
  const { across, out } = toLocalSpot(building, x, z);
  return Math.abs(across - louvreAcross(building)) < LOUVRE.clear && out > 0 && out < LOUVRE.clear;
}

export function kitchenLouvre({ stone }: Site, building: Building): void {
  if (!hasKitchen(building)) return;
  const x = louvreAcross(building);
  const { w, h, out, slats } = LOUVRE;
  stone.box(x, 0, out / 2, w, h, out - 0.03, SHAFT);
  stone.box(x, h, out / 2, w + 0.08, 0.03, out + 0.03, IRON);
  for (const side of [-1, 1]) stone.box(x + (side * w) / 2, 0, out / 2, 0.04, h, out, IRON);
  for (let i = 0; i < slats; i += 1) stone.box(x, ((i + 0.3) / slats) * h, out / 2, w, 0.022, out, IRON);
  puffs(stone, x, h * 0.6, out + SPARK, seeded(building.seed + 11)(), KITCHEN);
}
