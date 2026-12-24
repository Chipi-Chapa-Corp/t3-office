import * as THREE from "three";
import { expect, it, vi } from "vitest";
import type { BenchStore } from "../benchStore.ts";
import { ElsewhereStore } from "./chronicle.ts";
import type { Traveller } from "./elsewheres.ts";
import { ElsewhereGate, type GateFrame } from "./gate.ts";

const READY = vi.hoisted(() => new Set<string>());

vi.mock("./elsewheres.ts", () => ({
  Elsewheres: class {
    readonly root = new THREE.Group();
    prepare = (name: string) => void READY.add(name);
    keepOnly = () => READY.clear();
    step = () => undefined;
  },
}));
vi.mock("../underneath/churchyard.ts", () => ({
  Churchyard: class {
    readonly root = new THREE.Group();
    step = () => undefined;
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

it("keeps a place made ready anywhere in town, and lets go of all of them when the churchyard is left behind", async () => {
  const gate = new ElsewhereGate(new ElsewhereStore(() => undefined), {} as BenchStore, {} as Traveller);
  const headstone = { asset: "headstone", x: 0, z: 0 };
  const stepAt = (x: number) =>
    gate.step({ place: { plan: { placements: Array(9).fill(headstone) } }, selfId: "you", visitors: [{ id: "you", spot: new THREE.Vector3(x, 0, 0) }] } as unknown as GateFrame);
  gate.prepare("wing");
  await vi.waitFor(() => expect(gate.root.children).toHaveLength(2));
  gate.prepare("wing");
  for (let i = 0; i < 3; i += 1) stepAt(300);
  expect([...READY]).toEqual(["wing"]);
  stepAt(5);
  expect([...READY]).toEqual(["wing"]);
  stepAt(300);
  expect([...READY]).toEqual([]);
});
