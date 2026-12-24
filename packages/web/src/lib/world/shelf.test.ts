import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { wrapParcel } from "./parcel.ts";
import { putOnShelf, takeFromShelf } from "./shelf.ts";

const PAGE = "https://office.example/";

function openCache() {
  const kept = new Map<string, Response>();
  const addressOf = (label: string) => new URL(label, PAGE).href;
  return {
    keys: async () => [...kept.keys()].map((url) => ({ url })),
    match: async (label: string) => kept.get(addressOf(label))?.clone(),
    put: async (label: string, response: Response) => void kept.set(addressOf(label), response),
    delete: async (label: string) => kept.delete(addressOf(label)),
  };
}

beforeEach(() => {
  const cache = openCache();
  vi.stubGlobal("caches", { open: async () => cache });
});

afterEach(() => vi.unstubAllGlobals());

async function findLabels(labels: readonly string[]): Promise<string[]> {
  const found = await Promise.all(labels.map(takeFromShelf));
  return labels.filter((_, i) => found[i] !== null);
}

it("keeps every part of the world one version carved, and drops what another version left", async () => {
  const [old, current] = ["old", "new"].map((version) => ["kit", "town", "blueprint", "rehearsal"].map((part) => `/assets/carve-${version}.js?${part}`)) as [string[], string[]];
  for (const label of old) await putOnShelf(label, wrapParcel(label));
  expect(await findLabels(old)).toEqual(old);
  for (const label of current) await putOnShelf(label, wrapParcel(label));
  expect(await findLabels([...old, ...current])).toEqual(current);
});
