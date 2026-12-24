import { expect, it } from "vitest";
import type { Window } from "./flat.ts";
import { sunOnFloor } from "./sunlight.ts";

const ROOM = { x0: -1.5, x1: 3.5, z0: -3.75, z1: -0.3 };
const STREET: Window = { x: 0.4, z: -0.2, turn: 0, w: 1, h: 1.74, y: 0.6, arch: 0, balcony: null };
const YARD: Window = { ...STREET, z: -3.85 };

const areaOf = (shape: readonly (readonly [number, number])[]) => Math.abs(shape.reduce((sum, [x, z], i) => sum + x * shape[(i + 1) % shape.length]![1] - shape[(i + 1) % shape.length]![0] * z, 0)) / 2;
const litBy = (window: Window, x: number, y: number, z: number) => sunOnFloor(window, ROOM, { x, y, z });

it("lays the window on the floor, further in the lower the sun stands, and never through a wall", () => {
  const [high, low] = [litBy(STREET, 0, 0.8, 0.6), litBy(STREET, 0, 0.45, 0.89)];
  const deepest = (shapes: typeof high) => Math.min(...shapes.flat().map(([, z]) => z));
  expect(deepest(low)).toBeLessThan(deepest(high));
  for (let turn = -1.2; turn <= 1.2; turn += 0.1) {
    const shapes = litBy(STREET, Math.sin(turn) * 0.8, 0.6, Math.cos(turn) * 0.8);
    for (const [x, z] of shapes.flat()) {
      expect(x).toBeGreaterThanOrEqual(ROOM.x0 - 1e-9);
      expect(x).toBeLessThanOrEqual(ROOM.x1 + 1e-9);
      expect(z).toBeGreaterThanOrEqual(ROOM.z0 - 1e-9);
      expect(z).toBeLessThanOrEqual(ROOM.z1 + 1e-9);
    }
  }
  expect(high.reduce((sum, shape) => sum + areaOf(shape), 0)).toBeGreaterThan(0.6);
});

it("comes only through the side the sun is on, and not at night", () => {
  expect(litBy(YARD, 0, 0.6, 0.8)).toEqual([]);
  expect(litBy(STREET, 0, 0.6, -0.8)).toEqual([]);
  expect(litBy(YARD, 0, 0.6, -0.8)).not.toEqual([]);
  expect(litBy(STREET, 0, -0.2, 0.9)).toEqual([]);
});
