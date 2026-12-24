import type { CabJob, CabOrder } from "@t3-office/protocol";
import * as THREE from "three";
import { beforeAll, describe, expect, it } from "vitest";
import { type CityPlan, planCity } from "../cityPlan.ts";
import { type Box, toLocalSpot, UNPAINTED } from "../plan.ts";
import { alongLane, spotOnLane } from "../streets/streets.ts";
import { planTraffic, type Rehearse, rehearseTraffic, type TrafficPlan } from "../streets/trafficPlan.ts";
import { gapBetween } from "../testing/outline.ts";
import type { Spot } from "../townPlan.ts";
import { Traffic } from "../traffic.ts";
import { CAB_PLACES, SHEET_HANGS } from "./cabPlaces.ts";
import { bodyOf } from "./cabRides.ts";
import { isInside, ontoChart } from "./landmarks.ts";

const FRAME = {
  centerX: 20,
  centerZ: 14,
  halfW: 24,
  halfD: 18,
  skatepark: { x0: -50.5, x1: -23.3, z0: 2, z1: 26 },
  walkable: { x0: -55.7, x1: 70.5, z0: -30.5, z1: 58.5 },
  hallZ: 14,
  quarters: ["the-mile"] as const,
};
const NOON = 1_800_000_000;
const STEP = 1 / 30;
const EMPTY = { people: [], vehicles: [], things: [], parked: [] };
const HARDEST_BRAKING = 8.5;
const COMES_AS_NEAR_AS = 5.5;
const awayFromBox = (box: Box, x: number, z: number) => {
  const { across, out } = toLocalSpot(box, x, z);
  return Math.hypot(Math.max(0, Math.abs(across) - box.halfW), Math.max(0, Math.abs(out) - box.halfD));
};
const apart = ([x, z]: Spot, to: { readonly x: number; readonly z: number }) => Math.hypot(to.x - x, to.z - z);

