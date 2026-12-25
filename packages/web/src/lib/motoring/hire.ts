import type { ModelName } from "./models.ts";

type HiredModel = Exclude<ModelName, "delorean">;

export interface HiredCar {
  readonly name: string;
  readonly model: HiredModel;
  readonly paint: number;
}

export const FOR_HIRE = [
  { name: "spider-1", model: "spider", paint: 0xb8322c },
  { name: "riviera-1", model: "riviera", paint: 0x8fd0c4 },
  { name: "woody-1", model: "woody", paint: 0x3f6b52 },
  { name: "pickup-1", model: "pickup", paint: 0xe0a63a },
  { name: "scooter-1", model: "scooter", paint: 0xf0e4cb },
] as const satisfies readonly HiredCar[];

export const UNDER_COVER: HiredCar = { name: "racer-1", model: "racer", paint: 0xc9382c };
export const CALL = { blinkMs: 740, blinks: 2, everyMs: 740 * 9, eagerMs: 740 * 6 } as const;

export const keyOf = ({ model }: Pick<HiredCar, "model">): `key_${HiredModel}` => `key_${model}`;

export const isCalling = (now: number): boolean => now % CALL.everyMs < CALL.blinkMs * CALL.blinks;
export const isFlashing = (now: number): boolean => now % CALL.blinkMs <= CALL.blinkMs / 2;
