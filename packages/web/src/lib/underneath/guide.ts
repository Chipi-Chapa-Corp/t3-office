import { CAT } from "../cat/beast.ts";
import { stride, type Track } from "../cat/gait.ts";
import { blendMoments, type Moment } from "../cat/journey.ts";
import { blendPoses, POSES } from "../cat/poses.ts";
import { smooth } from "../people/form.ts";
import type { Vec } from "../world/sculptor.ts";

const PACE = 2.3;
const [TURNS, SETTLES, STARTS_WITHIN, LEAPS_WITHIN] = [0.35, 0.9, 0.25, 0.7] as const;
const SAME = 0.05;
const FAR = 25;

const apart = (a: Vec, b: Vec) => Math.hypot(a[0] - b[0], a[2] - b[2]);
const seated = ([x, y, z]: Vec, heading: number): Moment => ({ x, y, z, heading, pitch: 0, pose: POSES.sit });

export class Guide {
  #rest: Moment | null = null;
  #goal: Vec = [0, 0, 0];
  #began = 0;

  lead(goal: Vec, facing: number, clock: number): Moment {
    const now = this.#at(facing, clock);
    if (!now || apart([now.x, 0, now.z], goal) > FAR) {
      this.#rest = seated(goal, facing);
      this.#goal = goal;
      this.#began = -Infinity;
      return this.#rest;
    }
    if (apart(goal, this.#goal) < SAME) return now;
    this.#rest = now;
    this.#goal = goal;
    this.#began = clock;
    return now;
  }

  #at(facing: number, clock: number): Moment | null {
    const from = this.#rest;
    if (!from) return null;
    const to = this.#goal;
    const length = apart([from.x, 0, from.z], to);
    const since = clock - this.#began;
    const there = seated(to, facing);
    if (length < SAME || since === Infinity) return there;
    const heading = Math.atan2(to[0] - from.x, to[2] - from.z);
    const track: Track = { length, at: (way) => ({ x: from.x + Math.sin(heading) * way, z: from.z + Math.cos(heading) * way, heading }) };
    const way = Math.min(length, Math.max(0, since - TURNS) * PACE);
    const effort = smooth(0, STARTS_WITHIN, Math.min(way, length - way));
    const leap = smooth(length - Math.min(LEAPS_WITHIN, length), length, way);
    const walking: Moment = { ...track.at(way), y: from.y + (to[1] - from.y) * leap, pitch: 0, pose: blendPoses(POSES.stand, stride(CAT, track, way, "trot", effort), effort) };
    if (since < TURNS) return blendMoments(from, walking, smooth(0, TURNS, since));
    return blendMoments(walking, there, smooth(0, SETTLES, since - TURNS - length / PACE));
  }
}
