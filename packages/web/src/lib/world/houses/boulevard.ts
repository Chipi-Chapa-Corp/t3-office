import { type Bay, openLeaves, raiseBay, upperLevels } from "./bays.ts";
import { type Front, glazePane, type Hole, type House, raiseStoreys, REVEAL } from "./house.ts";
import { balcony, furnish, hood, keystone, pediment, planted, sunblind, surround } from "./ornaments.ts";
import { DOOR_ZONE, type Site, STOREY } from "../site.ts";

const TALL: Hole = { w: 1.04, h: 2.16, sill: 0.2, arch: 0 };
const ATTIC: Hole = { w: 0.96, h: 1.5, sill: 0.62, arch: 0 };

function pilasters({ stone, trim }: Site, xs: readonly number[], from: number, to: number): void {
  for (const x of xs) {
    stone.relief(x, from, 0.42, 0.26, 0.17, trim);
    stone.relief(x, from + 0.26, 0.32, to - from - 0.62, 0.11, trim);
    stone.relief(x, to - 0.36, 0.4, 0.14, 0.16, trim);
    stone.relief(x, to - 0.22, 0.48, 0.12, 0.2, trim);
  }
}

export function dressBoulevard(site: Site, house: House, front: Front): void {
  const { stone, trim } = site;
  const { b, rnd, character, top, sash, cloth } = house;
  const { w, columns, isStreet } = front;
  const bay = w / columns;
  const last = b.floors - 1;
  const hasBows = isStreet && character < 0.45 && columns > 3 && last > 1;
  const hasPortal = isStreet && !hasBows && columns > 3;
  const bows: Bay[] = hasBows ? [-1, 1].map((side) => ({ x: side * (w / 2 - bay * 0.92), half: 0.7, out: 0.55, levels: upperLevels(1, last - 1, 0.5, 1.86), cap: "balcony" })) : [];
  const isTaken = (floor: number, column: number) => floor < last && bows.some(({ x }) => Math.abs((column + 0.5) * bay - w / 2 - x) < 1.25 + TALL.w / 2);
  raiseStoreys(
    site,
    house,
    front,
    { depth: REVEAL, color: trim },
    (floor, column) => (isTaken(floor, column) ? null : { ...(floor === last && last > 2 ? ATTIC : TALL), w: Math.min(TALL.w, bay - 0.46) }),
    (pane) => {
      glazePane(site, house, pane, bay);
      surround(site, pane, 0.13, 0.07);
      const isAttic = pane.floor === last && last > 2;
      if (pane.floor === 1) hood(site, pane, pane.column % 2 === 0);
      else if (!isAttic) keystone(site, pane);
      if (!isAttic && pane.floor !== 1 && !(hasBows && pane.floor === last)) balcony(site, pane.x, pane.y, pane.w + 0.36, 0.24);
      if (isAttic) stone.relief(pane.x, pane.y - 0.1, pane.w + 0.3, 0.1, 0.13, trim);
      if (!isAttic && rnd() < 0.2) openLeaves(site, pane, sash, 0.5 + rnd() * 0.5);
      else if (pane.floor > 1 && rnd() < 0.24) planted(site, pane, isAttic ? 0.1 : 0.2, rnd());
      if (character > 0.68 && !isAttic && pane.floor > 1 && rnd() < 0.75) sunblind(site, pane, cloth, rnd());
    },
  );
  for (const bow of bows) raiseBay(site, house, bow, 0x55606f);
  for (let floor = 1; floor <= last; floor += 1) stone.relief(0, DOOR_ZONE + (floor - 1) * STOREY - 0.05, w + 0.04, 0.14, 0.12, trim);
  if (!hasBows) {
    for (const [floor, out] of last > 2 ? [[1, 0.72], [last, 0.58]] as const : [[1, 0.72]] as const) {
      const y = DOOR_ZONE + (floor - 1) * STOREY + 0.2;
      balcony(site, 0, y, w - 0.3, out);
      furnish(site, 0, y, w - 0.3, out, rnd);
    }
  }
  if (hasPortal) {
    const inner = columns % 2 ? 0.5 : 1;
    pilasters(site, [-inner * bay, inner * bay].concat([-w / 2 + 0.24, w / 2 - 0.24]), DOOR_ZONE + 0.09, top - 0.3);
    pediment(site, 0, top + 0.06, inner * bay + 0.4, 0.95, 0.34);
  }
}
