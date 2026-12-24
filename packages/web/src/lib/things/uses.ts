import type { SoundSpot } from "../soundEngine.ts";
import { type Placement, toWorldSpot } from "../world/plan.ts";
import type { Vec } from "../world/sculptor.ts";
import type { Knock } from "./knock.ts";
import { SHOP_USES } from "./shopUses.ts";
import { BEES_HUM, CROSSING_TICKS, DUCK_SQUEAKS, LAMP_HUMS } from "./streetSounds.ts";
import { CRACKLE, FLUTTER, PAPER, SLOSH, SPLASH, touch, UMBRELLA_OPENS } from "./thingSounds.ts";

export interface UseState {
  readonly action: string;
  readonly isDark?: true;
  readonly isRunning?: true;
  readonly lends?: string;
  readonly knock?: Knock;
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
  readonly sound: (sounds: SoundSpot, state: number, hour: number) => void;
  readonly moves?: { readonly lasts: number; readonly parts: readonly MovingPart[] };
  readonly beat?: { readonly every: number; readonly sound: (sounds: SoundSpot, count: number) => void };
}

const SWITCHED = {
  states: [{ action: "Switch off" }, { action: "Switch on", isDark: true }],
  sound: (sounds, state) => sounds.cue(state === 0 ? "lampOn" : "lampOff"),
} as const satisfies Pick<Use, "states" | "sound">;

const knocked = (action: string, knock: Knock): Pick<Use, "states"> => ({ states: [{ action, knock }] });

export const USES = {
  barrier: [{ ...knocked("Drum on it", { seconds: 0.9, sway: 0.07 }), title: "Barrier", centre: [0, 0.55, 0], size: [1.95, 1, 0.25], sound: (sounds) => sounds.play(touch("wood")) }],
  bee_hive: [{ ...knocked("Knock", { seconds: 2.6, sway: 0.02 }), title: "Beehive", centre: [0, 0.6, 0], size: [0.65, 1.2, 0.65], sound: (sounds) => sounds.play(BEES_HUM) }],
  bird_bath: [{ ...knocked("Splash", { seconds: 0.5, sway: 0, splashes: 0.85 }), title: "Bird bath", centre: [0, 0.43, 0], size: [0.95, 0.87, 0.95], sound: (sounds) => sounds.play(SPLASH) }],
  bird_house: [{ ...knocked("Knock", { seconds: 0.9, sway: 0.03 }), title: "Bird house", centre: [0, 1.3, 0], size: [0.4, 2.6, 0.4], sound: (sounds) => sounds.play(FLUTTER) }],
  blueprint_table: [{ title: "Drawing table", centre: [0, 0.45, 0], size: [1.85, 0.9, 1.05], states: [{ action: "Take a drawing", lends: "page" }], sound: (sounds) => sounds.play(PAPER) }],
  compost_bin: [{ ...knocked("Shake", { seconds: 0.8, sway: 0.025 }), title: "Compost", centre: [0, 0.43, 0], size: [1.1, 0.86, 1], sound: (sounds) => sounds.play(touch("leaf")) }],
  floor_lamp: [{ ...SWITCHED, title: "Floor lamp", centre: [0, 0.87, 0.17], size: [0.42, 1.74, 0.74] }],
  hydrant: [{ ...knocked("Give it a turn", { seconds: 0.7, sway: 0.03, splashes: 0.4 }), title: "Hydrant", centre: [0, 0.37, 0], size: [0.5, 0.74, 0.5], sound: (sounds) => sounds.play(SPLASH) }],
  lamp: [{ ...knocked("Knock", { seconds: 1.1, sway: 0.008, isFlickering: true }), title: "Street lamp", centre: [0, 1.4, 0], size: [0.36, 2.8, 0.36], sound: (sounds) => [touch("metal"), CRACKLE, LAMP_HUMS].forEach((ring) => sounds.play(ring)) }],
  mailbox: [{ ...knocked("Rattle the flap", { seconds: 0.7, sway: 0.03 }), title: "Mailbox", centre: [0, 0.5, 0], size: [0.55, 1, 0.5], sound: (sounds) => sounds.play(touch("metal")) }],
  parasol: [{ ...knocked("Spin", { seconds: 2.4, sway: 0.015, turns: 1 }), title: "Parasol", centre: [0, 1.35, 0], size: [0.6, 2.7, 0.6], sound: (sounds) => sounds.play(UMBRELLA_OPENS) }],
  printer: [{ title: "Printer", centre: [0, 0.6, 0], size: [0.95, 1.2, 0.55], states: [{ action: "Print a page", lends: "page" }], sound: (sounds) => sounds.cue("paper") }],
  rubber_duck: [{ ...knocked("Squeeze", { seconds: 1, sway: 0.16 }), title: "Rubber duck", centre: [0, 0.55, 0], size: [0.9, 1.15, 1.1], sound: (sounds) => sounds.play(DUCK_SQUEAKS) }],
  server_rack: [{ ...SWITCHED, title: "Servers", centre: [0, 0.95, -0.06], size: [0.86, 1.9, 0.86] }],
  traffic_light: [{ ...knocked("Press the button", { seconds: 1.4, sway: 0 }), title: "Traffic light", centre: [0, 1.5, 0], size: [0.36, 3, 0.36], sound: (sounds) => sounds.play(CROSSING_TICKS) }],
  water_cooler: [{ title: "Water cooler", centre: [0, 0.75, 0], size: [0.46, 1.5, 0.5], states: [{ action: "Pour a cup", lends: "water" }], sound: (sounds) => sounds.play(SLOSH, 0.6) }],
  wheelbarrow: [{ ...knocked("Rock", { seconds: 0.9, sway: 0.06 }), title: "Wheelbarrow", centre: [0, 0.35, 0], size: [0.8, 0.7, 1.9], sound: (sounds) => sounds.play(touch("wood")) }],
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
