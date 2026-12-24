import * as THREE from "three";
import { expect, it } from "vitest";
import { GeometryArena, type GeometryRange } from "./geometryArena.ts";

it("keeps every shape whole, whichever came, left or grew the buffers before it", () => {
  const arena = new GeometryArena({ position: 3, color: 3 });
  const held = new Map<THREE.BufferGeometry, GeometryRange>();
  const shapes = Array.from({ length: 90 }, (_, i) => {
    const shape = new THREE.SphereGeometry(1 + i, 3 + (i % 40), 2 + (i % 30));
    return i % 3 === 0 ? shape.toNonIndexed() : shape;
  });
  const cornersOf = ({ index, attributes: { position } }: THREE.BufferGeometry, from: number, count: number) =>
    Array.from({ length: count }, (_, i) => new THREE.Vector3().fromBufferAttribute(position!, index ? index.getX(from + i) : from + i).toArray());
  shapes.forEach((shape, i) => {
    held.set(shape, arena.acquire(shape));
    const leaving = shapes[i - (i % 5)]!;
    if (i % 5 > 2 && held.delete(leaving)) arena.release(leaving);
    if (i % 7 > 0) return;
    arena.settle();
    for (const [kept, { indexStart, indexCount }] of held) {
      expect(cornersOf(arena.geometry, indexStart, indexCount)).toEqual(cornersOf(kept, 0, indexCount));
    }
  });
});
