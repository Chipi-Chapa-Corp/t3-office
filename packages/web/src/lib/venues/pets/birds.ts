import type { Vec } from "../../world/sculptor.ts";
import { chanceOf, turnAt } from "./clockwork.ts";
import { BEAMS, BRANCHES, DEN, LEDGE, RING, ROOM, TREE } from "./sizes.ts";
import { headingTo, lerp } from "./stroll.ts";
import { apart } from "./track.ts";
import { MIDDLE, onRing } from "./water.ts";

export const FEATHERS = [0x6fb53c, 0x4a9fd4, 0xf0c838, 0xdfe8ec, 0x8f80d4] as const;
const HOPS = { seconds: 19, speed: 2.4, least: 0.55, arc: 0.24, highest: ROOM.height - 0.25 } as const;
const BED = { from: 21.5, to: 6.5 } as const;


const ELSEWHERE: readonly (readonly Vec[])[] = [
  [onRing(1.2, MIDDLE, RING.lid), onRing(2.2, MIDDLE, RING.lid), onRing(3.3, MIDDLE, RING.lid), onRing(4.3, MIDDLE, RING.lid), onRing(5.2, MIDDLE, RING.lid)],
  [[-3, BEAMS.top, -2.6], [-1.2, BEAMS.top, -5.2], [1.3, BEAMS.top, -5.2], [3, BEAMS.top, -7.8], [-2, BEAMS.top, -7.8]],
  [[-1.6, LEDGE, -0.14], [1.4, LEDGE, -0.14], [-3.3, LEDGE, -0.14], [3.1, LEDGE, -0.14], [DEN.x0 + 1.7, DEN.height, DEN.z1 - 0.1]],
];
export const PERCHES: readonly (readonly Vec[])[] = [BRANCHES.map(([x, up, z]): Vec => [TREE.x + x, up, TREE.z + z]), ...ELSEWHERE];

export const isBedtime = (hour: number): boolean => hour >= BED.from || hour < BED.to;

export interface Flight {
  readonly at: Vec;
  readonly look: number;
  readonly flap: number;
}

const perchOf = (i: number, count: number, isAsleep: boolean): Vec => PERCHES[isAsleep || chanceOf(i, count, 21) < 0.4 ? 0 : 1 + Math.floor(chanceOf(i, count, 22) * ELSEWHERE.length)]![i]!;

export function flyAt(from: Vec, to: Vec, since: number): Flight {
  const far = apart(from, to);
  const seconds = Math.max(HOPS.least, far / HOPS.speed);
  const share = Math.min(1, since / seconds);
  const [x, up, z] = lerp(from, to, share * share * (3 - 2 * share));
  return { at: [x, up + Math.sin(share * Math.PI) * Math.min(far * HOPS.arc, HOPS.highest - Math.max(from[1], to[1])), z], look: headingTo(from, to), flap: far > 0.01 && share < 1 ? 1 : 0 };
}

export function birdAt(i: number, clock: number, hour: number): Flight {
  const isAsleep = isBedtime(hour);
  const { count, since } = turnAt(clock, HOPS.seconds, i * 0.21);
  return flyAt(perchOf(i, count - 1, isAsleep), perchOf(i, count, isAsleep), since);
}
