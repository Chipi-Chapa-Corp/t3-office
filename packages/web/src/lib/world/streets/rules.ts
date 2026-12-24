import { canStopBefore, type Driver, drive, type Lead } from "../../driving.ts";
import type { PathPoint } from "./path.ts";
import type { Gate, Route, Segment } from "./route.ts";
import { LANE_WIDTH, type Phasing, STOP_SETBACK, type Streets, SWING_FROM, SWING_FULL } from "./streets.ts";

const PHASE_SECONDS = 12;
const CLEAR_SECONDS = 2.4;
export const LIGHTS_CYCLE = PHASE_SECONDS * 2;
const SETS_OFF_SECONDS = 1.2;
const DECIDES_WITHIN = 26;
const SLOWEST_APPROACH = 4;
const ONCOMING_SECONDS = 3.6;
const ONCOMING_ROOM = 6;
const LET_THROUGH_AFTER = 7;
const YIELDS_FIRST = 1.5;
const QUEUE_SPEED = 1.5;
const LINE_MARGIN = 0.7;
const CORNER_BRAKING = 2;
const GENTLE_BRAKING = 2.5;
const COMMITS_SECONDS = 0.4;
const CORNER_LOOKAHEAD = 26;
const BESIDE_BAY = { pace: 3.4, reach: 10 } as const;
const BACK_IN_LANE_BEFORE = 12;
const MERGE_SECONDS = 3.2;
const MERGE_ROOM = 2;
const ENTERS_BEHIND = 2.5;
const ARRIVED_WITHIN = 0.12;
const STANDS_BELOW = 0.12;
const PASS_ASIDE = 0.42;
const MEETS_WITHIN = 22;
const BESIDE = 0.6;
const SHIFTS_WITHIN = 6;
const WIDE = 1;

export interface Build {
  readonly length: number;
  readonly halfWidth: number;
  readonly swing: number;
  readonly cruise: number;
  readonly hugsKerb: boolean;
}

export interface Mover extends Driver {
  readonly build: Build;
  readonly route: Route;
  at: number;
  granted: number;
  called: number;
  stood: number;
  waited: number;
  passing: readonly Mover[];
  hasMetSomeone: boolean;
  segment: Segment;
}

interface Chase {
  readonly haste: number;
  readonly fastest: number;
  readonly cleared: number | null;
}

const AT_LEISURE: Chase = { haste: 1, fastest: Infinity, cleared: null };

export type Phase = "go" | "clear" | "stop";

export function lightFor(axis: Phasing, timeSec: number): Phase {
  const cycle = timeSec % LIGHTS_CYCLE;
  if (cycle < PHASE_SECONDS !== (axis === "z")) return "stop";
  return cycle % PHASE_SECONDS < PHASE_SECONDS - CLEAR_SECONDS ? "go" : "clear";
}

export function enter(route: Route, build: Build, others: readonly Mover[] = []): Mover {
  const mover: Mover = { build, route, cruise: build.cruise, at: 0, speed: 0, alarm: 0, granted: 0, called: 0, stood: 0, waited: 0, passing: [], hasMetSomeone: false, segment: route.segments[0]! };
  const room = route.gates.length > 0 ? route.gates[0]!.line - noseOf(mover) : Infinity;
  mover.speed = Math.min(paceThroughCorners(mover, AT_LEISURE.haste), slowingDownTo(0, room), ...findTraffic(mover, others).map((lead) => slowingDownTo(lead.speed, lead.room - ENTERS_BEHIND)));
  return mover;
}

export const noseOf = ({ at, build }: Mover) => at + build.length / 2;
const tailOf = ({ at, build }: Mover) => at - build.length / 2;
export const isStanding = ({ stood }: Mover) => stood > 0;

function whereIs(other: Mover, route: Route): number | null {
  return route.locate(other.segment, other.at, other.build.length / 2);
}

function crossesPath(streets: Streets, one: { readonly gate: Gate; readonly mover: Mover }, other: { readonly gate: Gate; readonly mover: Mover }): boolean {
  if (one.gate.junction !== other.gate.junction) return false;
  if (one.gate.approach !== other.gate.approach) return streets.isConflict(one.gate.movement, other.gate.movement);
  return one.mover.build.hugsKerb !== other.mover.build.hugsKerb && one.gate.movement !== other.gate.movement;
}

