import * as THREE from "three";
import { turnAbout } from "../bodySway3d.ts";
import type { BearerBody } from "./bearerBody.ts";
import type { Beat } from "./effects/boomboxes.ts";
import { reachTo } from "./holding.ts";

const NOD = 0.24;
const BOUNCE = 0.024;
const ROCK = 0.06;
const JOINS_IN = 0.4;
const BEATS_A_MOVE = 8;
const STEP = { hip: 0.42, knee: 0.85, twist: 0.13 } as const;

type Reach = readonly [aside: number, up: number, ahead: number];
type Move = (hand: -1 | 1, side: number, dip: number) => Reach;

const MOVES: readonly Move[] = [
  (hand, side) => [hand * 0.24 + side * 0.05, 1.12 + hand * side * 0.13, 0.3],
  (hand, side) => [hand * 0.3 + side * 0.24, 1.86, 0.08],
  (hand, side) => (hand * side > 0 ? [hand * (0.2 + 0.42 * hand * side), 1.1 + 0.75 * hand * side, 0.24] : [hand * 0.24, 0.98, 0.14]),
  (hand, side, dip) => [hand * (0.2 + 0.4 * (1 - dip)), 1.16 + 0.1 * hand * side, 0.34 - 0.2 * (1 - dip)],
];

const [fist, reach, coming] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];

function reachAt(hand: -1 | 1, beat: number, side: number, dip: number): THREE.Vector3 {
  const move = Math.floor(beat / BEATS_A_MOVE);
  const [now, next] = [MOVES[move % MOVES.length]!, MOVES[(move + 1) % MOVES.length]!];
  return reach.set(...now(hand, side, dip)).lerp(coming.set(...next(hand, side, dip)), THREE.MathUtils.smoothstep(beat - move * BEATS_A_MOVE, BEATS_A_MOVE - 1, BEATS_A_MOVE));
}

export function dance({ gait: { root, bodyPivot, neck, head }, legs, arms }: BearerBody, yaw: number, { beat, closeness }: Beat, isSeated: boolean, hasFreeHands: boolean): void {
  const keen = Math.min(1, closeness * 2);
  const dip = Math.cos(beat * Math.PI * 2) * 0.5 + 0.5;
  const side = Math.sin(beat * Math.PI);
  turnAbout(neck, head.position.y, NOD * dip * keen, 0, ROCK * side * keen);
  bodyPivot.position.y += BOUNCE * (1 - dip) * keen;
  if (closeness < JOINS_IN) return;
  const share = Math.min(1, (closeness - JOINS_IN) * 4);
  if (!isSeated) {
    bodyPivot.rotation.y += STEP.twist * side * share;
    legs.forEach(({ hip, knee }, i) => {
      const lifted = Math.max(0, i === 0 ? side : -side) * share;
      hip.rotation.x -= STEP.hip * lifted;
      knee.rotation.x += STEP.knee * lifted;
    });
  }
  if (!hasFreeHands) return;
  const [sin, cos] = [Math.sin(yaw), Math.cos(yaw)];
  ([-1, 1] as const).forEach((hand, i) => {
    const { x: aside, y: up, z: ahead } = reachAt(hand, beat, side, dip);
    fist.set(root.position.x + aside * cos + ahead * sin, root.position.y + up, root.position.z - aside * sin + ahead * cos);
    reachTo(arms[i]!, fist, share, hand);
  });
}
