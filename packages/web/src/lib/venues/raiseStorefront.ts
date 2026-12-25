import type { RaisedBlock } from "../world/architecture.ts";
import type { Hall } from "../world/halls.ts";
import type { Lot } from "../world/houses/house.ts";
import { raiseHouse } from "../world/houses.ts";
import { BLANK, type Finish, fromLeft, type Masonry, type Opening, type Point } from "../world/masonry.ts";
import type { Building } from "../world/plan.ts";
import { signBand } from "../world/shopfront.ts";
import { SHOP } from "../world/shopPlan.ts";
import { DOOR_ZONE, Site } from "../world/site.ts";
import { type Storefront, THICK } from "./storefront.ts";

const LAMP_STEP = 2.4;
const PANES = 1.1;
const TRANSOM = 0.42;
const STEP = 0xb9ae9c;
const HONEY = 0xffc878;
const SIGN = { y: 2.5, h: 0.5, lamps: 4 } as const;

export interface Look {
  readonly walls: number;
  readonly dado: { readonly high: number; readonly color: number };
  readonly trim: number;
  readonly ceiling: number;
  readonly beams: number;
  readonly under: { readonly depth: number; readonly color: number };
  readonly joinery: number;
  readonly frame: number;
}

const lineOf = (openings: readonly Opening[], low: number, high: number): Opening[] =>
  openings.map(({ y, h, ...opening }) => ({ ...opening, y: Math.max(y, low), h: Math.min(y + h, high) - Math.max(y, low) }));

function lineWall({ stone }: Site, { walls, dado, trim }: Look, [x, z, turn]: readonly [number, number, number], reach: number, height: number, openings: readonly Opening[]): void {
  stone.within(x, 0, z, turn, () => {
    stone.pierced({ x0: -reach, x1: reach, y0: 0, y1: dado.high }, lineOf(openings, 0, dado.high), { kind: "planks", color: dado.color, plan: [LAMP_STEP, 4, 0, 0] }, null);
    stone.pierced({ x0: -reach, x1: reach, y0: dado.high, y1: height }, lineOf(openings, dado.high, height), { kind: "inside", color: walls, plan: [0, LAMP_STEP, 0, 0] }, null);
    for (const opening of openings) stone.lining(opening, 0.08, 0.03, trim);
    stone.relief(0, height - 0.5, reach * 2, 0.08, 0.05, trim);
    if (openings.length > 0) return;
    stone.relief(0, 0, reach * 2, 0.12, 0.03, dado.color);
    stone.relief(0, dado.high - 0.02, reach * 2, 0.06, 0.05, trim);
  });
}

function lineRoom(site: Site, { room: { w, d, height } }: Storefront, look: Look, openings: readonly Opening[]): void {
  const { stone } = site;
  const [half, middle] = [w / 2, -d / 2];
  lineWall(site, look, [0, 0, Math.PI], half, height, openings.map(({ x, ...opening }) => ({ ...opening, x: -x })).toSorted(fromLeft));
  lineWall(site, look, [0, -d, 0], half, height, []);
  for (const side of [-1, 1]) lineWall(site, look, [side * half, middle, (-side * Math.PI) / 2], d / 2, height, []);
  const lay = (up: number, color: number) => stone.quad([-half, up, 0], [half, up, 0], [half, up, -d], [-half, up, -d], "inside", color, BLANK);
  lay(height, look.ceiling);
  lay(-look.under.depth, look.under.color);
  for (let i = 0; i < look.beams; i += 1) stone.box((i - (look.beams - 1) / 2) * (w / look.beams), height - 0.24, middle, 0.16, 0.24, d, look.trim);
}