function mayEnter(streets: Streets, me: Mover, gate: Gate, others: readonly Mover[], timeSec: number): boolean {
  const room = gate.line - noseOf(me);
  if (room > DECIDES_WITHIN) return false;
  const arrival = room / Math.max(SLOWEST_APPROACH, me.speed);
  const now = lightFor(gate.axis, timeSec);
  const isLate = gate.turn === "left" || room < 0;
  if (now !== "go" && !(now === "clear" && isLate)) return false;
  const then = lightFor(gate.axis, timeSec + arrival + (isLate ? SETS_OFF_SECONDS : 0));
  if (then === "stop" || (then === "clear" && !isLate)) return false;
  const mine = { gate, mover: me };
  return others.every((other) => {
    if (other === me) return true;
    const spot = whereIs(other, me.route);
    if (spot !== null && spot > me.at && spot < gate.line && !other.route.gates.slice(0, other.granted).some(({ junction }) => junction === gate.junction)) return false;
    if (spot !== null && spot > gate.clear - 1 && other.speed < QUEUE_SPEED && spot - other.build.length / 2 - gate.clear < me.build.length + 1) return false;
    const inside = other.route.gates[other.granted - 1];
    if (inside && tailOf(other) < inside.clear && crossesPath(streets, mine, { gate: inside, mover: other })) return false;
    const coming = other.route.gates[other.granted];
    if (!coming || now !== "go" || !crossesPath(streets, mine, { gate: coming, mover: other })) return true;
    if (gate.turn === "left" && other.speed < STANDS_BELOW && lightFor(gate.axis, timeSec - YIELDS_FIRST) === "go") return true;
    if (Math.max(me.waited, other.waited) > LET_THROUGH_AFTER && coming.axis === gate.axis) return coming.approach === gate.approach ? spot === null || spot <= me.at : me.waited >= other.waited;
    if (gate.turn !== "left" || coming.turn === "left") return true;
    return coming.line - noseOf(other) > ONCOMING_ROOM + other.speed * ONCOMING_SECONDS;
  });
}

export function isBarred(streets: Streets, me: Mover, others: readonly Mover[]): Lead[] {
  const gate = me.route.gates.find(({ line }) => line > noseOf(me));
  if (!gate || gate.line - noseOf(me) > DECIDES_WITHIN) return [];
  const isTaken = others.some((other) => {
    const inside = other.route.gates[other.granted - 1];
    return other !== me && inside !== undefined && tailOf(other) < inside.clear && crossesPath(streets, { gate, mover: me }, { gate: inside, mover: other });
  });
  return isTaken ? [{ room: gate.line - noseOf(me) + LINE_MARGIN, speed: 0 }] : [];
}

export function mayPullOut(me: Mover, others: readonly Mover[]): boolean {
  return others.every((other) => {
    const spot = other === me ? null : whereIs(other, me.route);
    if (spot === null || (whereIs(me, other.route) ?? -Infinity) > other.at) return true;
    const behind = me.at - spot - (me.build.length + other.build.length) / 2;
    return behind > (other.speed < STANDS_BELOW ? 0 : MERGE_ROOM + other.speed * MERGE_SECONDS) || spot - me.at > (me.build.length + other.build.length) / 2 + MERGE_ROOM * 2;
  });
}

const passesBicycles = ({ build }: Mover) => build.halfWidth <= WIDE && !build.hugsKerb;

function isPassable(me: Mover, bicycle: Mover, ahead: number): boolean {
  if (!passesBicycles(me) || !bicycle.build.hugsKerb) return false;
  const lengths = (me.build.length + bicycle.build.length) / 2;
  if (Math.abs(ahead) < lengths || me.passing.includes(bicycle)) return true;
  const passing = ((ahead + lengths) * me.build.cruise) / (me.build.cruise - bicycle.build.cruise);
  const isDoneBefore = (place: number) => place - me.at > Math.max(0, passing) + BACK_IN_LANE_BEFORE;
  const gate = me.route.gates.find(({ clear }) => clear > me.at);
  const bay = me.route.atBays.find(({ to }) => to > me.at);
  return (!gate || gate.turn === "straight" || isDoneBefore(gate.line)) && (!bay || isDoneBefore(bay.from));
}

export function lookAround(me: Mover, others: readonly Mover[]): void {
  me.passing = passesBicycles(me) ? others.filter((other) => other.build.hugsKerb && isBeside(me, other)) : [];
  me.hasMetSomeone = swingOf(me) > 0 && (me.hasMetSomeone || meetsSomeone(me, others));
}

function isBeside(me: Mover, bicycle: Mover): boolean {
  const spot = whereIs(bicycle, me.route);
  return spot !== null && Math.abs(spot - me.at) < (me.build.length + bicycle.build.length) / 2 + BESIDE + SHIFTS_WITHIN && isPassable(me, bicycle, spot - me.at);
}

function swingOf({ route, at }: Mover): number {
  const gate = route.gates.find(({ clear }) => clear > at);
  if (!gate) return 0;
  const [out, back] = [(at - gate.line + SWING_FROM - STOP_SETBACK) / (SWING_FROM - SWING_FULL), (gate.clear - at) / (gate.clear - gate.line)];
  return gate.swing * Math.max(0, Math.min(1, out, back));
}

function meetsSomeone(me: Mover, others: readonly Mover[]): boolean {
  const here = me.route.path.pointAt(me.at);
  return others.some((other) => {
    if (other.build.hugsKerb) return false;
    const ahead = oncomingAt(here, other.route.path.pointAt(other.at));
    return ahead !== null && ahead < MEETS_WITHIN && ahead > -(me.build.length + other.build.length) / 2;
  });
}

