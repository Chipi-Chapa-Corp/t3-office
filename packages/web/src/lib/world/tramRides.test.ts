import { WORLD_SCALE } from "@t3-office/protocol";
import { beforeAll, describe, expect, it } from "vitest";
import { PLAYER_COLLISION_RADIUS } from "../playerMotion.ts";
import { type CityPlan, planCity } from "./cityPlan.ts";
import { WALK_WIDTH } from "./levels.ts";
import { UNPAINTED } from "./plan.ts";
import type { TownSeat } from "./seats.ts";
import { alongLane, LANE_WIDTH, spotOnLane } from "./streets/streets.ts";
import type { Rehearse, TrafficPlan } from "./streets/trafficPlan.ts";
import { planTraffic, rehearseTraffic } from "./streets/trafficPlan.ts";
import type { Spot } from "./townPlan.ts";
import { Traffic } from "./traffic.ts";
import { TRAM } from "./vehicles/catalog.ts";

const FRAME = {
  centerX: 20,
  centerZ: 14,
  halfW: 24,
  halfD: 18,
  skatepark: { x0: -50.5, x1: -23.3, z0: 2, z1: 26 },
  walkable: { x0: -55.7, x1: 70.5, z0: -30.5, z1: 58.5 },
  quarters: [],
  hallZ: 14,
};
const NOON = 1_800_000_000;
const STEP = 1 / 30;
const EMPTY = { people: [], vehicles: [], things: [], parked: [] };
const NOBODY = () => false;
const between = ([x, z]: Spot, to: { readonly x: number; readonly z: number }) => Math.hypot(to.x - x, to.z - z);

