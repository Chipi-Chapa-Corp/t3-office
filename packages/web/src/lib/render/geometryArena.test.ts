import * as THREE from "three";
import { expect, it } from "vitest";
import { GeometryArena, type GeometryRange } from "./geometryArena.ts";

it("marks exactly the filled part of its buffers for the graphics card, however often they grow", () => {
  const arena = new GeometryArena({ position: 3 });
  let vertices = 0;
  for (let detail = 1; detail < 60; detail += 1) {
    const shape = new THREE.PlaneGeometry(1, 1, detail, detail);
    vertices += shape.getAttribute("position").count;
    arena.acquire(shape);
    arena.settle();
    const { updateRanges, array } = arena.geometry.getAttribute("position") as THREE.BufferAttribute;
    const marked = new Uint8Array(array.length);
    for (const { start, count } of updateRanges) marked.fill(1, start, start + count);
    expect(marked.indexOf(0) === -1 ? marked.length : marked.indexOf(0)).toBe(vertices * 3);
    expect(marked.lastIndexOf(1)).toBe(vertices * 3 - 1);
  }
});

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
