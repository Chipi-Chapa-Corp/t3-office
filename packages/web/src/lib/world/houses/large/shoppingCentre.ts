import { DECK, ENTRANCE, MALL, RAILING, SIDE_DOOR, STAIRWELL, VAULT, WELL } from "../../../venues/mall/mallPlan.ts";
import { BLANK, type Finish, fromLeft, type Opening } from "../../masonry.ts";
import { CENTRE_NAME } from "../../houseRow.ts";
import type { Building } from "../../plan.ts";
import { seeded } from "../../random.ts";
import { blend } from "../../sculptor.ts";
import type { Site } from "../../site.ts";
import { pediment, planted, surround } from "../ornaments.ts";
import { hatch } from "../roofLife.ts";
import { showHall } from "./centreGlimpse.ts";
import { ARCH_PIER } from "./hallCover.ts";
import { frame, GLASS, glaze, LAMPLIGHT, LINING, litHall, paint } from "./hallWindows.ts";
import { banner, COLOURS, gonfalon, nameBoard, shade, TRADE } from "./tradeDress.ts";

const METAL = 0x2b3a57;
const PIER = ARCH_PIER.w;
const ARCH = { out: ARCH_PIER.out, back: -0.5, steps: 16 } as const;
const HALF = MALL.w / 2;
const WING = HALF - WELL.x1 - PIER;
const COURSE = { h: 0.32, out: 0.24 } as const;
const PILASTER = { w: 0.5, out: 0.16 } as const;
const MARQUEE = { half: WELL.x1 - 0.9, y: ENTRANCE.h + 0.12, h: 0.2, out: 1.9 } as const;
const GATE = { column: 5, w: 3.4, h: 3.1 } as const;
const CLOCK = { half: 0.78, y: VAULT.ridge + 0.55 } as const;
const CABIN = 2.7;
const VAULT_STEPS = 10;
const LEAF = 0.06;

interface Face {
  readonly x: number;
  readonly z: number;
  readonly turn: number;
  readonly w: number;
  readonly columns: number;
  readonly ground: (x: number, column: number) => Opening | null;
}

const display = (x: number): Opening => ({ x, y: 0.45, w: 2.5, h: 2.9 });
const SIDE_ENTRANCE: Opening = { x: (SIDE_DOOR.z0 + SIDE_DOOR.z1) / 2 + MALL.d / 2, y: 0, w: SIDE_DOOR.z1 - SIDE_DOOR.z0, h: SIDE_DOOR.h };
const isBesideEntrance = (x: number) => Math.abs(x - SIDE_ENTRANCE.x) > (SIDE_ENTRANCE.w + 2.5) / 2 + 0.3;

const SHOP_FRONT = { w: 5.9, sign: 3.38, post: 0.4, out: 0.14 } as const;
const TENANTS = [["TOYS", TRADE.mustard], ["BOOKS", TRADE.teal], ["FLOWERS", TRADE.coral], ["ARCADE", TRADE.plum]] as const;
const BANNER = { top: 11.2, w: 0.72, h: 4.6 } as const;

const WINGS: readonly Face[] = [-1, 1].map((side) => ({ x: side * (HALF - WING / 2), z: 0, turn: 0, w: WING, columns: 4, ground: display }));
const LEFT: Face = { x: -HALF, z: -MALL.d / 2, turn: -Math.PI / 2, w: MALL.d, columns: 8, ground: (x) => (isBesideEntrance(x) ? display(x) : null) };
const RIGHT: Face = { x: HALF, z: -MALL.d / 2, turn: Math.PI / 2, w: MALL.d, columns: 8, ground: display };
const BACK: Face = { x: 0, z: -MALL.d, turn: Math.PI, w: MALL.w, columns: 11, ground: (x, column) => (column === GATE.column ? { x, y: 0, w: GATE.w, h: GATE.h } : { x, y: 2, w: 1.5, h: 1 }) };

