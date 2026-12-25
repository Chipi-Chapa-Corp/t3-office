import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import type { Recipes } from "../venues/venue.ts";
import { carveRecipes, joinKits, type PackedGood, packModel } from "../world/kitFormat.ts";
import { Kit } from "../world/kitMesh.ts";
import { openEverything } from "../world/testing/kitModels.ts";
import { specOf } from "./catalog.ts";
import { knowGoodsOf } from "./goods.ts";
import { type GoodKind, type GoodWords, GOOD_KINDS } from "./goodKinds.ts";
import { handlingOf } from "./handling.ts";
import { inPack } from "./kitMix.ts";
import { solidOfModel, solidsOf } from "./testing/clearance.ts";
import { worstOf } from "./testing/holding.ts";

const DEEPEST = 0.016;
const FARTHEST_FROM_UNEVEN = 0.034;
const TOUCHED_BY_FINGERS = { what: /^(plush 0.72|lettuce)/, upTo: 0.04 } as const;
const GIVES_WAY = /^(pot_plant|plush|cushion).* (torso|head|bag|upper arm|forearm) inside$/;

interface Sample {
  readonly id: string;
  readonly good: PackedGood;
}

const venues = Object.entries(import.meta.glob<{ readonly MODELS: Recipes }>("../venues/*/models.ts", { eager: true }));
const packed = joinKits([openEverything(), ...venues.flatMap(([path, { MODELS }]) => carveRecipes(MODELS).map(([name, model]) => packModel(inPack(path.split("/")[2]!, name), model)))]);
const samples = new Map<string, Sample[]>();
for (const { name, good } of packed.models) {
  if (!good) continue;
  const [shelf, i] = name.split("#");
  const { verb }: GoodWords = GOOD_KINDS[good.kind as GoodKind];
  const handling = `${handlingOf([...good.size], [...good.girth.half])}, to ${verb ?? "throw"}`;
  samples.set(handling, [...(samples.get(handling) ?? []), { id: `goods:${shelf}-0-0-0-${i}`, good }]);
}

const MEASURES: readonly ((good: PackedGood) => number)[] = [({ size: [w] }) => w, ({ size: [, h] }) => h, ({ size: [, , d] }) => d, ({ girth }) => girth.half[0], ({ girth }) => girth.half[2]];

function extremesOf(all: readonly Sample[]): Sample[] {
  return [...new Set(MEASURES.flatMap((measure) => {
    const sorted = all.toSorted((a, b) => measure(a.good) - measure(b.good));
    return [sorted[0]!, sorted[Math.floor(sorted.length / 2)]!, sorted.at(-1)!];
  }))];
}

const solidFor = solidsOf((asset) => {
  const { start, count } = packed.models.find(({ name }) => name === asset)!;
  return solidOfModel({ position: packed.position, index: packed.index.subarray(start, start + count) });
});

describe("any good in the hands", () => {
  beforeAll(() => {
    knowGoodsOf(new Kit(packed));
    vi.useFakeTimers({ toFake: ["performance"] });
  });
  afterAll(() => void vi.useRealTimers());

  it.each([...samples])("lies in the palm and goes through nothing: %s", (_handling, all) => {
    const wrong = extremesOf(all).flatMap(({ id, good }) =>
      [...worstOf(`${good.kind} ${good.size.map((side) => side.toFixed(2)).join("×")} ${id.slice(6, id.indexOf("-"))}`, id, specOf(id)!, solidFor)]
        .filter(([name, depth]) => !GIVES_WAY.test(name) && depth > (TOUCHED_BY_FINGERS.what.test(name) ? TOUCHED_BY_FINGERS.upTo : name.endsWith("off") ? FARTHEST_FROM_UNEVEN : DEEPEST))
        .map(([name, depth]) => `${name} ${(depth * 100).toFixed(1)} cm`),
    );
    expect(wrong, wrong.join("\n")).toEqual([]);
  }, 60_000);
});
