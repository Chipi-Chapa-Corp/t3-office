import { type QuarterName, QuarterNameSchema } from "@t3-office/protocol";
import { beforeAll, describe, expect, it } from "vitest";
import { type CityPlan, planCity } from "./cityPlan.ts";
import { inBox, toWorldSpot, UNPAINTED } from "./plan.ts";
import { alongLane, spotOnLane } from "./streets/streets.ts";
import { PERIOD } from "./streets/timetable.ts";
import { planTraffic, type Rehearse, rehearseTraffic, type TrafficPlan } from "./streets/trafficPlan.ts";
import { gapBetween } from "./testing/outline.ts";
import { Traffic } from "./traffic.ts";

const FRAME = {
  centerX: 20,
  centerZ: 14,
  halfW: 24,
  halfD: 18,
  skatepark: { x0: -50.5, x1: -23.3, z0: 2, z1: 26 },
  walkable: { x0: -55.7, x1: 70.5, z0: -30.5, z1: 58.5 },
  hallZ: 14,
};
const NOON = 1_800_000_000;
const HARDEST_BRAKING = 8.5;
const EMERGENCY_BRAKING = 11;
const BRAKES_FOR_PERSON_WITHIN = 14;
const RUNS = 13.6;

type Person = ReturnType<typeof person>;
type Crowd = (time: number) => readonly Person[];
const person = (x: number, z: number) => ({ x, z, yaw: 0, speed: 0, halfLength: 0.3 });
const describeCar = ({ x, z, speed, halfLength }: Traffic["cars"][number]) => `${(halfLength * 2).toFixed(1)} m at ${x.toFixed(1)}, ${z.toFixed(1)} v${speed.toFixed(1)}`;
const nobody: Crowd = () => [];
const thereAndBack = (time: number, seconds: number, reach: number) => Math.max(-reach, Math.min(reach, (Math.abs((time % (seconds * 2)) - seconds) - seconds / 2) * RUNS));

