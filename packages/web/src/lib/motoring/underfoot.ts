import { GROUND_Y, LANE_Y, ROAD_Y } from "../world/levels.ts";

const PAVED = { grip: 1, drag: 0 } as const;
const LAWN = { grip: 0.62, drag: 1.4 } as const;
const WET = 0.36;
const SHRUB = 9;
const SLACK = 0.02;

export function surfaceAt(height: number, thickness: number, rain: number): { readonly grip: number; readonly drag: number } {
  const isPaved = height > ROAD_Y - SLACK && height < LANE_Y + SLACK + (LANE_Y - GROUND_Y);
  const { grip, drag } = isPaved ? PAVED : LAWN;
  return { grip: grip * (1 - WET * rain), drag: drag + thickness * SHRUB };
}
