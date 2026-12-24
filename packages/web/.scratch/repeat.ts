import "./stub.ts";
import { createMap } from "../src/lib/physics/testing/officeMap.ts";
import { buildOfficeWorld3D } from "../src/lib/office3dBuilder.ts";
import { frameCity } from "../src/lib/world/place.ts";
import { planCity } from "../src/lib/world/cityPlan.ts";
import { UNPAINTED } from "../src/lib/world/plan.ts";
import { advance, enter, findTraffic, type Mover } from "../src/lib/world/streets/rules.ts";
import { planServices } from "../src/lib/world/streets/services.ts";
import { Streets } from "../src/lib/world/streets/streets.ts";
import { PERIOD } from "../src/lib/world/streets/timetable.ts";
const rooms = Number(process.argv[2]);
const quarters = ["the-mile"] as const;
const layout = { ...createMap(rooms, 7), quarters };
const { streets: plan } = planCity({ ...frameCity(layout, buildOfficeWorld3D(layout).exteriorFootprint), quarters }, UNPAINTED);
const streets = new Streets(plan);
const { services, vehicles } = planServices(streets);
const T = PERIOD * 10;
let running: { mover: Mover; i: number }[] = [];
const history: Map<number, Map<number, number>>[] = [];
for (let period = 0; period < 14; period += 1) {
  const marks = new Map<number, Map<number, number>>();
  let refused: string[] = [];
  for (let tick = 0; tick < T; tick += 1) {
    services.forEach(({ at, route, build }, i) => {
      if ((Math.round(at / 0.2) * 2) % T !== tick) return;
      const movers = running.map(({ mover }) => mover);
      const mover = enter(route, build, movers);
      if (findTraffic(mover, movers).some(({ room }) => room < 3)) { refused.push(`${i}`); return; }
      running.push({ mover, i });
    });
    if (tick % 120 === 0) marks.set(tick, new Map(running.map(({ mover, i }) => [i, mover.at])));
    const movers = running.map(({ mover }) => mover);
    for (const { mover } of running) advance(streets, mover, movers, findTraffic(mover, movers), tick / 10, 0.1);
    running = running.filter(({ mover }) => mover.at < mover.route.path.length);
  }
  history.push(marks);
  const compare = (back: number) => {
    const old = history[period - back];
    if (!old) return "-";
    let [first, count] = ["", 0];
    for (const [tick, now] of marks) for (const [i, at] of now) { const then = old.get(tick)!.get(i); if (then === undefined || Math.abs(then - at) > 0.05) { count += 1; first ||= `t${tick / 10} ${vehicles[services[i]!.vehicle]!.name}#${i} ${services[i]!.route.segmentAt(at).id} ${then?.toFixed(1)}→${at.toFixed(1)}`; } }
    return `${count} differ, first ${first}`;
  };
  console.log(`rooms ${rooms} period ${period}: running ${running.length} refused ${refused.join(",")} | to last: ${compare(1)} | to 2 before: ${compare(2)} | to 3 before: ${compare(3)}`);
}
