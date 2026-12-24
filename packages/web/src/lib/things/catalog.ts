import { carveGuitars } from "../guitar/luthier.ts";
import type { Carver } from "../world/carver.ts";
import { apple, carveApple } from "./kinds/apple.ts";
import { ball, carveBall } from "./kinds/ball.ts";
import { bicycle, carveBicycle } from "./kinds/bicycle.ts";
import { book, carveBook } from "./kinds/book.ts";
import { bubbles, carveBubbles } from "./kinds/bubbles.ts";
import { carveCoffee, coffee } from "./kinds/coffee.ts";
import { carveFrisbee, frisbee } from "./kinds/frisbee.ts";
import { guitars } from "./kinds/guitars.ts";
import { carvePartyBalloon, partyBalloon } from "./kinds/partyBalloon.ts";
import { carveSoftIce, softIce } from "./kinds/softIce.ts";
import { carveSparkler, sparkler } from "./kinds/sparkler.ts";
import { carveStrawHat, strawHat } from "./kinds/strawHat.ts";
import { carveTrafficCone, trafficCone } from "./kinds/trafficCone.ts";
import { carveUmbrella, umbrella } from "./kinds/umbrella.ts";
import type { ThingSpec } from "./thing.ts";

export const KINDS: Readonly<Record<string, ThingSpec>> = {
  apple,
  ball,
  bicycle,
  book,
  bubbles,
  coffee,
  frisbee,
  party_balloon: partyBalloon,
  soft_ice: softIce,
  sparkler,
  straw_hat: strawHat,
  traffic_cone: trafficCone,
  umbrella,
  ...guitars,
};

export const carveThings = (): Readonly<Record<string, () => Carver>> => ({
  ...carveApple(),
  ...carveBall(),
  ...carveBicycle(),
  ...carveBook(),
  ...carveBubbles(),
  ...carveCoffee(),
  ...carveFrisbee(),
  ...carveGuitars(),
  ...carvePartyBalloon(),
  ...carveSoftIce(),
  ...carveSparkler(),
  ...carveStrawHat(),
  ...carveTrafficCone(),
  ...carveUmbrella(),
});

export const kindOf = (id: string): string => id.slice(0, id.indexOf(":"));

export function specOf(id: string): ThingSpec | null {
  return KINDS[kindOf(id)] ?? null;
}

export function paintOf(id: string, { paints }: ThingSpec): number {
  let hash = 7;
  for (const letter of id) hash = (hash * 31 + letter.charCodeAt(0)) >>> 0;
  return paints[hash % paints.length]!;
}
