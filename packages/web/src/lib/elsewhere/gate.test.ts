import { expect, it } from "vitest";
import type { BenchStore } from "../benchStore.ts";
import { ElsewhereStore } from "./chronicle.ts";
import type { Traveller } from "./elsewheres.ts";
import { ElsewhereGate } from "./gate.ts";

it("shows whoever comes back to the page below nothing but darkness until the place is there", () => {
  const store = new ElsewhereStore(() => undefined);
  const gate = new ElsewhereGate(store, {} as BenchStore, {} as Traveller);
  expect(gate.gloom.share).toBe(0);
  store.settle({ place: "landings", copy: "party" });
  expect(gate.gloom.share).toBe(1);
  expect(gate.gloom.air.dark).toBe(1);
});
