import { WorkBenchSchema } from "@t3-office/protocol";
import * as THREE from "three";
import { describe, expect, it, vi } from "vitest";
import { BenchStore } from "../benchStore.ts";
import type { KitBatch } from "../world/kitBatch.ts";
import { PARK_PROPS } from "../world/parkProps.ts";
import type { Placement } from "../world/plan.ts";
import { SHOP_PARTS } from "../world/shopParts.ts";
import { KINDS } from "./catalog.ts";
import { GARDEN_USES } from "./gardenUses.ts";
import { SHOP_USES } from "./shopUses.ts";
import { Usables } from "./usables.ts";
import { partsOf, type Use, usesOf } from "./uses.ts";

const ASSETS = Object.keys({ ...SHOP_USES, ...GARDEN_USES });
const PARTS = [...Object.keys(SHOP_PARTS), ...Object.keys(PARK_PROPS).filter((name) => name.includes("#"))];
const ALL: readonly (readonly [string, Use])[] = ASSETS.flatMap((asset) => usesOf(asset).map((use) => [`${use.title} of ${asset}`, use] as const));
const HOUR = 15.5;

function setUp(asset: string, benches = new BenchStore(() => undefined, () => 0)) {
  const piece: Placement = { asset, x: 3, y: -0.26, z: -7, rotY: 0.7, scale: [1.1, 1, 1] };
  const placed = [piece, ...partsOf(piece)];
  const posed = new Map<number, THREE.Matrix4>();
  const heard = vi.fn();
  const uses = new Usables(benches, heard, vi.fn());
  uses.attach("shops", placed, { darken: () => undefined, pose: (index: number, at: THREE.Matrix4) => posed.set(index, at.clone()) } as unknown as KitBatch, () => true);
  const pass = (timeSec: number, clockSec = 0) => {
    uses.refresh({ timeSec, hour: HOUR });
    uses.run({ focus: piece, timeSec, clockSec, hour: HOUR });
    return new Map([...posed].map(([index, at]) => [index, at.toArray().map((value) => Number(value.toFixed(4)))]));
  };
  const press = (i: number, title = usesOf(asset)[i]!.title) => {
    const { request } = uses.near(piece.x, piece.z).filter((thing) => thing.press!.title === title)[usesOf(asset).filter((use) => use.title === title).indexOf(usesOf(asset)[i]!)]!.press!;
    const { id, work } = WorkBenchSchema.parse(request.type === "lend" ? request.told : request);
    benches.work(id, work);
    return { id, work, by: "me", at: 0 };
  };
  return { uses, benches, heard, pass, press, posed };
}

describe("the pieces of the shops and of the garden", () => {
  it.each(ASSETS)("%s moves only parts that have a model", (asset) => {
    expect(usesOf(asset).flatMap(({ moves }) => moves?.parts ?? []).filter((part) => !PARTS.includes(part.asset))).toEqual([]);
  });

  it("every model of a part belongs to a piece", () => {
    const used = new Set<string>(ALL.flatMap(([, { moves }]) => moves?.parts ?? []).map(({ asset }) => asset));
    expect(PARTS.filter((part) => !used.has(part))).toEqual([]);
  });

  it.each(ALL)("the %s hands out only things that exist", (_, { states }) => {
    for (const { lends } of states) if (lends) expect(KINDS).toHaveProperty(lends);
  });

  it.each(ASSETS)("%s comes to rest where somebody who arrives later finds it", (asset) => {
    const mine = setUp(asset);
    mine.pass(1);
    usesOf(asset).forEach((use, i) => {
      if (use.states.length === 1) return;
      mine.press(i);
      mine.pass(10 + i * 100);
      mine.pass(10.3 + i * 100);
    });
    const left = mine.pass(5000);
    const late = setUp(asset, mine.benches);
    const found = late.pass(5000);
    expect(late.heard).not.toHaveBeenCalled();
    for (const [index, at] of found) at.forEach((value, k) => expect(value, `part ${index}`).toBeCloseTo(left.get(index)![k]!, 3));
  });

  it.each(ASSETS.filter((asset) => usesOf(asset).some(({ moves }) => moves && moves.lasts > 0 && moves.parts.length > 0)))("%s moves in front of everybody and is then left alone", (asset) => {
    const [mine, theirs] = [setUp(asset), setUp(asset)];
    const i = usesOf(asset).findIndex(({ moves }) => moves && moves.parts.length > 0);
    const { states } = usesOf(asset)[i]!;
    for (const one of [mine, theirs]) one.pass(1);
    const bench = mine.press(i);
    theirs.benches.hear(bench);
    for (const one of [mine, theirs]) {
      const before = JSON.stringify([...one.pass(10)]);
      expect(one.heard).toHaveBeenCalledTimes(1);
      const during = [10.05, 10.2, 10.5, 11.5].map((at) => JSON.stringify([...one.pass(at)]));
      expect(during.some((poses) => poses !== before)).toBe(true);
      if (states[1]!.isRunning) continue;
      one.pass(200);
      one.posed.clear();
      expect(one.pass(201).size).toBe(0);
    }
  });

  it("the clock shows the hour it is, and strikes it", () => {
    const { uses, press, heard, posed } = setUp("grand_clock");
    press(0);
    uses.refresh({ timeSec: 1, hour: HOUR });
    uses.run({ focus: { x: 3, z: -7 }, timeSec: 1, clockSec: 0, hour: HOUR });
    const turnOf = (index: number) => {
      const up = new THREE.Vector3(0, 1, 0).transformDirection(posed.get(index)!);
      const across = up.x * Math.cos(0.7) - up.z * Math.sin(0.7);
      return ((Math.atan2(across, up.y) / (Math.PI * 2)) + 1) % 1;
    };
    expect(turnOf(2) * 12).toBeCloseTo(3.5, 1);
    expect(turnOf(3) * 60).toBeCloseTo(30, 0);
    const strikes = vi.fn();
    heard.mock.calls[0]![1]({ play: strikes }, 1);
    expect(strikes).toHaveBeenCalledTimes(1);
  });

  it("the metronome keeps time only while it runs", () => {
    const { pass, press, heard } = setUp("guitar_counter");
    const beats = (from: number) => {
      const before = heard.mock.calls.length;
      for (let i = 0; i <= 40; i += 1) pass(from + i * 0.1, from + i * 0.1);
      return heard.mock.calls.length - before;
    };
    expect(beats(10)).toBe(0);
    press(0);
    expect(beats(20)).toBeGreaterThanOrEqual(8);
    press(0);
    expect(beats(30)).toBe(1);
  });

  it("a hive gives one honeycomb each time it is opened, and its bees fly only while it is open", () => {
    const { uses, press, pass } = setUp("bee_hive");
    const offered = () => uses.near(3, -7)[0]!.press!;
    const beesFly = (from: number) => JSON.stringify([...pass(from, 1)]) !== JSON.stringify([...pass(from + 0.1, 1.4)]);
    const seen: string[] = [];
    for (let i = 0; i < 3; i += 1) {
      seen.push(`${offered().action}${beesFly(100 + i * 100) ? ", bees" : ""}`);
      press(0);
      pass(150 + i * 100);
    }
    expect(seen).toEqual(["Lift the lid", "Take a honeycomb, bees", "Close the lid, bees"]);
    expect(offered().action).toBe("Lift the lid");
  });
});
