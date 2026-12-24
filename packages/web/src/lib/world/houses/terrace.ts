import { alcoveBehind, type Bay, raiseBay, upperLevels } from "./bays.ts";
import { planGround } from "./groundPlan.ts";
import { type Front, glazePane, type Hole, type House, raiseStoreys, REVEAL } from "./house.ts";
import { blend } from "../sculptor.ts";
import { balcony, furnish, keystone, planted, shutters, sill, sunblind } from "./ornaments.ts";
import { DOOR_ZONE, type Site, STOREY } from "../site.ts";

const SASH: Hole = { w: 1, h: 1.74, sill: 0.6, arch: 0 };

export function terraceBay({ b, character }: House, { w, isStreet }: Front): Bay | null {
  if (!isStreet) return null;
  const highest = b.floors - (character < 0.5 ? 1 : 2);
  if (b.sign < 0) {
    const bay = planGround(b).bay;
    return bay && { ...bay, levels: [{ y: 0, h: DOOR_ZONE, sill: 0.86, hole: 1.72 }, ...upperLevels(1, highest)], cap: "hip" };
  }
  if (w < 5.4 || b.floors < 3 || b.wall !== "brick" || character > 0.66) return null;
  return { x: (character < 0.33 ? -1 : 1) * (w / 2 - 1.7), half: 0.72, out: 0.56, levels: upperLevels(1, highest), cap: highest === b.floors - 1 ? "hip" : "balcony" };
}

export function dressTerrace(site: Site, house: House, front: Front): void {
  const { stone, trim } = site;
  const { b, rnd, character, shutter, cloth } = house;
  const { w, columns, isStreet } = front;
  const cell = w / columns;
  const isStucco = b.wall === "stucco";
  const bay = terraceBay(house, front);
  const width = Math.min(SASH.w, cell * (isStucco ? 0.5 : 1) - (isStucco ? 0 : 0.4));
  const isRound = !isStucco && character > 0.5;
  const hasBlinds = !isStucco && !isRound && character > 0.25;
  const reach = bay ? DOOR_ZONE + bay.levels.filter(({ y }) => y >= DOOR_ZONE).length * STOREY : 0;
  const isTaken = (floor: number, column: number) => bay !== null && DOOR_ZONE + (floor - 1) * STOREY < reach - 0.1 && Math.abs((column + 0.5) * cell - w / 2 - bay.x) < bay.half + bay.out + width / 2 + 0.06;
  raiseStoreys(
    site,
    house,
    front,
    { depth: REVEAL, color: trim },
    (floor, column) => (isTaken(floor, column) ? null : { ...SASH, w: width, arch: isRound && floor === b.floors - 1 ? width / 2 : 0 }),
    (pane) => {
      glazePane(site, house, pane, cell);
      if (pane.arch) stone.archway(pane, 0.17, 0.06, trim);
      else keystone(site, pane);
      sill(site, pane);
      if (isStucco) shutters(site, pane, shutter, rnd() < 0.35 ? 0.4 + rnd() * 0.9 : 0);
      if (rnd() < 0.34) planted(site, pane, 0.14, rnd());
      if (hasBlinds && rnd() < 0.7) sunblind(site, pane, cloth, rnd());
    },
    (floor) => (bay && DOOR_ZONE + floor * STOREY < reach + 0.1 ? alcoveBehind(bay, DOOR_ZONE + (floor - 1) * STOREY) : null),
  );
  if (bay) raiseBay(site, house, bay, 0x55606f);
  for (let floor = 1; floor < b.floors; floor += 1) {
    const y = DOOR_ZONE + (floor - 1) * STOREY;
    stone.relief(0, y - 0.05, w + 0.02, 0.13, 0.08, trim);
    if (!isStucco && !isRound) for (const level of [0.36, 2.34]) stone.relief(0, y + level, w, 0.1, 0.012, blend(b.color, 0xf0dcb8, 0.62), 0, "brick");
  }
  if (!isStucco || !isStreet || character < 0.4) return;
  for (let floor = 1; floor < b.floors; floor += 2) {
    const y = DOOR_ZONE + (floor - 1) * STOREY + 0.42;
    balcony(site, 0, y, w * 0.5, 0.66);
    furnish(site, 0, y, w * 0.5, 0.66, rnd);
  }
}
