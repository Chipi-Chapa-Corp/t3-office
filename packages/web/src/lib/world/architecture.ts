import type { Building, Placement } from "./plan.ts";
import { seeded } from "./random.ts";
import { type Lot, surveyLots } from "./houses/house.ts";
import { raiseHouse } from "./houses.ts";
import { LANDMARKS } from "./landmarks.ts";
import { BLANK, type Finish, type Masonry, type Plan, type Point } from "./masonry.ts";
import type { PackedMasonry, PackedOutline } from "./quadStore.ts";
import { cornice, flatRoof, mansard } from "./roofs.ts";
import { raiseShopfront, signBand, SIGN_ROW } from "./shopfront.ts";
import { DOOR_ZONE, heightOf, joineryOf, Site, STOREY, TRIM } from "./site.ts";

const BLOCK = 32;
const SKYLINE_BLOCK = 96;

function raiseCivic(site: Site, b: Building): void {
  const m = site.stone;
  const { w, d, color } = b;
  const rnd = seeded(b.seed);
  const h = 7;
  m.box(0, 0, -d / 2 + 0.9, w + 0.8, 0.5, d + 2.6, 0xb9ae9c, "stone", "plain");
  for (let i = 0; i < 3; i += 1) m.box(0, 0, 2.3 + i * 0.32, w * 0.6, 0.42 - i * 0.1, 0.34, 0xc4baa8);
  m.walls(-w / 2, w / 2, -d, 0, 0.5, 0.5 + h, { kind: "stone", color, plan: [w / 5, h / 2, 0, 0.1] }, { kind: "stone", color, plan: [2.6, h / 2, 0.2, 0.1] }, { kind: "plain", color });
  for (let i = 0; i < 6; i += 1) {
    const x = -w * 0.27 + (i / 5) * w * 0.54;
    m.box(x, 0.5, 1.5, 0.72, 0.2, 0.72, TRIM);
    m.tube(x, 0.7, 1.5, h - 1.6, 0.29, 0.24, 10, TRIM, false);
    m.box(x, h - 0.9, 1.5, 0.68, 0.24, 0.68, TRIM);
  }
  m.box(0, h - 0.66, 0.85, w * 0.62, 0.5, 2.1, TRIM);
  const [x, y] = [w * 0.33, h - 0.16];
  m.quad([-x, y, 1.96], [x, y, 1.96], [0, y + 1.7, 1.96], [0, y + 1.7, 1.96], "plain", 0xd8cdb8);
  m.quad([-x - 0.2, y, 2.1], [0, y + 1.86, 2.1], [0, y + 1.86, -0.6], [-x - 0.2, y, -0.6], "slate", 0x55606f, [1, 1, 0, 0.3]);
  m.quad([0, y + 1.86, 2.1], [x + 0.2, y, 2.1], [x + 0.2, y, -0.6], [0, y + 1.86, -0.6], "slate", 0x55606f, [1, 1, 0, 0.3]);
  cornice(site, b, 0.5 + h, 1.2);
  mansard(site, b, 0.5 + h, rnd, [-2, -1, 0, 1, 2].map((i) => (i * w) / 5));
  const z = -d * 0.45;
  const base = h + 2.2;
  const blank: Finish = { kind: "stone", color, plan: BLANK };
  m.walls(-1.35, 1.35, z - 1.35, z + 1.35, base, base + 4.2, blank, blank, blank);
  for (const [rx, rz] of [[0, 1], [1, 0], [-1, 0], [0, -1]] as const) {
    const at = (u: number, v: number): Point => [rx * 1.4 + rz * u, base + 2.7 + v, z + rz * 1.4 - rx * u];
    m.quad(at(-0.95, -0.95), at(0.95, -0.95), at(0.95, 0.95), at(-0.95, 0.95), "clock", 0xffffff);
  }
  m.box(0, base + 4.2, z, 3.1, 0.24, 3.1, TRIM);
  const peak: Point = [0, base + 7.4, z];
  for (const [a, c] of [[[-1.4, 1.4], [1.4, 1.4]], [[1.4, 1.4], [1.4, -1.4]], [[1.4, -1.4], [-1.4, -1.4]], [[-1.4, -1.4], [-1.4, 1.4]]] as const) {
    m.quad([a[0], base + 4.44, z + a[1]], [c[0], base + 4.44, z + c[1]], peak, peak, "slate", 0x4d5a5a, [1, 1, 0, 0.6]);
  }
  m.tube(0, base + 7.3, z, 0.9, 0.05, 0.01, 5, 0xc09a4e);
}

function raiseCinema(site: Site, b: Building): void {
  const m = site.stone;
  const { w, d, color } = b;
  const h = 8.4;
  const joinery = joineryOf(b);
  const plaster: Finish = { kind: "stucco", color, plan: BLANK };
  raiseShopfront(site, b);
  m.walls(-w / 2, w / 2, -d, 0, 0, DOOR_ZONE, null, { kind: "stone", color, plan: BLANK }, { kind: "plain", color });
  m.walls(-w / 2, w / 2, -d, 0, DOOR_ZONE, h, plaster, plaster, { kind: "plain", color });
  for (const x of [-w * 0.36, -w * 0.24, w * 0.24, w * 0.36]) m.box(x, DOOR_ZONE, 0.1, 0.34, h - DOOR_ZONE + 0.5, 0.3, TRIM);
  m.box(0, DOOR_ZONE - 0.2, 0.9, w * 0.86, 0.78, 1.8, 0x3a3d45);
  signBand(site, b.sign, 0, DOOR_ZONE - 0.12, w * 0.84, 0.62, 1.86, joinery);
  for (let i = 0; i < 16; i += 1) m.box(-w * 0.41 + (i / 15) * w * 0.82, DOOR_ZONE - 0.27, 1.82, 0.1, 0.08, 0.1, 0xffc878, "lamp");
  const panel: Finish = { kind: "plain", color: joinery };
  m.walls(-0.62, 0.62, 0, 1.1, DOOR_ZONE + 0.6, h + 1.5, panel, panel, panel);
  m.box(0, h + 1.5, 0.55, 1.4, 0.16, 1.24, TRIM);
  for (const side of [-1, 1]) {
    const x = side * 0.64;
    const [low, high] = [DOOR_ZONE + 0.9, h + 1.2];
    const near: Point = [x, side > 0 ? high : low, 0.95];
    m.quad(near, [x, side > 0 ? low : high, 0.95], [x, side > 0 ? low : high, 0.15], [x, side > 0 ? high : low, 0.15], "sign", joinery, [1 - (b.sign + 1) * SIGN_ROW, SIGN_ROW, 0, 0]);
  }
  cornice(site, b, h);
  flatRoof(site, b, h, seeded(b.seed), TRIM);
}

