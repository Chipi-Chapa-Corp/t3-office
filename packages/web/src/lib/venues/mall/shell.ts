import type { RaisedBlock } from "../../world/architecture.ts";
import type { Hall } from "../../world/halls.ts";
import { glazeShoppingCentre, raiseShoppingCentre } from "../../world/houses/large/shoppingCentre.ts";
import { Site } from "../../world/site.ts";
import { DECK, MALL, WELL } from "./mallPlan.ts";

const HALF = MALL.w / 2;
const WING = HALF - WELL.x1;

function castShade({ shade }: Site): void {
  const behind = MALL.d + WELL.z0;
  for (const side of [-1, 1]) {
    shade.box(side * (HALF - MALL.wall / 2), 0, -MALL.d / 2, MALL.wall, DECK, MALL.d, 0);
    shade.box(side * (HALF - WING / 2), 0, -MALL.wall / 2, WING, DECK, MALL.wall, 0);
    shade.box(side * (HALF - WING / 2), DECK - MALL.slab, -MALL.d / 2, WING, MALL.slab, MALL.d, 0);
  }
  shade.box(0, 0, MALL.wall / 2 - MALL.d, MALL.w, DECK, MALL.wall, 0);
  shade.box(0, DECK - MALL.slab, behind / 2 - MALL.d, WELL.x1 * 2, MALL.slab, behind, 0);
}

export function raiseLantern({ x, y, z, building }: Hall): RaisedBlock {
  const site = new Site();
  const raise = (draw: () => void): RaisedBlock => {
    site.clear(x, z);
    site.open(building, y);
    site.stone.lightAtNight("homely");
    draw();
    const { stone, glass, shade, outdoors } = site;
    return { x, z, stone: stone.pack(), glass: glass.outline(), shade: shade.outline(), outdoors };
  };
  const walls = raise(() => {
    raiseShoppingCentre(site, building);
    castShade(site);
  });
  return { ...walls, glimpse: raise(() => glazeShoppingCentre(site)) };
}
