import { type House, REVEAL } from "./house.ts";
import { BLANK, type Finish, fromLeft, type Opening } from "../masonry.ts";
import { alcoveBehind } from "./bays.ts";
import { planGround, STEP, type Stoop } from "./groundPlan.ts";
import { BRASS, houseNumber, IRON, pediment, planted, sill, surround, WHITE } from "./ornaments.ts";
import { DOOR_ZONE, type Site } from "../site.ts";

export const LEAF_HEIGHT = 2.02;
export const BELLS = { aside: 0.42, y: 1.12 } as const;

export function doorLeaf({ stone }: Site, { x, y, w }: Opening, z: number, color: number): void {
  stone.upright(x - w / 2, x + w / 2, y, y + LEAF_HEIGHT, z, { kind: "plain", color });
  for (const side of [-1, 1]) for (const [from, tall] of [[0.14, 0.62], [0.96, 0.88]] as const) stone.relief(x + side * w * 0.23, y + from, w * 0.32, tall, 0.03, color, z);
  stone.relief(x, y + 0.84, w * 0.28, 0.05, 0.05, BRASS, z);
  stone.relief(x + w / 2 - 0.12, y + 0.96, 0.07, 0.07, 0.09, BRASS, z);
}

function flight({ stone }: Site, { x, halfWidth, front, top }: Stoop): void {
  const steps = Math.round(front / STEP.tread);
  for (let i = 0; i < steps; i += 1) {
    const deep = front - i * STEP.tread;
    stone.box(x, (top * i) / steps, deep / 2, halfWidth * 2, top / steps, deep, i % 2 ? 0xbfb5a3 : 0xb3a997);
  }
  if (steps < 3) return;
  for (const side of [-1, 1]) {
    const at = x + side * (halfWidth - 0.06);
    stone.box(at, top / steps, front - 0.07, 0.05, 0.95, 0.05, IRON);
    stone.box(at, top, 0.06, 0.05, 0.95, 0.05, IRON);
    stone.quad([at, top / steps + 0.86, front - 0.05], [at, top + 0.86, 0.04], [at, top + 0.93, 0.04], [at, top / steps + 0.93, front - 0.05], "plain", IRON);
    stone.tube(at, top / steps + 0.95, front - 0.07, 0.07, 0.04, 0.02, 6, BRASS);
  }
}

function entrance(site: Site, house: House, door: Opening, stoop: Stoop): void {
  const { stone, trim } = site;
  const { x, y, w, h } = door;
  const { rnd, joinery, b, lot } = house;
  const top = y + h;
  site.keepClear(door, 0);
  flight(site, stoop);
  if (!b.address) doorLeaf(site, door, -REVEAL, joinery);
  stone.relief(x, y + LEAF_HEIGHT, w, 0.07, 0.06, WHITE, -REVEAL);
  site.glaze({ x, y: y + 2.09, w, h: h - 2.09 }, -REVEAL, { width: 1.6, sill: 0, seed: rnd() }, "single", WHITE);
  for (const side of [-1, 1]) {
    stone.relief(x + side * (w / 2 + 0.13), y, 0.18, h + 0.02, 0.11, trim);
    stone.relief(x + side * (w / 2 + 0.13), top - 0.02, 0.24, 0.1, 0.17, trim);
  }
  if (b.style === "canal" || b.style === "deco" || b.style === "loft") stone.relief(x, top + 0.08, w + 0.7, 0.16, 0.3, trim);
  else {
    stone.relief(x, top + 0.08, w + 0.7, 0.12, 0.3, trim);
    pediment(site, x, top + 0.2, w / 2 + 0.3, 0.3, 0.3);
  }
  site.hang("wall_lantern", x - w / 2 - 0.44, y + 1.85, 0);
  if (b.address) return;
  houseNumber(site, lot.number, x, y + 1.42, -REVEAL);
  stone.relief(x + w / 2 + BELLS.aside, y + BELLS.y, 0.11, 0.24, 0.025, BRASS);
  for (let i = 0; i < b.floors; i += 1) stone.relief(x + w / 2 + BELLS.aside, y + BELLS.y + 0.03 + i * 0.045, 0.03, 0.025, 0.035, WHITE);
  stone.relief(x - w / 2 - 0.44, y + 1.0, 0.3, 0.36, 0.09, 0x2f4468);
}

