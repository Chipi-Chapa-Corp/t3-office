import { describe, expect, it } from "vitest";
import { KIT_UNIT, packModel } from "../world/kitFormat.ts";
import { furnishSynthBuilder, shapeSynthBuilder } from "./homes/synthBuilder.ts";
import { furnishTramDriver, LINE_FOUR, shapeTramDriver } from "./homes/tramDriver.ts";
import { HOME_PROPS } from "./props/common.ts";
import { SYNTH_BUILDER_PROPS } from "./props/synthBuilder.ts";
import { TRAM_DRIVER_PROPS } from "./props/tramDriver.ts";
import { type Bounds, depthOf, footprintsOf, walkFrom } from "./testing/floorPlan.ts";

const TOUCH = 0.07;
const STANDING = 0.35;
const MOST_CORNERS = 30_000;

const packs = { shared: HOME_PROPS, tram: TRAM_DRIVER_PROPS, synth: SYNTH_BUILDER_PROPS };
const models = Object.fromEntries(Object.entries(packs).map(([pack, recipes]) => [pack, Object.entries(recipes).map(([name, make]) => ({ name, geometry: make().build() }))]));
const scaled = ([x, y, z]: Bounds["low"]): Bounds["low"] => [x * KIT_UNIT, y * KIT_UNIT, z * KIT_UNIT];
const bounds = new Map(
  Object.values(models)
    .flat()
    .map(({ name, geometry }): [string, Bounds] => {
      const { low, high } = packModel(name, geometry).models[0]!;
      return [name, { low: scaled(low), high: scaled(high) }];
    }),
);

const belongsInside = (outer: string, inner: string) => (outer === "tram_front" && ["tram_controller", "tram_stool"].includes(inner)) || (outer.startsWith("synth_wall") && ["synth_speaker", "synth_sequencer"].includes(inner));

describe.each([
  { who: "tram driver", shell: shapeTramDriver([]), home: furnishTramDriver([]), pack: "tram" },
  { who: "synth builder", shell: shapeSynthBuilder([]), home: furnishSynthBuilder(), pack: "synth" },
])("the home of the $who", ({ shell, home, pack }) => {
  const furniture = footprintsOf(home.placements, (asset) => bounds.get(asset)!);

  it("has no piece of furniture inside another", () => {
    const clashes = furniture.flatMap((a, i) => furniture.slice(i + 1).flatMap((b) => (depthOf(a, b) > TOUCH && !belongsInside(a.asset, b.asset) ? [`${a.asset} in ${b.asset}`] : [])));
    expect(clashes).toEqual([]);
  });

  it("can be walked through every door from both sides", () => {
    const [entrance, ...doors] = shell.doors;
    const reaches = walkFrom([entrance!.x + STANDING, entrance!.z], shell, furniture);
    const blocked = doors.flatMap(({ x, z, turn }) => [-1, 1].flatMap((side) => (reaches([x + Math.sin(turn) * STANDING * side, z + Math.cos(turn) * STANDING * side], 0.15) ? [] : [`${x}, ${z} from side ${side}`])));
    expect(blocked).toEqual([]);
  });

  it("costs no more than one place in town may", () => {
    expect([...models.shared!, ...models[pack]!].reduce((sum, { geometry }) => sum + geometry.position.length / 4, 0)).toBeLessThan(MOST_CORNERS);
  });
});

it("runs the model tram round its line without a jump", () => {
  const step = 0.02;
  for (let travelled = 0; travelled < LINE_FOUR.length; travelled += step) {
    const [here, next] = [LINE_FOUR.at(travelled), LINE_FOUR.at(travelled + step)];
    expect(Math.hypot(next.x - here.x, next.z - here.z)).toBeLessThan(step * 1.01);
    expect(Math.cos(next.turn - here.turn)).toBeGreaterThan(0.99);
  }
});