function openingsOn({ w, columns, ground }: Face, storey: number): Opening[] {
  return Array.from({ length: columns }, (_, column) => {
    const x = ((column + 0.5) * w) / columns - w / 2;
    if (storey === 0) return ground(x, column);
    return storey === 1 ? { x, y: MALL.storey + 0.55, w: 2.1, h: 2.7 } : { x, y: MALL.storey * 2 + 0.5, w: 2.1, h: 2.9, arch: 0.7 };
  }).filter((opening) => opening !== null);
}

function pilaster({ stone, trim }: Site, x: number): void {
  const [from, to] = [MALL.storey + COURSE.h / 2, DECK - COURSE.h];
  stone.relief(x, from, PILASTER.w + 0.14, 0.34, PILASTER.out + 0.05, trim);
  stone.relief(x, from + 0.34, PILASTER.w, to - from - 0.74, PILASTER.out, trim);
  stone.relief(x, to - 0.4, PILASTER.w + 0.1, 0.12, PILASTER.out + 0.04, trim);
  stone.relief(x, to - 0.28, PILASTER.w + 0.22, 0.28, PILASTER.out + 0.09, trim);
}

function crown({ stone, trim }: Site, w: number, columns: number): void {
  stone.relief(0, DECK - COURSE.h, w, 0.18, 0.2, trim);
  stone.relief(0, DECK - COURSE.h + 0.18, w + 0.3, 0.24, 0.46, trim);
  const teeth = Math.round(w / 0.42);
  for (let i = 0; i < teeth; i += 1) stone.relief(((i + 0.5) * w) / teeth - w / 2, DECK - COURSE.h + 0.02, 0.16, 0.16, 0.36, trim);
  stone.box(0, DECK + 0.1, -MALL.wall / 2, w, RAILING - 0.22, MALL.wall, blend(trim, 0, 0.06));
  stone.box(0, DECK + RAILING - 0.12, -MALL.wall / 2, w + 0.06, 0.12, MALL.wall + 0.12, trim);
  for (let i = 0; i <= columns; i += 1) {
    const x = Math.min(Math.max((i * w) / columns - w / 2, 0.24 - w / 2), w / 2 - 0.24);
    stone.box(x, DECK + 0.1, -MALL.wall / 2, 0.46, RAILING + 0.02, MALL.wall + 0.1, trim);
  }
}

function raiseFace(site: Site, face: Face, walls: Finish, base: Finish, rnd: () => number, isStreet: boolean): void {
  const { stone, trim } = site;
  const { w, columns } = face;
  site.within(face.x, 0, face.z, face.turn, () => {
    const entrances = face === LEFT ? [SIDE_ENTRANCE] : [];
    for (let storey = 0; storey < MALL.storeys; storey += 1) {
      const openings = openingsOn(face, storey);
      const [y0, y1] = [storey * MALL.storey, (storey + 1) * MALL.storey];
      stone.pierced({ x0: -w / 2, x1: w / 2, y0, y1 }, (storey === 0 ? [...openings, ...entrances] : openings).toSorted(fromLeft), storey === 0 ? base : walls, { depth: MALL.wall, color: trim });
      for (const opening of openings) {
        if (opening.y === 0) {
          stone.upright(opening.x - opening.w / 2, opening.x + opening.w / 2, 0, opening.h, GLASS, { kind: "planks", color: METAL });
          continue;
        }
        frame(site, opening, METAL);
        if (storey > 0) surround(site, opening, 0.12, 0.06);
        stone.relief(opening.x, opening.y - 0.12, opening.w + 0.3, 0.12, 0.14, trim);
        if (storey === 1 && isStreet) planted(site, opening, 0.14, rnd());
        if (isStreet) glaze(site, opening);
        else paint(site, opening, METAL);
      }
      if (isStreet) site.within(0, 0, -MALL.wall, Math.PI, () => stone.pierced({ x0: -w / 2, x1: w / 2, y0, y1: y1 - MALL.slab }, openings.map((opening) => ({ ...opening, x: -opening.x })).toSorted(fromLeft), { kind: "inside", color: LINING, plan: BLANK }, null));
    }
    const thresholds = [...entrances, ...openingsOn(face, 0).filter(({ y }) => y === 0)];
    const plinth = [-w / 2, ...thresholds.flatMap((door) => [door.x - door.w / 2, door.x + door.w / 2]), w / 2];
    for (let i = 0; i < plinth.length; i += 2) stone.relief((plinth[i]! + plinth[i + 1]!) / 2, 0, plinth[i + 1]! - plinth[i]!, 0.36, 0.1, blend(base.color, 0, 0.3));
    stone.relief(0, MALL.storey - COURSE.h / 2, w, COURSE.h, COURSE.out, trim);
    for (let i = 0; i <= columns; i += 1) pilaster(site, Math.min(Math.max((i * w) / columns - w / 2, PILASTER.w / 2 + 0.06 - w / 2), w / 2 - PILASTER.w / 2 - 0.06));
    if (isStreet) for (let i = 2; i < columns; i += 2) site.hang("wall_lantern", (i * w) / columns - w / 2, 2.5, 0);
    crown(site, w, columns);
  });
}

