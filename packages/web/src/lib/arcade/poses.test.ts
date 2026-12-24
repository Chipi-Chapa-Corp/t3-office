import { type Game, MoonCat } from "@t3-office/protocol";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { LOOKS } from "../people/testing/looks.ts";
import { sitOn } from "../people/testing/sitter.ts";
import { cutsBetween, gapBetween, type Solid, solidOfModel } from "../things/testing/clearance.ts";
import { TownSeats } from "../world/seats.ts";
import { carveOnApproach } from "../world/workshop.ts";
import { poseAt } from "./poses.ts";

const TOUCHES = 0.015;
const HOVERS = 0.03;
const DEEPEST = 0.026;
const MACHINES = [["moon_cat_cabinet", "moon_cat"], ["claw_machine", "claw"]] as const;

beforeAll(() => void vi.useFakeTimers({ toFake: ["performance"] }));
afterAll(() => void vi.useRealTimers());

describe.each(MACHINES)("a player at the %s", (asset, name) => {
  let solid: Solid;
  beforeAll(() => {
    solid = solidOfModel(new Map(carveOnApproach([asset])).get(asset)!);
  });

  it.each(Object.entries(LOOKS))("has one hand on the stick and the other over the button: %s", (_dress, look) => {
    const [seat] = new TownSeats([{ asset, x: 0, y: 0, z: 0, rotY: 0, scale: 1 }]).all;
    const { skeleton, body, doll, fromWorld } = sitOn(seat!, look);
    const holds = (game: Game | null) => {
      poseAt(name, skeleton, body, game, 0, 0);
      body.gait.root.updateWorldMatrix(true, true);
      const wrong = cutsBetween(solid, fromWorld, body, doll).filter(({ depth }) => depth > DEEPEST);
      expect(wrong).toEqual([]);
      return { button: gapBetween(solid, fromWorld, body, 0), stick: gapBetween(solid, fromWorld, body, 1) };
    };
    const ready = holds(null);
    expect(Math.abs(ready.stick)).toBeLessThan(TOUCHES);
    expect(ready.button).toBeLessThan(HOVERS);
    if (name === "moon_cat") expect(holds(new MoonCat(1)).button).toBeLessThan(TOUCHES);
  });
});
