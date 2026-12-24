import "./stub.ts";
import { planCity } from "../src/lib/world/cityPlan.ts";
import { UNPAINTED } from "../src/lib/world/plan.ts";
import { spotOnLane } from "../src/lib/world/streets/streets.ts";
import { planTraffic, rehearseTraffic } from "../src/lib/world/streets/trafficPlan.ts";
import { Traffic } from "../src/lib/world/traffic.ts";
const quarters = process.argv[2] === "open" ? (["the-mile"] as const) : [];
const FRAME = { centerX: 20, centerZ: 14, halfW: 24, halfD: 18, skatepark: { x0: -50.5, x1: -23.3, z0: 2, z1: 26 }, walkable: { x0: -55.7, x1: 70.5, z0: -30.5, z1: 58.5 }, quarters, hallZ: 14 };
const plan = planCity(FRAME, UNPAINTED);
const routes = planTraffic(plan.streets);
const log = rehearseTraffic(plan.streets);
const open = () => new Traffic(plan, routes, (_, deliver) => deliver(log));
const NOON = 1_800_000_000;
const show = (t: Traffic, time: number, people: any[]) => t.step(NOON + time, { x: 0, z: 0 }, { people, vehicles: [], things: [] });
const stubborn = { x: spotOnLane(plan.streets.lanes[0]!, 0, 0).x, z: 14, yaw: 0, speed: 0, halfLength: 0.3 };
for (const [walksOn, comesBack] of [[60, 105], [30, 75], [90, 135], [120, 165], [150, 195], [60, 100], [60, 95]]) {
  const [here, away] = [open(), open()];
  show(away, 0, []);
  for (let frame = 0; frame <= comesBack! * 30; frame += 1) show(here, frame / 30, frame >= walksOn! * 30 ? [stubborn] : []);
  show(away, comesBack!, [stubborn]);
  const off = here.cars.map((c, i) => ({ c, o: away.cars[i]!, d: Math.hypot(c.x - away.cars[i]!.x, c.z - away.cars[i]!.z) })).filter(({ d }) => d > 0.1).sort((a, b) => b.d - a.d);
  console.log(`${quarters.length} ${walksOn}-${comesBack}: ${here.cars.length}/${away.cars.length} ` + off.slice(0, 5).map(({ c, o, d }) => `${d.toFixed(2)} m ${(c.halfLength * 2).toFixed(1)} at ${c.x.toFixed(1)},${c.z.toFixed(1)} v${c.speed.toFixed(2)}/${o.speed.toFixed(2)}`).join(" ; "));
}
