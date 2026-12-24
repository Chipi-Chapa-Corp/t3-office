import "./stub.ts";
import { createCollider, WORLD_SCALE } from "@t3-office/protocol";
import { planCity } from "../src/lib/world/cityPlan.ts";
import { UNPAINTED } from "../src/lib/world/plan.ts";
import { spotOnLane } from "../src/lib/world/streets/streets.ts";
import { planTraffic, rehearseTraffic } from "../src/lib/world/streets/trafficPlan.ts";
import { gapBetween } from "../src/lib/world/testing/outline.ts";
import { Traffic } from "../src/lib/world/traffic.ts";
const FRAME = { centerX: 20, centerZ: 14, halfW: 24, halfD: 18, skatepark: { x0: -50.5, x1: -23.3, z0: 2, z1: 26 }, walkable: { x0: -55.7, x1: 70.5, z0: -30.5, z1: 58.5 }, quarters: [], hallZ: 14 };
const plan = planCity(FRAME, UNPAINTED);
const routes = planTraffic(plan.streets);
const log = rehearseTraffic(plan.streets);
const LANE_X = spotOnLane(plan.streets.lanes[0]!, 0, 0).x;
const NOON = 1_800_000_000;
for (const yaw of [Math.PI / 2, 0]) for (const [start, Z] of [[0, Number(process.argv[2])]] as const) {
  const traffic = new Traffic(plan, routes, (_, deliver) => deliver(log));
  const people: never[] = [];
  let now = NOON + start;
  traffic.step(now, { x: 0, z: 0 }, { people, vehicles: [], things: [] });
  const bicycle = { x: LANE_X - 0.5, z: Z, yaw, halfLength: 0.7, halfWidth: 0.2 };
  const things = [createCollider(bicycle.x / WORLD_SCALE, bicycle.z / WORLD_SCALE, 0.2 / WORLD_SCALE, 0.7 / WORLD_SCALE, 0.5, yaw)];
  const go = (t: typeof things) => { now += 1 / 30; traffic.step(now, { x: 0, z: 0 }, { people, vehicles: [], things: t }); };
  while (traffic.cars.some((car) => Math.hypot(car.x - bicycle.x, car.z - Z) < 20)) go([]);
  let [least, text, atBike] = [Infinity, "", Infinity];
  const passed = new Set<unknown>();
  const from = now;
  while (now < from + 240) {
    go(things);
    traffic.cars.forEach((car, i) => {
      if (Math.abs(car.x - LANE_X) < 3 && Math.abs(car.z - Z) < 1 && Math.cos(car.yaw) > 0.7) passed.add(car);
      if (Math.hypot(car.x - bicycle.x, car.z - Z) >= 9) return;
      atBike = Math.min(atBike, gapBetween(car, bicycle));
      for (const other of traffic.cars.slice(i + 1)) {
        const gap = gapBetween(car, other);
        if (gap < least) { least = gap; text = [car, other].map((c) => `${(c.halfLength * 2).toFixed(1)}x${(c.halfWidth * 2).toFixed(2)} aside ${(c.x - LANE_X).toFixed(2)} z ${(c.z - Z).toFixed(1)} yaw ${c.yaw.toFixed(2)} v${c.speed.toFixed(1)}`).join(" | ") + ` at ${(now - from).toFixed(1)}`; }
      }
    });
  }
  console.log(`yaw ${yaw.toFixed(1)} z ${Z}: cars ${least.toFixed(3)} bicycle ${atBike.toFixed(3)} passed ${passed.size} :: ${text}`);
}
