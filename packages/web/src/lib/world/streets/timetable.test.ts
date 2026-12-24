import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { buildOfficeWorld3D } from "../../office3dBuilder.ts";
import { createMap } from "../../physics/testing/officeMap.ts";
import { stubBrowser } from "../../physics/testing/realModels.ts";
import { Place } from "../place.ts";
import { gapBetween } from "../testing/outline.ts";
import { asideFor, enter, lightFor } from "./rules.ts";
import { planServices, type Roster } from "./services.ts";
import { type StreetPlan, Streets } from "./streets.ts";
import { PERIOD, type Recording, Timetable } from "./timetable.ts";

beforeAll(stubBrowser);
afterAll(() => {
  vi.unstubAllGlobals();
});

describe.each([0, 3, 8])("the timetable around an office with %i rooms", (rooms) => {
  let plan: StreetPlan;
  let roster: Roster;
  let recordings: readonly Recording[];
  beforeAll(() => {
    const layout = createMap(rooms, 7);
    plan = new Place(layout, buildOfficeWorld3D(layout).exteriorFootprint).plan.streets;
    const streets = new Streets(plan);
    roster = planServices(streets);
    const timetable = new Timetable(streets, roster.services);
    timetable.rehearse(PERIOD * 4);
    recordings = timetable.recordings!;
  });

  it("brings every vehicle through town in time for its next trip", () => {
    roster.services.forEach(({ at, until, vehicle, route }, i) => {
      const name = `${roster.vehicles[vehicle]!.name} ${i} via ${route.segments.map(({ id }) => id).join(" ")}`;
      expect(recordings[i]!.seconds, name).toBeLessThan(until - at);
      expect(route.path.length, name).toBeLessThan(620);
    });
  });

  it("never lets two bodies touch, not even where the period starts again", () => {
    const touching: string[] = [];
    for (let time = 0; time < PERIOD; time += 0.2) {
      const movers = roster.services.flatMap(({ route, build, at: leaves }, i) => {
        const since = (time - leaves + PERIOD) % PERIOD;
        if (since >= recordings[i]!.seconds) return [];
        const reading = recordings[i]!.read(since);
        return [{ ...enter(route, build), ...reading, segment: route.segmentAt(reading.at), service: i }];
      });
      const bodies = movers.map((mover) => {
        const { route, build, at, speed, segment, service } = mover;
        const axle = -build.length * 0.28;
        const aside = asideFor(mover, movers);
        const { x, z, yaw } = route.path.pointAt(at + axle);
        const body = { x: x - Math.sin(yaw) * axle + Math.cos(yaw) * aside, z: z - Math.cos(yaw) * axle - Math.sin(yaw) * aside, yaw, halfLength: build.length / 2, halfWidth: build.halfWidth };
        return { ...body, name: `${roster.vehicles[roster.services[service]!.vehicle]!.name}#${service} on ${segment.id} at ${at.toFixed(1)} v${speed.toFixed(1)}` };
      });
      bodies.forEach((one, k) => {
        for (const other of bodies.slice(k + 1)) {
          if (Math.hypot(one.x - other.x, one.z - other.z) > one.halfLength + other.halfLength) continue;
          const gap = gapBetween(one, other);
          if (gap < 0) touching.push(`${time.toFixed(1)} s: ${one.name} / ${other.name} by ${(-gap).toFixed(2)} m`);
        }
      });
    }
    expect(touching.filter((_, i) => i % Math.ceil(touching.length / 14) === 0), `${touching.length} moments`).toEqual([]);
  });

  it("lets nobody drive over a stop line on red", () => {
    roster.services.forEach(({ route, build, at }, i) => {
      for (const gate of route.gates) {
        let [low, high] = [0, recordings[i]!.seconds];
        while (high - low > 0.05) {
          const middle = (low + high) / 2;
          if (recordings[i]!.read(middle).at + build.length / 2 < gate.line) low = middle;
          else high = middle;
        }
        expect(lightFor(gate.axis, (at + high) % PERIOD), `trip ${i}`).not.toBe("stop");
      }
    });
  });
});
