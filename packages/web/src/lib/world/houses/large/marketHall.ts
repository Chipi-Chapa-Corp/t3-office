import { BACK_DOOR, BAY, CHIMNEYS, FREE_WALL, FRONT_DOOR, GALLERY, MARKET, NAVE, RIGHT_AISLE, SIDE_DOOR, STAIR } from "../../../venues/market_hall/marketPlan.ts";
import { BLANK, type Finish, fromLeft, type Masonry, type Opening } from "../../masonry.ts";
import { MARKET_NAME } from "../../houseRow.ts";
import type { Building } from "../../plan.ts";
import { blend } from "../../sculptor.ts";
import type { Site } from "../../site.ts";
import { gableWall } from "../../roofs.ts";
import { pediment, surround } from "../ornaments.ts";
import { stack } from "../roofLife.ts";
import { frame, glaze, LAMPLIGHT, LINING, litHall, paint } from "./hallWindows.ts";
import { nameBoard, shade as shadeWindow, TRADE } from "./tradeDress.ts";

const IRON = 0x2f5a4e;
const SLATE = 0x55606f;
const LEAD = 0x7d8a8c;
const HALF = MARKET.w / 2;
const SCREEN = { half: NAVE.half + 0.6, split: 3.9, peak: NAVE.ridge + 0.75 } as const;
const PIER = { w: 0.8, out: 0.28 } as const;
const CORNICE = GALLERY.height + 0.1;
const PARAPET = CORNICE + 0.75;
const ROOFS = { left: GALLERY.height + 0.2, right: RIGHT_AISLE + 0.35 } as const;
const NAVE_ROOF = { half: NAVE.half + 0.55, eaves: NAVE.eaves - 0.1, ridge: NAVE.ridge + 0.3 } as const;
const SKYLIGHT = { from: 0.42, to: 0.82 } as const;
const LANTERN = { half: 0.95, h: 0.75 } as const;
const CANOPY = { half: 3.3, y: 4.05, out: 2.3, drop: 0.35 } as const;
const STALL = { awning: 3.2, out: 0.75 } as const;
const COLUMNS = MARKET.d / BAY;

interface Row {
  readonly y0: number;
  readonly y1: number;
  readonly openings: readonly Opening[];
  readonly blind: readonly Opening[];
}

interface Face {
  readonly x: number;
  readonly z: number;
  readonly turn: number;
  readonly w: number;
  readonly rows: readonly Row[];
}

const low = (x: number): Opening => ({ x, y: FREE_WALL, w: 2.2, h: RIGHT_AISLE - FREE_WALL - 0.2, arch: 0.9 });
const high = (x: number): Opening => ({ x, y: GALLERY.y + 0.6, w: 2.2, h: GALLERY.height - GALLERY.y - 1.3, arch: 0.8 });
const AISLE = HALF - SCREEN.half;
const TALL: Opening = { x: 0, y: 0.5, w: 3.6, h: RIGHT_AISLE - 0.6, arch: 1.5 };
const LUNETTE: Opening = { x: 0, y: SCREEN.split + 0.35, w: 8, h: NAVE.eaves - SCREEN.split - 0.75, arch: 3.6 };
const PORTAL: Opening = { x: 0, y: 0, w: SIDE_DOOR.z1 - SIDE_DOOR.z0, h: RIGHT_AISLE - 0.1, arch: 1.5 };
const doorOf = ({ x0, x1, h }: typeof FRONT_DOOR | typeof BACK_DOOR): Opening => ({ x: (x0 + x1) / 2, y: 0, w: x1 - x0, h });
const alongDepth = Array.from({ length: COLUMNS }, (_, i) => (i + 0.5) * BAY - MARKET.d / 2);
const isAboveStair = (x: number) => x - high(x).w / 2 - MARKET.d / 2 < STAIR.z1;
const whole = (openings: readonly Opening[], blind: readonly Opening[] = []): readonly Row[] => [{ y0: 0, y1: CORNICE, openings, blind }];
const naveWall = (door: Opening): readonly Row[] => [{ y0: 0, y1: SCREEN.split, openings: [door], blind: [] }, { y0: SCREEN.split, y1: NAVE.eaves, openings: [LUNETTE], blind: [] }];

