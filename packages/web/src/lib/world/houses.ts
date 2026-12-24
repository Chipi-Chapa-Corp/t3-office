import type { FacadeKind, Glazing } from "./facadeShader.ts";
import { BLANK, type Finish, type Opening } from "./masonry.ts";
import type { Building, HouseStyle } from "./plan.ts";
import { seeded } from "./random.ts";
import { bellGable, brackets, cornice, decoCrown, flatRoof, gable, mansard, steppedGable } from "./roofs.ts";
import { type FrontStyle, raiseShopfront } from "./shopfront.ts";
import { DOOR_ZONE, type Site, STOREY, TRIM } from "./site.ts";

interface Look {
  readonly bay: number;
  readonly hole: { readonly w: number; readonly h: number; readonly sill: number; readonly arch: number };
  readonly glazing: Glazing;
  readonly joinery: readonly number[];
  readonly front: FrontStyle;
}

const JOINERY = [0x2f3f5c, 0x3d5a4c, 0x743c38, 0x3a3d45, 0xa8743a, 0x54708a, 0x2f5a5e, 0x6a4058] as const;
const WHITE = 0xece5d6;
const IRON = 0x2a2e36;
const TIMBER = 0x4c3527;
const REVEAL = 0.2;

const LOOKS: Readonly<Record<HouseStyle, Look>> = {
  terrace: { bay: 1.9, hole: { w: 0.98, h: 1.72, sill: 0.62, arch: 0 }, glazing: "sash", joinery: [WHITE], front: "timber" },
  boulevard: { bay: 1.75, hole: { w: 1.02, h: 2.12, sill: 0.2, arch: 0 }, glazing: "french", joinery: [WHITE, 0x6f7f86], front: "arches" },
  canal: { bay: 1.6, hole: { w: 1.06, h: 1.85, sill: 0.5, arch: 0 }, glazing: "cross", joinery: [WHITE], front: "timber" },
  painted: { bay: 2, hole: { w: 0.92, h: 1.78, sill: 0.56, arch: 0.2 }, glazing: "single", joinery: [WHITE], front: "timber" },
  deco: { bay: 2.5, hole: { w: 1.9, h: 1.5, sill: 0.72, arch: 0 }, glazing: "grid", joinery: [0x2f5a5e, 0x3a3d45], front: "steel" },
  loft: { bay: 2.5, hole: { w: 1.95, h: 2.02, sill: 0.42, arch: 0.24 }, glazing: "grid", joinery: [0x23272e, 0x2f4a44], front: "steel" },
  timber: { bay: 1.7, hole: { w: 0.98, h: 1.3, sill: 0.86, arch: 0 }, glazing: "grid", joinery: [WHITE, 0x5b2f28], front: "timber" },
};

function shutters({ stone }: Site, { x, y, w, h }: Opening, color: number): void {
  const leaf = w * 0.48;
  for (const side of [-1, 1]) {
    const at = x + side * (w / 2 + leaf / 2 + 0.05);
    stone.relief(at, y, leaf, h, 0.05, color);
    for (const [from, tall] of [[0.08, 0.4], [0.54, 0.38]] as const) stone.relief(at, y + h * from, leaf - 0.12, h * tall, 0.075, color);
  }
}

function sill({ stone }: Site, { x, y, w }: Opening, color = TRIM): void {
  stone.relief(x, y - 0.1, w + 0.26, 0.1, 0.16, color);
}

function surround({ stone }: Site, opening: Opening, width: number, out: number, color = TRIM): void {
  const { x, y, w, h, arch = 0 } = opening;
  for (const side of [-1, 1]) stone.relief(x + side * (w / 2 + width / 2), y, width, h - arch, out, color);
  if (arch > 0) stone.archway(opening, width, out, color);
  else stone.relief(x, y + h, w + width * 2, width, out, color);
}