function onArch(share: number, grow: number): readonly [number, number] {
  return [-Math.cos(share * Math.PI) * (WELL.x1 + grow), VAULT.spring + Math.sin(share * Math.PI) * (VAULT.ridge - VAULT.spring + grow)];
}

function spanArch({ stone, trim }: Site, color: number): void {
  const [near, far] = [ARCH.out, ARCH.back];
  for (const side of [-1, 1]) {
    const x = side * (WELL.x1 + PIER / 2);
    stone.box(x, 0, (near + far) / 2, PIER, VAULT.spring, near - far, color, "stone");
    stone.box(x, 0, near / 2, PIER + 0.16, 0.7, near + 0.2, trim);
    for (const y of [MALL.storey - COURSE.h / 2, VAULT.spring - 0.34]) stone.box(x, y, (near + far) / 2, PIER + 0.2, COURSE.h, near - far + 0.2, trim);
  }
  for (let i = 0; i < ARCH.steps; i += 1) {
    const [from, to] = [i / ARCH.steps, (i + 1) / ARCH.steps];
    const [[ax, ay], [bx, by], [cx, cy], [dx, dy]] = [onArch(from, 0), onArch(to, 0), onArch(to, PIER), onArch(from, PIER)];
    stone.quad([ax, ay, near], [bx, by, near], [cx, cy, near], [dx, dy, near], "plain", i % 2 ? color : trim);
    stone.quad([bx, by, far], [ax, ay, far], [dx, dy, far], [cx, cy, far], "plain", color);
    stone.quad([ax, ay, far], [bx, by, far], [bx, by, near], [ax, ay, near], "plain", trim);
    stone.quad([dx, dy, near], [cx, cy, near], [cx, cy, far], [dx, dy, far], "plain", trim);
  }
  stone.box(0, CLOCK.y - 1, (near + far) / 2, 2.1, 2, near - far + 0.3, trim);
  stone.upright(-CLOCK.half, CLOCK.half, CLOCK.y - CLOCK.half, CLOCK.y + CLOCK.half, near + 0.18, { kind: "clock", color: 0xffffff });
  stone.box(0, CLOCK.y + 1, (near + far) / 2, 2.5, 0.2, near - far + 0.6, trim);
}

function hangMarquee({ stone }: Site): void {
  const { half, y, h, out } = MARQUEE;
  stone.box(0, y, out / 2, half * 2, h, out, METAL);
  stone.box(0, y + h, out / 2, half * 2 + 0.1, 0.05, out + 0.1, blend(METAL, 0xffffff, 0.2));
  const lamps = 18;
  for (let i = 0; i < lamps; i += 1) stone.box(((i + 0.5) / lamps - 0.5) * half * 2, y - 0.05, out - 0.12, 0.12, 0.06, 0.12, LAMPLIGHT, "lamp");
  for (const side of [-1, 1]) for (const x of [half - 0.3, 1.4]) stone.quad([side * x - 0.02, y + h, out - 0.2], [side * x + 0.02, y + h, out - 0.2], [side * x + 0.02, y + 2, 0], [side * x - 0.02, y + 2, 0], "plain", METAL);
}