const NAVE_FACES: readonly Face[] = [
  { x: 0, z: 0, turn: 0, w: SCREEN.half * 2, rows: naveWall(doorOf(FRONT_DOOR)) },
  { x: 0, z: -MARKET.d, turn: Math.PI, w: SCREEN.half * 2, rows: naveWall(doorOf(BACK_DOOR)) },
];
const AISLE_FACES: readonly Face[] = [
  ...[-1, 1].map((side) => ({ x: side * (SCREEN.half + AISLE / 2), z: 0, turn: 0, w: AISLE, rows: whole([TALL]) })),
  { x: SCREEN.half + AISLE / 2, z: -MARKET.d, turn: Math.PI, w: AISLE, rows: whole([low(0)]) },
  { x: -SCREEN.half - AISLE / 2, z: -MARKET.d, turn: Math.PI, w: AISLE, rows: whole([high(0)]) },
  { x: HALF, z: -MARKET.d / 2, turn: Math.PI / 2, w: MARKET.d, rows: whole([...alongDepth.slice(0, 3).map(low), PORTAL, ...alongDepth.slice(5).map(low)]) },
  { x: -HALF, z: -MARKET.d / 2, turn: -Math.PI / 2, w: MARKET.d, rows: whole(alongDepth.filter((x) => !isAboveStair(x)).map(high), alongDepth.filter(isAboveStair).map(high)) },
];

function raiseWalls(site: Site, { x, z, turn, w, rows }: Face, brick: Finish): void {
  const { stone, trim } = site;
  site.within(x, 0, z, turn, () => {
    for (const { y0, y1, openings, blind } of rows) {
      const holes = [...openings, ...blind].toSorted(fromLeft);
      stone.pierced({ x0: -w / 2, x1: w / 2, y0, y1 }, holes, brick, { depth: MARKET.wall, color: trim });
      for (const hole of holes) {
        surround(site, hole, 0.2, 0.08);
        if (hole.y === 0) continue;
        if (hole.w > low(0).w) stone.relief(hole.x, hole.y + hole.h - 0.04, 0.4, 0.5, 0.18, trim);
        stone.relief(hole.x, hole.y - 0.16, hole.w + 0.5, 0.16, 0.18, trim);
        frame(site, hole, IRON);
      }
      for (const hole of blind) paint(site, hole, IRON);
      for (const hole of openings) if (hole.y > 0) glaze(site, hole);
      const inner = openings.map((hole) => ({ ...hole, x: -hole.x })).toSorted(fromLeft);
      site.within(0, 0, -MARKET.wall, Math.PI, () => stone.pierced({ x0: -w / 2, x1: w / 2, y0, y1 }, inner, { kind: "inside", color: LINING, plan: BLANK }, null));
    }
    const doors = rows[0]!.openings.filter(({ y }) => y === 0);
    const plinth = [-w / 2, ...doors.flatMap((door) => [door.x - door.w / 2 - 0.2, door.x + door.w / 2 + 0.2]), w / 2];
    for (let i = 0; i < plinth.length; i += 2) stone.relief((plinth[i]! + plinth[i + 1]!) / 2, 0, plinth[i + 1]! - plinth[i]!, 0.5, 0.1, blend(trim, 0, 0.25));
  });
}

function pier({ stone, trim }: Site, x: number, top: number, color: number): void {
  stone.relief(x, 0, PIER.w + 0.16, 0.7, PIER.out + 0.08, trim);
  stone.relief(x, 0.7, PIER.w, top - 0.7, PIER.out, color, 0, "brick");
  for (const y of [2.3, top - 0.3]) stone.relief(x, y, PIER.w + 0.1, 0.2, PIER.out + 0.05, trim);
}

