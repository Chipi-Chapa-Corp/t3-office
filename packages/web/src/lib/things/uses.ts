import type { OfficeSoundEngine } from "../soundEngine.ts";
import type { Vec } from "../world/sculptor.ts";

export interface UseState {
  readonly action: string;
  readonly isDark?: true;
}

export interface Use {
  readonly title: string;
  readonly centre: Vec;
  readonly size: Vec;
  readonly states: readonly [UseState, ...UseState[]];
  readonly sound: (sounds: OfficeSoundEngine, state: number) => void;
}

const SWITCHED = {
  states: [{ action: "Switch off" }, { action: "Switch on", isDark: true }],
  sound: (sounds, state) => sounds.playLampSwitch(state === 0),
} as const satisfies Pick<Use, "states" | "sound">;

export const USES = {
  floor_lamp: { ...SWITCHED, title: "Floor lamp", centre: [0, 0.87, 0.17], size: [0.42, 1.74, 0.74] },
  server_rack: { ...SWITCHED, title: "Servers", centre: [0, 0.95, -0.06], size: [0.86, 1.9, 0.86] },
} as const satisfies Readonly<Record<string, Use>>;

export const useOf = (asset: string): Use | undefined => (USES as Readonly<Record<string, Use>>)[asset];
