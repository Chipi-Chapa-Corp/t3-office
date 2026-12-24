import { describe, expect, it } from "vitest";
import { KIT_UNIT } from "../world/kitFormat.ts";
import { carveMotors } from "./carving.ts";
import { MODELS, type ModelName } from "./models.ts";
import { PARTS } from "./parts.ts";

const MIRRORS = 0.16;
const SHADED_CORNERS = { near: 9800, far: 1600 } as const;
const kit = carveMotors();
const partOf = (name: string) => kit.models.find((model) => model.name === name)!;
const cornersOf = (name: string) => {
  const { start, count } = partOf(name);
  return new Set(kit.index.subarray(start, start + count)).size;
};

describe.each(Object.keys(MODELS) as ModelName[])("the carved %s", (name) => {
  const { handling, places, doors, wheels } = MODELS[name];

  it.each([name, name + PARTS.far])("%s is as large as the box that bumps into things", (part) => {
    const { low, high } = partOf(part);
    const halfWidth = high[0] * KIT_UNIT;
    const front = Math.max(high[2] * KIT_UNIT, wheels.front.at + wheels.radius);
    const back = Math.max(-low[2] * KIT_UNIT, wheels.radius - wheels.rear.at);
    expect(halfWidth).toBeGreaterThan(handling.halfWidth - 0.06);
    expect(halfWidth).toBeLessThan(handling.halfWidth + MIRRORS);
    for (const end of [front, back]) expect(Math.abs(end - handling.halfLength)).toBeLessThan(0.12);
  });

  it("costs little more than a car of the traffic, and next to nothing far away", () => {
    expect(cornersOf(name)).toBeLessThan(SHADED_CORNERS.near);
    expect(cornersOf(name + PARTS.far)).toBeLessThan(SHADED_CORNERS.far);
  });

  it("has every seat inside its body and its own door beside it", () => {
    for (const { side, ahead, door } of places) {
      if (door !== null) {
        expect(doors[door]!.side).toBe(Math.sign(side));
        expect(ahead).toBeGreaterThan(doors[door]!.rear - 0.1);
        expect(ahead).toBeLessThan(doors[door]!.front);
      }
      expect(Math.abs(side)).toBeLessThan(handling.halfWidth - 0.2);
      expect(Math.abs(ahead)).toBeLessThan(handling.halfLength);
    }
  });
});