function raiseTower({ stone: m, stance }: Site, b: Building, groundY: number): void {
  const rnd = seeded(b.seed);
  const { w, d, floors, color } = b;
  const isGlass = b.wall === "curtain";
  let y = 0;
  let [tw, td] = [w, d];
  const tiers = floors > 9 ? 3 : 2;
  for (let tier = 0; tier < tiers; tier += 1) {
    const share = tier === 0 ? 0.56 : tier === 1 ? 0.3 : 0.18;
    const h = Math.max(2, Math.round(floors * share)) * STOREY;
    const plan: Plan = isGlass ? [1.35, STOREY, 0, rnd()] : [1.9, STOREY, 0, rnd()];
    const inset = (d - td) / 2;
    stance.stand(b.x - Math.sin(b.rotY) * inset, groundY, b.z - Math.cos(b.rotY) * inset, b.rotY);
    const finish: Finish = { kind: b.wall, color, plan };
    m.walls(-tw / 2, tw / 2, -td, 0, y, y + h, finish, finish, finish);
    y += h;
    m.box(0, y - 0.1, -td / 2, tw + 0.24, 0.42, td + 0.24, isGlass ? 0xb9bcc0 : TRIM, "plain", "gravel");
    tw -= 1.7;
    td -= 1.7;
  }
  m.box(0, y + 0.3, -td / 2 - 0.4, tw * 0.5, 1.5, td * 0.4, 0xa9a59d);
  m.tube(tw * 0.2, y + 0.3, -td * 0.5, 5.2, 0.09, 0.02, 5, 0x8a8d93);
}

function raiseFar(m: Masonry, b: Building): void {
  const h = b.floors * STOREY;
  const plan: Plan = [b.wall === "curtain" ? 1.6 : 2.1, STOREY, 0, (b.seed * 0.00013) % 1];
  const finish: Finish = { kind: b.wall, color: b.color, plan };
  m.walls(-b.w / 2, b.w / 2, -b.d, 0, 0, h, finish, finish, finish);
  m.box(0, h - 0.1, -b.d / 2, b.w + 0.2, 0.5, b.d + 0.2, TRIM, "plain", "gravel");
}

function raiseMural(m: Masonry, b: Building): void {
  m.walls(-b.w / 2, b.w / 2, -b.d, 0, 0, 2.3, { kind: "mural", color: b.color }, { kind: "plain", color: b.color }, { kind: "brick", color: b.color, plan: BLANK });
  m.box(0, 2.3, -b.d / 2, b.w + 0.1, 0.1, b.d + 0.12, TRIM);
}

export interface RaisedBlock {
  readonly x: number;
  readonly z: number;
  readonly stone: PackedMasonry;
  readonly glass: PackedOutline;
  readonly shade: PackedOutline;
  readonly outdoors: readonly Placement[];
}

function raise(site: Site, b: Building, lots: ReadonlyMap<Building, Lot>, groundY: number): void {
  site.open(b, groundY);
  if (b.kind === "shop") return raiseHouse(site, b, lots.get(b)!);
  if (b.kind === "tower") return raiseTower(site, b, groundY);
  if (b.kind === "far") return raiseFar(site.stone, b);
  if (b.kind === "civic") raiseCivic(site, b);
  else if (b.kind === "cinema") raiseCinema(site, b);
  else if (b.kind === "mural") raiseMural(site.stone, b);
  else return LANDMARKS[b.kind](site, b);
  site.shade.box(0, 0, -b.d / 2, b.w, heightOf(b), b.d, 0);
}

function splitIntoBlocks(buildings: readonly Building[]): Iterable<{ readonly x: number; readonly z: number; readonly members: readonly Building[] }> {
  const blocks = new Map<string, { readonly x: number; readonly z: number; readonly members: Building[] }>();
  for (const b of buildings) {
    const size = b.kind === "tower" || b.kind === "far" ? SKYLINE_BLOCK : BLOCK;
    const [x, z] = [(Math.floor(b.x / size) + 0.5) * size, (Math.floor(b.z / size) + 0.5) * size];
    const key = `${size}:${x}:${z}`;
    const block = blocks.get(key);
    if (block) block.members.push(b);
    else blocks.set(key, { x, z, members: [b] });
  }
  return blocks.values();
}

export function raiseBuildings(buildings: readonly Building[], groundY: number): readonly RaisedBlock[] {
  const site = new Site();
  const lots = surveyLots(buildings);
  return Array.from(splitIntoBlocks(buildings), ({ x, z, members }) => {
    site.clear(x, z);
    for (const b of members) raise(site, b, lots, groundY);
    const { stone, glass, shade, outdoors } = site;
    return { x, z, stone: stone.pack(), glass: glass.outline(), shade: shade.outline(), outdoors };
  });
}
