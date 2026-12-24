import { LANE, PIN, PIN_SPOTS, type Roll, ROLL_STEPS_PER_SECOND } from "@t3-office/protocol/bowling";
import * as THREE from "three";
import { FOUL_LINE } from "./hall.ts";

const PARKED = { sweep: 0.86, table: 0.96 } as const;
const ON_PINS = PIN.height - 0.09;
const LIFT = 0.62;
const SWEEP = { from: LANE.headPin - 0.42, to: LANE.deckEnd + 0.06, ahead: 0.16 } as const;
const SINKING = 1.6;
const TO_ROOM = new THREE.Quaternion(0, 1, 0, 0);
const NOWHERE = new THREE.Matrix4().makeScale(0, 0, 0);

export type Rack = "keep" | "fresh";

interface Beat {
  readonly sweepDown: number;
  readonly along: number;
  readonly table: number;
  readonly lift: number;
  readonly isFresh: boolean;
}

const SWEEPS: Readonly<Record<Rack, readonly [number, number]>> = { keep: [1.95, 2.8], fresh: [0.5, 1.4] };
export const CYCLE: Readonly<Record<Rack, number>> = { keep: 5.2, fresh: 4.6 };
export const PAUSE = 0.7;

const at = new THREE.Vector3();
const turn = new THREE.Quaternion();
const whole = new THREE.Vector3(1, 1, 1);

function during(second: number, from: number, to: number): number {
  const share = THREE.MathUtils.clamp((second - from) / (to - from), 0, 1);
  return share * share * (3 - 2 * share);
}

function beatAt(second: number, rack: Rack): Beat {
  const sweepDown = during(second, 0, 0.45) - during(second, CYCLE[rack] - 0.6, CYCLE[rack]);
  if (rack === "fresh") {
    const table = during(second, 2, 2.9) - during(second, 3.2, 4);
    return { sweepDown, along: during(second, ...SWEEPS.fresh) - during(second, 1.5, 2.1), table, lift: 0, isFresh: second > 1.9 };
  }
  const lift = during(second, 1.3, 1.9) - during(second, 3.5, 4.1);
  const table = during(second, 0.4, 1.2) - during(second, 4.2, 4.9);
  return { sweepDown, along: during(second, ...SWEEPS.keep) - during(second, 2.85, 3.4), table, lift, isFresh: false };
}

export interface LaneScene {
  readonly pins: readonly THREE.Matrix4[];
  readonly sweep: THREE.Matrix4;
  readonly table: THREE.Matrix4;
  readonly ball: THREE.Matrix4;
}

export function createLaneScene(): LaneScene {
  return { pins: PIN_SPOTS.map(() => new THREE.Matrix4()), sweep: new THREE.Matrix4(), table: new THREE.Matrix4(), ball: new THREE.Matrix4() };
}

function stand(target: THREE.Matrix4, lane: number, across: number, up: number, along: number): void {
  target.makeRotationY(Math.PI).setPosition(lane - across, up, FOUL_LINE - along);
}

export function secondsOf(roll: Roll): number {
  return roll.step / ROLL_STEPS_PER_SECOND;
}

export function poseLane(scene: LaneScene, lane: number, roll: Roll | null, sinceRest: number, rack: Rack): void {
  const beat = beatAt(sinceRest, rack);
  const standing = new Set(roll?.standing.map(({ spot }) => spot));
  const from = sinceRest > 0 && roll ? Math.min(SWEEP.from, ...roll.pins.filter(({ spot }) => !standing.has(spot)).map(({ body }) => body.z - SWEEP.ahead)) : SWEEP.from;
  const sweepAt = THREE.MathUtils.lerp(from, SWEEP.to, beat.along);
  stand(scene.sweep, lane, 0, PARKED.sweep * (1 - beat.sweepDown), sweepAt);
  stand(scene.table, lane, 0, THREE.MathUtils.lerp(PARKED.table, ON_PINS, beat.table) + beat.lift * LIFT, LANE.headPin + 0.396);
  if (!roll || beat.isFresh) {
    const held = beat.isFresh ? (1 - during(sinceRest, 2, 2.9)) * (PARKED.table - ON_PINS) : 0;
    PIN_SPOTS.forEach(([across, along], spot) => stand(scene.pins[spot]!, lane, across, PIN.centre + held, along));
    if (beat.isFresh || !roll) scene.ball.copy(NOWHERE);
    return;
  }
  const present = new Set(roll.pins.map(({ spot }) => spot));
  scene.pins.forEach((target, spot) => {
    if (!present.has(spot)) target.copy(NOWHERE);
  });
  const reached = furthestSweep(sinceRest, rack, from) + SWEEP.ahead;
  for (const { spot, body } of roll.pins) {
    turn.set(body.turnX, body.turnY, body.turnZ, body.turnW).premultiply(TO_ROOM);
    at.set(lane - body.x, body.y, FOUL_LINE - body.z);
    if (rack === "keep" && standing.has(spot)) at.y += beat.lift * LIFT;
    else if (sinceRest > 0) {
      const pushed = Math.max(body.z, reached);
      const beyond = Math.max(0, pushed - LANE.deckEnd - 0.02);
      at.z = FOUL_LINE - pushed;
      if (body.z < LANE.deckEnd && beyond > 0) at.y = Math.max(LANE.pitFloor + 0.05, body.y - beyond * 3);
      if (body.z >= LANE.deckEnd || beyond > 0) at.y -= during(sinceRest, SWEEPS[rack][1], SWEEPS[rack][1] + SINKING) * 0.4;
    }
    scene.pins[spot]!.compose(at, turn, whole);
  }
  const { ball } = roll;
  turn.set(ball.turnX, ball.turnY, ball.turnZ, ball.turnW).premultiply(TO_ROOM);
  at.set(lane - ball.x, ball.y - during(sinceRest, 0, 0.8) * 0.5, FOUL_LINE - ball.z);
  scene.ball.compose(at, turn, whole);
}

function furthestSweep(second: number, rack: Rack, from: number): number {
  const moving = SWEEPS[rack];
  return second < moving[0] ? -Infinity : THREE.MathUtils.lerp(from, SWEEP.to, during(second, ...moving));
}
