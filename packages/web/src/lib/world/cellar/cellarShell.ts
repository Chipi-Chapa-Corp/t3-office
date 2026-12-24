import type { RaisedBlock } from "../architecture.ts";
import type { Finish } from "../masonry.ts";
import { SHOP } from "../shopPlan.ts";
import { Site } from "../site.ts";
import { type Cellar, HATCH, LAWN_OVER_FLOOR, STAIRS, WELL, WELL_WIDTH } from "./cellarPlan.ts";

const DADO = 1.08;
const CEILING = SHOP.height - SHOP.floor;
const CUT = SHOP.cut - SHOP.floor;
const SAGE = 0x86a08f;
const LIME = 0xe4ddcf;
const FLOOR = 0x8f9893;
const SOFFIT = 0xc3bcae;
const STEEL = 0x5d6570;
const TRIM_OUT = 0.008;
const CUT_EDGE = 0x3a3230;
const LAMP_STEP = 2.4;
const EARTH = { reach: 5, top: CEILING + 0.02 } as const;
const PAINTED_BRICK = 3;
const SOIL = { color: 0x4b3c33, aside: 0.07, behind: 0.36, ahead: 2.12, spare: 3 } as const;

const lit = (color: number): Finish => ({ kind: "inside", color, plan: [PAINTED_BRICK, LAMP_STEP, 0, 0] });

function lineWalls({ stone }: Site, { halfWidth, back }: Cellar): void {
  const { front } = SHOP;
  const [depth, middle] = [front - back, (front + back) / 2];
  const half = depth / 2;
  const hatch = { x: middle - HATCH.out, y: 0, w: HATCH.width, h: HATCH.height };
  const sides = [
    { x: 0, z: back, turn: 0, reach: halfWidth, openings: [] },
    { x: 0, z: front, turn: Math.PI, reach: halfWidth, openings: [] },
    { x: -halfWidth, z: middle, turn: Math.PI / 2, reach: half, openings: [] },
    { x: halfWidth, z: middle, turn: -Math.PI / 2, reach: half, openings: [{ ...hatch, x: -hatch.x }] },
  ];
  for (const { x, z, turn, reach, openings } of sides) {
    stone.within(x, 0, z, turn, () => {
      const above = openings.map((opening) => ({ ...opening, y: DADO, h: opening.h - DADO }));
      const below = openings.map((opening) => ({ ...opening, h: DADO }));
      stone.pierced({ x0: -reach, x1: reach, y0: 0, y1: DADO }, below, lit(SAGE), null);
      stone.pierced({ x0: -reach, x1: reach, y0: DADO, y1: CEILING }, above, lit(LIME), null);
      const [left, right] = openings.length > 0 ? [hatch.x * -1 - hatch.w / 2, hatch.x * -1 + hatch.w / 2] : [0, 0];
      for (const [from, to] of [[-reach, left], [right, reach]] as const) {
        stone.relief((from + to) / 2, 0, to - from, 0.1, TRIM_OUT, STEEL);
        stone.relief((from + to) / 2, DADO - 0.02, to - from, 0.045, TRIM_OUT, STEEL);
      }
    });
  }
}

function digSoil({ stone }: Site, { building: { w }, back }: Cellar): void {
  const { aside, behind, ahead, spare, color } = SOIL;
  const [side, rear] = [w / 2 + aside, back - SHOP.wall - behind];
  const banks = [
    [[-side, ahead], [-side, rear]],
    [[-side - spare, rear], [side + spare, rear]],
    [[side, rear], [side, -WELL.length - STAIRS.wall]],
    [[side + spare, ahead], [-side - spare, ahead]],
  ] as const;
  for (const [[ax, az], [bx, bz]] of banks) stone.quad([ax, 0, az], [bx, 0, bz], [bx, LAWN_OVER_FLOOR, bz], [ax, LAWN_OVER_FLOOR, az], "plain", color);
}

export function raiseCellar(cellar: Cellar): RaisedBlock {
  const { x, y, z, rotY, halfWidth, back, building } = cellar;
  const { front } = SHOP;
  const site = new Site();
  const { stone, glass, shade } = site;
  site.clear(x, z);
  site.stance.stand(x, y, z, rotY);
  lineWalls(site, cellar);
  digSoil(site, cellar);
  const [x0, x1, half] = [-halfWidth, halfWidth, building.w / 2];
  stone.quad([x0, 0, front], [x1, 0, front], [x1, 0, back], [x0, 0, back], "tiles", FLOOR, [LAMP_STEP, LAMP_STEP, 1, 0]);
  stone.quad([x0, CEILING, front], [x1, CEILING, front], [x1, CEILING, back], [x0, CEILING, back], "inside", SOFFIT, [0, 0, 0, 0]);
  const rim = back - SHOP.wall;
  for (const side of [-1, 1]) stone.quad([side * halfWidth, CUT, 0], [side * half, CUT, 0], [side * half, CUT, rim], [side * halfWidth, CUT, rim], "plain", CUT_EDGE);
  for (const [from, to] of [[0, front], [back, rim]] as const) stone.quad([x0, CUT, from], [x1, CUT, from], [x1, CUT, to], [x0, CUT, to], "plain", CUT_EDGE);
  const { reach, top } = EARTH;
  shade.quad([-half - reach, top, reach], [half, top, reach], [half, top, back - reach], [-half - reach, top, back - reach], "plain", 0);
  shade.quad([half + WELL_WIDTH, top, reach], [half + WELL_WIDTH + reach, top, reach], [half + WELL_WIDTH + reach, top, back - reach], [half + WELL_WIDTH, top, back - reach], "plain", 0);
  return { x, z, stone: stone.pack(), glass: glass.outline(), shade: shade.outline(), outdoors: [] };
}
