import "./stub.ts";
import { planCity } from "../src/lib/world/cityPlan.ts";
import { UNPAINTED } from "../src/lib/world/plan.ts";
import { Streets } from "../src/lib/world/streets/streets.ts";
import { planTraffic, rehearseTraffic } from "../src/lib/world/streets/trafficPlan.ts";
import { LiveStreets } from "../src/lib/world/streets/liveStreets.ts";
import { openRoster } from "../src/lib/world/streets/services.ts";
const FRAME = { centerX: 20, centerZ: 14, halfW: 24, halfD: 18, skatepark: { x0: -50.5, x1: -23.3, z0: 2, z1: 26 }, walkable: { x0: -55.7, x1: 70.5, z0: -30.5, z1: 58.5 }, quarters: [], hallZ: 14 };
const plan = planCity(FRAME, UNPAINTED);
const { conflicts, roster } = planTraffic(plan.streets);
const log = rehearseTraffic(plan.streets);
const s = new LiveStreets(new Streets(plan.streets, conflicts), openRoster(roster), (_, deliver) => deliver(log));
const NOON = 1_800_000_000;
let flips = 0, before = 0;
const was = new Map<any, boolean>();
for (let f = 0; f <= 240 * 30; f += 1) {
  s.follow(NOON + f / 30, { people: [], vehicles: [], things: [] });
  s.driven.forEach((v: any, i) => {
    const m = v.mover; if (!m) return;
    const g = m.route.gates.find((g: any) => g.clear > m.at);
    const near = f / 30;
    if (m.hasMetSomeone && !was.get(v)) { if (g && m.at > g.line) flips += 1; else before += 1; }
    was.set(v, m.hasMetSomeone);
    const show = (a: number, x: number, z: number) => { const p = m.route.path.pointAt(m.at); return near > a - 1.6 && near < a + 0.3 && Math.hypot(p.x - x, p.z - z) < 9 && f % 4 === 0; };
    if (show(133.4, -20.6, 45.5) || show(61.4, -11.9, 42.9)) console.log(near.toFixed(2), v.name, i, `at ${m.at.toFixed(1)} line ${g?.line.toFixed(1)} clear ${g?.clear.toFixed(1)} ${g?.turn} swing ${g?.swing} met ${m.hasMetSomeone} passing ${m.passing.length} aside ${v.aside.toFixed(2)} drift ${v.drift.toFixed(3)} v ${m.speed.toFixed(1)}`);
  });
}
console.log("met before the line", before, "after it", flips);
