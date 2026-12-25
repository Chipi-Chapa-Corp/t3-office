import { BLANK, type Finish, fromLeft, type Opening } from "../masonry.ts";
import { seeded } from "../random.ts";
import { DOOR_ZONE, type Site, STOREY } from "../site.ts";
import { climb } from "./greenery.ts";
import { type Front, glazePane, type Hole, type House, raiseStoreys } from "./house.ts";
import { balcony, drape, furnish, IRON, ironGate, sill, surround } from "./ornaments.ts";
import { BACK_REVEAL, fitsShed, isReachedFromYard, isYard, planYard, type Shed } from "./yard.ts";
import { raiseYardPerch } from "./yardPerch.ts";

const PIPE = 0x4a4d55;
const METER = 0xb9bcc0;
const ROOFING = 0x4d5a5a;
const WASHING = [0xefe9dc, 0xefe9dc, 0xd9e2e8, 0x7f9fb5, 0x3f5878, 0xc98a7c] as const;
const SHEDS = [0x6b7f6a, 0x7b6046, 0x5d7484, 0x8c5a45] as const;
const BEDROOM: Hole = { w: 0.94, h: 1.34, sill: 0.86, arch: 0 };
const LANDING: Hole = { w: 0.62, h: 1.1, sill: 1.42, arch: 0 };

function backDoor(site: Site, { joinery, sash }: House, door: Opening, seed: number): void {
  const { stone } = site;
  const { x, w, h } = door;
  site.keepClear(door, 0);
  stone.upright(x - w / 2, x + w / 2, 0, h, -BACK_REVEAL, { kind: "planks", color: joinery });
  site.glaze({ x, y: 1.32, w: 0.46, h: 0.52 }, -BACK_REVEAL + 0.02, { width: 2, sill: 1.3, seed }, "single", sash);
  surround(site, door, 0.09, 0.05);
  stone.relief(x, 0, w, 0.04, 0.34, PIPE);
  stone.relief(x + w * 0.38, 1, 0.05, 0.14, 0.07, IRON, -BACK_REVEAL);
}

function shed({ stone, shade }: Site, { x, w, d, h }: Shed, color: number): void {
  const [x0, x1, peak] = [x - w / 2, x + w / 2, h + 0.36];
  const boards: Finish = { kind: "clapboard", color, plan: BLANK };
  stone.walls(x0, x1, 0, d, 0, h, boards, boards, boards);
  for (const at of [x0, x1]) stone.quad([at, h, d], [at, h, 0], [at, peak, 0], [at, peak, 0], "plain", color);
  stone.quad([x0 - 0.08, h - 0.03, d + 0.1], [x1 + 0.08, h - 0.03, d + 0.1], [x1 + 0.08, peak + 0.02, 0], [x0 - 0.08, peak + 0.02, 0], "slate", ROOFING, [1, 1, 0, 0.4]);
  stone.relief(x, 0.05, 0.86, 1.76, 0.03, color, d, "planks");
  stone.relief(x + 0.32, 0.92, 0.05, 0.14, 0.07, IRON, d);
  shade.box(x, 0, d / 2, w, h, d, 0);
}

function washing({ stone }: Site, from: number, to: number, rnd: () => number): void {
  const [y, out] = [DOOR_ZONE + 0.42, 0.62];
  for (const x of [from, to]) stone.box(x, y, out / 2, 0.04, 0.04, out + 0.06, IRON);
  stone.box((from + to) / 2, y + 0.01, out, to - from, 0.02, 0.02, 0xd8d2c4);
  for (let x = from + 0.2; ; ) {
    const [w, h] = [0.24 + rnd() * 0.5, 0.5 + rnd() * 0.5];
    if (x + w > to - 0.1) return;
    drape(stone, x, y + 0.02, out, w, h, WASHING[Math.floor(rnd() * WASHING.length)]!);
    x += w + 0.07 + rnd() * 0.3;
  }
}