function keystone({ stone }: Site, { x, y, w, h }: Opening): void {
  for (const side of [-1, 1]) {
    for (let i = 0; i < 2; i += 1) {
      const from = side * (0.12 + (i * (w / 2 + 0.06)) / 2);
      const to = side * (0.12 + ((i + 1) * (w / 2 + 0.06)) / 2);
      const [a, b] = [Math.min(from, to), Math.max(from, to)];
      const lean = (value: number) => value * 1.14;
      stone.quad([x + a + 0.008, y + h, 0.045], [x + b - 0.008, y + h, 0.045], [x + lean(b) - 0.008, y + h + 0.3, 0.045], [x + lean(a) + 0.008, y + h + 0.3, 0.045], "plain", i ? TRIM : 0xd9cdb8);
    }
  }
  stone.relief(x, y + h - 0.03, 0.22, 0.38, 0.1, TRIM);
}

function hood({ stone }: Site, { x, y, w, h }: Opening, isPeaked: boolean): void {
  const top = y + h + 0.14;
  stone.relief(x, top, w + 0.44, 0.08, 0.24, TRIM);
  for (const side of [-1, 1]) stone.relief(x + side * (w / 2 + 0.08), top - 0.24, 0.1, 0.24, 0.16, TRIM);
  if (!isPeaked) return;
  const [half, peak] = [w / 2 + 0.22, top + 0.42];
  stone.quad([x - half, top + 0.08, 0.2], [x + half, top + 0.08, 0.2], [x, peak, 0.2], [x, peak, 0.2], "plain", TRIM);
  for (const side of [-1, 1]) stone.quad([x + side * half, top + 0.08, 0.24], [x, peak + 0.05, 0.24], [x, peak + 0.05, 0], [x + side * half, top + 0.08, 0], "plain", 0xd9cdb8);
}

function balcony(site: Site, x: number, y: number, w: number, out = 0.68): void {
  const { stone, shade } = site;
  stone.box(x, y - 0.13, out / 2, w, 0.13, out + 0.04, TRIM);
  for (const side of [-1, 1]) stone.relief(x + side * (w / 2 - 0.22), y - 0.42, 0.13, 0.3, out * 0.6, TRIM);
  const [x0, x1, front, top] = [x - w / 2 + 0.03, x + w / 2 - 0.03, out - 0.03, y + 0.86];
  stone.quad([x0, y, front], [x1, y, front], [x1, top, front], [x0, top, front], "rail", IRON);
  for (const edge of [x0, x1]) {
    stone.quad([edge, y, front], [edge, y, 0], [edge, top, 0], [edge, top, front], "rail", IRON);
    stone.box(edge, y, front, 0.06, 0.94, 0.06, IRON);
  }
  stone.box(x, top - 0.02, front, w, 0.045, 0.06, IRON);
  shade.box(x, y - 0.13, out / 2, w, 0.13, out, 0);
}

function planted(site: Site, { x, y, w }: Opening, out: number, seed: number): void {
  site.put(site.outdoors, seed < 0.5 ? "window_box_red" : "window_box_mixed", x, y - 0.02, out, 0, 0xffffff, [w / 1.05, 1, 1]);
}

function stoop(site: Site, { x, y, w, h }: Opening, color: number, joinery: number, seed: number): void {
  const { stone } = site;
  for (const [width, high, deep] of [[1.6, 0.13, 0.6], [1.6, 0.26, 0.32]] as const) stone.box(x, 0, deep / 2, width, high, deep, 0xb9ae9c);
  const z = -REVEAL;
  stone.upright(x - w / 2, x + w / 2, y, y + 2.02, z, { kind: "plain", color: joinery });
  for (const [px, py, pw, ph] of [[-0.24, 0.16, 0.32, 0.62], [0.24, 0.16, 0.32, 0.62], [-0.24, 0.96, 0.32, 0.86], [0.24, 0.96, 0.32, 0.86]] as const) stone.relief(x + (px * w) / 1.04, y + py, pw, ph, 0.03, joinery, z);
  stone.relief(x, y + 0.86, 0.3, 0.05, 0.05, 0xc9a053, z);
  stone.relief(x + w / 2 - 0.12, y + 0.92, 0.07, 0.07, 0.09, 0xc9a053, z);
  site.glaze({ x, y: y + 2.02, w, h: h - 2.02 }, z, { width: 1.6, sill: 0, seed }, "single", WHITE);
  for (const side of [-1, 1]) {
    stone.relief(x + side * (w / 2 + 0.14), y, 0.2, h + 0.06, 0.13, color);
    stone.relief(x + side * (w / 2 + 0.14), y + h - 0.02, 0.26, 0.12, 0.18, color);
    site.put(site.outdoors, "wall_lantern", x + side * (w / 2 + 0.52), 1.95, 0);
  }
  stone.relief(x, y + h + 0.1, w + 0.72, 0.14, 0.34, color);
  stone.quad([x - w / 2 - 0.36, y + h + 0.24, 0.26], [x + w / 2 + 0.36, y + h + 0.24, 0.26], [x, y + h + 0.66, 0.26], [x, y + h + 0.66, 0.26], "plain", color);
  for (const side of [-1, 1]) stone.quad([x + side * (w / 2 + 0.4), y + h + 0.24, 0.34], [x, y + h + 0.72, 0.34], [x, y + h + 0.72, 0], [x + side * (w / 2 + 0.4), y + h + 0.24, 0], "plain", 0xd0c5b0);
}

