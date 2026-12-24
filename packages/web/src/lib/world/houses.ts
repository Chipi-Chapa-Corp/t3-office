import type { Glazing } from "./facadeShader.ts";
import { dressBoulevard } from "./houses/boulevard.ts";
import { CANAL_LEAN, dressCanal } from "./houses/canal.ts";
import { groundFloor } from "./houses/entrances.ts";
import { raiseFlank } from "./houses/flanks.ts";
import { dutchGable } from "./houses/gables.ts";
import { climbFront } from "./houses/greenery.ts";
import { planGround } from "./houses/groundPlan.ts";
import { type Dress, eavesOf, type Front, type House, isOpen, isTouching, type Lot, type Side, TOWER } from "./houses/house.ts";
import { sill, surround, WHITE } from "./houses/ornaments.ts";
import { dressDeco, dressLoft, LOFT_STONE } from "./houses/studio.ts";
import { dressTerrace } from "./houses/terrace.ts";
import { cornerTurret } from "./houses/turret.ts";
import { dressPainted, dressTimber, TIMBER, TIMBER_LEAD } from "./houses/wooden.ts";
import { BLANK, type Finish, type Opening, QUOINED } from "./masonry.ts";
import type { Building, HouseStyle } from "./plan.ts";
import { seeded } from "./random.ts";
import { brackets, cornice, decoCrown, type Ends, flatRoof, gableWall, mansard, pitched } from "./roofs.ts";
import { blend } from "./sculptor.ts";
import { type FrontStyle, raiseShopfront } from "./shopfront.ts";
import { DOOR_ZONE, type Site, STOREY, TRIM } from "./site.ts";

interface Look {
  readonly bay: number;
  readonly glazing: Glazing;
  readonly sashes: readonly number[];
  readonly trims: readonly number[];
  readonly front: FrontStyle;
  readonly dress: Dress;
}

const JOINERY = [0x2f3f5c, 0x3d5a4c, 0x743c38, 0x3a3d45, 0xa8743a, 0x54708a, 0x2f5a5e, 0x6a4058] as const;
const CLOTHS = [0x9c3f38, 0x2f5d50, 0x2f4468, 0xb27a35, 0x7a4a5e, 0x4f6b3c] as const;
const WASHES: Readonly<Record<Building["wall"], readonly number[]>> = {
  brick: [0x9c4f3c, 0xc79a72, 0x6e4a44, 0xb5714f],
  stucco: [0xe9bf85, 0xdb9f86, 0xb9c9b4, 0xaec3d0, 0xf0e2c4],
  stone: [0xdcc7a4, 0xd6b8a6, 0xbcc4b4, 0xe2dccf],
  clapboard: [0x7fa8b8, 0xd98f86, 0x9db27a, 0xe6c46a, 0x8f84b4],
  curtain: [0x8d9aa8],
};
const LEAFY: ReadonlySet<HouseStyle> = new Set(["terrace", "canal", "painted", "loft"]);
const TURRETED: ReadonlySet<HouseStyle> = new Set(["terrace", "boulevard", "painted"]);

const LOOKS: Readonly<Record<HouseStyle, Look>> = {
  terrace: { bay: 1.9, glazing: "sash", sashes: [WHITE], trims: [TRIM, 0xd2c0a0, 0xf0e8d8], front: "timber", dress: dressTerrace },
  boulevard: { bay: 1.75, glazing: "french", sashes: [WHITE, 0x6f7f86, 0x4c5f58], trims: [TRIM, 0xefe6d6, 0xc9bda8], front: "arches", dress: dressBoulevard },
  canal: { bay: 1.68, glazing: "cross", sashes: [WHITE], trims: [0xe9e0cd, 0xd9cdb4], front: "timber", dress: dressCanal },
  painted: { bay: 2, glazing: "single", sashes: [WHITE], trims: [TRIM, 0xf3ede0], front: "timber", dress: dressPainted },
  deco: { bay: 2.5, glazing: "grid", sashes: [0x2f5a5e, 0x3a3d45], trims: [TRIM, 0xf3ede0], front: "steel", dress: dressDeco },
  loft: { bay: 2.5, glazing: "grid", sashes: [0x23272e, 0x2f4a44], trims: [TRIM], front: "steel", dress: dressLoft },
  timber: { bay: 1.7, glazing: "grid", sashes: [WHITE, 0x5b2f28], trims: [TRIM], front: "timber", dress: dressTimber },
};

