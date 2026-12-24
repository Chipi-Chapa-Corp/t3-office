import { type CatPlan, type CatSpot, WORLD_SCALE, catPathLength, catStage } from "@t3-office/protocol";
import { smooth } from "../people/form.ts";
import { mix } from "../world/sculptor.ts";
import { type Track, stride } from "./gait.ts";
import { POSES, blendPoses } from "./poses.ts";
import type { Pose } from "./rig.ts";

export interface Moment {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly heading: number;
  readonly pose: Pose;
}

const CORNER = 0.16;
const STARTS_WITHIN = 0.25;
const SETTLES_MS = 1100;
const SINKS = 0.008;
const GETS_UP = 0.55;
const CROUCHES = 0.3;
const ARC = 0.1;

const turnedBy = (from: number, to: number) => Math.atan2(Math.sin(to - from), Math.cos(to - from));

export function trackOf(plan: CatPlan): Track {
  const spots = plan.path.map(({ x, y }) => [x * WORLD_SCALE, y * WORLD_SCALE] as const);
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
    length: catPathLength(plan) * WORLD_SCALE,
    at(way) {
      const [behind, before] = [pointAt(way - CORNER), pointAt(way + CORNER)];
      return { x: (behind.x + before.x) / 2, z: (behind.z + before.z) / 2, heading: Math.atan2(before.x - behind.x, before.z - behind.z) };
    },
  };
}

const heightOf = ({ height }: CatSpot) => (height === 0 ? 0 : height - SINKS);
const restOf = ({ x, y, angle, height, doing }: CatSpot): Moment => ({ x: x * WORLD_SCALE, y: height, z: y * WORLD_SCALE, heading: angle, pose: POSES[doing] });

function hop(from: Moment, to: Moment, share: number): Moment {
  const flown = smooth(0, 1, share);
  const isJump = Math.abs(from.y - to.y) > 0.05;
  const airborne = isJump ? Math.sin(Math.PI * share) : 0;
  return {
    x: mix(from.x, to.x, flown),
    y: mix(from.y, to.y, smooth(0, to.y > from.y ? 0.75 : 1, share)) + airborne * ARC,
    z: mix(from.z, to.z, flown),
    heading: from.heading + turnedBy(from.heading, to.heading) * flown,
    pose: blendPoses(blendPoses(from.pose, to.pose, flown), POSES.leap, airborne * 0.9),
  };
}

export function journey(plan: CatPlan, now: number): Moment {
  const stage = catStage(plan, now);
  const isWalk = plan.path.length > 1;
  const track = isWalk ? trackOf(plan) : null;
  const endOf = (way: "start" | "finish"): Moment => {
    const { x, y } = plan.path.at(way === "start" ? 0 : -1)!;
    return { x: x * WORLD_SCALE, y: 0, z: y * WORLD_SCALE, heading: track ? track.at(way === "start" ? 0 : track.length).heading : plan.from.angle, pose: POSES.stand };
  };
  if (stage.kind === "walking" && track) {
    const way = stage.walked * WORLD_SCALE;
    const effort = smooth(0, STARTS_WITHIN, Math.min(way, track.length - way));
    return { ...track.at(way), y: 0, pose: blendPoses(POSES.stand, stride(track, way, plan.pace, effort), effort) };
  }
  if (stage.kind === "leaving") {
    const rest = { ...restOf(plan.from), y: heightOf(plan.from) };
    const up = { ...rest, pose: blendPoses(rest.pose, POSES.stand, smooth(0, GETS_UP, stage.share)) };
    return stage.share < GETS_UP ? up : hop(up, endOf("start"), (stage.share - GETS_UP) / (1 - GETS_UP));
  }
  const seat = { ...restOf(plan.spot), y: heightOf(plan.spot) };
  const standing = { ...seat, pose: POSES.stand };
  if (stage.kind === "resting") return { ...seat, pose: blendPoses(POSES.stand, seat.pose, smooth(0, SETTLES_MS, stage.sinceMs)) };
  const finish = endOf("finish");
  return hop(finish, standing, stage.kind === "arriving" ? Math.max(0, (stage.share - CROUCHES) / (1 - CROUCHES)) : 0);
}