function openShops(site: Site): void {
  const { stone } = site;
  TENANTS.forEach(([name, color], i) => {
    const wing = WINGS[Math.floor(i / 2)]!;
    site.within(wing.x + ((i % 2) - 0.5) * (WING / 2), 0, 0, 0, () => {
      const { w, sign, post, out } = SHOP_FRONT;
      for (const share of [-1, 0, 1]) stone.relief((share * (w - post)) / 2, 0, post, sign, out, color);
      stone.relief(0, 0, w, 0.33, out - 0.02, color);
      for (const side of [-1, 1]) shade(site, display((side * WING) / 8), sign, color);
      nameBoard(site, name, 0, sign, w, out + 0.04, color, MALL.storey - COURSE.h / 2 - sign);
    });
  });
}

function hoistColours(site: Site): void {
  for (const wing of WINGS) site.within(wing.x, 0, 0, 0, () => {
    for (let i = 0; i <= wing.columns; i += 1) gonfalon(site, Math.min(Math.max((i * WING) / wing.columns - WING / 2, 0.24 - WING / 2), WING / 2 - 0.24), DECK + RAILING + 0.12, -MALL.wall / 2, COLOURS[i % COLOURS.length]!);
  });
  for (const [side, color] of [[-1, TRADE.coral], [1, TRADE.teal]] as const) banner(site, side * (WELL.x1 + PIER / 2), BANNER.top, ARCH.out + 0.14, BANNER.w, BANNER.h, color);
}

function coverRoof(site: Site, walls: Finish): void {
  const { stone, trim } = site;
  const y = DECK - 0.05;
  const roof = (x0: number, x1: number, z0: number, z1: number) => stone.quad([x0, y, z1], [x1, y, z1], [x1, y, z0], [x0, y, z0], "gravel", 0x9b968d, [1, 1, 0, 0.4]);
  for (const side of [-1, 1]) roof(Math.min(side * HALF, side * WELL.x1), Math.max(side * HALF, side * WELL.x1), -MALL.d, 0);
  roof(WELL.x0, WELL.x1, -MALL.d, WELL.z0);
  const { x0, x1, z0, z1 } = STAIRWELL;
  stone.walls(x0, x1, z0, z1, DECK, DECK + CABIN, walls, walls, walls);
  stone.box((x0 + x1) / 2, DECK + CABIN, (z0 + z1) / 2, x1 - x0 + 0.4, 0.2, z1 - z0 + 0.4, trim);
  stone.relief((x0 + x1) / 2, DECK, 1.3, 2.2, 0.04, METAL, z1, "planks");
  hatch(site, HALF - 3, DECK, 2 - MALL.d);
}

export function raiseShoppingCentre(site: Site, { seed, color }: Building): void {
  const rnd = seeded(seed);
  const walls: Finish = { kind: "stucco", color, plan: BLANK };
  const base: Finish = { kind: "stone", color: blend(color, site.trim, 0.4), plan: BLANK };
  for (const wing of WINGS) raiseFace(site, wing, walls, base, rnd, true);
  for (const face of [LEFT, RIGHT, BACK]) raiseFace(site, face, walls, base, rnd, false);
  site.within(LEFT.x, 0, LEFT.z, LEFT.turn, () => {
    surround(site, SIDE_ENTRANCE, 0.26, 0.2);
    pediment(site, SIDE_ENTRANCE.x, SIDE_ENTRANCE.h + 0.26, SIDE_ENTRANCE.w / 2 + 0.4, 0.62, 0.3);
  });
  spanArch(site, base.color);
  hangMarquee(site);
  nameBoard(site, CENTRE_NAME, 0, MARQUEE.y + MARQUEE.h + 0.05, MARQUEE.half * 2 - 0.2, MARQUEE.out - 0.05, METAL);
  openShops(site);
  hoistColours(site);
  coverRoof(site, walls);
  site.shade.box(0, DECK, WELL.z0 / 2, WELL.x1 * 2, VAULT.ridge - DECK - 1, -WELL.z0, 0);
}

