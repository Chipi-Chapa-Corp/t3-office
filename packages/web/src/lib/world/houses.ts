import type { Glazing } from "./windows.ts";
import { raiseBack } from "./houses/backs.ts";
import { reaches } from "./houses/bays.ts";
import { dressBoulevard } from "./houses/boulevard.ts";
import { CANAL_LEAN, dressCanal } from "./houses/canal.ts";
import { groundFloor } from "./houses/entrances.ts";
import { raiseFlank } from "./houses/flanks.ts";
import { dutchGable } from "./houses/gables.ts";
import { climbFront } from "./houses/greenery.ts";
import { type Dress, eavesOf, type Front, type House, isOpen, isTouching, type Lot, type Side, TOWER } from "./houses/house.ts";
import { sill, surround, WHITE } from "./houses/ornaments.ts";
import { kitchenLouvre } from "./houses/steam.ts";
import { dressDeco, dressLoft, LOFT_STONE } from "./houses/studio.ts";
import { dressTerrace, terraceBay } from "./houses/terrace.ts";
import { cornerTurret } from "./houses/turret.ts";
import { dressPainted, dressTimber, TIMBER, TIMBER_LEAD } from "./houses/wooden.ts";
import { BLANK, type Finish, type Opening, QUOINED } from "./masonry.ts";
import type { Building, HouseStyle } from "./plan.ts";
import { seeded } from "./random.ts";
import { brackets, cornice, decoCrown, type Ends, flatRoof, gableWall, mansard, pitched } from "./roofs.ts";
import { blend } from "./sculptor.ts";
import { raiseShopfront } from "./shopfront.ts";
import { DOOR_ZONE, JOINERY, joineryOf, type Site, TRIM } from "./site.ts";

type Raise = (site: Site, building: Building) => void;

interface Look {
  readonly bay: number;
  readonly glazing: Glazing;
  readonly sashes: readonly number[];
  readonly trims: readonly number[];
  readonly dress: Dress;
}

const CLOTHS = [0x9c3f38, 0x2f5d50, 0x2f4468, 0xb27a35, 0x7a4a5e, 0x4f6b3c] as const;
const WASHES: Readonly<Record<Building["wall"], readonly number[]>> = {
  brick: [0x9c4f3c, 0xc79a72, 0x6e4a44, 0xb5714f],
  stucco: [0xe9bf85, 0xdb9f86, 0xb9c9b4, 0xaec3d0, 0xf0e2c4],
  stone: [0xdcc7a4, 0xd6b8a6, 0xbcc4b4, 0xe2dccf],
  clapboard: [0x7fa8b8, 0xd98f86, 0x9db27a, 0xe6c46a, 0x8f84b4],
};
const LEAFY: ReadonlySet<HouseStyle> = new Set(["terrace", "canal", "painted", "loft"]);
const TURRETED: ReadonlySet<HouseStyle> = new Set(["terrace", "boulevard", "painted"]);

const LOOKS: Readonly<Record<HouseStyle, Look>> = {
  terrace: { bay: 1.9, glazing: "sash", sashes: [WHITE], trims: [TRIM, 0xd2c0a0, 0xf0e8d8], dress: dressTerrace },
  boulevard: { bay: 1.75, glazing: "french", sashes: [WHITE, 0x6f7f86, 0x4c5f58], trims: [TRIM, 0xefe6d6, 0xc9bda8], dress: dressBoulevard },
  canal: { bay: 1.68, glazing: "cross", sashes: [WHITE], trims: [0xe9e0cd, 0xd9cdb4], dress: dressCanal },
  painted: { bay: 2, glazing: "single", sashes: [WHITE], trims: [TRIM, 0xf3ede0], dress: dressPainted },
  deco: { bay: 2.5, glazing: "grid", sashes: [0x2f5a5e, 0x3a3d45], trims: [TRIM, 0xf3ede0], dress: dressDeco },
  loft: { bay: 2.5, glazing: "grid", sashes: [0x23272e, 0x2f4a44], trims: [TRIM], dress: dressLoft },
  timber: { bay: 1.7, glazing: "grid", sashes: [WHITE, 0x5b2f28], trims: [TRIM], dress: dressTimber },
};

function baseOf({ wall, color, style }: Building): Finish {
  if (style === "canal") return { kind: "brick", color, plan: BLANK };
  return wall === "brick" || wall === "stone" ? { kind: "stone", color: blend(0xc9bfac, color, 0.24), plan: BLANK } : { kind: wall, color, plan: BLANK };
}

function turretSide({ style, sign, floors, w }: Building, { left, right }: Lot): 0 | Side {
  if (!TURRETED.has(style) || floors < 3 || w < 4.9 || (style === "terrace" && sign < 0) || isOpen(left) === isOpen(right)) return 0;
  return isOpen(left) ? -1 : 1;
}

function frontOf({ b: { w }, turret }: House, { bay }: Look): Front {
  const width = turret === 0 ? w : w - TOWER.reach;
  return { w: width, columns: Math.max(2, Math.round(width / bay)), isStreet: true };
}

function raiseFront(site: Site, house: House, look: Look, front: Front, raiseGround: Raise): void {
  const { b, rnd, top, turret } = house;
  const { w, style } = b;
  if (b.sign >= 0) {
    raiseGround(site, b);
    kitchenLouvre(site, b);
  } else groundFloor(site, house, baseOf(b));
  const lean = style === "canal" ? CANAL_LEAN : 0;
  site.within((turret * (front.w - w)) / 2, 0, -DOOR_ZONE * lean, 0, () => {
    look.dress(site, house, front);
    if (b.sign < 0 && LEAFY.has(style) && rnd() < 0.45) climbFront(site, house, front);
  }, lean);
  if (lean === 0) return;
  for (const side of [-1, 1]) {
    const [x, out] = [(side * w) / 2, (top - DOOR_ZONE) * lean];
    site.stone.quad([x, DOOR_ZONE, 0], [x, top, 0], [x, top, out], [x, DOOR_ZONE, 0], "plain", b.color);
  }
}

