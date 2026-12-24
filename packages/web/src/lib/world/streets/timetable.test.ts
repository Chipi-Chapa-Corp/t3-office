import { describe, expect, it } from "vitest";
import { type Mover, enter, lightFor } from "./rules.ts";
import { planServices } from "./services.ts";
import { Streets, type StreetPlan } from "./streets.ts";
import { PERIOD, Timetable } from "./timetable.ts";

const [wo, wi, no, ni, si, so] = [-19, -13.4, -19, -13.4, 41.4, 47];
const [west, east, north, south] = [wo - 128, 44 + 128, no - 128, so + 128];
const PLAN: StreetPlan = {
  lanes: [
    { axis: "z", fixed: wo + 1.4, direction: 1, from: north, to: south },
    { axis: "z", fixed: wi - 1.4, direction: -1, from: south, to: north },
    { axis: "x", fixed: ni - 1.4, direction: 1, from: west, to: east },
    { axis: "x", fixed: no + 1.4, direction: -1, from: east, to: west },
    { axis: "x", fixed: so - 1.4, direction: 1, from: west, to: east },
    { axis: "x", fixed: si + 1.4, direction: -1, from: east, to: west },
  ],
  junctions: [
    { x0: wo, x1: wi, z0: no, z1: ni },
    { x0: wo, x1: wi, z0: si, z1: so },
  ],
  crossings: [],
  bays: { market: { lane: 3, spots: [east - (wi + 27)], depth: 1.45 }, park: { lane: 0, spots: [11 - north, 17 - north], depth: 1.45 } },
  halts: [
    { lane: 0, at: -3.7 - north },
    { lane: 1, at: south + 4.4 },
  ],
};

const streets = new Streets(PLAN);
const { vehicles, services } = planServices(streets);
const timetable = new Timetable(streets, services);
const started = performance.now();
timetable.rehearse(Infinity);
const spent = performance.now() - started;
const recordings = timetable.recordings!;

function onStreets(timeSec: number) {
  return services.flatMap(({ route, build, at }, i) => {
    const since = (((timeSec - at) % PERIOD) + PERIOD) % PERIOD;
    if (since >= recordings[i]!.seconds) return [];
    const reading = recordings[i]!.read(since);
    return [{ i, route, build, ...reading }];
  });
}

function circles({ route, build, at }: ReturnType<typeof onStreets>[number]) {
  const count = Math.ceil(build.length / build.halfWidth / 1.6);
  const axle = -build.length * 0.28;
  const { x, z, yaw } = route.path.pointAt(at + axle);
  return Array.from({ length: count }, (_, k) => {
    const along = ((k + 0.5) / count - 0.5) * (build.length - build.halfWidth) - axle;
    return { x: x + Math.sin(yaw) * along, z: z + Math.cos(yaw) * along, r: build.halfWidth };
  });
}

describe("the timetable of the town", () => {
  it("sends every vehicle through town and back in time for its next trip", () => {
    console.log(`${vehicles.length} vehicles, ${services.length} trips, rehearsed in ${spent.toFixed(0)} ms`);
    services.forEach(({ at, until }, i) => expect(recordings[i]!.seconds, `trip ${i}`).toBeLessThan(until - at));
  });

  it("never lets two bodies touch", () => {
    const touching: string[] = [];
    for (let time = 0; time < PERIOD; time += 0.2) {
      const shapes = onStreets(time).map((rider) => ({ rider, shape: circles(rider) }));
      shapes.forEach((one, k) => {
        for (const other of shapes.slice(k + 1)) {
          const gap = Math.min(...one.shape.flatMap((p) => other.shape.map((q) => Math.hypot(p.x - q.x, p.z - q.z) - p.r - q.r)));
          if (gap < 0) touching.push(`${time.toFixed(1)} s: ${[one, other].map(({ rider }) => `${vehicles[services[rider.i]!.vehicle]!.name}#${rider.i} ${rider.route.segmentAt(rider.at).id}@${rider.at.toFixed(1)} v${rider.speed.toFixed(1)}`).join(" / ")} by ${(-gap).toFixed(2)} m`);
        }
      });
    }
    expect(touching.slice(0, 25), `${touching.length} moments`).toEqual([]);
  });

  it("lets nobody cross a stop line on red", () => {
    services.forEach(({ route, build, at }, i) => {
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

  it("repeats itself without a jump", () => {
    const again = new Timetable(streets, services);
    again.rehearse(Infinity);
    for (const time of [0, 50, 100]) {
      recordings.forEach((recording, i) => expect(again.recordings![i]!.read(time).at).toBe(recording.read(time).at));
    }
  });
});