function meters({ stone }: Site, x: number): void {
  stone.relief(x, 1.1, 0.34, 0.46, 0.09, METER);
  stone.relief(x, 2.3, 0.24, 0.24, 0.045, METER);
}

function upstairs(site: Site, house: House, side: number, rnd: () => number): void {
  const { trim } = site;
  const { top } = house;
  const { w, floors } = house.b;
  const columns = Math.max(3, Math.round(w / 2.1));
  const front: Front = { w, columns, isStreet: false };
  const plain: House = { ...house, finish: { ...house.finish, plan: BLANK } };
  const entry = isReachedFromYard(house.b) ? planYard(house.b).entry : null;
  const isBesideEntry = (floor: number, column: number) => entry !== null && floor === 1 && Math.abs(((column + 0.5) * w) / columns - w / 2 - entry.x) < (entry.w + BEDROOM.w) / 2 + 0.2;
  raiseStoreys(site, plain, front, { depth: BACK_REVEAL, color: trim }, (floor, column) => (isBesideEntry(floor, column) ? null : column === 1 ? LANDING : BEDROOM), (pane) => {
    glazePane(site, house, pane, 2.6, BACK_REVEAL);
    sill(site, pane, trim, 0.06);
  }, (floor) => (floor === 1 ? entry : null));
  if (entry) {
    surround(site, entry, 0.09, 0.05);
    return raiseYardPerch(site, house.b);
  }
  const pick = rnd();
  if (pick < 0.3) return climb(site, side > 0 ? w * 0.1 : -w / 2, side > 0 ? w / 2 : -w * 0.1, 0, top * 0.85, rnd());
  if (pick > 0.62) return washing(site, -w / 2 + 0.3, w / 2 - 0.3, rnd);
  for (let floor = 1; floor < floors; floor += 1) {
    const y = DOOR_ZONE + (floor - 1) * STOREY + 0.1;
    balcony(site, -side * w * 0.26, y, w * 0.4, 0.8);
    furnish(site, -side * w * 0.26, y, w * 0.4, 0.8, rnd);
  }
}

export function raiseBack(site: Site, house: House): void {
  const { b, finish, top, lot, glazing, sash } = house;
  const { w, d, color, seed, wall } = b;
  const rnd = seeded(seed + 13);
  const { side, door, kitchen, gate, shed: hut } = planYard(b);
  site.within(0, 0, -d, Math.PI, () => {
    const { stone, trim } = site;
    if (!isYard(lot.behind)) {
      stone.upright(-w / 2, w / 2, 0, DOOR_ZONE, 0, { kind: "stucco", color, plan: BLANK });
      return stone.upright(-w / 2, w / 2, DOOR_ZONE, top, 0, { ...finish, plan: [2.4, STOREY, 0.2, rnd()] });
    }
    const base: Finish = { kind: wall === "brick" ? "brick" : "stucco", color, plan: BLANK };
    stone.pierced({ x0: -w / 2, x1: w / 2, y0: 0, y1: DOOR_ZONE }, [door, kitchen, ...(gate ? [gate] : [])].toSorted(fromLeft), base, { depth: BACK_REVEAL, color: trim });
    if (gate) ironGate(stone, gate);
    backDoor(site, house, door, rnd());
    site.glaze(kitchen, -BACK_REVEAL, { width: 2.8, sill: 1, seed: rnd() }, glazing, sash);
    surround(site, kitchen, 0.09, 0.05);
    sill(site, kitchen, trim, 0.06);
    stone.relief(0, DOOR_ZONE - 0.08, w, 0.12, 0.05, trim);
    site.hang("wall_lantern", door.x - side * 0.8, 1.85, 0);
    stone.tube(-side * (w / 2 - 0.13), 0, 0.09, top - 0.1, 0.055, 0.055, 6, PIPE, false);
    if (hut && fitsShed(lot.behind) && !isReachedFromYard(b)) shed(site, hut, SHEDS[Math.floor(rnd() * SHEDS.length)]!);
    else meters(site, kitchen.x + side * 1.2);
    upstairs(site, house, side, rnd);
  });
}
