import { type Lever, LEVERS } from "@t3-office/protocol";
import { type Placement, toWorldSpot } from "../plan.ts";
import { SHOP } from "../shopPlan.ts";
import type { Cellar } from "./cellarPlan.ts";

export const LEVER = { pivot: 1.3, out: 0.13, length: 0.4, up: 0.35, down: 2.6, lamp: 1.86 } as const;
export const LEVER_ACROSS: Readonly<Record<Lever, number>> = { light: -1.2, music: -0.4, ball: 0.4, fog: 1.2, laundry: 2.05 };
export const CEILING = SHOP.height - SHOP.floor;
export const BALL = { radius: 0.27, hidden: CEILING + 0.3, low: CEILING - 0.78 } as const;
export const CANS = [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const;
const REACH = 0.62;
const STANDS_OFF = 1.5;

export const middleOf = ({ back }: Cellar): number => (SHOP.front + back) / 2;
export const canSpot = ({ halfWidth, back }: Cellar, [aside, deep]: readonly [number, number]) => ({ x: aside * (halfWidth - 1), y: CEILING - 0.24, z: (SHOP.front + back) / 2 + deep * ((SHOP.front - back) / 2 - 1.5) });

export function leverNear(cellar: Cellar, across: number, out: number): Lever | null {
  if (out - cellar.back > STANDS_OFF) return null;
  const nearest = LEVERS.toSorted((a, b) => Math.abs(LEVER_ACROSS[a] - across) - Math.abs(LEVER_ACROSS[b] - across))[0]!;
  return Math.abs(LEVER_ACROSS[nearest] - across) < REACH ? nearest : null;
}

export function equipCellar(cellar: Cellar): Placement[] {
  const { back, y, rotY, halfWidth } = cellar;
  const hang = (asset: string, across: number, out: number, up: number, turn = 0): Placement => ({ asset, ...toWorldSpot(cellar, across, out), y: y + up, rotY: rotY + turn, scale: 1, isShadowless: true });
  return [
    ...LEVERS.flatMap((lever) => [
      hang("lever_handle", LEVER_ACROSS[lever], back + LEVER.out, LEVER.pivot),
      hang("lever_lamp", LEVER_ACROSS[lever], back + 0.05, LEVER.lamp),
    ]),
    hang("mirror_ball", 0, middleOf(cellar), BALL.hidden),
    ...CANS.map((corner, i) => {
      const { x, y: up, z } = canSpot(cellar, corner);
      return hang(`party_can_${i}`, x, z, up);
    }),
    ...[back + 0.5, SHOP.front - 1.95].map((out) => hang("speaker", halfWidth - 0.24, out, 1.9, -Math.PI / 2)),
  ];
}
