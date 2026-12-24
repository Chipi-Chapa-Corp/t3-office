import { GROUND_Y, LANE_Y, ROAD_Y } from "../world/levels.ts";

const PAVED = { grip: 1, drag: 0, dirt: 0.0004 } as const;
const LAWN = { grip: 0.62, drag: 0.8, dirt: 0.002 } as const;
const WET = 0.36;
const SPLASHES = 7;
const SHRUB = 9;
const SLACK = 0.02;

export interface Surface {
  readonly grip: number;
  readonly drag: number;
  readonly dirt: number;
}

export function surfaceAt(height: number, thickness: number, rain: number): Surface {
  const isPaved = height > ROAD_Y - SLACK && height < LANE_Y + SLACK + (LANE_Y - GROUND_Y);
  const { grip, drag, dirt } = isPaved ? PAVED : LAWN;
  return { grip: grip * (1 - WET * rain), drag: drag + thickness * SHRUB, dirt: dirt * (1 + SPLASHES * rain) };
}
