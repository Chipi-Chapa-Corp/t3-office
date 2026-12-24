import { afterAll, beforeAll, expect, it, vi } from "vitest";
import type { SolidShape } from "@t3-office/protocol";
import { createFurnitureMesh } from "../furniture3d.ts";
import { readModel } from "../../../bake/bakeModels.ts";
import type { PackedGeometry } from "../world/kitFormat.ts";
import type { ModelKey } from "../models/modelKeys.ts";
import { shapesFromTriangles } from "./deriveSolids.ts";
import { wrapGeometry } from "../world/testing/kitModels.ts";
import { solidTriangles } from "../world/testing/deriveWorldSolids.ts";
import { FINE } from "../world/vakhterPlan.ts";
import { carveOnApproach } from "../world/workshop.ts";
import { MODELS, stubBrowser, visibleTriangles } from "./testing/realModels.ts";

const NEVER_PLACED_ON_THE_FLOOR: ReadonlySet<ModelKey> = new Set([
  "agent-claude",
  "agent-codex",
  "agent-gemini",
  "agent-generic",
  "monitor",
  "janitor/janitor_cap",
  "janitor/mop_held",
]);

const VAKHTER: SolidShape = { x: 0.02, z: -0.1, halfW: 0, halfD: 0, round: 0.28, bottom: 0, top: 1.95 };

beforeAll(stubBrowser);
afterAll(() => {
  vi.unstubAllGlobals();
});

function render(shapes: Readonly<Record<string, readonly SolidShape[]>>): string {
  const rows = Object.entries(shapes).map(
    ([model, list]) =>
      `  "${model}": [\n${list
        .map(
          (s) =>
            `    { x: ${s.x}, z: ${s.z}, halfW: ${s.halfW}, halfD: ${s.halfD}, round: ${s.round}, bottom: ${s.bottom}, top: ${s.top} },\n`,
        )
        .join("")}  ],\n`,
  );
  return `import type { SolidShape } from "./solids.ts";

export const MODEL_SOLIDS = {
${rows.join("")}} as const satisfies Readonly<Record<string, readonly SolidShape[]>>;

export type SolidModel = keyof typeof MODEL_SOLIDS;
`;
}

it("derives the solid shape of every model from its own geometry (vitest -u regenerates)", async () => {
  const shapes: Record<string, readonly SolidShape[]> = {};
  for (const model of MODELS.filter((key) => !NEVER_PLACED_ON_THE_FLOOR.has(key))) {
    shapes[model] = shapesFromTriangles(visibleTriangles(await readModel(model)), null);
  }
  for (const kind of ["spray_rack", "ride_rack", "gong"] as const) {
    shapes[`furniture/${kind}`] = shapesFromTriangles(visibleTriangles(createFurnitureMesh(kind)), null);
  }
  const [[, booth]] = carveOnApproach(["vakhter_booth"]) as [[string, PackedGeometry]];
  shapes["vakhter-booth"] = [...shapesFromTriangles(solidTriangles("vakhter_booth", wrapGeometry(booth)).map((value) => value / FINE), null), VAKHTER];

  const sorted = Object.fromEntries(Object.entries(shapes).sort(([a], [b]) => (a < b ? -1 : 1)));
  await expect(render(sorted)).toMatchFileSnapshot("../../../../protocol/src/modelSolids.generated.ts");
}, 60_000);
