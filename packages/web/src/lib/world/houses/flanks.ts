import { ADVERT, paintAdvert } from "../adverts.ts";
import { SIGN_ROW } from "../shopfront.ts";
import { SIGNS } from "../cityPlan.ts";
import { BLANK, type Finish, type Opening } from "../masonry.ts";
import { DOOR_ZONE, type Site, STOREY } from "../site.ts";
import { climb } from "./greenery.ts";
import { type Dress, type Flank, type Front, type House, isOpen, isTouching, type Side, TOWER } from "./house.ts";
import { sill, surround } from "./ornaments.ts";

const PLINTH = 0xa89d8b;
const FIREWALL = 0x9b6a56;
const PAINTS = [0x2f4c5c, 0x7c3b32, 0x3f5d4c, 0xb98a3e] as const;
const SHALLOW = 0.14;
const WALL_ART = 2.6;

function advert(site: Site, w: number, y0: number, y1: number, seed: number): void {
  if (y1 - y0 > ADVERT.h + 0.5) return paintAdvert(site, seed, y1 - 0.35 - ADVERT.h);
  const { stone } = site;
  const color = PAINTS[Math.floor(seed * PAINTS.length)]!;
  const [width, high] = [w - 0.9, Math.min(3.4, y1 - y0 - 0.5)];
  const y = y1 - 0.35 - high;
  stone.upright(-width / 2, width / 2, y, y + high, 0.012, { kind: "brick", color, plan: BLANK });
  const band = width / 7;
  const row = 1 + Math.floor(seed * 97) % (SIGNS.length - 1);
  stone.upright(-width / 2 + 0.2, width / 2 - 0.2, y + (high - band) / 2, y + (high + band) / 2, 0.02, { kind: "sign", color, plan: [1 - (row + 1) * SIGN_ROW, SIGN_ROW, 1, seed] });
}

function paintWall(site: Site, w: number, y0: number, y1: number, seed: number): void {
  if (y1 - y0 < 5 || seed < 0.45) return advert(site, w, y0, y1, (seed * 7.3) % 1);
  site.stone.upright(-w / 2, w / 2, y0, y1, 0.012, { kind: "mural", color: 0xffffff, plan: [1, 1, 0, seed] });
}

function sideStreet(site: Site, { b, rnd, glazing, sash }: House, w: number, base: Finish): void {
  const { stone, trim } = site;
  const count = Math.max(1, Math.floor(w / 2.1));
  const openings = Array.from({ length: count }, (_, i): Opening => ({ x: ((i + 0.5) * w) / count - w / 2, y: 0.9, w: 1.16, h: 1.62, arch: b.style === "loft" ? 0.2 : 0 }));
  stone.pierced({ x0: -w / 2, x1: w / 2, y0: 0, y1: DOOR_ZONE }, openings, base, { depth: SHALLOW, color: trim });
  for (const opening of openings) {
    site.glaze(opening, -SHALLOW, { width: 2.8, sill: 0.9, seed: rnd() }, glazing, sash);
    surround(site, opening, 0.12, 0.05);
    sill(site, opening, trim, 0.06);
  }
  stone.relief(0, 0, w, 0.42, 0.06, PLINTH);
  stone.relief(0, DOOR_ZONE - 0.1, w, 0.16, 0.14, trim);
}

function closedWall(site: Site, { b, finish, rnd, top }: House, flank: Flank, w: number): void {
  const { stone } = site;
  const wall: Finish = b.wall === "brick" ? { ...finish, plan: BLANK } : { kind: "brick", color: FIREWALL, plan: BLANK };
  if (isTouching(flank)) {
    if (flank.height >= top) return;
    stone.upright(-w / 2, w / 2, flank.height, top, 0, wall);
    if (top - flank.height > WALL_ART) advert(site, w, flank.height, top, rnd());
    return;
  }
  const pick = rnd();
  const isPainted = pick < 0.4;
  const isIvied = !isPainted && pick < 0.7;
  stone.upright(-w / 2, w / 2, 0, DOOR_ZONE, 0, { kind: "stone", color: 0xb9ae9c, plan: BLANK });
  stone.upright(-w / 2, w / 2, DOOR_ZONE, top, 0, isPainted ? wall : { ...finish, plan: isIvied ? BLANK : [2.4, STOREY, 0.4, rnd()] });
  if (isPainted) paintWall(site, w, DOOR_ZONE, top, rnd());
  else if (isIvied) climb(site, -w * 0.5, w * 0.1, 0, top * 0.72, rnd());
}

export function raiseFlank(site: Site, house: House, side: Side, flank: Flank, dress: Dress, bay: number, base: Finish): void {
  const { b, turret, rnd, top } = house;
  const { w, d, style, wall } = b;
  const { stone } = site;
  site.within((side * w) / 2, 0, -d / 2, (side * Math.PI) / 2, () => {
    if (!isOpen(flank)) return closedWall(site, house, flank, d);
    if (turret !== side && wall === "brick" && style !== "canal" && rnd() < 0.5) {
      stone.upright(-d / 2, d / 2, 0, top, 0, { ...house.finish, plan: BLANK });
      return paintWall(site, d, 0.5, top - 0.4, rnd());
    }
    sideStreet(site, house, d, base);
    const width = turret === side ? d - TOWER.reach : d;
    const front: Front = { w: width, columns: Math.max(1, Math.round(width / bay)), isStreet: false };
    site.within((side * (d - width)) / 2, 0, 0, 0, () => dress(site, house, front));
  });
}
