import type { RaisedBlock } from "../../world/architecture.ts";
import type { Finish, Opening } from "../../world/masonry.ts";
import type { Stance } from "../../world/plan.ts";
import { Site } from "../../world/site.ts";
import { AISLE, HALL, MASK, STEPS } from "./hall.ts";
import { TIMBER } from "./palette.ts";

const LAMP_STEP = 2.05;
const DADO = 1.12;
const WALL = 0x4a7c8c;
const CEILING = 0x2f4a66;
const TERRAZZO = 0xb9836d;
const THICK = 0.16;
export const DOOR = { x: -2.3, y: HALL.drop, w: 1.7, h: 2.3 } as const;
export const WINDOW = { x: 1.35, y: HALL.drop + 0.55, w: 4.6, h: 1.95 } as const;

const plaster: Finish = { kind: "inside", color: WALL, plan: [0, LAMP_STEP, 0, 0] };
const planks: Finish = { kind: "planks", color: TIMBER.walnut, plan: [LAMP_STEP, 4, 0, 0] };

function line({ stone }: Site, x: number, z: number, turn: number, reach: number, floor: number, openings: readonly Opening[]): void {
  stone.within(x, 0, z, turn, () => {
    const dado = floor + DADO;
    stone.pierced({ x0: -reach, x1: reach, y0: floor, y1: dado }, openings.map((opening) => ({ ...opening, h: Math.min(opening.h, dado - opening.y) })).filter(({ h }) => h > 0), planks, null);
    stone.pierced({ x0: -reach, x1: reach, y0: dado, y1: HALL.height }, openings.map((opening) => ({ ...opening, y: Math.max(opening.y, dado), h: opening.y + opening.h - Math.max(opening.y, dado) })), plaster, { depth: THICK, color: TIMBER.honey });
    if (openings.length === 0) stone.relief(0, dado - 0.03, reach * 2, 0.06, 0.03, TIMBER.honey);
  });
}

export function raiseHall({ x, y, z, rotY }: Stance): RaisedBlock {
  const site = new Site();
  const { stone, glass, shade } = site;
  const { halfWidth: w, front, back, gallery, height, drop } = HALL;
  site.clear(x, z);
  site.stance.stand(x, y, z, rotY);
  const mirrored = ({ x: across, ...opening }: Opening): Opening => ({ ...opening, x: -across });
  line(site, 0, front, Math.PI, w, drop, [WINDOW, DOOR].map(mirrored));
  line(site, 0, back, 0, w, 0, []);
  for (const side of [-1, 1]) {
    line(site, side * w, (gallery + back) / 2, (-side * Math.PI) / 2, (gallery - back) / 2, 0, []);
    line(site, side * w, (gallery + front) / 2, (-side * Math.PI) / 2, (front - gallery) / 2, drop, []);
  }
  const stairsEnd = STEPS.from + STEPS.width;
  stone.within((stairsEnd + w) / 2, 0, gallery, Math.PI, () => stone.upright(-(w - stairsEnd) / 2, (w - stairsEnd) / 2, 0, drop, 0, planks));
  const lintel = MASK.foot + MASK.height;
  stone.within((AISLE + w) / 2, 0, MASK.out - 0.12, 0, () => stone.upright(-(w - AISLE) / 2, (w - AISLE) / 2, lintel, height, 0, { ...plaster, color: CEILING }));
  stone.quad([-w, drop, front], [w, drop, front], [w, drop, gallery], [-w, drop, gallery], "tiles", TERRAZZO, [LAMP_STEP, 1.85, 1, 0]);
  stone.quad([-w, height, front], [w, height, front], [w, height, back], [-w, height, back], "inside", CEILING, [0, 0, 0, 0]);
  const pane = ({ x: across, y: foot, w: wide, h }: Opening) => glass.upright(across - wide / 2, across + wide / 2, foot, foot + h, front + 0.1, { kind: "plain", color: 0 });
  pane(WINDOW);
  const [out, top] = [w + THICK, height + 0.05];
  shade.quad([-out, top, 0], [out, top, 0], [out, top, back - THICK], [-out, top, back - THICK], "plain", 0);
  for (const side of [-out, out]) shade.quad([side, 0, 0], [side, 0, back - THICK], [side, top, back - THICK], [side, top, 0], "plain", 0);
  shade.quad([-out, 0, back - THICK], [out, 0, back - THICK], [out, top, back - THICK], [-out, top, back - THICK], "plain", 0);
  shade.quad([-out, HALL.drop + 2.55, 0], [out, HALL.drop + 2.55, 0], [out, top, 0], [-out, top, 0], "plain", 0);
  return { x, z, stone: stone.pack(), glass: glass.outline(), shade: shade.outline(), outdoors: [] };
}
