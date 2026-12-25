import { UPLIGHT_GAP } from "./facadeShader.ts";
import { SIGNS } from "./houseRow.ts";
import { ARCHWAY, CHURCH_TOWER } from "./levels.ts";
import { LOOKOUT } from "./lookout.ts";
import { type Building, type BuildingKind, type Glow, toWorldSpot } from "./plan.ts";
import type { Site } from "./site.ts";
import { cellCentre, planShop } from "./shopPlan.ts";
import { THEME } from "./theme.ts";

interface LitWall {
  readonly across: number;
  readonly out: number;
  readonly up: number;
  readonly turn: number;
  readonly half: number;
}

interface Uplight {
  readonly across: number;
  readonly out: number;
  readonly up: number;
}

const FLUSH = 0.04;
const FROM_WALL = 0.32;
const CASE = 0x2a2e36;
const LENS = 0xffcf98;
const PORTICO = { half: 5.2, floor: -0.12, door: 0.95 } as const;

const LIT_WALLS: Partial<Record<BuildingKind, (building: Building) => readonly LitWall[]>> = {
  gate: ({ w, d }) => [
    { across: 0, out: 0, up: 0, turn: 0, half: w / 2 },
    { across: 0, out: -d, up: 0, turn: Math.PI, half: w / 2 },
  ],
  church: ({ w, d }) => [
    { across: 0, out: CHURCH_TOWER.out, up: 0, turn: 0, half: CHURCH_TOWER.half },
    { across: -w / 2, out: -d / 2, up: 0, turn: -Math.PI / 2, half: d / 2 },
    { across: w / 2, out: -d / 2, up: 0, turn: Math.PI / 2, half: d / 2 },
  ],
  hall: ({ sign }) => (SIGNS[sign] === "LIBRARY" ? [{ across: 0, out: 0, up: PORTICO.floor, turn: 0, half: PORTICO.half }] : []),
};

function isInTheWay({ kind, w }: Building, { across, out }: Uplight): boolean {
  if (kind === "gate") return Math.abs(across) < ARCHWAY.w / 2;
  if (kind === "hall") return Math.abs(across) < PORTICO.door;
  return kind === "church" && across > w / 2 && out > -LOOKOUT.length;
}

function uplightsOf(building: Building): readonly Uplight[] {
  const lamps = (LIT_WALLS[building.kind]?.(building) ?? []).flatMap(({ across, out, up, turn, half }) => {
    const pairs = Math.floor(half / UPLIGHT_GAP + 0.5);
    return Array.from({ length: pairs * 2 }, (_, i) => {
      const at = (i - pairs + 0.5) * UPLIGHT_GAP;
      return { across: across + at * Math.cos(turn) + FROM_WALL * Math.sin(turn), out: out - at * Math.sin(turn) + FROM_WALL * Math.cos(turn), up };
    });
  });
  return lamps.filter((lamp) => !isInTheWay(building, lamp));
}

export function glowUplights(building: Building): readonly Glow[] {
  return uplightsOf(building).map(({ across, out }) => ({ ...toWorldSpot(building, across, out), radius: 1.8, color: THEME.lamplight, strength: 0.8 }));
}

export function glowShopWindows(building: Building): readonly Glow[] {
  const shop = planShop(building);
  return Array.from({ length: shop.cells }, (_, cell) => ({ ...toWorldSpot(building, cellCentre(shop, cell), 0.9), radius: 2.3, color: THEME.lamplight, strength: 0.8 }));
}

export function layUplights({ stone }: Site, building: Building): void {
  for (const { across: x, out: z, up: y } of uplightsOf(building)) {
    stone.box(x, y, z, 0.3, FLUSH, 0.3, CASE);
    stone.quad([x - 0.11, y + FLUSH + 0.005, z + 0.11], [x + 0.11, y + FLUSH + 0.005, z + 0.11], [x + 0.11, y + FLUSH + 0.005, z - 0.11], [x - 0.11, y + FLUSH + 0.005, z - 0.11], "lamp", LENS);
  }
}