function crownAisle(site: Site, { x, z, turn, w }: Face, color: number): void {
  const { stone, trim } = site;
  site.within(x, 0, z, turn, () => {
    const bays = Math.max(1, Math.round(w / BAY));
    for (let i = 0; i <= bays; i += 1) {
      const at = Math.min(Math.max((i * w) / bays - w / 2, PIER.w / 2 - w / 2), w / 2 - PIER.w / 2);
      if (turn !== Math.PI / 2 || Math.abs(at) > 0.1) pier(site, at, CORNICE - 0.35, color);
    }
    const teeth = Math.round(w / 0.5);
    for (let i = 0; i < teeth; i += 1) stone.relief(((i + 0.5) * w) / teeth - w / 2, CORNICE - 0.55, 0.24, 0.23, 0.2, color, 0, "brick");
    stone.relief(0, CORNICE - 0.32, w, 0.2, PIER.out, color, 0, "brick");
    stone.relief(0, CORNICE - 0.12, w + 0.2, 0.22, 0.42, trim);
    stone.box(0, CORNICE + 0.1, -MARKET.wall / 2, w, PARAPET - CORNICE - 0.1, MARKET.wall, color, "brick");
    stone.box(0, PARAPET, -MARKET.wall / 2, w + 0.12, 0.12, MARKET.wall + 0.16, trim);
  });
}

type Spot = readonly [x: number, y: number];

function ride(stone: Masonry, a: Spot, b: Spot, near: number, far: number, color: number): void {
  const [[lx, ly], [rx, ry]] = a[0] < b[0] ? [a, b] : [b, a];
  stone.quad([lx, ly, near], [rx, ry, near], [rx, ry, far], [lx, ly, far], "plain", color);
}

function crownNave(site: Site, { z, turn }: Face, brick: Finish): void {
  const { stone, trim } = site;
  const { half, peak } = SCREEN;
  site.within(0, 0, z, turn, () => {
    gableWall(site, { w: half * 2, d: MARKET.wall }, NAVE.eaves, peak - NAVE.eaves, brick);
    for (const side of [-1, 1]) {
      stone.beam([side * (half + 0.15), NAVE.eaves + 0.05], [0, peak + 0.12], 0.3, 0.2, trim);
      ride(stone, [side * (half + 0.15), NAVE.eaves + 0.2], [0, peak + 0.27], 0.2, -MARKET.wall - 0.1, trim);
      pier(site, side * (half - PIER.w / 2), NAVE.eaves, brick.color);
      stone.box(side * (half - PIER.w / 2), NAVE.eaves, 0, PIER.w + 0.3, 0.3, 0.9, trim);
      stone.box(side * (half - PIER.w / 2), NAVE.eaves + 0.3, 0, PIER.w, 0.5, 0.7, trim);
      stone.tube(side * (half - PIER.w / 2), NAVE.eaves + 0.8, 0, 0.75, 0.26, 0.03, 8, LEAD);
    }
    const vent = { x: 0, y: NAVE.eaves + 0.65, w: 1.3, h: 1.5, arch: 0.65 };
    paintVent(site, vent);
    stone.relief(0, SCREEN.split - 0.1, half * 2 - PIER.w * 2, 0.26, 0.2, trim);
    stone.box(0, peak + 0.2, 0, 0.5, 0.4, 0.5, trim);
    stone.tube(0, peak + 0.6, 0, 1.5, 0.04, 0.02, 6, IRON);
    stone.box(0, peak + 1.55, 0, 0.9, 0.05, 0.05, IRON);
    stone.relief(0.28, peak + 1.6, 0.34, 0.26, 0.03, 0xc9a053);
  });
}

function paintVent(site: Site, vent: Required<Opening>): void {
  const { stone } = site;
  for (let i = 0; i < 6; i += 1) stone.relief(vent.x, vent.y + (i * (vent.h - vent.arch)) / 6, vent.w, 0.09, 0.05, IRON);
  stone.upright(vent.x - vent.w / 2, vent.x + vent.w / 2, vent.y, vent.y + vent.h - vent.arch, 0.01, { kind: "plain", color: blend(IRON, 0, 0.5) });
  surround(site, vent, 0.16, 0.08);
}

function roofPoint(side: number, share: number, lift = 0): Spot {
  return [side * NAVE_ROOF.half * (1 - share), NAVE_ROOF.eaves + (NAVE_ROOF.ridge - NAVE_ROOF.eaves) * share + lift];
}