function passage(site: Site, { b }: House, gate: Opening): void {
  const { stone, trim } = site;
  const { x, w, h, arch = 0 } = gate;
  const [x0, x1] = [x - w / 2, x + w / 2];
  site.keepClear(gate, 0);
  const plaster: Finish = { kind: "stucco", color: 0xd9cdb8, plan: BLANK };
  for (const side of [x0, x1]) stone.quad([side, 0, 0], [side, 0, -b.d], [side, h, -b.d], [side, h, 0], plaster.kind, plaster.color, plaster.plan);
  stone.quad([x0, h, 0], [x1, h, 0], [x1, h, -b.d], [x0, h, -b.d], "plain", 0xc9bca6);
  stone.quad([x0, 0.02, 0], [x1, 0.02, 0], [x1, 0.02, -b.d], [x0, 0.02, -b.d], "gravel", 0xa89d8b);
  for (let i = 1; i < 4; i += 1) for (const side of [-1, 1]) stone.within(x + (side * w) / 2, 0, (-b.d * i) / 4, (-side * Math.PI) / 2, () => stone.relief(0, 0, 0.3, h, 0.08, trim));
  stone.box(x, h - 0.5, -b.d / 2, 0.22, 0.3, 0.22, 0xffc878, "lamp");
  surround(site, { ...gate, arch }, 0.2, 0.09);
  stone.relief(x, h - 0.04, 0.32, 0.42, 0.16, trim);
  const open = h - arch;
  for (const side of [-1, 1]) {
    stone.quad([x, 0.04, -0.05], [x + (side * w) / 2, 0.04, -0.05], [x + (side * w) / 2, open, -0.05], [x, open, -0.05], "rail", IRON);
    stone.box(x + side * 0.03, 0.02, -0.05, 0.05, open, 0.05, IRON);
  }
  stone.box(x, 1.05, -0.05, w, 0.05, 0.05, IRON);
  for (const [dx, dz, asset] of [[-0.75, -1.1, "small_plant"], [0.4, -2.4, "cherry"]] as const) site.hang(asset, x + dx, 0, -b.d + dz, asset === "cherry" ? 0.7 : 1, dx * 4);
}

export function groundFloor(site: Site, house: House, base: Finish): void {
  const { b, rnd, sash, glazing } = house;
  const { w } = b;
  const { stone, trim } = site;
  const { door, stoop, windows, bay, gate } = planGround(b);
  stone.pierced({ x0: -w / 2, x1: w / 2, y0: 0, y1: DOOR_ZONE }, [door, ...windows, ...(gate ? [gate] : []), ...(bay ? [alcoveBehind(bay, stoop.top)] : [])].toSorted(fromLeft), base, { depth: REVEAL, color: trim });
  if (gate) passage(site, house, gate);
  entrance(site, house, door, stoop);
  for (const opening of windows) {
    site.glaze(opening, -REVEAL, { width: 2.8, sill: 0.9, seed: rnd() }, glazing, sash);
    surround(site, opening, 0.1, 0.05);
    sill(site, opening);
    if (rnd() < 0.42) planted(site, opening, 0.12, rnd());
    if (b.style === "canal" || b.style === "boulevard") cellarLight(site, opening.x);
  }
  let from = -w / 2;
  for (const { x, w: gap } of [door, ...(gate ? [gate] : [])].toSorted((p, q) => p.x - q.x).concat({ x: w / 2, y: 0, w: 0, h: 0 })) {
    const to = x - gap / 2 - (gap > 0 ? 0.22 : 0);
    if (to - from > 0.05) stone.relief((from + to) / 2, 0, to - from, 0.42, 0.06, 0xa89d8b);
    from = x + gap / 2 + 0.22;
  }
  stone.relief(0, DOOR_ZONE - 0.1, w + 0.06, 0.16, 0.14, trim);
}

function cellarLight({ stone }: Site, x: number): void {
  stone.relief(x, 0.1, 0.78, 0.24, 0.075, 0x4a4d55);
  stone.upright(x - 0.33, x + 0.33, 0.13, 0.31, 0.08, { kind: "rail", color: 0x15181d });
}
