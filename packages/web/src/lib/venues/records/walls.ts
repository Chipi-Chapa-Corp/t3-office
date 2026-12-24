import type { RaisedBlock } from "../../world/architecture.ts";
import { BLANK, type Finish, fromLeft, type Opening } from "../../world/masonry.ts";
import type { Stance } from "../../world/plan.ts";
import { OAK, WALNUT } from "../../world/shopJoinery.ts";
import { Site } from "../../world/site.ts";
import { raiseFront } from "./front.ts";
import { DOOR, PIT, ROOM, THICK, WINDOWS } from "./sizes.ts";

const DADO = 1.05;
const FRIEZE = 3.68;
const PLASTER = 0x2f5a63;
const TRIM = 0xe9d8b8;
const CEILING = 0x4a3a33;
const BEAMS = 5;
const PARAPET = 1.3;
const ROOF = ROOM.height + 0.3;
const SKYLIGHT = { half: 1.2, high: 0.4 } as const;
const BRICK: Finish = { kind: "brick", color: 0x7d4638, plan: BLANK };
const OUTER = { half: ROOM.w / 2 + THICK, back: -ROOM.d - THICK, top: ROOF + PARAPET } as const;
const OPENINGS: readonly Opening[] = [DOOR, ...WINDOWS].toSorted(fromLeft);

const plaster: Finish = { kind: "inside", color: PLASTER, plan: BLANK };
const planks: Finish = { kind: "planks", color: 0x5d4030, plan: BLANK };

function lineWall({ stone }: Site, x: number, z: number, turn: number, reach: number, openings: readonly Opening[]): void {
  stone.within(x, 0, z, turn, () => {
    stone.pierced({ x0: -reach, x1: reach, y0: 0, y1: DADO }, openings.map((opening) => ({ ...opening, h: DADO - opening.y })), planks, null);
    stone.pierced({ x0: -reach, x1: reach, y0: DADO, y1: ROOM.height }, openings.map(({ y, h, ...opening }) => ({ ...opening, y: DADO, h: y + h - DADO })), plaster, null);
    for (const { x: across, y, w, h } of openings) stone.lining({ x: across, y, w, h }, 0.08, 0.03, TRIM);
    stone.relief(0, FRIEZE, reach * 2, 0.08, 0.05, TRIM);
    if (openings.length > 0) return;
    stone.relief(0, 0, reach * 2, 0.12, 0.03, 0x2b3038);
    stone.relief(0, DADO - 0.02, reach * 2, 0.06, 0.05, OAK);
  });
}

function lineInside(site: Site): void {
  const { stone } = site;
  const [half, middle] = [ROOM.w / 2, -ROOM.d / 2];
  lineWall(site, 0, 0, Math.PI, half, OPENINGS.map(({ x, ...opening }) => ({ ...opening, x: -x })).toSorted(fromLeft));
  lineWall(site, 0, -ROOM.d, 0, half, []);
  for (const side of [-1, 1]) lineWall(site, side * half, middle, (-side * Math.PI) / 2, ROOM.d / 2, []);
  stone.quad([-half, ROOM.height, 0], [half, ROOM.height, 0], [half, ROOM.height, -ROOM.d], [-half, ROOM.height, -ROOM.d], "inside", CEILING, BLANK);
  for (let i = 0; i < BEAMS; i += 1) stone.box((i - (BEAMS - 1) / 2) * 2, ROOM.height - 0.24, middle, 0.16, 0.24, ROOM.d, WALNUT);
  stone.quad([-half, -PIT.depth - 0.1, 0], [half, -PIT.depth - 0.1, 0], [half, -PIT.depth - 0.1, -ROOM.d], [-half, -PIT.depth - 0.1, -ROOM.d], "plain", 0x2a211d);
}

function raiseRoof({ stone }: Site): void {
  const { half, back, top } = OUTER;
  const deep = THICK - back;
  stone.quad([-half, ROOF, THICK], [half, ROOF, THICK], [half, ROOF, back], [-half, ROOF, back], "gravel", 0x6d6a66, BLANK);
  for (const side of [-1, 1]) stone.box(side * (half - 0.1), ROOF, (THICK + back) / 2, 0.21, PARAPET + 0.02, deep, 0x8d5445, "brick", "plain");
  for (const z of [THICK - 0.1, back + 0.1]) stone.box(0, ROOF, z, half * 2, PARAPET, 0.2, 0x8d5445, "brick", "plain");
  stone.box(PIT.x, ROOF, PIT.z, SKYLIGHT.half * 2, SKYLIGHT.high, SKYLIGHT.half * 2, TRIM, "plain", "lamp");
  for (const across of [-0.4, 0.4]) stone.box(PIT.x + across, ROOF + SKYLIGHT.high, PIT.z, 0.05, 0.04, SKYLIGHT.half * 2, 0x2b3038);
  stone.tube(-3.9, ROOF, -10.4, 1.9, 0.16, 0.16, 10, 0x8f979c);
  stone.tube(-3.9, ROOF + 1.95, -10.4, 0.16, 0.26, 0.05, 10, 0x6f777c);
  stone.box(3.6, ROOF, -4, 1.3, 0.8, 1, 0xa9b0b2);
  stone.tube(3.6, ROOF + 0.8, -4, 0.06, 0.36, 0.36, 12, 0x3a3f44);
}

function castShade({ shade }: Site): void {
  const { half, back, top } = OUTER;
  shade.quad([-half, ROOF, THICK], [half, ROOF, THICK], [half, ROOF, back], [-half, ROOF, back], "plain", 0);
  for (const side of [-half, half]) shade.quad([side, 0, THICK], [side, 0, back], [side, top, back], [side, top, THICK], "plain", 0);
  shade.quad([-half, 0, back], [half, 0, back], [half, top, back], [-half, top, back], "plain", 0);
  shade.pierced({ x0: -half, x1: half, y0: 0, y1: top, z: THICK }, OPENINGS, { kind: "plain", color: 0 }, null);
}

export function raiseRecordHall({ x, y, z, rotY }: Stance): RaisedBlock {
  const site = new Site();
  const { stone, glass, shade } = site;
  site.clear(x, z);
  site.stance.stand(x, y, z, rotY);
  stone.lightAtNight("homely");
  lineInside(site);
  for (const { x: across, y: foot, w, h } of WINDOWS) glass.upright(across - w / 2, across + w / 2, foot, foot + h, THICK / 2, { kind: "plain", color: 0xffffff });
  stone.walls(-OUTER.half, OUTER.half, OUTER.back, THICK, 0, OUTER.top, null, BRICK, BRICK);
  raiseRoof(site);
  site.within(0, 0, THICK, 0, () => raiseFront(site, OPENINGS, OUTER, BRICK));
  castShade(site);
  return { x, z, stone: stone.pack(), glass: glass.outline(), shade: shade.outline(), outdoors: [] };
}
