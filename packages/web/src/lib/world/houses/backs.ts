import { BLANK, fromLeft, type Opening } from "../masonry.ts";
import { DOOR_ZONE, type Site, STOREY } from "../site.ts";
import { climb } from "./greenery.ts";
import { planGround } from "./groundPlan.ts";
import type { House } from "./house.ts";
import { balcony, furnish, sill } from "./ornaments.ts";

const DEPTH = 0.14;

export function raiseBack(site: Site, { b, finish, top, rnd, joinery, glazing, sash }: House): void {
  const { w, d, color, sign, floors } = b;
  const gate = sign < 0 ? planGround(b).gate : null;
  site.within(0, 0, -d, Math.PI, () => {
    const { stone, trim } = site;
    const side = rnd() < 0.5 ? -1 : 1;
    const door: Opening = { x: side * (w / 2 - 0.9), y: 0, w: 0.94, h: 2.1 };
    const kitchen: Opening = { x: -side * (w / 2 - 1.1), y: 1.05, w: 1.2, h: 1.2 };
    stone.pierced({ x0: -w / 2, x1: w / 2, y0: 0, y1: DOOR_ZONE }, [door, kitchen, ...(gate ? [gate] : [])].toSorted(fromLeft), { kind: "stucco", color, plan: BLANK }, { depth: DEPTH, color: trim });
    stone.upright(door.x - door.w / 2, door.x + door.w / 2, 0, door.h, -DEPTH, { kind: "planks", color: joinery });
    site.glaze(kitchen, -DEPTH, { width: 2.8, sill: 1, seed: rnd() }, glazing, sash);
    sill(site, kitchen, trim, 0.06);
    stone.upright(-w / 2, w / 2, DOOR_ZONE, top, 0, { ...finish, plan: [2.4, STOREY, 0.2, rnd()] });
    const pick = rnd();
    if (pick < 0.3) return climb(site, side > 0 ? -w * 0.1 : -w / 2, side > 0 ? w / 2 : w * 0.1, DOOR_ZONE - 0.5, top * 0.85, rnd());
    if (pick > 0.7) return;
    for (let floor = 1; floor < floors; floor += 1) {
      const y = DOOR_ZONE + (floor - 1) * STOREY + 0.1;
      balcony(site, -side * w * 0.2, y, w * 0.46, 0.8);
      furnish(site, -side * w * 0.2, y, w * 0.46, 0.8, rnd);
    }
  });
}
