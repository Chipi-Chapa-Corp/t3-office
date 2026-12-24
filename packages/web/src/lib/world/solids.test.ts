import type * as THREE from "three";
import { BODY_SLAB, type SolidShape } from "@t3-office/protocol";
import { beforeAll, expect, it } from "vitest";
import { shapesFromTriangles } from "../physics/deriveSolids.ts";
import type { Kit } from "./kitBatch.ts";
import { SOFT_PROPS } from "./solids.ts";
import { solidTriangles } from "./testing/solidTriangles.ts";
import { makeOfficeKit, makeOutdoorKit } from "./workshop.ts";

const ROUND_VOLUMES: ReadonlySet<string> = new Set(["bush_a", "bush_b", "topiary", "small_plant", "fountain", "windmill"]);
const SQUARE_VOLUMES: ReadonlySet<string> = new Set(["hedge"]);
let kit: Kit;

function measureVolume(points: readonly number[], isRound: boolean): SolidShape {
  const inSlab = Array.from({ length: points.length / 3 }, (_, i) => points.slice(i * 3, i * 3 + 3)).filter(([, y]) => y! < BODY_SLAB.to);
  const spread = (measure: (point: readonly number[]) => number) => Math.max(...inSlab.map(measure));
  const [halfW, halfD] = isRound ? [0, 0] : [spread((p) => Math.abs(p[0]!)), spread((p) => Math.abs(p[2]!))];
  const round = isRound ? spread((p) => Math.hypot(p[0]!, p[2]!)) : 0;
  const top = Math.max(...inSlab.map((p) => p[1]!));
  return { x: 0, z: 0, halfW, halfD, round, bottom: 0, top };
}

function solidShapes(name: string, geometry: THREE.BufferGeometry): SolidShape[] {
  const isRound = ROUND_VOLUMES.has(name);
  if (isRound || SQUARE_VOLUMES.has(name)) return [measureVolume(solidTriangles(name, geometry), isRound)];
  return shapesFromTriangles(solidTriangles(name, geometry), null).filter(({ bottom, top }) => bottom < BODY_SLAB.to && top > BODY_SLAB.from);
}

beforeAll(async () => {
  Object.assign(globalThis, { requestAnimationFrame: (run: (time: number) => void) => setTimeout(run, 0) });
  kit = await makeOutdoorKit(makeOfficeKit());
}, 60_000);

it("derives what blocks a walker from the carved models themselves (vitest -u regenerates)", async () => {
  const describeShape = (shape: SolidShape) =>
    `    { ${(["x", "z", "halfW", "halfD", "round", "bottom", "top"] as const).map((side) => `${side}: ${Math.round(shape[side] * 1000) / 1000}`).join(", ")} },\n`;
  const rows = [...kit]
    .filter(([name]) => !name.includes("#") && !SOFT_PROPS.has(name))
    .sort(([a], [b]) => (a < b ? -1 : 1))
    .map(([name, geometry]) => `  ${name}: [\n${solidShapes(name, geometry).map(describeShape).join("")}  ],\n`);
  const source = `import type * as THREE from "three";
import { BODY_SLAB, type SolidShape } from "@t3-office/protocol";

export const WORLD_SOLIDS = {
${rows.join("")}} as const satisfies Readonly<Record<string, readonly SolidShape[]>>;

export type SolidProp = keyof typeof WORLD_SOLIDS;
`;
  await expect(source).toMatchFileSnapshot("./solids.generated.ts");
}, 60_000);