function groundFloor(site: Site, b: Building, look: Look, joinery: number, finish: Finish, rnd: () => number): void {
  const { w, color } = b;
  const isMasonry = b.wall === "brick" || b.wall === "stone";
  const base: Finish = { kind: isMasonry ? "stone" : finish.kind, color: isMasonry ? 0xc4b9a6 : color, plan: BLANK };
  const door: Opening = { x: 0, y: 0.26, w: 1.04, h: 2.4 };
  const reach = w / 2 - 1.05;
  const each = Math.max(1, Math.floor(reach / 1.45));
  const windows = [-1, 1].flatMap((side) =>
    Array.from({ length: each }, (_, i): Opening => ({ x: side * (1.05 + ((i + 0.5) * reach) / each), y: 0.95, w: Math.min(look.hole.w, 1.05), h: 1.6, arch: look.hole.arch })),
  );
  site.stone.pierced({ x0: -w / 2, x1: w / 2, y0: 0, y1: DOOR_ZONE }, [door, ...windows], base, { depth: REVEAL, color: TRIM });
  stoop(site, door, TRIM, joinery, rnd());
  for (const opening of windows) {
    site.glaze(opening, -REVEAL, { width: 2.8, sill: 0.9, seed: rnd() }, look.glazing, look.joinery[0]!);
    surround(site, opening, 0.12, 0.05);
    sill(site, opening);
    if (rnd() < 0.5) planted(site, opening, 0.12, rnd());
  }
  site.stone.relief(0, 0, w, 0.34, 0.05, 0xa89d8b);
  site.stone.relief(0, DOOR_ZONE - 0.1, w + 0.1, 0.16, 0.14, TRIM);
}

function oriel(site: Site, b: Building, look: Look, x: number, floors: number, finish: Finish, rnd: () => number): void {
  const { stone, shade } = site;
  const [half, out] = [0.72, 0.62];
  const wing = out * Math.SQRT2;
  const from = DOOR_ZONE + 0.12;
  const slab = (y: number, h: number, grow: number, color: number) => {
    const [a, c, front] = [half + out + grow, half + grow * 0.5, out + grow];
    for (const level of [y, y + h]) stone.quad([x - a, level, 0], [x + a, level, 0], [x + c, level, front], [x - c, level, front], "plain", color);
    stone.quad([x - c, y, front], [x + c, y, front], [x + c, y + h, front], [x - c, y + h, front], "plain", color);
    for (const side of [-1, 1]) stone.quad([x + side * c, y, front], [x + side * a, y, 0], [x + side * a, y + h, 0], [x + side * c, y + h, front], "plain", color);
  };
  slab(from - 0.16, 0.16, 0.08, TRIM);
  for (const side of [-1, 1]) stone.relief(x + side * 0.55, from - 0.6, 0.14, 0.44, 0.42, TRIM);
  for (let floor = 1; floor < floors; floor += 1) {
    const y0 = DOOR_ZONE + (floor - 1) * STOREY + (floor === 1 ? 0.12 : 0);
    const y1 = DOOR_ZONE + floor * STOREY - (floor === floors - 1 ? 0.42 : 0);
    const seed = rnd();
    const face = (width: number, hole: number) => {
      const opening: Opening = { x: 0, y: DOOR_ZONE + (floor - 1) * STOREY + 0.72, w: hole, h: 1.55, arch: look.hole.arch };
      stone.pierced({ x0: -width / 2, x1: width / 2, y0, y1 }, [opening], finish, { depth: 0.1, color: TRIM });
      site.glaze(opening, -0.1, { width: 3, sill: 0.7, seed }, look.glazing, look.joinery[0]!);
      surround(site, opening, 0.09, 0.05);
      stone.relief(0, opening.y - 0.08, width, 0.08, 0.1, TRIM);
      stone.relief(0, y0 + 0.14, hole, 0.34, 0.035, TRIM);
    };
    stone.within(x, 0, out, 0, () => face(half * 2, 0.98));
    for (const side of [-1, 1]) stone.within(x + side * (half + out / 2), 0, out / 2, (side * Math.PI) / 4, () => face(wing, 0.52));
  }
  const top = DOOR_ZONE + (floors - 1) * STOREY - 0.42;
  slab(top, 0.16, 0.14, TRIM);
  shade.box(x, from, out / 2, half * 2 + out, top - from, out, b.color);
}

