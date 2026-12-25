import type { RaisedBlock } from "../../world/architecture.ts";
import type { Hall } from "../../world/halls.ts";
import { SIGNS } from "../../world/houseRow.ts";
import { BLANK, type Finish, type Point } from "../../world/masonry.ts";
import { signBand } from "../../world/shopfront.ts";
import { Site } from "../../world/site.ts";
import { layUplights } from "../../world/uplights.ts";
import { angleOf, around, DOOR, facingIn, HOUSE, PORCH, PORTICO, ROTUNDA, SEGMENT, SEGMENTS } from "./rotunda.ts";

const LAMP_STEP = 2.6;
const DOME_ROWS = 6;
const BODY = 6.5;
const LIMESTONE = 0xe2d8c3;
const STONE: Finish = { kind: "stone", color: LIMESTONE, plan: BLANK };
const PLASTER: Finish = { kind: "inside", color: 0xd8c59c, plan: [0, LAMP_STEP, 0, 0] };
const VAULT: Finish = { kind: "inside", color: 0x4f7f8c, plan: [0, 0, 0, 0] };
const COPPER = 0x6fa08f;
const FLOOR = 0x8f5f41;
const TRIM = 0xf1e8d6;
const CLOCK = { half: 0.52, up: 0.62 } as const;
const EDGES = Array.from({ length: SEGMENTS }, (_, i) => angleOf(i) + Math.PI / SEGMENTS);

function vault({ stone }: Site, swell: number, low: number, high: number, finish: Finish, isOutside: boolean): void {
  const { radius, eye } = ROTUNDA;
  const spot = (edge: number, row: number): Point => {
    const angle = (Math.PI / 2) * (row / DOME_ROWS);
    const reach = (eye + (radius - eye) * Math.cos(angle)) / Math.cos(Math.PI / SEGMENTS) + swell;
    return around(edge, reach, low + (high - low) * Math.sin(angle)) as Point;
  };
  for (const edge of EDGES) {
    const next = edge + angleOf(1);
    for (let row = 0; row < DOME_ROWS; row += 1) {
      const [a, b, c, d] = [spot(edge, row), spot(next, row), spot(next, row + 1), spot(edge, row + 1)];
      if (isOutside) stone.quad(a, b, c, d, finish.kind, finish.color, finish.plan);
      else stone.quad(b, a, d, c, finish.kind, finish.color, finish.plan);
    }
  }
}

function raiseRoom(site: Site): void {
  const { stone } = site;
  const { radius, out, spring, crown } = ROTUNDA;
  for (let i = 0; i < SEGMENTS; i += 1) {
    const [x, , z] = around(angleOf(i), radius);
    const wall = { x0: -SEGMENT / 2, x1: SEGMENT / 2, y0: 0, y1: spring };
    stone.within(x, 0, z, facingIn(angleOf(i)), () => stone.pierced(wall, i === 0 ? [{ x: 0, y: 0, w: PORCH.half * 2, h: PORCH.height }] : [], PLASTER, null));
  }
  vault(site, 0, spring, crown, VAULT, false);
  const [reach, inner] = [radius + 0.3, out + radius];
  stone.quad([-reach, 0, out + reach], [reach, 0, out + reach], [reach, 0, out - reach], [-reach, 0, out - reach], "planks", FLOOR, [LAMP_STEP, LAMP_STEP, 1, 0]);
  const { half, height } = PORCH;
  stone.quad([-half, 0, HOUSE.front], [half, 0, HOUSE.front], [half, 0, inner], [-half, 0, inner], "tiles", 0xb9a582, [LAMP_STEP, LAMP_STEP, 1, 0]);
  stone.quad([-half, height, inner], [half, height, inner], [half, height, HOUSE.front], [-half, height, HOUSE.front], VAULT.kind, VAULT.color, VAULT.plan);
  const deep = (HOUSE.front - inner) / 2;
  for (const side of [-1, 1]) stone.within(side * half, 0, inner + deep, (-side * Math.PI) / 2, () => stone.upright(-deep, deep, 0, height, 0, PLASTER));
  stone.within(0, 0, HOUSE.front, Math.PI, () => stone.pierced({ x0: -half, x1: half, y0: 0, y1: height }, [DOOR], PLASTER, null));
}

