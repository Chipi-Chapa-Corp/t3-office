import "./stub.ts";
import { planCity } from "../src/lib/world/cityPlan.ts";
import { UNPAINTED } from "../src/lib/world/plan.ts";
import { planTraffic, rehearseTraffic } from "../src/lib/world/streets/trafficPlan.ts";
import { Traffic } from "../src/lib/world/traffic.ts";
import { spotOnLane } from "../src/lib/world/streets/streets.ts";
import { TRAM } from "../src/lib/world/vehicles/catalog.ts";
import { LIGHTS } from "../src/lib/world/vehicles/fleet.ts";
const FRAME = { centerX: 20, centerZ: 14, halfW: 24, halfD: 18, skatepark: { x0: -50.5, x1: -23.3, z0: 2, z1: 26 }, walkable: { x0: -55.7, x1: 70.5, z0: -30.5, z1: 58.5 }, quarters: [], hallZ: 14 };
const plan = planCity(FRAME, UNPAINTED);
const routes = planTraffic(plan.streets);
const log = rehearseTraffic(plan.streets);
const traffic = new Traffic(plan, routes, (_, deliver) => deliver(log));
const kerbs = Object.values(plan.streets.bays).flatMap((bay: any) => bay.spots.map((along: number) => spotOnLane(plan.streets.lanes[bay.lane]!, along, 0)));
const isAtKerb = (x: number, z: number) => kerbs.some((kerb) => Math.hypot(kerb.x - x, kerb.z - z) < 11);
const NOON = 1_800_000_000;
const go = (t: number) => traffic.step(NOON + t, { x: 0, z: 0 }, { people: [], vehicles: [], things: [] });
go(0);
const last = traffic.rides.map(({ yaw }) => yaw);
const signalled = new Map<number, number>();
let printed = 0; const seen: string[] = [];
for (let f = 1; f < 240 * 30 && printed < 400; f += 1) {
  go(f / 30);
  traffic.rides.forEach(({ asset, isAway, lights, yaw, steer, x, z, speed }: any, i: number) => {
    const turned = Math.atan2(Math.sin(yaw - last[i]!), Math.cos(yaw - last[i]!)); last[i] = yaw;
    if (isAway || asset === TRAM || Math.abs(turned) > 0.5) return;
    const side = lights & LIGHTS.left ? 1 : lights & LIGHTS.right ? -1 : 0;
    if (side) signalled.set(i, side);
    if (isAtKerb(x, z) || Math.abs(steer) < 0.25 || Math.abs(turned) < 0.01) return;
    if (Math.sign(steer) !== Math.sign(turned) || (signalled.get(i) ?? 0) !== Math.sign(turned)) { printed += 1; seen.push(`${(f / 30).toFixed(1)} ${asset} ${x.toFixed(0)},${z.toFixed(0)} ${steer.toFixed(2)} ${turned.toFixed(4)}`); }
  });
}
console.log(printed, [...new Set(seen)].join(" ; "));