describe("riding the tram", { timeout: 60_000 }, () => {
  let plan: CityPlan;
  let traffic: TrafficPlan;
  let rehearse: Rehearse;
  let stops: readonly Spot[];
  beforeAll(() => {
    plan = planCity(FRAME, UNPAINTED);
    traffic = planTraffic(plan.streets);
    const log = rehearseTraffic(plan.streets);
    rehearse = (_, deliver) => deliver(log);
    stops = plan.streets.halts.map(({ lane, at }): Spot => {
      const { x, z } = spotOnLane(plan.streets.lanes[lane]!, at + 1.7, -2);
      return [x, z];
    });
  });

  const town = (clock = NOON) => {
    const flow = new Traffic(plan, traffic, rehearse);
    let now = clock;
    const wait = (seconds: number) => {
      for (const end = now + seconds; now < end; ) flow.step((now += STEP), { x: 0, z: 0 }, EMPTY);
    };
    const waitFor = <T>(look: () => T | null | false): T => {
      for (const latest = now + 260; now < latest; ) {
        const found = look();
        if (found) return found;
        wait(STEP);
      }
      throw new Error("never happened");
    };
    flow.step(now, { x: 0, z: 0 }, EMPTY);
    return { trams: flow.trams, flow, wait, waitFor, now: () => now };
  };
  const tramBy = (flow: Traffic, seat: TownSeat) => flow.rides.filter(({ asset, isAway }) => asset === TRAM && !isAway).find(({ x, z }) => Math.hypot(x - seat.x, z - seat.z) < 3.1);

  it.each([0, 2])("takes a person from stop %i through town to the next one and lets them off there, on the pavement", (first) => {
    const { trams, flow, wait, waitFor } = town();
    const { id } = waitFor(() => trams.seatNear(stops[first]!, NOBODY));
    waitFor(() => !trams.doorstep(id));
    let [ridden, fastest] = [0, 0];
    const doorstep = waitFor(() => {
      const seat = trams.seatAt(id)!;
      expect(tramBy(flow, seat)).toBeDefined();
      const pace = Math.hypot(...seat.moved);
      ridden += pace;
      fastest = Math.max(fastest, pace / STEP);
      expect(trams.isOver(id)).toBe(false);
      return trams.doorstep(id);
    });
    expect(ridden).toBeGreaterThan(40);
    expect(fastest).toBeGreaterThan(5);
    expect(fastest).toBeLessThan(10);
    expect(between(doorstep, trams.seatAt(id)!)).toBeLessThan(3);
    expect(Math.hypot(doorstep[0] - stops[first + 1]![0], doorstep[1] - stops[first + 1]![1])).toBeLessThan(8);
    const { lane } = plan.streets.halts[first]!;
    const line = plan.streets.lanes[lane]!;
    const fromKerb = between(doorstep, spotOnLane(line, alongLane(line, { x: doorstep[0], z: doorstep[1] }), 0)) - LANE_WIDTH / 2;
    expect(fromKerb).toBeGreaterThan(PLAYER_COLLISION_RADIUS * WORLD_SCALE);
    expect(fromKerb).toBeLessThan(WALK_WIDTH);
    expect(doorstep).toEqual(trams.lastStop(id));
    waitFor(() => trams.isOver(id));
    expect(trams.doorstep(id) ?? trams.lastStop(id)).toEqual(trams.lastStop(id));
    wait(300);
    expect(trams.isOver(id)).toBe(true);
    expect(trams.seatAt(id)).toBeNull();
  });

  it.each([1, 3])("offers no place at the last stop %i of a line", (last) => {
    const { trams, waitFor, wait, flow } = town();
    for (let i = 0; i < 100; i += 1) {
      expect(trams.seatNear(stops[last]!, NOBODY)).toBeNull();
      wait(1);
    }
    waitFor(() => flow.rides.some(({ asset, doors, x, z }) => asset === TRAM && Math.abs(doors) > 0.95 && between(stops[last]!, { x, z }) < 4));
  });

  it("says at the stop when the next tram comes, and is right about it", () => {
    const { trams, now, waitFor, wait } = town();
    const at = (stop: number): Spot => [plan.streets.halts[stop]!.shelter.x, plan.streets.halts[stop]!.shelter.z];
    waitFor(() => trams.seatNear(stops[0]!, NOBODY));
    wait(15);
    const [, seconds] = /^Tram to the High Street in (\d+) s$/.exec(trams.noticeNear(at(0))!.note!)!;
    const asked = now();
    waitFor(() => trams.seatNear(stops[0]!, NOBODY));
    expect(now() - asked).toBeGreaterThan(Number(seconds) - 10);
    expect(now() - asked).toBeLessThan(Number(seconds) + 4);
    expect(trams.noticeNear(at(1))!.note).toBe("Last stop. Trams leave across the street");
    expect(trams.noticeNear(at(3))!.note).toBe("Last stop. Trams leave from the park");
    expect(trams.noticeNear([0, 0])).toBeNull();
  });

  it("gives everybody a place of their own, benches first, until the tram is full", () => {
    const { trams, waitFor } = town();
    waitFor(() => trams.seatNear(stops[0]!, NOBODY));
    const taken = new Map<string, TownSeat>();
    for (let seat = trams.seatNear(stops[0]!, NOBODY); seat; seat = trams.seatNear(stops[0]!, (id) => taken.has(id))) taken.set(seat.id, seat);
    const all = [...taken.values()];
    expect(all).toHaveLength(12);
    expect(all.slice(0, 3).every(({ height }) => height !== null)).toBe(true);
    all.forEach((one, i) => {
      for (const other of all.slice(i + 1)) expect(Math.hypot(one.x - other.x, one.z - other.z)).toBeGreaterThan(0.45);
    });
  });

  it("shows two people the same ride, also when one of them comes later or was away", () => {
    const early = town();
    const { id } = early.waitFor(() => early.trams.seatNear(stops[0]!, NOBODY));
    early.wait(14);
    const late = town(early.now());
    const [here, there] = [early.trams.seatAt(id)!, late.trams.seatAt(id)!];
    expect(Math.hypot(here.x - there.x, here.z - there.z)).toBeLessThan(0.5);
    const away = town(early.now() + 500);
    expect(away.trams.isOver(id)).toBe(true);
    expect(away.trams.lastStop(id)).toEqual(early.trams.lastStop(id));
  });

  it("offers no seat and no doorstep on a tram that a jump of the clock has carried away from its stop", () => {
    for (let jump = 3; jump < 240; jump += 7) {
      const { trams, flow, waitFor, now } = town();
      const { id } = waitFor(() => trams.seatNear(stops[0]!, NOBODY));
      flow.step(now() + jump, { x: 0, z: 0 }, EMPTY);
      const doorstep = trams.doorstep(id);
      if (doorstep) expect(Math.min(...stops.map((stop) => between(stop, { x: doorstep[0], z: doorstep[1] })))).toBeLessThan(12);
      for (const stop of stops) expect(() => trams.seatNear(stop, NOBODY)).not.toThrow();
    }
  });

  it("does not put anybody out before it knows where the trams are", () => {
    const { trams, waitFor } = town();
    const { id } = waitFor(() => trams.seatNear(stops[0]!, NOBODY));
    const waking = new Traffic(plan, traffic, () => {});
    waking.step(NOON, { x: 0, z: 0 }, EMPTY);
    expect(waking.trams.isOver(id)).toBe(false);
  });

  it("takes no notice of tickets to places it does not have", () => {
    const { trams, waitFor } = town();
    const { id } = waitFor(() => trams.seatNear(stops[0]!, NOBODY));
    expect(trams.isAboard(id)).toBe(true);
    for (const forged of [id.replace(/\d+$/, "99"), id.replace(/\d+-\d+$/, "7-0"), "seat:tram-", "seat:bench-1"]) {
      expect(trams.isAboard(forged)).toBe(false);
      expect(trams.seatAt(forged)).toBeNull();
    }
  });

  it("lets a passenger walk along the aisle to the next free place", () => {
    const { trams, waitFor } = town();
    let seat = waitFor(() => trams.seatNear(stops[0]!, NOBODY));
    const start = seat.z;
    for (let next = trams.seatBeyond(seat.id, 0, NOBODY); next; next = trams.seatBeyond(seat.id, 0, NOBODY)) {
      expect(next.z).toBeGreaterThan(seat.z);
      seat = next;
    }
    expect(seat.z).toBeGreaterThan(start);
    expect(trams.seatBeyond(seat.id, Math.PI, NOBODY)!.z).toBeLessThan(seat.z);
  });
});
