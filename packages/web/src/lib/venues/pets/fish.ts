import * as THREE from "three";
import { mix, type Vec } from "../../world/sculptor.ts";
import { chanceOf, turnAt, wander } from "./clockwork.ts";
import { RING } from "./sizes.ts";
import { wayRound } from "./track.ts";
import { onRing, roominess, WATERWAY } from "./water.ts";

export type FishKind = "neon" | "comet";

interface Nature {
  readonly count: number;
  readonly pace: number;
  readonly spread: number;
  readonly loose: number;
  readonly beat: number;
  readonly body: number;
}

export const NATURES: Readonly<Record<FishKind, Nature>> = {
  neon: { count: 16, pace: 0.3, spread: 1.7, loose: 0.22, beat: 5.2, body: 0.035 },
  comet: { count: 5, pace: 0.13, spread: WATERWAY.length, loose: 0.17, beat: 2.1, body: 0.09 },
};

export interface Stir {
  readonly way: number;
  readonly share: number;
  readonly pull: number;
  readonly rises: number;
}

export interface Swimmer {
  readonly at: Vec;
  readonly heading: number;
  readonly climb: number;
  readonly wag: number;
  readonly trail: number;
}

const FEELS = 2.6;
const BOLTS = 1.5;
const AHEAD = 0.12;
const LAG = 0.9;
const JUST_BELOW = 0.38;

function spotOf(kind: FishKind, i: number, clock: number, stirs: readonly Stir[]): Vec {
  const { pace, spread, loose, count } = NATURES[kind];
  const seed = i * 7 + (kind === "neon" ? 100 : 500);
  let way = clock * pace + (i / count) * spread + wander(clock, seed, 23) * 0.3;
  let risen = 0;
  for (const stir of stirs) {
    const away = wayRound(WATERWAY, way, stir.way);
    const felt = stir.share * Math.exp(-((away / FEELS) ** 2));
    way += felt * (stir.pull > 0 ? away * stir.pull : Math.sign(away) * BOLTS * stir.pull);
    risen = Math.max(risen, felt * stir.rises);
  }
  const [x, up, z] = WATERWAY.at(way);
  const room = roominess(up);
  const radial = Math.atan2(x - RING.x, z - RING.z);
  const aside = wander(clock, seed + 1, 17) * loose * room;
  const rise = mix(wander(clock, seed + 2, 13) * loose * 1.5, JUST_BELOW, risen) * room;
  return [x + Math.sin(radial) * aside, up + rise, z + Math.cos(radial) * aside];
}

export function swim(kind: FishKind, i: number, clock: number, stirs: readonly Stir[]): Swimmer {
  const at = spotOf(kind, i, clock, stirs);
  const next = spotOf(kind, i, clock + AHEAD, stirs);
  const [dx, dy, dz] = [next[0] - at[0], next[1] - at[1], next[2] - at[2]];
  const beat = clock * NATURES[kind].beat + i * 1.9;
  return { at, heading: Math.atan2(dx, dz), climb: Math.max(-1.1, Math.min(1.1, Math.atan2(dy, Math.hypot(dx, dz) + 0.004))), wag: Math.sin(beat), trail: Math.sin(beat - LAG) };
}

const NAP = 660;
const CRAWLS = 9;
const LEANS = 1.2;
const CLINGS = 0.05;

export function plecAt(clock: number, into = new THREE.Matrix4()): THREE.Matrix4 {
  const { count, since } = turnAt(clock, NAP);
  const angleOf = (nap: number) => RING.gap + 0.6 + chanceOf(nap, 91) * (Math.PI * 2 - RING.gap * 2 - 1.2);
  const share = Math.min(1, since / CRAWLS);
  const angle = mix(angleOf(count - 1), angleOf(count), share * share * (3 - 2 * share));
  const up = RING.floor + 0.35 + chanceOf(count, 92) * 0.5 * share + chanceOf(count - 1, 92) * 0.5 * (1 - share);
  const lean = -Math.sign(angleOf(count) - angleOf(count - 1)) * LEANS;
  return into.makeRotationFromEuler(new THREE.Euler(-Math.PI / 2, angle, lean, "YZX")).setPosition(...onRing(angle, RING.outer - CLINGS, up));
}