function timberGable({ stone }: Site, w: number, top: number, h: number): void {
  for (const side of [-1, 1]) {
    stone.beam([side * w * 0.42, top + 0.1], [side * w * 0.1, top + h * 0.72], 0.13, 0.04, TIMBER);
    stone.beam([side * w * 0.2, top], [side * w * 0.2, top + h * 0.56], 0.13, 0.045, TIMBER);
  }
}

function pointedRoof(site: Site, house: House, ends: Ends): void {
  const { b, rnd, top, finish, glazing, sash } = house;
  const { stone, shade, trim } = site;
  const { w, d, style } = b;
  const lead = style === "timber" ? TIMBER_LEAD * (b.floors - 1) : 0;
  const block = { w, d: d + lead };
  site.within(0, 0, lead, 0, () => {
    const h = pitched(site, block, top, rnd, style === "timber" ? 0.62 : 0.5, ends, 0.36);
    gableWall(site, block, top, h, { ...finish, plan: BLANK });
    const opening: Opening = { x: 0, y: top + h * 0.14, w: 0.8, h: Math.min(1.15, h * 0.48) };
    site.glaze(opening, 0.05, { width: 2.4, sill: 0.9, seed: rnd() }, glazing, sash);
    surround(site, opening, 0.12, 0.1);
    sill(site, opening);
    if (style === "timber") timberGable(site, w, top, h);
    if (style === "painted") for (let i = -4; i <= 4; i += 1) stone.beam([i * 0.05, top + h * 0.78], [i * 0.13, top + h * 0.78 + 0.42 - Math.abs(i) * 0.05], 0.04, 0.06, trim);
  });
  shade.box(0, top, -d / 2, w * 0.5, w * 0.3, d, 0);
}

function raiseRoof(site: Site, house: House, look: Look, front: Front): void {
  const { b, lot, rnd, top, turret } = house;
  const { w, d, style, roof, color } = b;
  const ends: Ends = { left: !isTouching(lot.left), right: !isTouching(lot.right) };
  const block = { w, d };
  if (roof === "gable") return pointedRoof(site, house, ends);
  if (roof === "crown") return decoCrown(site, block, top, rnd, color);
  if (roof === "step" || roof === "bell") return site.within(0, 0, (top - DOOR_ZONE) * CANAL_LEAN, 0, () => dutchGable(site, house, roof, top));
  const { trim } = site;
  if (style === "loft") site.trim = LOFT_STONE;
  const bay = style === "terrace" ? terraceBay(house, front) : null;
  if (style === "terrace") brackets(site, w, top - 0.3, 0.3, 0.12, 0.16, bay && reaches(bay, top) ? { ...bay, x: bay.x + (turret * (front.w - w)) / 2 } : null);
  else brackets(site, w, top - 0.3, 0.62, 0.34, 0.24);
  cornice(site, block, top, 1, ends);
  site.trim = trim;
  if (roof === "flat") return flatRoof(site, block, top, rnd, b.wall === "brick" ? trim : color);
  const columns = Math.max(2, Math.round(w / look.bay));
  const dormers = Array.from({ length: columns }, (_, i) => ((i + 0.5) * w) / columns - w / 2).filter((x) => x * turret < w / 2 - TOWER.reach - 0.5);
  mansard(site, block, top, rnd, dormers, ends);
}

function drainpipe({ stone }: Site, { b, character, top, turret }: House): void {
  const side = character < 0.5 ? 1 : -1;
  if (side === turret) return;
  const x = side * (b.w / 2 - 0.1);
  const out = b.style === "timber" ? TIMBER_LEAD * (b.floors - 1) : b.style === "canal" ? (top - DOOR_ZONE) * CANAL_LEAN : 0;
  stone.tube(x, DOOR_ZONE, 0.08 + out, top - DOOR_ZONE, 0.05, 0.05, 6, 0x5b626b, false);
  if (b.sign < 0) stone.tube(x, 0, 0.08, DOOR_ZONE, 0.055, 0.055, 6, 0x4a4d55, false);
}

export function raiseHouse(site: Site, building: Building, lot: Lot, raiseGround: Raise = raiseShopfront): void {
  const rnd = seeded(building.seed);
  const pick = <T>(list: readonly T[]): T => list[Math.floor(rnd() * list.length)]!;
  const look = LOOKS[building.style];
  const color = blend(building.color, pick(WASHES[building.wall]), 0.6 * rnd());
  const b: Building = { ...building, color };
  const house: House = {
    b,
    lot,
    turret: turretSide(b, lot),
    rnd,
    joinery: joineryOf(b),
    shutter: pick(JOINERY),
    cloth: pick(CLOTHS),
    sash: pick(look.sashes),
    glazing: look.glazing,
    character: rnd(),
    finish: { kind: b.wall, color, plan: b.style === "terrace" ? QUOINED : BLANK },
    top: eavesOf(b),
  };
  site.trim = pick(look.trims);
  site.shade.box(0, 0, -b.d / 2, b.w, house.top, b.d, 0);
  const front = frontOf(house, look);
  raiseFront(site, house, look, front, raiseGround);
  raiseBack(site, house);
  raiseFlank(site, house, -1, lot.left, look.dress, look.bay, baseOf(b));
  raiseFlank(site, house, 1, lot.right, look.dress, look.bay, baseOf(b));
  if (house.turret !== 0) cornerTurret(site, house, house.turret);
  raiseRoof(site, house, look, front);
  drainpipe(site, house);
}