function fireEscape(site: Site, x: number, floors: number): void {
  const { stone, shade } = site;
  const [w, out] = [2.5, 0.85];
  for (let floor = 1; floor < floors; floor += 1) {
    const y = DOOR_ZONE + (floor - 1) * STOREY + 0.24;
    stone.box(x, y - 0.06, out / 2 + 0.04, w, 0.06, out, IRON);
    const top = y + 0.9;
    stone.quad([x - w / 2, y, out], [x + w / 2, y, out], [x + w / 2, top, out], [x - w / 2, top, out], "rail", IRON);
    for (const side of [-1, 1]) {
      stone.quad([x + (side * w) / 2, y, out], [x + (side * w) / 2, y, 0], [x + (side * w) / 2, top, 0], [x + (side * w) / 2, top, out], "rail", IRON);
      stone.box(x + (side * w) / 2, y, out, 0.05, 0.92, 0.05, IRON);
    }
    shade.box(x, y - 0.06, out / 2, w, 0.06, out, 0);
    if (floor === floors - 1) continue;
    const lean = floor % 2 ? 1 : -1;
    const [from, to] = [[x - lean * 0.85, y], [x + lean * 0.75, y + STOREY]] as const;
    for (const z of [out - 0.42, out - 0.08]) stone.beam(from, to, 0.07, 0.03, IRON, z);
    for (let step = 1; step < 11; step += 1) stone.box(from[0] + ((to[0] - from[0]) * step) / 11, y + (STOREY * step) / 11, out - 0.24, 0.2, 0.03, 0.34, IRON);
  }
}

function timberFrame({ stone }: Site, w: number, y: number, openings: readonly Opening[], bay: number, floor: number): void {
  const [low, high] = [y + 0.1, y + STOREY - 0.1];
  for (const level of [y, y + STOREY - 0.17]) stone.relief(0, level, w, 0.17, 0.05, TIMBER);
  const columns = openings.length;
  for (let i = 0; i <= columns; i += 1) {
    const x = Math.max(-w / 2 + 0.08, Math.min(w / 2 - 0.08, -w / 2 + i * bay));
    stone.relief(x, low, 0.16, high - low, 0.045, TIMBER);
  }
  openings.forEach(({ x, y: bottom, w: width, h }, i) => {
    for (const side of [-1, 1]) stone.relief(x + side * (width / 2 + 0.05), low, 0.1, high - low, 0.04, TIMBER);
    for (const level of [bottom - 0.1, bottom + h]) stone.relief(x, level, bay - 0.1, 0.1, 0.055, TIMBER);
    const [a, b, top] = [x - width / 2, x + width / 2, bottom - 0.1];
    if ((i + floor) % 2) {
      stone.beam([a, low + 0.05], [b, top], 0.09, 0.035, TIMBER);
      stone.beam([b, low + 0.05], [a, top], 0.09, 0.035, TIMBER);
    } else {
      stone.beam([a, low + 0.05], [x, top], 0.09, 0.035, TIMBER);
      stone.beam([b, low + 0.05], [x, top], 0.09, 0.035, TIMBER);
    }
  });
}

