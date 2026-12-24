import "./stub.ts";
import { createMap } from "../src/lib/physics/testing/officeMap.ts";
import { buildOfficeWorld3D } from "../src/lib/office3dBuilder.ts";
import { frameCity } from "../src/lib/world/place.ts";
import { planCity } from "../src/lib/world/cityPlan.ts";
import { UNPAINTED } from "../src/lib/world/plan.ts";
import { asideFor, enter, lookAround } from "../src/lib/world/streets/rules.ts";
import { planServices } from "../src/lib/world/streets/services.ts";
import { Streets } from "../src/lib/world/streets/streets.ts";
import { PERIOD, Timetable } from "../src/lib/world/streets/timetable.ts";
import { gapBetween } from "../src/lib/world/testing/outline.ts";
import { TRAM, TRAM_COACHES, TRAM_SECTION } from "../src/lib/world/vehicles/catalog.ts";
const rooms = Number(process.argv[2]);
const quarters = process.argv[3] === "closed" ? [] : (["the-mile"] as const);
const layout = { ...createMap(rooms, 7), quarters };
const { streets: plan } = planCity({ ...frameCity(layout, buildOfficeWorld3D(layout).exteriorFootprint), quarters }, UNPAINTED);
const streets = new Streets(plan);
const roster = planServices(streets);
const timetable = new Timetable(streets, roster.services);
const began = performance.now();
timetable.rehearse(PERIOD * 14);
const recordings = timetable.recordings;
const nameOf = (i: number) => roster.vehicles[roster.services[i]!.vehicle]!.name;
if (!recordings) console.log(`rooms ${rooms} ${quarters.length}: NEVER REPEATS`);
else {
  const late = roster.services.flatMap(({ at, until }, i) => { const spent = recordings[i]?.seconds; return spent === undefined ? [`${nameOf(i)} cancelled`] : spent >= until - at ? [`${nameOf(i)}#${i} ${spent.toFixed(0)}/${(until - at).toFixed(0)}`] : []; });
  const least = Math.min(...roster.services.map(({ at, until }, i) => until - at - (recordings[i]?.seconds ?? 0)));
  let hardest = 0;
  for (const recording of recordings) if (recording) for (let t = 0; t < recording.seconds - 0.2; t += 0.1) hardest = Math.max(hardest, (recording.read(t).speed - recording.read(t + 0.1).speed) / 0.1);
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
      const [length, sections] = nameOf(service) === TRAM ? [TRAM_SECTION.length, TRAM_COACHES.map(({ ahead }) => ahead)] : [build.length, [0]];
      const axle = -length * 0.28;
      lookAround(mover, movers);
      const aside = asideFor(mover);
      return sections.map((ahead) => {
        const { x, z, yaw } = route.path.pointAt(at + ahead + axle);
        return { x: x - Math.sin(yaw) * axle + Math.cos(yaw) * aside, z: z - Math.cos(yaw) * axle - Math.sin(yaw) * aside, yaw, halfLength: length / 2, halfWidth: build.halfWidth, service, name: `${nameOf(service)}#${service} on ${segment.id} at ${at.toFixed(1)} v${speed.toFixed(1)}` };
      });
    });
    bodies.forEach((one, k) => { for (const other of bodies.slice(k + 1)) {
      if (one.service === other.service || Math.hypot(one.x - other.x, one.z - other.z) > one.halfLength + other.halfLength) continue;
      const gap = gapBetween(one, other);
      if (gap < 0) touching.push(`${time.toFixed(1)}s ${one.name} / ${other.name} ${(-gap).toFixed(2)}`);
    } });
  }
  console.log(`rooms ${rooms} ${quarters.length}: ${roster.services.length} trips, ${roster.vehicles.length} vehicles, rehearsal ${(performance.now() - began).toFixed(0)} ms, late [${late.join(", ")}], least reserve ${least.toFixed(0)} s, hardest ${hardest.toFixed(1)}, touching ${touching.length} ${touching.slice(0, 4).join(" ; ")}`);
}
