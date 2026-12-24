import * as THREE from "three";
import { it } from "vitest";
import { stubBrowser } from "../src/lib/physics/testing/realModels.ts";
import { createMap } from "../src/lib/physics/testing/officeMap.ts";
import { ColliderField } from "../src/lib/colliderField.ts";
import { joinKits } from "../src/lib/world/kitFormat.ts";
import { Kit } from "../src/lib/world/kitMesh.ts";
import { openWorkshop } from "../src/lib/world/workshop.ts";
import { QuarterStage } from "../src/lib/world/quarters/quarterStage.ts";
import { drawTown, walkInto } from "../src/lib/world/testing/openTown.ts";
it("steps", async () => {
  stubBrowser();
  const layout = { ...createMap(0, 0), quarters: ["the-mile"] as const };
  const place = drawTown(layout);
  const quarter = place.quarters[0]!;
  await walkInto(place, quarter);
  const kit = new Kit(joinKits((["town","greenery","shops","fleet"] as const).map((w) => openWorkshop(w))));
  const things = { attachHomes() {}, showHome() {} } as never;
  const view = { eye: new THREE.Vector3(quarter.ground.x0, 30, quarter.ground.z0), focus: new THREE.Vector3(quarter.ground.x0, 0, quarter.ground.z0), seconds: 0, dt: 0.016 };
  const best: number[] = []; const first: number[] = [];
  for (let round = 0; round < 8; round += 1) {
    const stage = new QuarterStage(quarter);
    for (let i = 0; i < 160; i += 1) { const t = performance.now(); stage.sync(kit, things, view); const ms = performance.now() - t; if (!round) first[i] = ms; best[i] = Math.min(best[i] ?? 1e9, ms); }
    if (round > 5) for (const [name, y] of [["same", 30], ["far", 400], ["near", 31], ["far", 401]] as const) { const t = performance.now(); stage.sync(kit, things, { ...view, eye: new THREE.Vector3(quarter.ground.x0, y, quarter.ground.z0) }); console.log("refine", name, (performance.now() - t).toFixed(1)); }
    stage.dispose();
  }
  console.log("FIRST", first.map((m, i) => [i, m.toFixed(1)] as const).filter(([, m]) => Number(m) > 1.5).map((p) => p.join(":")).join(" "));
  console.log("BEST", best.map((m, i) => [i, m.toFixed(1)] as const).filter(([, m]) => Number(m) > 0.7).map((p) => p.join(":")).join(" "));
  const { blueprint, ward } = quarter.standing!;
  console.log("blocks", blueprint.walls.length, "outdoors", blueprint.walls.flatMap((w) => w.outdoors).length, "placements", ward.placements.length, "fittings", ward.shops.fittings.flat().length, "wares", ward.shops.wares.length, "colliders", place.open.colliders.length);
  for (let i = 0; i < 4; i += 1) { const t = performance.now(); new ColliderField(place.open.colliders); console.log("field", (performance.now() - t).toFixed(1)); }
}, 600000);
