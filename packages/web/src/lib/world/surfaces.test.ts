import { BufferGeometry, Vector3 } from "three";
import { expect, it } from "vitest";
import { SurfaceBuilder } from "./surfaceBuilder.ts";
import { laySurface } from "./surfaces.ts";

function countFacingDown(geometry: BufferGeometry): number {
  const position = geometry.getAttribute("position");
  const corners = [...geometry.getIndex()!.array].map((vertex) => new Vector3().fromBufferAttribute(position, vertex));
  const faces = Array.from({ length: corners.length / 3 }, (_, i) => corners.slice(i * 3, i * 3 + 3) as [Vector3, Vector3, Vector3]);
  return faces.filter(([a, b, c]) => b.clone().sub(a).cross(c.clone().sub(a)).y <= 0).length;
}

it("lays every flat piece of ground face up, whichever way a path runs", () => {
  const ground = new SurfaceBuilder(0)
    .rect({ x0: 0, x1: 4, z0: 0, z1: 3 }, 0, "flat", 0)
    .disc(2, 2, 3, 2, 0, "water", 0)
    .path([[0, 0], [5, 0], [5, 5], [0, 5]], 1.4, 0, "gravel", 0)
    .path([[0, 5], [5, 5], [5, 0]], 1.4, 0, "gravel", 0)
    .field({ x0: 0, x1: 4, z0: 0, z1: 4 }, 1.5, () => 0, "lawn", 0);
  expect(countFacingDown(laySurface(ground.pack()).geometry)).toBe(0);
});
