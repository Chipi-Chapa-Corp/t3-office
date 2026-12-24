import { packRoster, type PackedRoster, planServices } from "./services.ts";
import { type StreetPlan, Streets } from "./streets.ts";
import { Timetable } from "./timetable.ts";

export interface TrafficPlan {
  readonly conflicts: readonly string[];
  readonly roster: PackedRoster;
}

export type TrafficLog = readonly (Float32Array | null)[];

export type Rehearse = (streets: StreetPlan, deliver: (log: TrafficLog) => void) => void;

export function planTraffic(plan: StreetPlan): TrafficPlan {
  const streets = new Streets(plan);
  return { conflicts: streets.conflicts, roster: packRoster(planServices(streets)) };
}

export function rehearseTraffic(plan: StreetPlan): TrafficLog {
  const streets = new Streets(plan);
  const timetable = new Timetable(streets, planServices(streets).services);
  timetable.rehearse(Infinity);
  return timetable.recordings!.map((recording) => recording && recording.log);
}
