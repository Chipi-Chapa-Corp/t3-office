import { type QuarterName, QuarterNameSchema } from "@t3-office/protocol";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { buildOfficeWorld3D } from "../../office3dBuilder.ts";
import { createMap } from "../../physics/testing/officeMap.ts";
import { stubBrowser } from "../../physics/testing/realModels.ts";
import { planPlace } from "../place.ts";
import { gapBetween } from "../testing/outline.ts";
import { TRAM, TRAM_COACHES, TRAM_SECTION } from "../vehicles/catalog.ts";
import { asideFor, enter, lightFor, lookAround } from "./rules.ts";
import { planServices, type Roster } from "./services.ts";
import { type StreetPlan, Streets } from "./streets.ts";
import { PERIOD, type Recording, Timetable } from "./timetable.ts";

beforeAll(stubBrowser);
afterAll(() => {
  vi.unstubAllGlobals();
});

const TOWNS: readonly (readonly [rooms: number, quarters: readonly QuarterName[]])[] = [
  ...[0, 1, 2, 3, 5, 8, 12].map((rooms) => [rooms, []] as const),
  ...[1, 4, 12].map((rooms) => [rooms, QuarterNameSchema.options] as const),
];

describe.each(TOWNS)("the timetable around an office with %i rooms and the quarters %j", (rooms, quarters) => {
  let plan: StreetPlan;
  let roster: Roster;
  let recordings: readonly (Recording | null)[];
  beforeAll(() => {
    const layout = { ...createMap(rooms, 7), quarters };
    plan = planPlace(layout, buildOfficeWorld3D(layout).exteriorFootprint).plan.streets;
    const streets = new Streets(plan);
    roster = planServices(streets);
    const timetable = new Timetable(streets, roster.services);
    timetable.rehearse(PERIOD * 14);
    recordings = timetable.recordings!;
  }, 60_000);

  it("cancels hardly any trip because its street is full", () => {
    const cancelled = recordings.flatMap((recording, i) => (recording ? [] : [roster.vehicles[roster.services[i]!.vehicle]!.name]));
    expect(cancelled.length).toBeLessThan(4);
    expect(cancelled).not.toContain(TRAM);
  });

  it("brings every vehicle through town in time for its next trip", () => {
    roster.services.forEach(({ at, until, vehicle, route }, i) => {
      const name = `${roster.vehicles[vehicle]!.name} ${i} via ${route.segments.map(({ id }) => id).join(" ")}`;
      expect(recordings[i]?.seconds ?? 0, name).toBeLessThan(until - at);
    });
  });

  it("never lets two bodies touch, not even where the period starts again", () => {
    const touching: string[] = [];
    for (let time = 0; time < PERIOD; time += 0.2) {
      const movers = roster.services.flatMap(({ route, build, at: leaves }, i) => {
        const since = (time - leaves + PERIOD) % PERIOD;
        const recording = recordings[i];
        if (!recording || since >= recording.seconds) return [];
        const reading = recording.read(since);
        return [{ ...enter(route, build), ...reading, segment: route.segmentAt(reading.at), service: i }];
      });
      const bodies = movers.flatMap((mover) => {
        const { route, build, at, speed, segment, service } = mover;
        const { name } = roster.vehicles[roster.services[service]!.vehicle]!;
        const [length, sections] = name === TRAM ? [TRAM_SECTION.length, TRAM_COACHES.map(({ ahead }) => ahead)] : [build.length, [0]];
        const axle = -length * 0.28;
        lookAround(mover, movers);
        const aside = asideFor(mover);
        return sections.map((ahead) => {
          const { x, z, yaw } = route.path.pointAt(at + ahead + axle);
          const body = { x: x - Math.sin(yaw) * axle + Math.cos(yaw) * aside, z: z - Math.cos(yaw) * axle - Math.sin(yaw) * aside, yaw, halfLength: length / 2, halfWidth: build.halfWidth };
          return { ...body, service, name: `${name}#${service} on ${segment.id} at ${at.toFixed(1)} v${speed.toFixed(1)}` };
        });
      });
      bodies.forEach((one, k) => {
        for (const other of bodies.slice(k + 1)) {
          if (one.service === other.service || Math.hypot(one.x - other.x, one.z - other.z) > one.halfLength + other.halfLength) continue;
          const gap = gapBetween(one, other);
          if (gap < 0) touching.push(`${time.toFixed(1)} s: ${one.name} / ${other.name} by ${(-gap).toFixed(2)} m`);
        }
      });
    }
    expect(touching.filter((_, i) => i % Math.ceil(touching.length / 14) === 0), `${touching.length} moments`).toEqual([]);
  });

  it("lets nobody drive over a stop line on red", () => {
    roster.services.forEach(({ route, build, at }, i) => {
      const recording = recordings[i];
      if (!recording) return;
      for (const gate of route.gates) {
        let [low, high] = [0, recording.seconds];
        while (high - low > 0.05) {
          const middle = (low + high) / 2;
          if (recording.read(middle).at + build.length / 2 < gate.line) low = middle;
          else high = middle;
        }
        const lights = [0, 0.1].map((later) => lightFor(gate.axis, (at + high + later) % PERIOD));
        expect(lights.every((light) => light === "stop"), `trip ${i} ${gate.movement} at ${((at + high) % PERIOD).toFixed(2)} s`).toBe(false);
      }
    });
  });
});