function slope({ stone }: Site, side: number, from: number, to: number, near: number, far: number, finish: Finish): void {
  const [[ax, ay], [bx, by]] = [roofPoint(side, from), roofPoint(side, to)];
  const [a, b, c, d] = side < 0 ? [far, near, near, far] : [near, far, far, near];
  stone.quad([ax, ay, a], [ax, ay, b], [bx, by, c], [bx, by, d], finish.kind, finish.color, finish.plan);
}

function coverNave(site: Site, color: number): void {
  const { stone, trim } = site;
  const [near, far] = [-MARKET.wall, MARKET.wall - MARKET.d];
  const slates: Finish = { kind: "slate", color: SLATE, plan: [1, 1, 0, 0.3] };
  const x = NAVE.half + 0.2;
  for (const side of [-1, 1]) {
    const roof = side < 0 ? ROOFS.left : ROOFS.right;
    slope(site, side, -0.04, SKYLIGHT.from, near, far, slates);
    slope(site, side, SKYLIGHT.to, 1, near, far, slates);
    site.within(side * x, 0, -MARKET.d / 2, (side * Math.PI) / 2, () => {
      const half = MARKET.d / 2 - MARKET.wall;
      stone.upright(-half, half, roof, NAVE.windows, 0, { kind: "brick", color, plan: BLANK });
      stone.relief(0, NAVE.windows - 0.12, half * 2, 0.14, 0.12, trim);
      stone.relief(0, NAVE.eaves - 0.36, half * 2, 0.2, 0.2, trim);
      for (let i = 0; i <= COLUMNS; i += 1) stone.relief(Math.min(Math.max(i * BAY - MARKET.d / 2, 0.2 - half), half - 0.2), NAVE.windows, 0.36, NAVE.eaves - 0.3 - NAVE.windows, 0.12, IRON);
    });
    for (let i = 0; i <= COLUMNS * 2; i += 1) {
      const z = near + ((far - near) * i) / (COLUMNS * 2);
      ride(stone, roofPoint(side, SKYLIGHT.from, 0.06), roofPoint(side, SKYLIGHT.to, 0.06), z + 0.04, z - 0.04, IRON);
    }
    stone.quad([Math.min(side * HALF, side * x), roof, near], [Math.max(side * HALF, side * x), roof, near], [Math.max(side * HALF, side * x), roof, far], [Math.min(side * HALF, side * x), roof, far], "gravel", 0x9b968d, [1, 1, 0, 0.4]);
  }
  const [base, long] = [roofPoint(1, 1 - LANTERN.half / NAVE_ROOF.half)[1], MARKET.d - 5];
  const top = base + LANTERN.h + 0.35;
  stone.box(0, base - 0.1, -MARKET.d / 2, LANTERN.half * 2, top - base + 0.1, long, IRON);
  const louvres = Math.round(long / 0.9);
  for (const side of [-1, 1]) site.within(side * LANTERN.half, 0, -MARKET.d / 2, (side * Math.PI) / 2, () => {
    for (let i = 0; i < louvres; i += 1) stone.relief(((i + 0.5) * long) / louvres - long / 2, base + 0.35, 0.62, 0.5, 0.03, LAMPLIGHT, 0, "lamp");
  });
  for (const side of [-1, 1]) {
    const [eave, z0, z1] = [side * (LANTERN.half + 0.25), -MARKET.d / 2 - long / 2 - 0.2, -MARKET.d / 2 + long / 2 + 0.2];
    const [a, b] = side < 0 ? [z0, z1] : [z1, z0];
    stone.quad([eave, top - 0.06, a], [eave, top - 0.06, b], [0, top + 0.5, b], [0, top + 0.5, a], "slate", LEAD, [1, 1, 0, 0.2]);
  }
  for (const end of [-1, 1]) site.within(0, 0, -MARKET.d / 2 + (end * long) / 2, end < 0 ? Math.PI : 0, () => {
    stone.quad([-LANTERN.half - 0.2, top - 0.06, 0], [LANTERN.half + 0.2, top - 0.06, 0], [0, top + 0.48, 0], [0, top + 0.48, 0], "plain", IRON);
    stone.tube(0, top + 0.4, 0, 1, 0.09, 0.02, 6, IRON);
  });
}

