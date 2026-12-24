import { BOARDS } from "../houseRow.ts";
import type { Masonry } from "../masonry.ts";
import type { Building } from "../plan.ts";
import { seeded } from "../random.ts";
import { cellCentre, planShop } from "../shopPlan.ts";
import type { Site } from "../site.ts";
import { IRON } from "./ornaments.ts";

const VAPOUR = 0xd9d6d0;
const PUFFS = 9;
const SPARK = 0.04;
const SHAFT = 0x1a1c20;
const HOT_KITCHENS: ReadonlySet<string | undefined> = new Set(["BAKERY", "RAMEN", "PIZZA"]);
const GRATE = { w: 0.9, d: 0.42, out: 0.36, bars: 9 } as const;

export function puffs(stone: Masonry, x: number, y: number, z: number, hearth: number): void {
  for (let i = 0; i < PUFFS; i += 1) stone.quad([x - SPARK, y, z + SPARK], [x + SPARK, y, z + SPARK], [x + SPARK, y, z - SPARK], [x - SPARK, y, z - SPARK], "smoke", VAPOUR, [1, 1, i / PUFFS, hearth]);
}

export function kitchenGrate({ stone }: Site, building: Building): void {
  if (!HOT_KITCHENS.has(BOARDS[building.sign])) return;
  const shop = planShop(building);
  const x = cellCentre(shop, shop.door === 0 ? shop.cells - 1 : 0);
  const { w, d, out, bars } = GRATE;
  const z = out + d / 2;
  stone.box(x, 0, z, w, 0.012, d, SHAFT);
  for (const rim of [out, out + d]) stone.box(x, 0, rim, w + 0.05, 0.03, 0.05, IRON);
  for (let i = 0; i <= bars; i += 1) stone.box(x + (i / bars - 0.5) * w, 0, z, 0.035, 0.026, d, IRON);
  puffs(stone, x, 0.03, z, seeded(building.seed + 11)());
}
