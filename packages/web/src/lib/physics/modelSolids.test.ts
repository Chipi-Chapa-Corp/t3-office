import { afterAll, beforeAll, expect, it, vi } from "vitest";
import type { Rect, SolidShape } from "@t3-office/protocol";
import { createFurnitureMesh } from "../furniture3d.ts";
import { getModelPrototype, loadModel, type ModelKey } from "../modelLoader.ts";
import { buildVakhterBooth3D } from "../vakhterBooth3d.ts";
import { shapesFromTriangles } from "./deriveSolids.ts";
import { listModelFiles, stubBrowser, visibleTriangles } from "./testing/realModels.ts";

const NEVER_PLACED_ON_THE_FLOOR: ReadonlySet<ModelKey> = new Set([
  "player",
  "agent-claude",
  "agent-codex",
  "agent-gemini",
  "agent-generic",
  "monitor",
  "janitor/janitor_cap",
  "janitor/mop_held",
]);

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
  const hallway: Rect = { x: 0, y: 0, w: 900, h: 140 };
  const shapes: Record<string, readonly SolidShape[]> = {};
  for (const model of listModelFiles().filter((key) => !NEVER_PLACED_ON_THE_FLOOR.has(key))) {
    await loadModel(model);
    shapes[model] = shapesFromTriangles(visibleTriangles(getModelPrototype(model)!), null);
  }
  for (const kind of ["spray_rack", "ride_rack"] as const) {
    shapes[`furniture/${kind}`] = shapesFromTriangles(visibleTriangles(createFurnitureMesh(kind)), null);
  }
  const booth = buildVakhterBooth3D(hallway).root;
  booth.position.set(0, 0, 0);
  shapes["vakhter-booth"] = shapesFromTriangles(visibleTriangles(booth), null);

  const sorted = Object.fromEntries(Object.entries(shapes).sort(([a], [b]) => (a < b ? -1 : 1)));
  await expect(render(sorted)).toMatchFileSnapshot("../../../../protocol/src/modelSolids.generated.ts");
}, 60_000);
