import type { StreetReport } from "@t3-office/protocol";
import { beforeAll, describe, expect, it } from "vitest";
import { type CityPlan, planCity } from "../cityPlan.ts";
import { UNPAINTED } from "../plan.ts";
import { Traffic } from "../traffic.ts";
import type { Vehicle } from "../vehicles/roofWalk.ts";
import { spotOnLane } from "./streets.ts";
import { planTraffic, type Rehearse, rehearseTraffic, type TrafficPlan } from "./trafficPlan.ts";

const FRAME = {
  centerX: 20,
  centerZ: 14,
  halfW: 24,
  halfD: 18,
  skatepark: { x0: -50.5, x1: -23.3, z0: 2, z1: 26 },
  walkable: { x0: -55.7, x1: 70.5, z0: -30.5, z1: 58.5 },
  hallZ: 14,
  quarters: [],
};
const NOON = 1_800_000_000;
const FRAMES = 30;
const TELLS_EVERY = 1;
const FASTEST = 14;

type Crowd = (time: number) => boolean;

describe("everybody sees the same street", { timeout: 120_000 }, () => {
  let plan: CityPlan;
  let routes: TrafficPlan;
  let rehearse: Rehearse;
  beforeAll(() => {
    plan = planCity(FRAME, UNPAINTED);
    routes = planTraffic(plan.streets);
    const log = rehearseTraffic(plan.streets);
    rehearse = (_, deliver) => deliver(log);
  });

  const open = () => new Traffic(plan, routes, rehearse);
  const overTheWire = (report: StreetReport): StreetReport => JSON.parse(JSON.stringify(report)) as StreetReport;
  const show = (traffic: Traffic, time: number, isBlocked: boolean) => {
    const people = isBlocked ? [{ x: spotOnLane(plan.streets.lanes[0]!, 0, 0).x, z: FRAME.hallZ, yaw: 0, speed: 0, halfLength: 0.3 }] : [];
    traffic.step(NOON + time, { x: 0, z: 0 }, { people, vehicles: [], things: [], parked: [] });
  };
  const run = (traffic: Traffic, from: number, seconds: number, crowd: Crowd, eachFrame: (time: number) => void = () => {}) => {
    for (let frame = 1; frame <= seconds * FRAMES; frame += 1) {
      const time = from + frame / FRAMES;
      show(traffic, time, crowd(time));
      eachFrame(time);
    }
    return from + seconds;
  };
  const driving = ({ rides }: Traffic) => new Map(rides.filter(({ isAway }) => !isAway).map(({ id, x, z }: Vehicle) => [id, { x, z }]));
  const furthestApart = (one: Traffic, other: Traffic) => {
    const [mine, theirs] = [driving(one), driving(other)];
    const [shared, justLeft] = [[...mine.keys()].filter((id) => theirs.has(id)), new Set([...mine.keys(), ...theirs.keys()])];
    for (const id of shared) justLeft.delete(id);
    expect(justLeft.size).toBeLessThan(2);
    return Math.max(...shared.map((id) => Math.hypot(mine.get(id)!.x - theirs.get(id)!.x, mine.get(id)!.z - theirs.get(id)!.z)));
  };
  const longBlocked: Crowd = (time) => time > 5 && time < 75;

  it("a newcomer sees the held up cars where everybody sees them from the first frame", () => {
    const here = open();
    const later = run(here, 0, 90, longBlocked);
    const report = overTheWire(here.report()!);
    expect(report.late.length).toBeGreaterThan(3);
    run(here, later, 1, longBlocked);
    const newcomer = open();
    newcomer.hear(report);
    show(newcomer, later + 1, false);
    expect(furthestApart(here, newcomer)).toBeLessThan(0.3);
    run(here, later + 1, 20, longBlocked);
    run(newcomer, later + 1, 20, longBlocked);
    expect(furthestApart(here, newcomer)).toBeLessThan(0.3);
  });

  it("a page that saw something else drives its cars back to where they are for the others, and no car jumps", () => {
    const [here, there] = [open(), open()];
    let last = new Map<string, { readonly x: number; readonly z: number }>();
    let furthestStep = 0;
    run(here, 0, 1, longBlocked);
    run(there, 0, 1, longBlocked);
    const news: StreetReport[] = [];
    run(here, 1, 119, longBlocked, (time) => {
      if (Math.round(time * FRAMES) % (TELLS_EVERY * FRAMES) === 0) news.push(overTheWire(here.report()!));
      if (news[0] && time > news[0].time - NOON + 0.1) there.hear(news.shift()!);
      show(there, time, longBlocked(time - 0.9));
      const now = driving(there);
      for (const [id, { x, z }] of now) if (last.has(id)) furthestStep = Math.max(furthestStep, Math.hypot(x - last.get(id)!.x, z - last.get(id)!.z));
      last = now;
    });
    expect(furthestStep).toBeLessThan((FASTEST * 1.3) / FRAMES);
    expect(furthestApart(here, there)).toBeLessThan(1);
  });

  it("keeps the queue where the others see it, on a page that does not know who stands in the way", () => {
    const here = open();
    const later = run(here, 0, 40, longBlocked);
    const unaware = open();
    unaware.hear(overTheWire(here.report()!));
    let apart = 0;
    run(here, later, 25, longBlocked, (time) => {
      if (Math.round(time * FRAMES) % (TELLS_EVERY * FRAMES) === 0) unaware.hear(overTheWire(here.report()!));
      show(unaware, time, false);
      apart = Math.max(apart, furthestApart(here, unaware));
    });
    expect(apart).toBeLessThan(5);
  });

  it("does not believe news from another town or about cars that cannot be there", () => {
    const here = open();
    run(here, 0, 40, longBlocked);
    const report = here.report()!;
    const [first] = report.late;
    const wrong: StreetReport[] = [
      { ...report, town: report.town + 1 },
      { ...report, late: [{ ...first!, vehicle: 999 }] },
      { ...report, late: [{ ...first!, at: 9_999 }] },
      { ...report, late: [{ ...first!, isHired: true }] },
    ];
    const [onTime, misled] = [open(), open()];
    show(onTime, 40, false);
    for (const news of wrong) misled.hear(news);
    show(misled, 40, false);
    expect(furthestApart(onTime, misled)).toBeLessThan(0.3);
  });
});
