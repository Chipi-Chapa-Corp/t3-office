import type { OfficeSoundEngine } from "../soundEngine.ts";
import { type Placement, toWorldSpot } from "../world/plan.ts";
import type { Vec } from "../world/sculptor.ts";
import { GARDEN_USES } from "./gardenUses.ts";
import { SHOP_USES } from "./shopUses.ts";

export interface UseState {
  readonly action: string;
  readonly isDark?: true;
  readonly isRunning?: true;
  readonly isInviting?: true;
  readonly lends?: string;
}

export interface Moment {
  readonly state: number;
  readonly seconds: number;
  readonly clock: number;
  readonly hour: number;
}

export interface Motion {
  readonly shift?: Vec;
  readonly turn?: Vec;
}

export interface MovingPart {
  readonly asset: string;
  readonly at: Vec;
  readonly pose: (moment: Moment) => Motion;
}

export interface Use {
  readonly title: string;
  readonly centre: Vec;
  readonly size: Vec;
  readonly isWhole?: true;
  readonly states: readonly [UseState, ...UseState[]];
  readonly sound: (sounds: OfficeSoundEngine, state: number, loudness: number, hour: number) => void;
  readonly moves?: { readonly lasts: number; readonly parts: readonly MovingPart[] };
  readonly beat?: { readonly every: number; readonly sound: (sounds: OfficeSoundEngine, count: number, loudness: number) => void };
}

const SWITCHED = {
  states: [{ action: "Switch off" }, { action: "Switch on", isDark: true }],
  sound: (sounds, state) => sounds.playLampSwitch(state === 0),
} as const satisfies Pick<Use, "states" | "sound">;

export const USES = {
  floor_lamp: [{ ...SWITCHED, title: "Floor lamp", centre: [0, 0.87, 0.17], size: [0.42, 1.74, 0.74] }],
  printer: [{ title: "Printer", centre: [0, 0.6, 0], size: [0.95, 1.2, 0.55], states: [{ action: "Print a page", lends: "page" }], sound: (sounds) => sounds.playPaperRustle() }],
  server_rack: [{ ...SWITCHED, title: "Servers", centre: [0, 0.95, -0.06], size: [0.86, 1.9, 0.86] }],
  water_cooler: [{ title: "Water cooler", centre: [0, 0.75, 0], size: [0.46, 1.5, 0.5], states: [{ action: "Pour a cup", lends: "water" }], sound: (sounds) => sounds.playSlosh(0.6) }],
  ...GARDEN_USES,
  ...SHOP_USES,
} as const satisfies Readonly<Record<string, readonly Use[]>>;

const UNUSED: readonly Use[] = [];

export const usesOf = (asset: string): readonly Use[] => (USES as Readonly<Record<string, readonly Use[]>>)[asset] ?? UNUSED;

export function standAt(placement: Placement, [across, up, out]: Vec): Placement {
  const [wide, tall, deep] = typeof placement.scale === "number" ? [placement.scale, placement.scale, placement.scale] : placement.scale;
  return { ...placement, ...toWorldSpot(placement, across * wide, out * deep), y: placement.y + up * tall };
}

export function partsOf(placement: Placement): Placement[] {
  return usesOf(placement.asset).flatMap(({ moves }) => moves?.parts ?? []).map(({ asset, at }) => ({ ...standAt(placement, at), asset }));
}
