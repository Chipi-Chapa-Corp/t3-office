import { type CatPlan, type CatSpot, WORLD_SCALE, catPathLength, catStage } from "@t3-office/protocol";
import { smooth } from "../people/form.ts";
import { mix } from "../world/sculptor.ts";
import type { Beast } from "./beast.ts";
import { type Track, stride } from "./gait.ts";
import { blendPoses } from "./poses.ts";
import type { Pose } from "./rig.ts";

export interface Moment {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly heading: number;
  readonly pitch: number;
  readonly pose: Pose;
}

const CORNER = 0.16;
const STARTS_WITHIN = 0.25;
const SETTLES_MS = 1100;
const SINKS = 0.008;
const GETS_UP = 0.55;
const CROUCHES = 0.3;
const ARC = 0.1;

export const turnedBy = (from: number, to: number) => Math.atan2(Math.sin(to - from), Math.cos(to - from));

export function trackThrough(spots: readonly (readonly [x: number, z: number])[]): Track {
  const legs = spots.slice(1).map(([x, z], i) => {
    const [fromX, fromZ] = spots[i]!;
    const long = Math.hypot(x - fromX, z - fromZ);
    return { fromX, fromZ, long, sin: (x - fromX) / long, cos: (z - fromZ) / long };
  });
  const pointAt = (way: number) => {
    let left = way;
    let leg = 0;
    while (leg < legs.length - 1 && left > legs[leg]!.long) left -= legs[leg++]!.long;
    const { fromX, fromZ, sin, cos } = legs[leg]!;
    return { x: fromX + sin * left, z: fromZ + cos * left };
  };
  return {
    length: legs.reduce((sum, { long }) => sum + long, 0),
    at(way) {
      const [behind, before] = [pointAt(way - CORNER), pointAt(way + CORNER)];
      return { x: (behind.x + before.x) / 2, z: (behind.z + before.z) / 2, heading: Math.atan2(before.x - behind.x, before.z - behind.z) };
    },
  };
}

export const trackOf = ({ path }: CatPlan): Track => trackThrough(path.map(({ x, y }) => [x * WORLD_SCALE, y * WORLD_SCALE]));

const restOn = ({ poses }: Beast, { x, y, angle, height, doing }: CatSpot): Moment => ({ x: x * WORLD_SCALE, y: height === 0 ? 0 : height - SINKS, z: y * WORLD_SCALE, heading: angle, pitch: 0, pose: poses[doing] });

export function blendMoments(from: Moment, to: Moment, share: number): Moment {
  return { x: mix(from.x, to.x, share), y: mix(from.y, to.y, share), z: mix(from.z, to.z, share), heading: from.heading + turnedBy(from.heading, to.heading) * share, pitch: mix(from.pitch, to.pitch, share), pose: blendPoses(from.pose, to.pose, share) };
}

function hop({ poses }: Beast, from: Moment, to: Moment, share: number): Moment {
  const flown = smooth(0, 1, share);
  const isJump = Math.abs(from.y - to.y) > 0.05;
  const airborne = isJump ? Math.sin(Math.PI * share) : 0;
  const between = blendMoments(from, to, flown);
  return { ...between, y: mix(from.y, to.y, smooth(0, to.y > from.y ? 0.75 : 1, share)) + airborne * ARC, pose: blendPoses(between.pose, poses.leap, airborne * 0.9) };
}

export function journey(beast: Beast, plan: CatPlan, now: number): Moment {
  const { stand } = beast.poses;
  const stage = catStage(plan, now);
  const track = plan.path.length > 1 ? trackOf(plan) : null;
  const standAt = ({ x, y }: CatPlan["path"][number], way: number): Moment => ({ x: x * WORLD_SCALE, y: 0, z: y * WORLD_SCALE, heading: track ? track.at(way).heading : plan.from.angle, pitch: 0, pose: stand });
  if (stage.kind === "walking" && track) {
    const way = stage.walked * WORLD_SCALE;
    const effort = smooth(0, STARTS_WITHIN, Math.min(way, track.length - way));
    return { ...track.at(way), y: 0, pitch: 0, pose: blendPoses(stand, stride(beast, track, way, plan.pace, effort), effort) };
  }
  if (stage.kind === "leaving") {
    const rest = restOn(beast, plan.from);
    const up = { ...rest, pose: blendPoses(rest.pose, stand, smooth(0, GETS_UP, stage.share)) };
    return stage.share < GETS_UP ? up : hop(beast, up, standAt(plan.path[0]!, 0), (stage.share - GETS_UP) / (1 - GETS_UP));
  }
  const seat = restOn(beast, plan.spot);
  if (stage.kind === "resting") return { ...seat, pose: blendPoses(stand, seat.pose, smooth(0, SETTLES_MS, stage.sinceMs)) };
  const share = stage.kind === "arriving" ? Math.max(0, (stage.share - CROUCHES) / (1 - CROUCHES)) : 0;
  return hop(beast, standAt(plan.path.at(-1)!, catPathLength(plan) * WORLD_SCALE), { ...seat, pose: stand }, share);
}
