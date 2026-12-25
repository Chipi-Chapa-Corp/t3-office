import type { Masonry, Point } from "../../world/masonry.ts";
import type { Site } from "../../world/site.ts";
import { disc, raiseStorefront } from "../raiseStorefront.ts";
import { PET_SHOP } from "./sizes.ts";

const PINE = 0x2f5c4d;
const CREAM = 0xf3e6cd;
const CORAL = 0xe07a5a;
const IRON = 0x2b3038;
const STEEL = 0xaeb6bd;
const HANGING = { x: 4.4, y: 3.62, out: 0.95, radius: 0.46 } as const;
const TIE = { x: -1.36, up: 0.62 } as const;
const TOES = [[-0.24, 0.05, 0.078], [-0.09, 0.2, 0.09], [0.09, 0.2, 0.09], [0.24, 0.05, 0.078]] as const;

function paw(stone: Masonry, z: number): void {
  disc(stone, [0, 0, z], [0.001, HANGING.radius], CORAL, undefined, 28);
  disc(stone, [0, 0, z + 0.008], [HANGING.radius - 0.05, HANGING.radius - 0.02], CREAM, undefined, 28);
  disc(stone, [0, -0.12, z + 0.008], [0.001, 0.155], CREAM, undefined, 16);
  for (const [x, y, radius] of TOES) disc(stone, [x, y, z + 0.008], [0.001, radius], CREAM, undefined, 12);
}

function hangSign({ stone }: Site): void {
  const { x, y, out, radius } = HANGING;
  stone.box(x, y + radius + 0.1, out / 2 + 0.1, 0.05, 0.05, out + 0.4, IRON);
  stone.within(x, y, out, Math.PI / 2, () => {
    for (const side of [-0.2, 0.2]) stone.box(side, radius - 0.1, 0, 0.02, 0.22, 0.02, IRON);
    for (const turn of [0, Math.PI]) stone.within(0, 0, 0, turn, () => paw(stone, 0.03));
    const rim = (step: number, z: number): Point => [Math.cos((step / 28) * Math.PI * 2) * radius, Math.sin((step / 28) * Math.PI * 2) * radius, z];
    for (let i = 0; i < 28; i += 1) stone.quad(rim(i, 0.03), rim(i, -0.03), rim(i + 1, -0.03), rim(i + 1, 0.03), "plain", CREAM);
  });
}

function leaveWater({ stone }: Site): void {
  stone.box(TIE.x, TIE.up, 0.12, 0.09, 0.09, 0.05, IRON);
  stone.beam([TIE.x, TIE.up + 0.02], [TIE.x, TIE.up - 0.11], 0.03, 0.03, 0xc9a053, 0.14);
  stone.tube(TIE.x - 0.05, 0, 0.36, 0.09, 0.17, 0.14, 14, STEEL, false);
  stone.box(TIE.x - 0.05, 0.03, 0.36, 0.2, 0.035, 0.2, 0x7fc4d8);
}

export const raisePetShop = raiseStorefront(
  PET_SHOP,
  { walls: 0xe2c79a, dado: { high: 1.02, color: 0x5f8f78 }, trim: 0xb98a5a, ceiling: 0xd9c19a, beams: 0, under: { depth: 0.06, color: 0x4a372b }, joinery: PINE, frame: CREAM },
  (site) => {
    hangSign(site);
    leaveWater(site);
  },
);
