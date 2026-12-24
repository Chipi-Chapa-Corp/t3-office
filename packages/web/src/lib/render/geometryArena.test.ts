import * as THREE from "three";
import { expect, it } from "vitest";
import { GeometryArena } from "./geometryArena.ts";

it("marks exactly the filled part of its buffers for the graphics card, however often they grow", () => {
  const arena = new GeometryArena({ position: 3 });
  let vertices = 0;
  for (let detail = 1; detail < 60; detail += 1) {
    const shape = new THREE.PlaneGeometry(1, 1, detail, detail);
    vertices += shape.getAttribute("position").count;
    arena.acquire(shape);
    const { updateRanges, array } = arena.geometry.getAttribute("position") as THREE.BufferAttribute;
    const marked = new Uint8Array(array.length);
    for (const { start, count } of updateRanges) marked.fill(1, start, start + count);
    expect(marked.indexOf(0) === -1 ? marked.length : marked.indexOf(0)).toBe(vertices * 3);
    expect(marked.lastIndexOf(1)).toBe(vertices * 3 - 1);
  }
});