function glazeGreatWindow(site: Site): void {
  const { stone, glass } = site;
  const bars = 8;
  glass.upright(WELL.x0, WELL.x1, 0, VAULT.spring, GLASS, { kind: "plain", color: 0xffffff });
  for (let i = 1; i < bars; i += 1) {
    const x = WELL.x0 + (i * (WELL.x1 - WELL.x0)) / bars;
    stone.box(x, 0, GLASS, i % 2 ? 0.06 : 0.11, onArch(i / bars, 0)[1], 0.08, METAL);
  }
  for (const y of [ENTRANCE.h, 5.6, MALL.storey * 2, 10, VAULT.spring]) stone.box(0, y, GLASS, WELL.x1 * 2, 0.1, 0.08, METAL);
  for (let i = 0; i < ARCH.steps; i += 1) {
    const [[ax, ay], [bx, by]] = [onArch(i / ARCH.steps, 0), onArch((i + 1) / ARCH.steps, 0)];
    glass.quad([ax, VAULT.spring, GLASS], [bx, VAULT.spring, GLASS], [bx, by, GLASS], [ax, ay, GLASS], "plain", 0xffffff);
  }
  showHall(site);
}

export function glazeShoppingCentre(site: Site): void {
  const { stone } = site;
  for (const wing of WINGS) site.within(wing.x, 0, 0, 0, () => {
    for (let storey = 0; storey < MALL.storeys; storey += 1) for (const opening of openingsOn(wing, storey)) paint(site, opening, METAL);
  });
  glazeGreatWindow(site);
  site.within(LEFT.x, 0, LEFT.z, LEFT.turn, () => paint(site, SIDE_ENTRANCE, METAL));
  const look = litHall();
  const bays = Math.round(-WELL.z0 / VAULT.rib);
  for (let i = 0; i < VAULT_STEPS; i += 1) {
    const [[ax, ay], [bx, by]] = [onArch(i / VAULT_STEPS, 0), onArch((i + 1) / VAULT_STEPS, 0)];
    stone.quad([bx, VAULT.spring, WELL.z0], [ax, VAULT.spring, WELL.z0], [ax, ay, WELL.z0], [bx, by, WELL.z0], "pane", METAL, look);
    stone.quad([ax, DECK, WELL.z0 + LEAF], [bx, DECK, WELL.z0 + LEAF], [bx, by, WELL.z0 + LEAF], [ax, ay, WELL.z0 + LEAF], "pane", METAL, look);
    for (let bay = 0; bay < bays; bay += 1) {
      const [near, far] = [(WELL.z0 * bay) / bays, (WELL.z0 * (bay + 1)) / bays];
      stone.quad([ax, ay, near], [bx, by, near], [bx, by, far], [ax, ay, far], "pane", METAL, look);
      stone.quad([bx, by - LEAF, near], [ax, ay - LEAF, near], [ax, ay - LEAF, far], [bx, by - LEAF, far], "pane", METAL, look);
    }
  }
  for (const side of [-1, 1]) site.within(side * WELL.x1, 0, WELL.z0 / 2, (side * Math.PI) / 2, () => stone.upright(WELL.z0 / 2, -WELL.z0 / 2, DECK, VAULT.spring, 0, { kind: "plain", color: METAL }));
  site.within(0, 0, WELL.z0, Math.PI, () => stone.upright(WELL.x0, WELL.x1, DECK, VAULT.spring, 0, { kind: "pane", color: METAL, plan: look }));
}
