import type { Vec } from "../world/sculptor.ts";
import type { Gaze } from "../world/viewpoint.ts";
import type { Deed } from "./venue.ts";

export const ARM = 1.3;
const OVERHEAD = 2.2;
const TURNING_ROUND = 0.3;
const LOOKED_AT = 100;

export interface Reach {
  readonly feet: Vec;
  readonly ahead: number;
  readonly stoops: number;
  toWorld(at: Vec): { readonly x: number; readonly y: number; readonly z: number };
}

export interface DeedAtHand extends Deed {
  readonly away: number;
  readonly spot: Vec;
}

export function findAtHand(deeds: readonly Deed[], { feet: [across, up, out], ahead, stoops, toWorld }: Reach, { missOf }: Gaze): DeedAtHand | null {
  const spotOf = ({ at }: Deed): Vec => {
    const { x, y, z } = toWorld(at);
    return [x, y, z];
  };
  const away = ({ at }: Deed) => Math.hypot(at[0] - across, at[2] - out);
  const effort = (deed: Deed) => Math.min(missOf(spotOf(deed)) - LOOKED_AT, away(deed) - TURNING_ROUND * Math.cos(Math.atan2(deed.at[0] - across, deed.at[2] - out) - ahead));
  const [nearest] = deeds.filter((deed) => away(deed) < ARM && deed.at[1] > up - stoops && deed.at[1] < up + OVERHEAD).toSorted((a, b) => effort(a) - effort(b));
  return nearest ? { ...nearest, away: away(nearest), spot: spotOf(nearest) } : null;
}
