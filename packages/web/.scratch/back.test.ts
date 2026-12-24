import * as THREE from "three";
import { it } from "vitest";
import { stubBrowser } from "../src/lib/physics/testing/realModels.ts";
import { createMap } from "../src/lib/physics/testing/officeMap.ts";
import { drawTown, walkInto } from "../src/lib/world/testing/openTown.ts";
import { MASONRY_UNIT } from "../src/lib/world/masonry.ts";
import { toLocalSpot } from "../src/lib/world/plan.ts";
import { surveyLots } from "../src/lib/world/houses/yard.ts";
import { WORLD_SCALE } from "@t3-office/protocol";
it("back", async () => {
stubBrowser();
const layout = { ...createMap(0, 0), quarters: ["the-mile"] as const };
const place = drawTown(layout);
await walkInto(place, place.quarters[0]!);
const { blueprint } = place.quarters[0]!.standing!;
for (const [x, z] of [[-59.4, 291.2]] as const) {
  console.log("AT", x, z);
  for (const b of blueprint.plan.buildings) { const { across, out } = toLocalSpot(b, x, z); if (Math.abs(across) < b.w / 2 + 1.5 && out < 1.5 && out > -b.d - 1.5) console.log("  building", b.kind, "across", across.toFixed(2), "out", out.toFixed(2), "w", b.w, "d", b.d, "floors", b.floors, "sign", b.sign); }
  for (const c of place.open.colliders) { const [dx, dz] = [c.x * WORLD_SCALE - x, c.y * WORLD_SCALE - z]; const a = Math.abs(dx * c.cos + dz * c.sin) - c.halfW * WORLD_SCALE, o = Math.abs(-dx * c.sin + dz * c.cos) - c.halfH * WORLD_SCALE; const gap = Math.max(a, o) - c.round * WORLD_SCALE; if (gap < 0.8) console.log("  collider gap", gap.toFixed(2), "at", (c.x * WORLD_SCALE - x).toFixed(2), (c.y * WORLD_SCALE - z).toFixed(2), "half", (c.halfW * WORLD_SCALE).toFixed(2), (c.halfH * WORLD_SCALE).toFixed(2), "y", c.bottom.toFixed(2), c.top.toFixed(2)); }
  let n = 0;
  for (const { x: bx, z: bz, stone } of blueprint.walls) for (let i = 0; i < stone.index.length; i += 3) {
    const p = [0, 1, 2].map((k) => { const v = stone.index[i + k]! * 4; return [stone.position[v]! * MASONRY_UNIT + bx - x, stone.position[v + 1]! * MASONRY_UNIT, stone.position[v + 2]! * MASONRY_UNIT + bz - z] as const; });
    const lo = (k: number) => Math.min(...p.map((q) => q[k]!)), hi = (k: number) => Math.max(...p.map((q) => q[k]!));
    if (lo(0) > 0.7 || hi(0) < -0.7 || lo(2) > 0.7 || hi(2) < -0.7 || lo(1) > 1.8) continue;
    const T = new THREE.Triangle(...(p.map((q) => new THREE.Vector3(...q)) as [THREE.Vector3, THREE.Vector3, THREE.Vector3]));
    const far = Math.min(...[0, 0.4, 0.8, 1.2, 1.6].map((h) => { const c = T.closestPointToPoint(new THREE.Vector3(0, h - 0.3, 0), new THREE.Vector3()); return Math.hypot(c.x, c.z); }));
    if (far > 0.34) continue;
    if (n++ < 24) console.log(far.toFixed(3), "   tri", stone.style[stone.index[i]! * 4 + 3], p.map((q) => q.map((c) => c.toFixed(2)).join(",")).join(" | "));
  }
  console.log("  triangles", n);
}
}, 200000);
