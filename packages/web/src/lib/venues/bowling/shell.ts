import type { RaisedBlock } from "../../world/architecture.ts";
import { type Finish, fromLeft, type Opening } from "../../world/masonry.ts";
import type { Stance } from "../../world/plan.ts";
import { Site } from "../../world/site.ts";
import { AISLE, DOOR, FOUL_LINE, HALL, LANES, MASK, STEPS, THICK, WINDOW } from "./hall.ts";
import { OUTER, raiseOutside } from "./outside.ts";
import { TIMBER, TONE } from "./palette.ts";

const LAMP_STEP = 2.05;
const DADO = 1.12;
const WALL = 0x4a7c8c;
const CEILING = 0x2f4a66;
const TERRAZZO = 0xb9836d;
const CARPET = 0x24406a;
const PIT = 0.17;
const EDGE_OF_LANES = 0.9;

const plaster: Finish = { kind: "inside", color: WALL, plan: [0, LAMP_STEP, 0, 0] };
const planks: Finish = { kind: "planks", color: TIMBER.walnut, plan: [LAMP_STEP, 4, 0, 0] };

function line({ stone }: Site, x: number, z: number, turn: number, reach: number, floor: number, openings: readonly Opening[]): void {
  stone.within(x, 0, z, turn, () => {
    const dado = floor + DADO;
    stone.pierced({ x0: -reach, x1: reach, y0: floor, y1: dado }, openings.map((opening) => ({ ...opening, h: Math.min(opening.h, dado - opening.y) })).filter(({ h }) => h > 0), planks, null);
    stone.pierced({ x0: -reach, x1: reach, y0: dado, y1: HALL.height }, openings.map((opening) => ({ ...opening, y: Math.max(opening.y, dado), h: opening.y + opening.h - Math.max(opening.y, dado) })), plaster, null);
    for (const opening of openings) stone.pierced({ x0: opening.x - opening.w / 2, x1: opening.x + opening.w / 2, y0: opening.y, y1: opening.y + opening.h }, [opening], plaster, { depth: THICK, color: TIMBER.honey });
    if (openings.length === 0) stone.relief(0, dado - 0.03, reach * 2, 0.06, 0.03, TIMBER.honey);
  });
}

export function raiseHall({ x, y, z, rotY }: Stance): RaisedBlock {
  const site = new Site();
  const { stone, glass, shade } = site;
  const { halfWidth: w, front, back, gallery, height, drop } = HALL;
  site.clear(x, z);
  stone.lightAtNight("homely");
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
  const lay = (x0: number, x1: number, z0: number, z1: number, up: number, color: number) => stone.quad([x0, up, z1], [x1, up, z1], [x1, up, z0], [x0, up, z0], "inside", color, [0, 0, 0, 0]);
  lay(-w, w, FOUL_LINE, gallery, 0, CARPET);
  lay(-w, AISLE, back, FOUL_LINE, 0, CARPET);
  lay(LANES[3]! + EDGE_OF_LANES, w, back, FOUL_LINE, 0, CARPET);
  lay(AISLE, w, back, FOUL_LINE, -PIT, TONE.ink);
  stone.quad([-w, height, front], [w, height, front], [w, height, back], [-w, height, back], "inside", CEILING, [0, 0, 0, 0]);
  const pane = ({ x: across, y: foot, w: wide, h }: Opening) => glass.upright(across - wide / 2, across + wide / 2, foot, foot + h, front + 0.1, { kind: "plain", color: 0 });
  pane(WINDOW);
  raiseOutside(site, [WINDOW, DOOR].toSorted(fromLeft));
  const { half, back: end, crown } = OUTER;
  shade.quad([-half, crown, 0], [half, crown, 0], [half, crown, end], [-half, crown, end], "plain", 0);
  for (const side of [-half, half]) shade.quad([side, 0, 0], [side, 0, end], [side, crown, end], [side, crown, 0], "plain", 0);
  shade.quad([-half, 0, end], [half, 0, end], [half, crown, end], [-half, crown, end], "plain", 0);
  shade.quad([-half, drop + 2.55, 0], [half, drop + 2.55, 0], [half, crown, 0], [-half, crown, 0], "plain", 0);
  return { x, z, stone: stone.pack(), glass: glass.outline(), shade: shade.outline(), outdoors: [] };
}