function hangCanopy(site: Site): void {
  const { stone, glass } = site;
  const { half, y, out, drop } = CANOPY;
  glass.quad([-half, y - drop, out], [half, y - drop, out], [half, y, 0.05], [-half, y, 0.05], "plain", 0xffffff);
  for (let i = 0; i <= 8; i += 1) {
    const x = -half + (i * half) / 4;
    stone.quad([x - 0.03, y - drop + 0.03, out], [x + 0.03, y - drop + 0.03, out], [x + 0.03, y + 0.03, 0.05], [x - 0.03, y + 0.03, 0.05], "plain", IRON);
  }
  stone.box(0, y - drop - 0.12, out, half * 2 + 0.1, 0.2, 0.08, IRON);
  for (const side of [-1, 1]) {
    stone.box(side * half, y - drop - 0.04, out / 2, 0.08, 0.12, out, IRON);
    stone.box(side * half, y - drop - 0.9, 0.08, 0.1, 1.2, 0.12, IRON);
  }
  for (const x of [-half * 0.5, half * 0.5]) stone.box(x, y - drop - 0.28, out - 0.3, 0.2, 0.16, 0.2, LAMPLIGHT, "lamp");
}

export function raiseMarketHall(site: Site, { color }: Building): void {
  const { stone, trim, shade } = site;
  const brick: Finish = { kind: "brick", color, plan: BLANK };
  for (const face of [...NAVE_FACES, ...AISLE_FACES]) raiseWalls(site, face, brick);
  for (const face of AISLE_FACES) crownAisle(site, face, color);
  for (const face of NAVE_FACES) crownNave(site, face, brick);
  coverNave(site, color);
  hangCanopy(site);
  nameBoard(site, MARKET_NAME, 0, CANOPY.y - CANOPY.drop + 0.08, CANOPY.half * 2, CANOPY.out + 0.05, IRON);
  for (const side of [-1, 1]) site.within(side * (SCREEN.half + AISLE / 2), 0, 0, 0, () => {
    shadeWindow(site, TALL, STALL.awning, side < 0 ? TRADE.coral : IRON);
    site.hang(side < 0 ? "fruit_crates" : "flower_buckets", 0, 0, STALL.out);
  });
  site.within(HALF, 0, -MARKET.d / 2, Math.PI / 2, () => {
    stone.box(0, SIDE_DOOR.h, -MARKET.wall / 2, PORTAL.w, 0.2, 0.16, IRON);
    glaze(site, { ...PORTAL, y: SIDE_DOOR.h, h: PORTAL.h - SIDE_DOOR.h });
    pediment(site, 0, CORNICE + 0.12, PORTAL.w / 2 + 0.7, 1.1, 0.4);
    for (const side of [-1, 1]) pier(site, side * (PORTAL.w / 2 + 0.75), CORNICE - 0.35, color);
  });
  for (const { x, z } of CHIMNEYS) stack(site, x, x < 0 ? ROOFS.left : ROOFS.right, z, x < 0 ? 2.4 : 3.4, 0.8, blend(color, trim, 0.2));
  for (const side of [-1, 1]) site.hang("wall_lantern", side * (FRONT_DOOR.x1 + 0.75), 2.6, 0);
  shade.box(0, 0, -MARKET.d / 2, NAVE.half * 2, NAVE.ridge - 1, MARKET.d, 0);
}

export function glazeMarketHall(site: Site): void {
  for (const { x, z, turn, rows } of [...NAVE_FACES, ...AISLE_FACES]) site.within(x, 0, z, turn, () => {
    for (const { openings } of rows) for (const opening of openings) paint(site, opening, IRON);
  });
  const pane: Finish = { kind: "pane", color: IRON, plan: litHall() };
  const half = MARKET.d / 2 - MARKET.wall;
  for (const side of [-1, 1]) {
    site.within(side * (NAVE.half + 0.18), 0, -MARKET.d / 2, (side * Math.PI) / 2, () => site.stone.upright(-half, half, NAVE.windows, NAVE.eaves, 0, pane));
    slope(site, side, SKYLIGHT.from, SKYLIGHT.to, -MARKET.wall, MARKET.wall - MARKET.d, pane);
  }
}
