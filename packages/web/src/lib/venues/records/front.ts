import type { Masonry, Point } from "../../world/masonry.ts";
import { disc, raiseStorefront } from "../raiseStorefront.ts";
import { PIT, RECORD_SHOP } from "./sizes.ts";

const STONE = 0xe6d6b6;
const SOOT = 0x2b3038;
const CORAL = 0xd9563c;
const GOLD = 0xd6b25f;
const VINYL = { ink: 0x17181d, groove: 0x2a2c33, sheen: 0x4a4e58 } as const;
const RECORD = { x: 3.1, y: 4.75, radius: 1.3, out: 0.16, thick: 0.07 } as const;
const GROOVES = [[1.13, 1.19], [0.94, 0.99], [0.75, 0.79], [0.58, 0.61]] as const;
const SIDES = 40;
const LAYER = 0.008;

function hangRecord(stone: Masonry): void {
  const { x, y, radius, out, thick } = RECORD;
  const face = out + thick;
  const rim = (step: number, z: number): Point => [x + Math.cos((step / SIDES) * Math.PI * 2) * radius, y + Math.sin((step / SIDES) * Math.PI * 2) * radius, z];
  for (let i = 0; i < SIDES; i += 1) stone.quad(rim(i, face), rim(i, out), rim(i + 1, out), rim(i + 1, face), "plain", VINYL.groove);
  for (const at of [-0.7, 0.7]) stone.box(x + at, y, out / 2, 0.08, 0.08, out, SOOT);
  disc(stone, [x, y, face], [0.48, radius], VINYL.ink, undefined, SIDES);
  for (const groove of GROOVES) disc(stone, [x, y, face + LAYER], groove, VINYL.groove, undefined, SIDES);
  for (const turn of [0.62, 0.62 + Math.PI]) disc(stone, [x, y, face + LAYER * 2], [0.52, radius - 0.04], VINYL.sheen, [turn - 0.13, turn + 0.13], 2);
  disc(stone, [x, y, face], [0.38, 0.48], STONE);
  disc(stone, [x, y, face], [0.05, 0.38], CORAL);
  disc(stone, [x, y, face + LAYER], [0.001, 0.06], SOOT, undefined, 12);
  const [pivot, elbow, needle] = [[x + 1.5, y + 1.15], [x + 1.4, y + 0.3], [x + 0.78, y - 0.12]] as const;
  stone.box(pivot[0], pivot[1] - 0.2, face / 2 + 0.05, 0.36, 0.36, face + 0.1, STONE);
  stone.beam(pivot, elbow, 0.075, 0.07, GOLD, face + 0.05);
  stone.beam(elbow, needle, 0.075, 0.07, GOLD, face + 0.05);
  stone.box(needle[0] - 0.05, needle[1] - 0.14, face + 0.07, 0.2, 0.26, 0.13, CORAL);
}

export const raiseRecordShop = raiseStorefront(
  RECORD_SHOP,
  { walls: 0x2f5a63, dado: { high: 1.05, color: 0x5d4030 }, trim: 0xe9d8b8, ceiling: 0x4a3a33, beams: 5, under: { depth: PIT.depth + 0.1, color: 0x2a211d }, joinery: 0x24343c, frame: CORAL },
  ({ stone }) => hangRecord(stone),
);