export function raiseHouse(site: Site, b: Building): void {
  const rnd = seeded(b.seed);
  const { w, d, floors, color, wall, style } = b;
  const { stone, shade } = site;
  const look = LOOKS[style];
  const joinery = JOINERY[Math.floor(rnd() * JOINERY.length)]!;
  const sash = look.joinery[Math.floor(rnd() * look.joinery.length)]!;
  const columns = Math.max(2, Math.round(w / look.bay));
  const bay = w / columns;
  const top = DOOR_ZONE + (floors - 1) * STOREY;
  const kind: FacadeKind = wall;
  const finish: Finish = { kind, color, plan: BLANK };
  const party: Finish = { kind, color, plan: [2.4, STOREY, 0.45, rnd()] };
  const seed = rnd();
  stone.walls(-w / 2, w / 2, -d, 0, 0, DOOR_ZONE, null, { kind: "stone", color: 0xb9ae9c, plan: BLANK }, { kind: "plain", color });
  stone.walls(-w / 2, w / 2, -d, 0, DOOR_ZONE, top, null, party, party);

  if (b.sign >= 0) raiseShopfront(site, b, look.front, joinery, rnd);
  else groundFloor(site, b, look, joinery, finish, rnd);

  const hasOriel = style === "painted" && floors > 1;
  const orielAt = hasOriel ? (seed < 0.5 ? -1 : 1) * (w / 2 - 1.62) : 0;
  const escape = style === "loft" && floors > 2 ? Math.floor(seed * columns) : -1;
  const lead = style === "timber" ? 0.14 : 0;
  const shutter = JOINERY[Math.floor(rnd() * JOINERY.length)]!;
  const hasShutters = style === "canal" || (style === "terrace" && wall === "stucco");
  for (let floor = 1; floor < floors; floor += 1) {
    const y = DOOR_ZONE + (floor - 1) * STOREY;
    const { w: hole, h, sill: from, arch } = look.hole;
    const width = Math.min(hole, bay - (hasShutters ? 0.72 : 0.34));
    const openings = Array.from({ length: columns }, (_, i): Opening => ({ x: (i + 0.5) * bay - w / 2, y: y + from, w: hasShutters ? Math.min(width, bay * 0.5) : width, h, arch })).filter(
      ({ x }) => !hasOriel || Math.abs(x - orielAt) > 1.34 + hole / 2 + 0.12,
    );
    stone.within(0, 0, lead * floor, 0, () => {
      stone.pierced({ x0: -w / 2, x1: w / 2, y0: y, y1: y + STOREY }, openings, finish, { depth: REVEAL, color: style === "loft" ? color : TRIM });
      for (const [i, opening] of openings.entries()) {
        site.glaze(opening, -REVEAL, { width: bay, sill: from, seed: rnd() }, look.glazing, sash);
        if (style === "terrace") {
          keystone(site, opening);
          sill(site, opening);
          if (hasShutters) shutters(site, opening, shutter);
          if (rnd() < 0.34) planted(site, opening, 0.14, rnd());
        } else if (style === "boulevard") {
          surround(site, opening, 0.13, 0.07);
          if (floor === 1) hood(site, opening, i % 2 === 0);
          else keystone(site, opening);
          if (floor !== 1 && floor !== floors - 1) balcony(site, opening.x, opening.y, width + 0.36, 0.24);
        } else if (style === "canal") {
          surround(site, opening, 0.08, 0.05, WHITE);
          sill(site, opening);
          shutters(site, opening, shutter);
          if (rnd() < 0.3) planted(site, opening, 0.14, rnd());
        } else if (style === "painted") {
          surround(site, opening, 0.12, 0.07);
          hood(site, opening, floor === floors - 1);
          sill(site, opening);
        } else if (style === "deco") {
          for (const level of [opening.y - 0.12, opening.y + h]) stone.relief(0, level, w, 0.12, 0.1, TRIM);
          stone.relief(opening.x, y + 0.2, hole, 0.3, 0.05, joinery);
        } else if (style === "loft") {
          stone.archway(opening, 0.16, 0.05, 0xbfa58c);
          sill(site, opening, 0xb5a690);
        }
      }
      if (style === "timber") {
        timberFrame(site, w, y, openings, bay, floor);
        for (const opening of openings) if (rnd() < 0.55) planted(site, opening, 0.1, rnd());
        stone.quad([-w / 2, y, -lead], [w / 2, y, -lead], [w / 2, y, 0], [-w / 2, y, 0], "plain", TIMBER);
        for (const side of [-1, 1]) stone.quad([(side * w) / 2, y, 0], [(side * w) / 2, y, -lead * floor], [(side * w) / 2, y + STOREY, -lead * floor], [(side * w) / 2, y + STOREY, 0], "plain", color);
        for (let i = 0; i <= columns * 2; i += 1) stone.relief(-w / 2 + 0.1 + (i * (w - 0.2)) / (columns * 2), y - 0.12, 0.12, 0.12, 0.05, TIMBER);
      }
    });
    if (style === "boulevard") {
      stone.relief(0, y - 0.05, w + 0.06, 0.14, 0.12, TRIM);
      if (floor === 1 || floor === floors - 1) balcony(site, 0, y + from, w - 0.3, floor === 1 ? 0.72 : 0.5);
    }
    if (style === "loft") stone.relief(0, y - 0.06, w, 0.1, 0.06, 0xb5a690);
    if (style === "painted" || style === "terrace") stone.relief(0, y - 0.05, w + 0.04, 0.12, 0.08, TRIM);
  }
  if (hasOriel) oriel(site, b, look, orielAt, floors, finish, rnd);
  if (escape >= 0) fireEscape(site, (escape + 0.5) * bay - w / 2, floors);
  if (style === "loft" || style === "deco") for (let i = 0; i <= columns; i += 1) stone.relief(Math.max(-w / 2 + 0.14, Math.min(w / 2 - 0.14, i * bay - w / 2)), DOOR_ZONE, 0.28, top - DOOR_ZONE + (style === "deco" ? 0.5 : 0), 0.12, style === "deco" ? TRIM : color, 0, style === "deco" ? "plain" : "brick");
  const pipe = (seed < 0.5 ? 1 : -1) * (w / 2 - 0.1);
  stone.tube(pipe, DOOR_ZONE, 0.13 + lead * (floors - 1), top - DOOR_ZONE, 0.05, 0.05, 6, 0x5b626b, false);
  shade.box(0, 0, -d / 2, w, top, d, 0);

  const block = { w, d };
  if (b.roof === "gable") {
    stone.within(0, 0, lead * (floors - 1), 0, () => {
      const h = gable(site, { w, d: d + lead * (floors - 1) }, top, rnd, finish, style === "timber" ? 0.62 : 0.5);
      const opening: Opening = { x: 0, y: top + h * 0.14, w: 0.8, h: Math.min(1.15, h * 0.48), arch: 0 };
      site.glaze(opening, 0.05, { width: 2.4, sill: 0.9, seed: rnd() }, look.glazing, sash);
      surround(site, opening, 0.12, 0.1);
      sill(site, opening);
      if (style === "timber") for (const side of [-1, 1]) {
        stone.beam([side * w * 0.42, top + 0.1], [side * w * 0.1, top + h * 0.72], 0.13, 0.04, TIMBER);
        stone.beam([side * w * 0.2, top], [side * w * 0.2, top + h * 0.56], 0.13, 0.045, TIMBER);
      }
      if (style === "painted") for (let i = -4; i <= 4; i += 1) stone.beam([i * 0.05, top + h * 0.78], [i * 0.13, top + h * 0.78 + 0.42 - Math.abs(i) * 0.05], 0.04, 0.06, TRIM);
    });
    shade.box(0, top, -d / 2, w * 0.5, w * 0.3, d, 0);
    return;
  }
  if (b.roof === "step") return steppedGable(site, block, top, rnd, kind, color);
  if (b.roof === "bell") return bellGable(site, block, top, rnd, kind, color);
  if (b.roof === "crown") return decoCrown(site, block, top, rnd, color);
  brackets(stone, w, top - 0.3, style === "terrace" ? 0.3 : 0.62, style === "terrace" ? 0.12 : 0.34, style === "terrace" ? 0.16 : 0.24, style === "loft" ? 0xb5a690 : TRIM);
  cornice(stone, w, d, top, style === "loft" ? 0xb5a690 : TRIM);
  if (b.roof === "mansard") mansard(site, block, top, rnd, columns);
  else flatRoof(stone, block, top, rnd, wall === "brick" ? TRIM : color);
}