export function oncomingAt({ x, z, yaw }: PathPoint, spot: PathPoint): number | null {
  const [dx, dz] = [spot.x - x, spot.z - z];
  const isOncoming = Math.cos(spot.yaw - yaw) < 0 && Math.abs(dx * Math.cos(yaw) - dz * Math.sin(yaw) - LANE_WIDTH) < LANE_WIDTH / 2;
  return isOncoming ? dx * Math.sin(yaw) + dz * Math.cos(yaw) : null;
}

export function findTraffic(me: Mover, others: readonly Mover[], canPass = true): Lead[] {
  const leads: Lead[] = [];
  for (const other of others) {
    if (other === me) continue;
    const spot = whereIs(other, me.route);
    if (spot === null || spot <= me.at || (canPass && isPassable(me, other, spot - me.at))) continue;
    const room = spot - me.at - (me.build.length + other.build.length) / 2;
    const isBesideCar = me.build.hugsKerb && !other.build.hugsKerb;
    if (isBesideCar && room < -0.5) continue;
    leads.push({ room: isBesideCar ? room + Math.max(0, other.speed - me.speed) : room, speed: other.speed });
  }
  return leads;
}

export function asideFor(me: Mover): number {
  const aside = me.passing.reduce((most, bicycle) => {
    const apart = Math.abs(whereIs(bicycle, me.route)! - me.at) - (me.build.length + bicycle.build.length) / 2;
    return Math.max(most, PASS_ASIDE * Math.min(1, (BESIDE + SHIFTS_WITHIN - apart) / SHIFTS_WITHIN));
  }, 0);
  return me.hasMetSomeone ? aside - swingOf(me) : Math.max(aside - swingOf(me), 0);
}

function slowingDownTo(pace: number, room: number): number {
  return Math.sqrt(pace * pace + 2 * CORNER_BRAKING * Math.max(0, room));
}

function paceThroughCorners({ route, at, cruise, build }: Mover, haste: number): number {
  let pace = cruise * haste;
  for (const { line, clear, turn, pace: corner } of route.gates) {
    if (turn === "straight" || clear + build.length / 3 < at || line > at + CORNER_LOOKAHEAD) continue;
    pace = Math.min(pace, slowingDownTo(corner * haste, line - at));
  }
  for (const { from, to, pace: limit } of route.limits) {
    if (at - build.length / 2 < to) pace = Math.min(pace, slowingDownTo(limit * haste, from - at));
  }
  for (const { at: place, isAside } of route.calls) {
    if (isAside && at < place + BESIDE_BAY.reach) pace = Math.min(pace, slowingDownTo(BESIDE_BAY.pace * haste, place - BESIDE_BAY.reach - at));
  }
  return pace;
}

function askAgain(me: Mover, cleared: number | null): void {
  if (me.granted <= (cleared ?? 0)) return;
  const entered = me.route.gates[me.granted - 1];
  if (!entered) return;
  const room = entered.line - noseOf(me) - me.speed * COMMITS_SECONDS;
  if (cleared === null ? room > (me.speed * me.speed) / (2 * GENTLE_BRAKING) : canStopBefore(me.speed, room)) me.granted -= 1;
}

export function advance(streets: Streets, me: Mover, others: readonly Mover[], leads: Lead[], timeSec: number, dt: number, { haste, fastest, cleared }: Chase = AT_LEISURE): void {
  askAgain(me, cleared);
  lookAround(me, others);
  const gate = me.route.gates[me.granted];
  const call = me.route.calls[me.called];
  if (gate && !(call && call.at < gate.line)) {
    if (cleared === null ? mayEnter(streets, me, gate, others, timeSec) : me.granted < cleared) me.granted += 1;
    else leads.push({ room: gate.line - noseOf(me) + LINE_MARGIN, speed: 0 });
  }
  if (call) {
    const room = call.at - me.at;
    if (me.stood > 0 || (room < ARRIVED_WITHIN && me.speed < STANDS_BELOW)) {
      me.stood += haste > 1 ? dt * 2 : dt;
      me.speed = 0;
      if (me.stood < call.hold || (call.isAside && !mayPullOut(me, others))) return;
      me.called += 1;
      me.stood = 0;
    } else leads.push({ room: room + 0.9, speed: 0 });
  }
  const pace = { cruise: paceThroughCorners(me, haste), speed: me.speed, alarm: me.alarm };
  drive(pace, leads, dt);
  me.speed = Math.min(pace.speed, Math.max(fastest, me.speed - CORNER_BRAKING * dt));
  me.alarm = pace.alarm;
  me.at += me.speed * dt;
  me.segment = me.route.segmentAt(me.at);
  me.waited = gate && gate.line - noseOf(me) < 1 ? me.waited + (me.speed < STANDS_BELOW ? dt : 0) : 0;
}
