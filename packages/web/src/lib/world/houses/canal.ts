import { type Front, glazePane, type Hole, type House, type Pane, raiseStoreys, REVEAL } from "./house.ts";
import { balcony, furnish, IRON, planted, shutters, sill, surround, wallAnchor, WHITE } from "./ornaments.ts";
import { DOOR_ZONE, type Site, STOREY } from "../site.ts";

export const CANAL_LEAN = 0.02;
const HATCH = [0x743c38, 0x3d5a4c, 0x2f4468] as const;
const HEIGHTS = [2, 1.86, 1.6, 1.4] as const;

function hatch(site: Site, { x, y, w, h }: Pane, color: number): void {
  site.keepClear({ x, y, w, h }, 0);
  const { stone, trim } = site;
  stone.upright(x - w / 2, x + w / 2, y, y + h, -0.12, { kind: "planks", color });
  for (const level of [0.24, 0.5, 0.76]) stone.relief(x, y + h * level, w - 0.08, 0.07, 0.03, IRON, -0.12);
  stone.relief(x, y, 0.05, h, 0.03, IRON, -0.12);
  stone.relief(x, y - 0.12, w + 0.3, 0.12, 0.26, trim);
}

export function hoist({ stone }: Site, y: number): void {
  stone.box(0, y, 0.42, 0.15, 0.17, 1.1, 0x4a3426);
  stone.box(0, y - 0.13, 0.82, 0.09, 0.16, 0.09, IRON);
  stone.tube(0, y - 0.62, 0.82, 0.5, 0.012, 0.012, 4, IRON, false);
  stone.box(0, y - 0.68, 0.82, 0.05, 0.08, 0.12, IRON);
}

export function dressCanal(site: Site, house: House, front: Front): void {
  const { stone, trim } = site;
  const { b, rnd, character, shutter } = house;
  const { w, columns, isStreet } = front;
  const bay = w / columns;
  const isWarehouse = isStreet && character < 0.4 && columns % 2 === 1;
  const middle = (columns - 1) / 2;
  const hasShutters = !isWarehouse && character > 0.62;
  const color = HATCH[Math.floor(rnd() * HATCH.length)]!;
  const isHatch = ({ column }: Pick<Pane, "column">) => isWarehouse && column === middle;
  const shape = (floor: number, column: number): Hole => {
    const h = HEIGHTS[Math.min(HEIGHTS.length - 1, floor - 1)]!;
    if (isHatch({ column })) return { w: 1.24, h: 2.1, sill: 0.3, arch: 0.2 };
    return { w: hasShutters ? bay * 0.52 : Math.min(1.2, bay - 0.4), h, sill: 0.42, arch: isWarehouse ? 0.16 : 0 };
  };
  raiseStoreys(site, house, front, { depth: REVEAL, color: trim }, shape, (pane) => {
    if (isHatch(pane)) return hatch(site, pane, color);
    glazePane(site, house, pane, bay);
    surround(site, pane, 0.075, 0.05, WHITE);
    sill(site, pane);
    if (pane.arch === 0) {
      stone.relief(pane.x, pane.y + pane.h + 0.075, pane.w + 0.42, 0.16, 0.035, trim);
      stone.relief(pane.x, pane.y + pane.h + 0.04, 0.2, 0.26, 0.07, trim);
    }
    if (hasShutters) shutters(site, pane, shutter, rnd() < 0.3 ? 0.5 + rnd() * 0.7 : 0);
    if (rnd() < 0.26) planted(site, pane, 0.14, rnd());
  });
  for (let floor = 1; floor < b.floors; floor += 1) {
    const y = DOOR_ZONE + (floor - 1) * STOREY;
    if (character < 0.7) stone.relief(0, y + 0.2, w, 0.09, 0.035, trim);
    if (floor > 1) for (let i = 0; i <= columns; i += 1) wallAnchor(site, Math.max(-w / 2 + 0.24, Math.min(w / 2 - 0.24, i * bay - w / 2)), y - 0.02);
  }
  if (!isStreet || character < 0.8) return;
  balcony(site, 0, DOOR_ZONE + 0.42, bay, 0.6);
  furnish(site, 0, DOOR_ZONE + 0.42, bay, 0.6, rnd);
}
