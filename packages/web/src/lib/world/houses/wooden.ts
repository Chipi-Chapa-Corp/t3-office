import { raiseBay, upperLevels } from "./bays.ts";
import { type Front, glazePane, type Hole, type House, type Pane, raiseStorey, raiseStoreys, REVEAL } from "./house.ts";
import { hood, planted, sill, surround } from "./ornaments.ts";
import { DOOR_ZONE, type Site, STOREY } from "../site.ts";

export const TIMBER = 0x4c3527;
export const TIMBER_LEAD = 0.14;
const PAINTED: Hole = { w: 0.92, h: 1.78, sill: 0.56, arch: 0.2 };
const FRAMED: Hole = { w: 0.98, h: 1.3, sill: 0.86, arch: 0 };

export function dressPainted(site: Site, house: House, front: Front): void {
  const { stone, trim } = site;
  const { b, character } = house;
  const { w, columns, isStreet } = front;
  const cell = w / columns;
  const bay = isStreet && b.floors > 1 ? { x: (character < 0.5 ? -1 : 1) * (w / 2 - 1.62), half: 0.72, out: 0.62, levels: upperLevels(1, b.floors - 1), cap: "slab" as const } : null;
  const shape = (_floor: number, column: number) => (bay && Math.abs((column + 0.5) * cell - w / 2 - bay.x) < 1.92 ? null : { ...PAINTED, w: Math.min(PAINTED.w, cell - 0.34) });
  raiseStoreys(site, house, front, { depth: REVEAL, color: trim }, shape, (pane) => {
    glazePane(site, house, pane, cell);
    surround(site, pane, 0.12, 0.07);
    hood(site, pane, pane.floor === b.floors - 1);
    sill(site, pane);
  });
  for (let floor = 1; floor < b.floors; floor += 1) stone.relief(0, DOOR_ZONE + (floor - 1) * STOREY - 0.05, w + 0.04, 0.12, 0.08, trim);
  if (bay) raiseBay(site, house, bay, 0x55606f);
}

function timberFrame({ stone }: Site, w: number, y: number, panes: readonly Pane[], bay: number, floor: number): void {
  const [low, high] = [y + 0.1, y + STOREY - 0.1];
  for (const level of [y, y + STOREY - 0.17]) stone.relief(0, level, w, 0.17, 0.05, TIMBER);
  for (let i = 0; i <= panes.length; i += 1) {
    stone.relief(Math.max(-w / 2 + 0.08, Math.min(w / 2 - 0.08, -w / 2 + i * bay)), low, 0.16, high - low, 0.045, TIMBER);
  }
  panes.forEach(({ x, y: bottom, w: width, h }, i) => {
    for (const side of [-1, 1]) stone.relief(x + side * (width / 2 + 0.05), low, 0.1, high - low, 0.04, TIMBER);
    for (const level of [bottom - 0.1, bottom + h]) stone.relief(x, level, bay - 0.1, 0.1, 0.055, TIMBER);
    const [a, b, top] = [x - width / 2, x + width / 2, bottom - 0.1];
    const isCrossed = (i + floor) % 2 === 1;
    stone.beam([a, low + 0.05], [isCrossed ? b : x, top], 0.09, 0.035, TIMBER);
    stone.beam([b, low + 0.05], [isCrossed ? a : x, top], 0.09, 0.035, TIMBER);
  });
}

export function dressTimber(site: Site, house: House, front: Front): void {
  const { stone, trim } = site;
  const { b, rnd } = house;
  const { w, columns, isStreet } = front;
  const bay = w / columns;
  const lead = isStreet ? TIMBER_LEAD : 0;
  for (let floor = 1; floor < b.floors; floor += 1) {
    const y = DOOR_ZONE + (floor - 1) * STOREY;
    site.within(0, 0, lead * floor, 0, () => {
      const panes = raiseStorey(site, house, front, floor, { depth: REVEAL, color: trim }, () => ({ ...FRAMED, w: Math.min(FRAMED.w, bay - 0.34) }));
      timberFrame(site, w, y, panes, bay, floor);
      for (const pane of panes) {
        glazePane(site, house, pane, bay);
        if (rnd() < 0.55) planted(site, pane, 0.1, rnd());
      }
      if (!isStreet) return;
      stone.quad([-w / 2, y, -TIMBER_LEAD], [w / 2, y, -TIMBER_LEAD], [w / 2, y, 0], [-w / 2, y, 0], "plain", TIMBER);
      for (const side of [-1, 1]) stone.quad([(side * w) / 2, y, 0], [(side * w) / 2, y, -TIMBER_LEAD * floor], [(side * w) / 2, y + STOREY, -TIMBER_LEAD * floor], [(side * w) / 2, y + STOREY, 0], "plain", b.color);
      for (let i = 0; i <= columns * 2; i += 1) stone.relief(-w / 2 + 0.1 + (i * (w - 0.2)) / (columns * 2), y - 0.12, 0.12, 0.12, 0.05, TIMBER);
    });
  }
}
