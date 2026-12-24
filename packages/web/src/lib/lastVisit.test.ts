import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { PlacedFurniture } from "@t3-office/protocol";
import { buildOfficeLayout } from "../../../server/src/layout.ts";
import { recallVisit, rememberVisit } from "./lastVisit.ts";
import { layoutShapeKey } from "./layoutKeys.ts";

const stored = new Map<string, string>();

beforeEach(() => {
  stored.clear();
  vi.stubGlobal("localStorage", {
    getItem: (key: string) => stored.get(key) ?? null,
    setItem: (key: string, value: string) => stored.set(key, value),
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
});

it("recalls the rooms so exactly that an unchanged office is not rebuilt", () => {
  const layout = buildOfficeLayout([]);
  const furniture: PlacedFurniture[] = [{ id: "sofa-1", kind: "sofa", x: 10, y: 20, rotation: 0, lit: true }];
  rememberVisit({ layout, layoutKey: layoutShapeKey(layout), furniture });
  expect(recallVisit()).toEqual({ layout, layoutKey: layoutShapeKey(layout), furniture });
});

it("forgets rooms saved by a version of the office with other data", () => {
  expect(recallVisit()).toBeNull();
  stored.set("t3-office:last-visit", JSON.stringify({ layout: { width: 5 }, furniture: [] }));
  expect(recallVisit()).toBeNull();
});
