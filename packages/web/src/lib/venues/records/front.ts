import { SIGNS } from "../../world/houseRow.ts";
import type { Finish, Masonry, Opening, Point } from "../../world/masonry.ts";
import { signBand } from "../../world/shopfront.ts";
import type { Site } from "../../world/site.ts";
import { DOOR, THICK, WINDOWS } from "./sizes.ts";

const STONE = 0xe6d6b6;
const SOOT = 0x2b3038;
const CORAL = 0xd9563c;
const HONEY = 0xffc98a;
const VINYL = { ink: 0x17181d, groove: 0x2a2c33, sheen: 0x4a4e58 } as const;
const RECORD = { x: 3.05, y: 4.5, radius: 1.42, out: 0.2, thick: 0.07 } as const;
const GROOVES = [[1.3, 1.24], [1.08, 1.03], [0.86, 0.82], [0.68, 0.65]] as const;
const SIDES = 40;
const LAYER = 0.008;
const PLINTH = 0.34;
const COURSE = 3.36;
const SIGN = { x: -2, y: 3.86, w: 5.3, h: 0.98 } as const;
const PANES = 1.15;

function sector(stone: Masonry, [inner, outer]: readonly [number, number], z: number, color: number, from = 0, to = Math.PI * 2, steps = SIDES): void {
  const spot = (step: number, radius: number): Point => {
    const angle = from + ((to - from) * step) / steps;
    return [RECORD.x + Math.cos(angle) * radius, RECORD.y + Math.sin(angle) * radius, z];
  };
  for (let i = 0; i < steps; i += 1) stone.quad(spot(i, inner), spot(i, outer), spot(i + 1, outer), spot(i + 1, inner), "plain", color);
}

function hangRecord(stone: Masonry): void {
  const { x, y, radius, out, thick } = RECORD;
  const face = out + thick;
  const rim = (step: number, z: number): Point => [x + Math.cos((step / SIDES) * Math.PI * 2) * radius, y + Math.sin((step / SIDES) * Math.PI * 2) * radius, z];
  for (let i = 0; i < SIDES; i += 1) stone.quad(rim(i, face), rim(i, out), rim(i + 1, out), rim(i + 1, face), "plain", VINYL.groove);
  sector(stone, [0.5, radius], face, VINYL.ink);
  sector(stone, [radius, 0.5], out, VINYL.ink);
  for (const [outer, inner] of GROOVES) sector(stone, [inner, outer], face + LAYER, VINYL.groove);
  for (const turn of [0.62, 0.62 + Math.PI]) sector(stone, [0.56, radius - 0.04], face + LAYER * 2, VINYL.sheen, turn - 0.13, turn + 0.13, 2);
  sector(stone, [0.4, 0.5], face, STONE);
  sector(stone, [0.05, 0.4], face, CORAL);
  sector(stone, [0.001, 0.06], face + LAYER, SOOT, 0, Math.PI * 2, 12);
  const pivot = [x + 1.62, y + 1.05] as const;
  const needle = [x + 0.86, y - 0.12] as const;
  const elbow = [x + 1.5, y + 0.3] as const;
  stone.within(pivot[0], pivot[1], 0, 0, () => stone.box(0, -0.2, 0.2, 0.4, 0.4, 0.4, STONE));
  stone.beam([pivot[0], pivot[1] + 0.34], elbow, 0.075, 0.07, 0xd6b25f, face + 0.05);
  stone.beam(elbow, needle, 0.075, 0.07, 0xd6b25f, face + 0.05);
  stone.box(needle[0] - 0.05, needle[1] - 0.14, face + 0.07, 0.2, 0.26, 0.13, CORAL);
}

function glazeWindow({ stone }: Site, { x, y, w, h }: Opening): void {
  const bars = Math.round(w / PANES);
  for (let i = 1; i < bars; i += 1) stone.box(x - w / 2 + (w * i) / bars, y, -THICK / 2, 0.05, h, 0.07, SOOT);
  stone.box(x, y + h - 0.62, -THICK / 2, w, 0.05, 0.07, SOOT);
  stone.relief(x, y - 0.1, w + 0.24, 0.1, 0.12, STONE);
  stone.relief(x, y + h, w + 0.24, 0.17, 0.05, STONE);
}

export function raiseFront(site: Site, openings: readonly Opening[], { half, top }: { readonly half: number; readonly top: number }, brick: Finish): void {
  const { stone } = site;
  stone.lightAtNight("floodlit");
  stone.pierced({ x0: -half, x1: half, y0: 0, y1: top }, openings, brick, { depth: THICK, color: STONE });
  for (const [from, to] of [[-half, DOOR.x - DOOR.w / 2], [DOOR.x + DOOR.w / 2, half]] as const) stone.relief((from + to) / 2, 0, to - from, PLINTH, 0.05, SOOT);
  for (const window of WINDOWS) glazeWindow(site, window);
  stone.lining(DOOR, 0.12, 0.07, CORAL);
  stone.relief(DOOR.x, DOOR.y + DOOR.h + 0.24, DOOR.w + 0.7, 0.07, 0.75, SOOT);
  stone.box(DOOR.x, DOOR.y + DOOR.h + 0.19, 0.36, 0.34, 0.05, 0.12, HONEY, "lamp");
  stone.relief(0, COURSE, half * 2 + 0.08, 0.14, 0.09, STONE);
  stone.relief(0, top - 0.02, half * 2 + 0.1, 0.14, 0.12, STONE);
  stone.relief(SIGN.x, SIGN.y - 0.12, SIGN.w + 0.24, SIGN.h + 0.24, 0.07, CORAL);
  signBand(site, SIGNS.indexOf("RECORDS"), SIGN.x, SIGN.y, SIGN.w, SIGN.h, 0.16, VINYL.ink);
  for (const across of [-1.75, 0, 1.75]) {
    stone.beam([SIGN.x + across, SIGN.y + SIGN.h + 0.36], [SIGN.x + across, SIGN.y + SIGN.h + 0.1], 0.03, 0.42, SOOT);
    stone.box(SIGN.x + across, SIGN.y + SIGN.h + 0.12, 0.44, 0.3, 0.09, 0.16, HONEY, "lamp");
  }
  hangRecord(stone);
}