describe.each<{ quarters: readonly QuarterName[] }>([{ quarters: [] }, { quarters: QuarterNameSchema.options }])("cars drive like cars with $quarters open", { timeout: 120_000 }, ({ quarters }) => {
  let plan: CityPlan;
  let routes: TrafficPlan;
  let rehearse: Rehearse;
  beforeAll(() => {
    plan = planCity({ ...FRAME, quarters }, UNPAINTED);
    routes = planTraffic(plan.streets);
    const log = rehearseTraffic(plan.streets);
    rehearse = (_, deliver) => deliver(log);
  });

  const open = () => new Traffic(plan, routes, rehearse);
  const show = (traffic: Traffic, time: number, people: readonly Person[]) => traffic.step(NOON + time, { x: 0, z: 0 }, { people, vehicles: [], things: [] });

  const watch = (traffic: Traffic, from: number, seconds: number, framesPerSecond: number, crowd: Crowd) => {
    const last = new Map<object, { x: number; z: number; speed: number }>();
    const most = { backwards: 0, astray: 0, emergency: 0 };
    const hard: string[] = [];
    const dt = 1 / framesPerSecond;
    for (let frame = 0; frame < seconds * framesPerSecond; frame += 1) {
      const time = from + frame * dt;
      const people = crowd(time);
      show(traffic, time, people);
      const here = new Set<object>(traffic.cars);
      for (const car of last.keys()) if (!here.has(car)) last.delete(car);
      for (const car of traffic.cars) {
        const { x, z, yaw, speed } = car;
        const before = last.get(car);
        last.set(car, { x, z, speed });
        if (!before) continue;
        const [dx, dz] = [x - before.x, z - before.z];
        most.backwards = Math.max(most.backwards, -(dx * Math.sin(yaw) + dz * Math.cos(yaw)));
        most.astray = Math.max(most.astray, Math.hypot(dx, dz) - Math.max(speed, before.speed) * dt);
        const isStartled = people.some((someone) => Math.hypot(someone.x - x, someone.z - z) < BRAKES_FOR_PERSON_WITHIN);
        const braking = (before.speed - speed) / dt;
        if (speed <= 0.2) continue;
        if (isStartled) most.emergency = Math.max(most.emergency, braking);
        else if (braking > HARDEST_BRAKING) {
          const near = traffic.cars.filter((other) => other !== car && Math.hypot(other.x - x, other.z - z) < 20).map((other) => describeCar(other));
          hard.push(`${time.toFixed(2)} s: ${describeCar(car)} brakes with ${braking.toFixed(1)}, near ${near.join(", ")}`);
        }
      }
    }
    return { ...most, hard };
  };
  const expectSteady = ({ backwards, astray, hard, emergency }: ReturnType<typeof watch>) => {
    expect(backwards).toBeLessThan(0.0005);
    expect(astray).toBeLessThan(0.03);
    expect(hard.slice(0, 12)).toEqual([]);
    expect(emergency).toBeLessThan(EMERGENCY_BRAKING + 0.01);
  };
  const onTheStreets: Crowd = (time) => {
    const { x: laneX } = spotOnLane(plan.streets.lanes[0]!, 0, 0);
    return [
      ...(time % 40 < 12 ? [person(laneX + 0.3, FRAME.hallZ)] : []),
      person(laneX + 1.4 + thereAndBack(time, 5, 6), FRAME.hallZ - 25),
      ...plan.streets.crossings.slice(0, 6).map((stripes, i) => {
        const along = thereAndBack(time + i * 3, 4 + i, 5);
        const { x, z } = toWorldSpot(stripes, along, 0);
        return person(x, z);
      }),
    ];
  };

  it.each([[60, "nobody near", nobody], [60, "people running across", onTheStreets], [144, "people running across", onTheStreets]] as const)("at %i frames a second with %s", (framesPerSecond, _, crowd) => {
    expectSteady(watch(open(), 0, PERIOD, framesPerSecond, crowd));
  });

  it("also a car that was held up for so long that its next trip should have begun", () => {
    const { x: laneX } = spotOnLane(plan.streets.lanes[0]!, 0, 0);
    const stubborn = person(laneX, FRAME.hallZ);
    expectSteady(watch(open(), 0, PERIOD * 2.2, 30, (time) => (time < PERIOD * 1.2 ? [stubborn] : [])));
  });

  it("does not push anybody off the edge of a kerb, neither a passing tram nor a car that parks", () => {
    const { lanes, bays } = plan.streets;
    const park = lanes[bays.park.lane]!;
    const atKerb = (along: number) => Array.from({ length: 60 }, (_, i) => spotOnLane(park, along, -i * 0.05)).find(({ x, z }) => !plan.streets.roads.some((road) => inBox(road, x, z)))!;
    const waiting = [...bays.park.spots, alongLane(park, { x: 0, z: FRAME.hallZ - 23 })].map(atKerb).map(({ x, z }) => person(x, z));
    const traffic = open();
    let nearest = Infinity;
    for (let time = 0; time < PERIOD; time += 0.1) {
      show(traffic, time, waiting);
      for (const car of traffic.cars) for (const someone of waiting) nearest = Math.min(nearest, gapBetween(car, { ...someone, halfWidth: someone.halfLength }));
    }
    expect(nearest).toBeGreaterThan(0);
  });

  it("stands where it stands for everybody else from the first frame, when somebody comes back while a person holds up the street", () => {
    const stubborn = person(spotOnLane(plan.streets.lanes[0]!, 0, 0).x, FRAME.hallZ);
    const [here, away] = [open(), open()];
    show(away, 0, []);
    const [walksOn, comesBack] = [60, 105];
    for (let frame = 0; frame <= comesBack * 30; frame += 1) show(here, frame / 30, frame >= walksOn * 30 ? [stubborn] : []);
    show(away, comesBack, [stubborn]);
    expect(away.cars.length).toBeGreaterThan(15);
    expect(away.cars.length).toBe(here.cars.length);
    here.cars.forEach(({ x, z }, i) => expect(Math.hypot(x - away.cars[i]!.x, z - away.cars[i]!.z)).toBeLessThan(0.3));
    expectSteady(watch(away, comesBack + 1 / 60, 20, 60, () => [stubborn]));
  });
});