function raiseRoof({ stone, shade }: Site): void {
  const toEdge = (angle: number) => (HOUSE.half + 0.1) / Math.max(Math.abs(Math.sin(angle)), Math.abs(Math.cos(angle)));
  for (const edge of EDGES) {
    const next = edge + angleOf(1);
    const inside = ROTUNDA.radius + 0.1;
    const [a, b, c, d] = [around(edge, toEdge(edge), BODY), around(next, toEdge(next), BODY), around(next, inside, BODY), around(edge, inside, BODY)] as Point[];
    stone.quad(a!, b!, c!, d!, "gravel", 0x9c9484);
    const [e, f] = [around(edge, ROTUNDA.radius + 0.42, BODY), around(next, ROTUNDA.radius + 0.42, BODY)] as Point[];
    const [g, h] = [around(next, ROTUNDA.radius + 0.42, BODY + 0.75), around(edge, ROTUNDA.radius + 0.42, BODY + 0.75)] as Point[];
    stone.quad(e!, f!, g!, h!, STONE.kind, STONE.color, BLANK);
  }
  const { half } = HOUSE;
  const back = -HOUSE.depth;
  shade.quad([-half, BODY, 0], [half, BODY, 0], [half, BODY, back], [-half, BODY, back], "plain", 0);
  for (const side of [-half, half]) shade.quad([side, 0, 0], [side, 0, back], [side, BODY, back], [side, BODY, 0], "plain", 0);
  shade.quad([-half, 0, back], [half, 0, back], [half, BODY, back], [-half, BODY, back], "plain", 0);
  shade.quad([-half, DOOR.h, 0], [half, DOOR.h, 0], [half, BODY, 0], [-half, BODY, 0], "plain", 0);
}

function raiseFront(site: Site): void {
  const { stone } = site;
  const { half } = HOUSE;
  const { out, height } = PORTICO;
  stone.pierced({ x0: -half, x1: half, y0: -0.4, y1: BODY }, [DOOR], STONE, { depth: -HOUSE.front, color: TRIM });
  stone.lining(DOOR, 0.2, 0.12, TRIM);
  for (const x of [-4.2, 4.2]) {
    stone.relief(x, 1.1, 1.3, 2.6, 0.05, 0x51616b);
    stone.lining({ x, y: 1.1, w: 1.3, h: 2.6 }, 0.16, 0.12, TRIM);
  }
  for (const [step, rise] of [-0.12, -0.26, -0.4].entries()) stone.box(0, rise - 0.3, out / 2 + 0.1, 11.6 + step * 0.7, 0.3, out + 0.5 + step * 0.7, 0xcfc5b0);
  for (const x of PORTICO.columns) {
    stone.box(x, -0.12, out, PORTICO.plinth, 0.16, PORTICO.plinth, TRIM);
    stone.tube(x, 0.04, out, height - 0.4, 0.31, 0.25, 12, TRIM, false);
    stone.box(x, height - 0.36, out, 0.74, 0.16, 0.74, TRIM);
  }
  stone.box(0, height - 0.2, out / 2, 11.7, 0.95, out + 0.8, LIMESTONE);
  stone.box(0, height + 0.75, out / 2 + 0.05, 12, 0.14, out + 1.1, TRIM);
  signBand(site, SIGNS.indexOf("LIBRARY"), 0, height - 0.08, 6.4, 0.72, out + 0.55, 0x3a4a58);
  const [foot, peak] = [height + 0.89, height + 2.35];
  const [near, far] = [out + 0.4, 0];
  stone.quad([-5.9, foot, near], [5.9, foot, near], [0, peak, near], [0, peak, near], "plain", LIMESTONE);
  stone.upright(-CLOCK.half, CLOCK.half, foot + CLOCK.up - CLOCK.half, foot + CLOCK.up + CLOCK.half, near + 0.02, { kind: "clock", color: 0xffffff });
  for (const side of [-1, 1]) {
    const [a, b, c, d]: Point[] = [[side * 6.05, foot, near + 0.15], [side * 6.05, foot, far], [0, peak + 0.06, far], [0, peak + 0.06, near + 0.15]];
    if (side > 0) stone.quad(a!, b!, c!, d!, "slate", COPPER, [1, 1, 0, 0.3]);
    else stone.quad(b!, a!, d!, c!, "slate", COPPER, [1, 1, 0, 0.3]);
  }
  stone.relief(0, BODY - 0.16, half * 2 + 0.3, 0.24, 0.24, TRIM, -0.08);
}

function raiseLantern({ stone }: Site): void {
  const [x, , z] = around(0, 0);
  stone.tube(x, BODY + 3.05, z, 0.9, 0.95, 0.95, 12, 0xffe6b0, false);
  stone.tube(x, BODY + 3.9, z, 0.65, 1.1, 0.05, 12, COPPER);
  stone.tube(x, BODY + 4.5, z, 0.7, 0.05, 0.02, 6, 0xc79a4b);
}

export function raiseLibrary({ x, y, z, rotY, building }: Hall): RaisedBlock {
  const site = new Site();
  const { stone, glass, shade } = site;
  site.clear(x, z);
  site.stance.stand(x, y, z, rotY);
  stone.lightAtNight("homely");
  raiseRoom(site);
  stone.lightAtNight("floodlit");
  stone.walls(-HOUSE.half, HOUSE.half, -HOUSE.depth, 0, -0.4, BODY, null, STONE, STONE);
  raiseFront(site);
  layUplights(site, building);
  raiseRoof(site);
  vault(site, 0.35, BODY + 0.75, BODY + 3.1, { kind: "slate", color: COPPER, plan: [1, 1, 0, 0.3] }, true);
  raiseLantern(site);
  return { x, z, stone: stone.pack(), glass: glass.outline(), shade: shade.outline(), outdoors: [] };
}