function baseOf({ wall, color, style }: Building): Finish {
  if (style === "canal") return { kind: "brick", color, plan: BLANK };
  return wall === "brick" || wall === "stone" ? { kind: "stone", color: blend(0xc9bfac, color, 0.24), plan: BLANK } : { kind: wall, color, plan: BLANK };
}

function turretSide({ style, sign, floors, w }: Building, { left, right }: Lot): 0 | Side {
  if (!TURRETED.has(style) || floors < 3 || w < 5.2 || (style === "terrace" && sign < 0) || isOpen(left) === isOpen(right)) return 0;
  return isOpen(left) ? -1 : 1;
}

function raiseBack(site: Site, { b, finish, top, rnd }: House): void {
  const { w, d, color, sign } = b;
  const gate = sign < 0 ? planGround(b).gate : null;
  site.stone.within(0, 0, -d, Math.PI, () => {
    site.stone.pierced({ x0: -w / 2, x1: w / 2, y0: 0, y1: DOOR_ZONE }, gate ? [gate] : [], { kind: "stucco", color, plan: BLANK }, { depth: 0, color });
    site.stone.upright(-w / 2, w / 2, DOOR_ZONE, top, 0, { ...finish, plan: [2.4, STOREY, 0.2, rnd()] });
  });
}

function raiseFront(site: Site, house: House, look: Look): void {
  const { b, joinery, rnd, top, turret } = house;
  const { w, style } = b;
  if (b.sign >= 0) raiseShopfront(site, b, look.front, joinery, rnd);
  else groundFloor(site, house, baseOf(b));
  const lean = style === "canal" ? CANAL_LEAN : 0;
  const width = turret === 0 ? w : w - TOWER.reach;
  const front: Front = { w: width, columns: Math.max(2, Math.round(width / look.bay)), isStreet: true };
  site.within((turret * (width - w)) / 2, 0, -DOOR_ZONE * lean, 0, () => {
    look.dress(site, house, front);
    if (b.sign < 0 && LEAFY.has(style) && rnd() < 0.45) climbFront(site, house, front, look.bay * 0.6);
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

function raiseRoof(site: Site, house: House, look: Look): void {
  const { b, lot, rnd, top, turret } = house;
  const { w, d, style, roof, color } = b;
  const ends: Ends = { left: !isTouching(lot.left), right: !isTouching(lot.right) };
  const block = { w, d };
  if (roof === "gable") return pointedRoof(site, house, ends);
  if (roof === "crown") return decoCrown(site, block, top, rnd, color);
  if (roof === "step" || roof === "bell") return site.within(0, 0, (top - DOOR_ZONE) * CANAL_LEAN, 0, () => dutchGable(site, house, roof, top));
  const { trim } = site;
  if (style === "loft") site.trim = LOFT_STONE;
  if (style === "terrace") brackets(site, w, top - 0.3, 0.3, 0.12, 0.16);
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
  stone.tube(x, DOOR_ZONE, 0.13 + out, top - DOOR_ZONE, 0.05, 0.05, 6, 0x5b626b, false);
  if (b.sign < 0) stone.tube(x, 0, 0.13, DOOR_ZONE, 0.055, 0.055, 6, 0x4a4d55, false);
}

export function raiseHouse(site: Site, building: Building, lot: Lot): void {
  const rnd = seeded(building.seed);
  const pick = <T>(list: readonly T[]): T => list[Math.floor(rnd() * list.length)]!;
  const look = LOOKS[building.style];
  const joinery = pick(JOINERY);
  const color = blend(building.color, pick(WASHES[building.wall]), 0.6 * rnd());
  const b: Building = { ...building, color };
  const house: House = {
    b,
    lot,
    turret: turretSide(b, lot),
    rnd,
    joinery,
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
  raiseFront(site, house, look);
  raiseBack(site, house);
  raiseFlank(site, house, -1, lot.left, look.dress, look.bay, baseOf(b));
  raiseFlank(site, house, 1, lot.right, look.dress, look.bay, baseOf(b));
  if (house.turret !== 0) cornerTurret(site, house, house.turret);
  raiseRoof(site, house, look);
  drainpipe(site, house);
}
