import { afterAll, beforeAll, expect, it, vi } from "vitest";
import { buildOfficeWorld3D } from "../../office3dBuilder.ts";
import { createMap } from "../../physics/testing/officeMap.ts";
import { stubBrowser } from "../../physics/testing/realModels.ts";
import { Neighbourhood } from "../neighbourhood.ts";
import { surveyLots } from "./house.ts";
import { planHouse, STAIR } from "./housePlan.ts";
beforeAll(stubBrowser); afterAll(() => { vi.unstubAllGlobals(); });
it("stats", () => {
  const layout = createMap(8, 7); const { buildings } = new Neighbourhood(layout, buildOfficeWorld3D(layout).exteriorFootprint).plan;
  const lots = surveyLots(buildings); const out: string[] = []; const count: Record<string, number> = {}; const t0 = performance.now(); let n = 0;
  for (const b of buildings.filter(({ kind }) => kind === "shop")) { const plan = planHouse(b, lots.get(b)!); n++; const key = `${b.style}:${b.sign < 0 ? "door" : "shop"}`; count[key] = (count[key] ?? 0) + 1;
    if (!plan) { count["no way in"] = (count["no way in"] ?? 0) + 1; continue; }
    const { stair } = plan; const cut = plan.flats.flatMap((f) => f.windows).filter((w) => Math.abs(Math.sin(w.turn)) < 0.1 && [stair.x0, stair.x1].some((x) => Math.abs(w.x - x) < w.w / 2 && Math.abs(x) < b.w / 2 - 0.3)).length;
    const dark = plan.flats.filter((f) => f.windows.length === 0).length;
    const area = plan.flats.map((f) => f.parts.reduce((s, p) => s + (p.x1 - p.x0) * (p.z1 - p.z0), 0).toFixed(0)).join("/");
    out.push(`${key} w${b.w.toFixed(1)} f${b.floors} yard ${lots.get(b)!.behind.toFixed(1)} strip ${(stair.x1 - stair.x0).toFixed(2)} cut ${cut} dark ${dark} area ${area} win ${plan.flats.map((f) => f.windows.length).join("/")} bays ${plan.flats.map((f) => f.bays.length).join("/")} balc ${plan.flats.flatMap((f) => f.windows).filter((w) => w.balcony).length}`); }
  console.log(JSON.stringify(count), "ms per house", ((performance.now() - t0) / n).toFixed(2), STAIR.risers); console.log(out.join("\n")); expect(n).toBeGreaterThan(0);
});
