import "./stub.ts";
import { planCity } from "../src/lib/world/cityPlan.ts";
import { inBox, UNPAINTED } from "../src/lib/world/plan.ts";
import { planTraffic } from "../src/lib/world/streets/trafficPlan.ts";
import { openRoster } from "../src/lib/world/streets/services.ts";
import { findSpans, type Span } from "../src/lib/world/streets/hazards.ts";
const FRAME = { centerX: 20, centerZ: 14, halfW: 24, halfD: 18, skatepark: { x0: -50.5, x1: -23.3, z0: 2, z1: 26 }, walkable: { x0: -55.7, x1: 70.5, z0: -30.5, z1: 58.5 }, quarters: ["the-mile"] as const, hallZ: 14 };
const plan = planCity(FRAME, UNPAINTED);
const routes = [...new Set(openRoster(planTraffic(plan.streets).roster).services.map(({ route }) => route))];
const { crossings } = plan.streets;
function old(route: any): Span[] {
  const spans: Span[] = []; const open = new Map<number, number>();
  for (let step = 0; step * 0.2 < route.path.length; step += 1) {
    const at = step * 0.2; const { x, z } = route.path.pointAt(at);
    crossings.forEach((stripes, crossing) => { const isOn = inBox(stripes, x, z); if (isOn && !open.has(crossing)) open.set(crossing, at); if (isOn || !open.has(crossing)) return; spans.push({ crossing, from: open.get(crossing)!, to: at }); open.delete(crossing); });
  }
  return spans;
}
const time = (find: (route: any) => Span[]) => { const from = performance.now(); const all = routes.map((route) => find(route).map((s) => JSON.stringify(s)).sort()); return [performance.now() - from, all] as const; };
for (let i = 0; i < 3; i += 1) { const [a, was] = time(old); const [b, is] = time((route) => findSpans(route, crossings)); console.log(`${routes.length} routes, ${crossings.length} crossings: old ${a.toFixed(0)} ms, new ${b.toFixed(1)} ms, same ${JSON.stringify(was) === JSON.stringify(is)}, spans ${is.flat().length}`); }
