import * as THREE from "three";
import { expect, it, vi } from "vitest";
import type { BenchStore } from "../benchStore.ts";
import { ElsewhereStore } from "./chronicle.ts";
import type { Traveller } from "./elsewheres.ts";
import { ElsewhereGate, type GateFrame } from "./gate.ts";

const { keepOnly } = vi.hoisted(() => ({ keepOnly: vi.fn() }));
vi.mock("./elsewheres.ts", () => ({
  Elsewheres: class {
    readonly root = new THREE.Group();
    readonly keepOnly = keepOnly;
    prepare(): void {}
    step(): void {}
  },
}));
vi.mock("../underneath/churchyard.ts", () => ({
  Churchyard: class {
    readonly root = new THREE.Group();
    step(): void {}
  },
}));

it("shows whoever comes back to the page below nothing but darkness until the place is there", () => {
  const store = new ElsewhereStore(() => undefined);
  const gate = new ElsewhereGate(store, {} as BenchStore, {} as Traveller);
  expect(gate.gloom.share).toBe(0);
  store.settle({ place: "landings", copy: "party" });
  expect(gate.gloom.share).toBe(1);
  expect(gate.gloom.air.dark).toBe(1);
});

it("keeps a place for as long as a room in town asks for it, and lets it go afterwards", async () => {
  const gate = new ElsewhereGate(new ElsewhereStore(() => undefined), {} as BenchStore, {} as Traveller);
  const graves = Array.from({ length: 40 }, () => ({ asset: "headstone", x: 900, z: 900 }));
  const frame = { place: { plan: { placements: graves } }, visitors: [{ id: "you", spot: new THREE.Vector3() }], selfId: "you" } as unknown as GateFrame;
  gate.prepare("line_four");
  await vi.waitFor(() => expect(gate.root.children).toHaveLength(2));
  gate.step(frame);
  expect(keepOnly).toHaveBeenLastCalledWith(["line_four"]);
  gate.step(frame);
  expect(keepOnly).toHaveBeenLastCalledWith([]);
});
