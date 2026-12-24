import { type Driver, drive, type Lead } from "../../driving.ts";
import type { Gate, Route } from "./route.ts";
import type { Lane, Streets } from "./streets.ts";

const PHASE_SECONDS = 9;
const CLEAR_SECONDS = 2.2;
export const LIGHTS_CYCLE = PHASE_SECONDS * 2;
const LATE_ENTRY = 1;
const DECIDES_WITHIN = 26;
const SLOWEST_APPROACH = 4;
const ONCOMING_SECONDS = 3.6;
const ONCOMING_ROOM = 6;
const QUEUE_SPEED = 1.5;
const LINE_MARGIN = 0.7;
const SIDE_PULL = 2.6;
const CORNER_BRAKING = 2;
const CORNER_LOOKAHEAD = 26;
const OVERTAKES_UNTIL = 25;
const MERGE_SECONDS = 3.2;
const MERGE_ROOM = 2;
const ARRIVED_WITHIN = 0.12;
const STANDS_BELOW = 0.12;
const PASS_ASIDE = 0.45;
const WIDE = 1;

export interface Build {
  readonly length: number;
  readonly halfWidth: number;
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
}

export type Phase = "go" | "clear" | "stop";

export function lightFor(axis: Lane["axis"], timeSec: number): Phase {
  const cycle = timeSec % LIGHTS_CYCLE;
  if (cycle < PHASE_SECONDS !== (axis === "z")) return "stop";
  return cycle % PHASE_SECONDS < PHASE_SECONDS - CLEAR_SECONDS ? "go" : "clear";
}

export function enter(route: Route, build: Build): Mover {
  return { build, route, cruise: build.cruise, at: 0, speed: build.cruise, alarm: 0, granted: 0, called: 0, stood: 0 };
}

const noseOf = ({ at, build }: Mover) => at + build.length / 2;
const tailOf = ({ at, build }: Mover) => at - build.length / 2;
export const isStanding = ({ stood }: Mover) => stood > 0;

function whereIs(other: Mover, route: Route): number | null {
  return route.locate(other.route.segmentAt(other.at), other.at, other.build.length / 2);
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
  if (now === "go" && lightFor(gate.axis, timeSec + Math.max(0, arrival - LATE_ENTRY)) === "stop") return false;
  const mine = { gate, mover: me };
  return others.every((other) => {
    if (other === me) return true;
    const spot = whereIs(other, me.route);
    if (spot !== null && spot > me.at && spot < gate.line && !other.route.gates.slice(0, other.granted).some(({ junction }) => junction === gate.junction)) return false;
    if (spot !== null && spot > gate.clear - 1 && other.speed < QUEUE_SPEED && spot - other.build.length / 2 - gate.clear < me.build.length + 1) return false;
    const inside = other.route.gates[other.granted - 1];
    if (inside && tailOf(other) < inside.clear && crossesPath(streets, mine, { gate: inside, mover: other })) return false;
    const coming = other.route.gates[other.granted];
    if (gate.turn !== "left" || !coming || coming.turn === "left" || now !== "go") return true;
    if (!crossesPath(streets, mine, { gate: coming, mover: other })) return true;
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

function mayPullOut(me: Mover, others: readonly Mover[]): boolean {
  return others.every((other) => {
    const spot = other === me ? null : whereIs(other, me.route);
    if (spot === null) return true;
    const behind = me.at - spot - (me.build.length + other.build.length) / 2;
    return behind > MERGE_ROOM + other.speed * MERGE_SECONDS || spot - me.at > (me.build.length + other.build.length) / 2 + MERGE_ROOM * 2;
  });
}

function isPassable(me: Mover, bicycle: Mover): boolean {
  if (me.build.halfWidth > WIDE || !bicycle.build.hugsKerb || me.build.hugsKerb) return false;
  const gate = me.route.gates.find(({ clear }) => clear > me.at);
  return !gate || gate.turn === "straight" || gate.line - me.at > OVERTAKES_UNTIL;
}

export function findTraffic(me: Mover, others: Iterable<Mover>): Lead[] {
  const leads: Lead[] = [];
  for (const other of others) {
    if (other === me) continue;
    const spot = whereIs(other, me.route);
    if (spot === null || spot <= me.at || isPassable(me, other)) continue;
    const room = spot - me.at - (me.build.length + other.build.length) / 2;
    if (me.build.hugsKerb && !other.build.hugsKerb && (room < -0.5 || other.speed > me.speed + 0.3)) continue;
    leads.push({ room, speed: other.speed });
  }
  return leads;
}

export function asideFor(me: Mover, others: Iterable<Mover>): number {
  for (const other of others) {
    if (other === me || !isPassable(me, other)) continue;
    const spot = whereIs(other, me.route);
    if (spot === null) continue;
    const ahead = spot - me.at;
    if (ahead > -me.build.length / 2 - 2 && ahead < me.build.length / 2 + 9) return PASS_ASIDE;
  }
  return 0;
}

function paceThroughCorners({ route, at, cruise, build }: Mover): number {
  let pace = cruise;
  for (const { line, clear, turn } of route.gates) {
    if (turn === "straight" || clear + build.length / 3 < at || line > at + CORNER_LOOKAHEAD) continue;
    const corner = Math.sqrt(SIDE_PULL / route.path.sharpestBend(line, clear));
    pace = Math.min(pace, Math.sqrt(corner * corner + 2 * CORNER_BRAKING * Math.max(0, line - at)));
  }
  for (const { at: place, isAside } of route.calls) {
    if (isAside && Math.abs(place - at) < 10) pace = Math.min(pace, 3.4);
  }
  return pace;
}

export function advance(streets: Streets, me: Mover, others: readonly Mover[], leads: Lead[], timeSec: number, dt: number, haste = 1): void {
  const gate = me.route.gates[me.granted];
  if (gate) {
    if (mayEnter(streets, me, gate, others, timeSec)) me.granted += 1;
    else leads.push({ room: gate.line - noseOf(me) + LINE_MARGIN, speed: 0 });
  }
  const call = me.route.calls[me.called];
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
  const pace = { cruise: paceThroughCorners(me) * haste, speed: me.speed, alarm: me.alarm };
  drive(pace, leads, dt);
  me.speed = pace.speed;
  me.alarm = pace.alarm;
  me.at += me.speed * dt;
}