function glazeWindow({ stone, glass }: Site, { x, y, w, h }: Opening, frame: number): void {
  const [z, bars] = [-THICK / 2, Math.round(w / PANES)];
  for (let i = 0; i <= bars; i += 1) stone.box(x + (i / bars - 0.5) * (w - 0.06), y, z, 0.06, h, 0.08, frame);
  for (const up of [0, h - TRANSOM, h - 0.06]) stone.box(x, y + up, z, w, 0.06, 0.08, frame);
  stone.relief(x, y - 0.08, w + 0.16, 0.08, 0.12, frame);
  glass.upright(x - w / 2, x + w / 2, y, y + h, z, { kind: "plain", color: 0xffffff });
}

function raiseGround(site: Site, { w, sign }: Building, { joinery, frame }: Look, openings: readonly Opening[]): void {
  const { stone } = site;
  const base: Finish = { kind: "plain", color: joinery, plan: BLANK };
  stone.pierced({ x0: -w / 2, x1: w / 2, y0: 0, y1: DOOR_ZONE }, openings, base, { depth: THICK, color: frame });
  for (const opening of openings) {
    const { x, y, w: wide } = opening;
    if (y > SHOP.floor) {
      glazeWindow(site, opening, frame);
      const panels = Math.round(wide / PANES);
      for (let i = 0; i < panels; i += 1) stone.relief(x + ((i + 0.5) / panels - 0.5) * wide, 0.12, wide / panels - 0.16, y - 0.3, 0.035, frame);
    } else stone.relief(x, 0, wide, SHOP.floor, 0.34, STEP, -THICK);
    for (const side of [-1, 1]) {
      stone.relief(x + side * (wide / 2 + 0.13), 0, 0.2, 0.42, 0.12, frame);
      stone.relief(x + side * (wide / 2 + 0.13), 0.42, 0.14, SIGN.y - 0.42, 0.07, frame);
    }
  }
  signBand(site, sign, 0, SIGN.y, w - 0.4, SIGN.h, 0.12, joinery);
  stone.relief(0, DOOR_ZONE - 0.1, w + 0.12, 0.13, 0.3, frame);
  for (let i = 0; i < SIGN.lamps; i += 1) {
    const x = ((i + 0.5) / SIGN.lamps - 0.5) * w;
    stone.beam([x, DOOR_ZONE + 0.02], [x, DOOR_ZONE + 0.1], 0.04, 0.5, frame);
    stone.box(x, DOOR_ZONE - 0.08, 0.5, 0.2, 0.1, 0.2, HONEY, "lamp");
  }
}

export function disc(stone: Masonry, [x, y, z]: Point, [inner, outer]: readonly [number, number], color: number, [from, to]: readonly [number, number] = [0, Math.PI * 2], steps = 32): void {
  const spot = (step: number, radius: number): Point => {
    const angle = from + ((to - from) * step) / steps;
    return [x + Math.cos(angle) * radius, y + Math.sin(angle) * radius, z];
  };
  for (let i = 0; i < steps; i += 1) stone.quad(spot(i, inner), spot(i, outer), spot(i + 1, outer), spot(i + 1, inner), "plain", color);
}

export function raiseStorefront(front: Storefront, look: Look, dress: (site: Site) => void): (hall: Hall, lot: Lot) => RaisedBlock {
  const openings = [front.door, ...front.windows].toSorted(fromLeft);
  const fromStreet = openings.map(({ y, h, ...opening }) => ({ ...opening, y: y > 0 ? y + SHOP.floor : 0, h: y > 0 ? h : h + SHOP.floor }));
  const { w, d } = front.room;
  return ({ x, y, z, building }, lot) => {
    const site = new Site();
    const { stone, glass, shade } = site;
    site.clear(x, z);
    site.open(building, y);
    stone.lightAtNight("homely");
    lineRoom(site, front, look, openings);
    const house = { ...building, w: w + THICK * 2, d: d + THICK * 2 };
    site.within(0, -SHOP.floor, THICK, 0, () => raiseHouse(site, house, lot, () => {
      raiseGround(site, house, look, fromStreet);
      dress(site);
    }));
    return { x, z, stone: stone.pack(), glass: glass.outline(), shade: shade.outline(), outdoors: site.outdoors };
  };
}
