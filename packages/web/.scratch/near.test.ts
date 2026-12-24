import { it, vi } from "vitest";
import { stubBrowser } from "../src/lib/physics/testing/realModels.ts";
import { createMap } from "../src/lib/physics/testing/officeMap.ts";
import { drawTown, walkInto } from "../src/lib/world/testing/openTown.ts";
it("near", async () => {
stubBrowser();
const layout = { ...createMap(0, 0), quarters: ["the-mile"] as const };
const place = drawTown(layout);
await walkInto(place, place.quarters[0]!);
const { blueprint } = place.quarters[0]!.standing!;
for (const [x, z] of [[-55, 294], [-15.9, 314.9], [31.2, 236.7], [-76.2, 302.4], [13.9, 139.1], [-19.5, 197.5]] as const) {
  console.log("AT", x, z, "ground", place.sampleGroundY(x, z).toFixed(3));
  for (const p of [...place.plan.placements, ...blueprint.plan.placements, ...blueprint.own.placements, ...place.garden.placements]) if (Math.hypot(p.x - x, p.z - z) < 2.2) console.log("  ", p.asset, p.x.toFixed(1), p.z.toFixed(1), p.y.toFixed(2), JSON.stringify(p.scale));
  for (const b of [...place.plan.buildings, ...blueprint.plan.buildings]) { const dx = x - b.x, dz = z - b.z; const a = dx * Math.cos(b.rotY) - dz * Math.sin(b.rotY), o = dx * Math.sin(b.rotY) + dz * Math.cos(b.rotY); if (Math.abs(a) < b.w / 2 + 2 && o < 2 && o > -b.d - 2) console.log("   building", b.kind, "across", a.toFixed(2), "out", o.toFixed(2), "w", b.w, "d", b.d, "sign", b.sign); }
  for (const c of place.open.colliders) { const d = Math.hypot(c.x * 0.04 - x, c.y * 0.04 - z); if (d < 1.6) console.log("   collider", (c.x * 0.04).toFixed(2), (c.y * 0.04).toFixed(2), "half", (c.halfW * 0.04).toFixed(2), (c.halfH * 0.04).toFixed(2), "r", (c.round * 0.04).toFixed(2), c.bottom.toFixed(2), c.top.toFixed(2)); }
}

}, 200000);