describe("taking a cab", { timeout: 90_000 }, () => {
  let plan: CityPlan;
  let routes: TrafficPlan;
  let rehearse: Rehearse;
  beforeAll(() => {
    plan = planCity(FRAME, UNPAINTED);
    routes = planTraffic(plan.streets);
    const log = rehearseTraffic(plan.streets);
    rehearse = (_, deliver) => deliver(log);
  });

  const kerbAt = (lane: number, x: number, z: number): Spot => {
    const spot = spotOnLane(plan.streets.lanes[lane]!, alongLane(plan.streets.lanes[lane]!, { x, z }), -1.9);
    return [spot.x, spot.z];
  };

  const town = (clock = NOON) => {
    const pages = [new Traffic(plan, routes, rehearse)];
    const seats: (string | null)[] = [null];
    let [now, number] = [clock, 0];
    const jobs: CabJob[] = [];
    const place = (order: CabOrder) => {
      const job = { ...order, number: (number += 1), time: now };
      jobs.push(job);
      for (const page of pages) page.hireCab(job);
    };
    const tick = () => {
      now += STEP;
      pages.forEach((page, i) => {
        page.step(now, { x: 0, z: 0 }, EMPTY);
        page.cabs.step(seats[i]!, seats.flatMap((id) => id ?? []), null);
      });
      for (const page of pages) for (const order of page.cabs.takeOrders()) place(order);
    };
    const waitFor = <T>(what: string, look: () => T | null | false, seconds = 150): T => {
      for (const latest = now + seconds; now < latest; ) {
        const found = look();
        if (found) return found;
        tick();
      }
      throw new Error(`never happened: ${what}`);
    };
    tick();
    const flow = pages[0]!;
    const cabOf = (page: Traffic) => page.rides.find(({ id }) => id.startsWith("cab-"))!;
    const hail = (at: Spot) => {
      waitFor("a cab that can come", () => flow.cabs.hail(at))();
      for (let i = 0; i < 2; i += 1) tick();
    };
    const board = (at: Spot, page = 0) => {
      const seat = waitFor("a cab at the kerb", () => {
        const { cabs } = pages[page]!;
        const cab = cabOf(pages[page]!);
        const isHere = cab.speed < 0.05 && apart(at, cab) < COMES_AS_NEAR_AS;
        return isHere && cabs.seatNear(cabs.lastStop(`seat:${cab.id.replace(/-0$/, "")}-0`), (id) => seats.includes(id));
      });
      seats[page] = seat.id;
      return seat;
    };
    const readChart = (to: Spot, page = 0) => {
      const { cabs } = pages[page]!;
      const index = Number(seats[page]!.at(-1));
      const eye = new THREE.Vector3(CAB_PLACES[index]!.side, 1.2, -0.9).applyMatrix4(bodyOf(cabOf(pages[page]!), new THREE.Matrix4()));
      const [across, up] = ontoChart(cabs.chart, to);
      const target = new THREE.Vector3(across, up, 0).applyMatrix4(SHEET_HANGS[index]!).applyMatrix4(bodyOf(cabOf(pages[page]!), new THREE.Matrix4()));
      cabs.step(seats[page]!, [], new THREE.Ray(eye, target.sub(eye).normalize()));
      return cabs.pointed;
    };
    const wayTo = (to: Spot, page = 0) => {
      const errand = readChart(to, page);
      return errand?.take ? errand : null;
    };
    const join = () => {
      const page = new Traffic(plan, routes, rehearse);
      for (const job of jobs) page.hireCab(job);
      page.hear(flow.report()!);
      pages.push(page);
      seats.push(null);
      tick();
      return page;
    };
    return { flow, pages, seats, tick, waitFor, hail, board, wayTo, cabOf, join, get now() { return now; } };
  };

  const KERBS: readonly [string, () => Spot][] = [
    ["in front of the office", () => kerbAt(1, 0, 14)],
    ["on the far side of the street", () => kerbAt(0, 0, 24)],
    ["at the cinema", () => kerbAt(3, 30, 0)],
    ["in the High Street", () => kerbAt(4, 20, 0)],
    ["in the west", () => kerbAt(2, -45, 0)],
    ["on The Mile", () => kerbAt(1, 0, 110)],
  ];

  it.each(KERBS.map(([where, kerb], turn) => ({ where, kerb, turn })))("comes to somebody $where, waits, and takes them to any place in town", ({ kerb, turn }) => {
    const at = kerb();
    const missed: string[] = [];
    for (const [i, landmark] of new Traffic(plan, routes, rehearse).cabs.landmarks.entries()) {
      if (i % (KERBS.length * 2) !== turn || apart(at, { x: landmark.at[0], z: landmark.at[1] }) < 20) continue;
      const { flow, seats, waitFor, hail, board, wayTo, cabOf } = town(NOON + i * 11);
      hail(at);
      board(at);
      const errand = waitFor("a way there", () => wayTo(landmark.on), 60);
      expect(errand.name).not.toBeNull();
      errand.take!();
      const isThere = () => flow.cabs.doorstep(seats[0]!) && apart(errand.spot, cabOf(flow)) < 4;
      try {
        waitFor(landmark.name, isThere, 200);
      } catch {
        missed.push(landmark.name);
      }
    }
    expect(missed).toEqual([]);
  });

  it("keeps to the road and to its own share of it, also when it turns round at a crossroads or at the end of a street", () => {
    const { flow, seats, tick, waitFor, hail, board, wayTo, cabOf } = town();
    const at = kerbAt(1, 0, 14);
    hail(at);
    board(at);
    const tour = ["the park", "the office", "the cinema", "the office"].map((place) => flow.cabs.landmarks.find(({ name }) => name === place)!);
    let [nearest, hardest, speed] = [Infinity, 0, 0];
    const offRoad = { inTown: 0, outside: 0 };
    for (const { on: goal } of tour) {
      const errand = waitFor("a way there", () => wayTo(goal), 60);
      errand.take!();
      const isThere = () => flow.cabs.doorstep(seats[0]!) && apart(errand.spot, cabOf(flow)) < 4;
      for (let i = 0; i < 150 / STEP && !isThere(); i += 1) {
        tick();
        const cab = cabOf(flow);
        const mine = flow.cars.find(({ x, z }) => Math.hypot(x - cab.x, z - cab.z) < 0.01)!;
        for (const car of flow.cars) if (car !== mine) nearest = Math.min(nearest, gapBetween(mine, car));
        for (const side of [-0.85, 0.85]) for (const along of [-2.1, 0, 2.1]) {
          const [x, z] = [cab.x + Math.cos(cab.yaw) * side + Math.sin(cab.yaw) * along, cab.z - Math.sin(cab.yaw) * side + Math.cos(cab.yaw) * along];
          const where = isInside(plan.walkable, [cab.x, cab.z]) ? "inTown" : "outside";
          offRoad[where] = Math.max(offRoad[where], Math.min(...plan.streets.roads.map((road) => awayFromBox(road, x, z))));
        }
        hardest = Math.max(hardest, (speed - cab.speed) / STEP);
        speed = cab.speed;
      }
      expect(isThere()).toBeTruthy();
    }
    expect(nearest).toBeGreaterThan(0);
    expect(hardest).toBeLessThan(HARDEST_BRAKING);
    expect(offRoad.inTown).toBeLessThan(0.32);
    expect(offRoad.outside).toBeLessThan(1.3);
  });

  it("is the same cab in the same place for everybody, also for somebody who comes later", () => {
    const { flow, pages, tick, waitFor, hail, board, wayTo, cabOf, join } = town();
    const at = kerbAt(1, 0, 14);
    pages.push(new Traffic(plan, routes, rehearse));
    hail(at);
    board(at);
    waitFor("a way there", () => wayTo(flow.cabs.landmarks.find(({ name }) => name === "the cinema")!.on), 60).take!();
    for (let i = 0; i < 12 / STEP; i += 1) tick();
    const late = join();
    for (const page of [pages[1]!, late]) expect(Math.hypot(cabOf(page).x - cabOf(flow).x, cabOf(page).z - cabOf(flow).z)).toBeLessThan(0.4);
  });

  it("has room for two, waits a moment for the second, and puts nobody out before the place is reached", () => {
    const { flow, seats, waitFor, hail, board, join, cabOf, tick } = town();
    const at = kerbAt(1, 0, 14);
    hail(at);
    waitFor("the cab", () => cabOf(flow).speed < 0.05 && apart(at, cabOf(flow)) < COMES_AS_NEAR_AS);
    join();
    const [first, second] = [board(at), board(at, 1)];
    expect(new Set([first.id, second.id]).size).toBe(2);
    expect(flow.cabs.seatNear(flow.cabs.lastStop(first.id), (id) => seats.includes(id))).toBeNull();
    const from = { ...cabOf(flow) };
    waitFor("the ride is over", () => {
      if (apart([from.x, from.z], cabOf(flow)) > 5 && cabOf(flow).speed > 1) expect(flow.cabs.doorstep(first.id)).toBeNull();
      return seats.every((id) => flow.cabs.isOver(id!));
    });
    tick();
    expect(apart([from.x, from.z], cabOf(flow))).toBeGreaterThan(30);
  });

  it("stops where one asks it to, and goes back to its timetable when nobody wants it", () => {
    const { flow, seats, waitFor, hail, board, cabOf, tick } = town();
    const at = kerbAt(1, 0, 14);
    hail(at);
    const { id } = board(at);
    waitFor("it drives", () => cabOf(flow).speed > 6);
    const from = { ...cabOf(flow) };
    flow.cabs.stopHere(id);
    waitFor("it stands", () => flow.cabs.doorstep(id), 30);
    expect(apart([from.x, from.z], cabOf(flow))).toBeLessThan(60);
    seats[0] = null;
    waitFor("nobody drives the cab any more", () => !flow.rides.some((ride) => ride.id.startsWith("cab-") && !ride.isAway), 200);
    for (let i = 0; i < 240 / STEP; i += 1) tick();
    expect(flow.rides.filter(({ asset, isAway }) => asset === "car_taxi" && !isAway).length).toBeGreaterThan(0);
  });
});
