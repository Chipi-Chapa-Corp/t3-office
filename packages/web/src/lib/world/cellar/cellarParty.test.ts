import { distanceToCollider, getOfficeFootprint, type Lever, LEVERS, PLAIN_CELLAR, WORLD_SCALE } from "@t3-office/protocol";
import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { OfficeSoundEngine } from "../../soundEngine.ts";
import { PLAYER_COLLISION_RADIUS } from "../../playerMotion.ts";
import { createMap } from "../../physics/testing/officeMap.ts";
import { planPlace } from "../place.ts";
import { toWorldSpot } from "../plan.ts";
import { collideProps } from "../solids.ts";
import { furnishCellar } from "./cellarFittings.ts";
import { CellarParty } from "./cellarParty.ts";
import { STAIRS } from "./cellarPlan.ts";
import { LEVER_ACROSS } from "./leverPlan.ts";
import { Switchboard } from "./switchboard.ts";

const layout = createMap(3, 3);
const { cellar } = planPlace(layout, getOfficeFootprint(layout)).plan;
const NOW = 100_000;

function visit(...pulled: Lever[]) {
  const [party, board] = [new CellarParty(cellar), new Switchboard(() => undefined)];
  board.hear(pulled.reduce((state, lever) => ({ ...state, [lever]: { isOn: true, at: 0, pulls: 1, by: "ann" } }), PLAIN_CELLAR));
  const standAt = (across: number, out: number, doorOpenness = 0) => {
    const { x, z } = toWorldSpot(cellar, across, out);
    const listener = new THREE.Vector3(x, 0, z);
    party.live({ board, now: NOW, listener, eye: listener, doorOpenness, sounds: new OfficeSoundEngine(() => undefined) });
    return { heard: party.broadcasts[0], beat: party.beatAt(listener) };
  };
  return { party, standAt };
}

describe("the party in the cellar", () => {
  it("puts every lever within reach of somebody who has room to stand there", () => {
    const { party } = visit();
    const solids = collideProps(furnishCellar(cellar));
    for (const lever of LEVERS) {
      const { x, z } = toWorldSpot(cellar, LEVER_ACROSS[lever], cellar.back + 0.75);
      expect(party.leverNear(x, z)).toBe(lever);
      expect(Math.min(...solids.map((solid) => distanceToCollider(solid, x / WORLD_SCALE, z / WORLD_SCALE)))).toBeGreaterThan(PLAYER_COLLISION_RADIUS);
    }
  });

  it("is loud and clear in the room, a dull bass on the steps, duller on the street, and silent further away", () => {
    const { standAt } = visit("music");
    const beside = cellar.building.w / 2 + STAIRS.width / 2;
    const [inside, ajar, below, above, away] = [standAt(0, -4), standAt(beside, -5, 1), standAt(beside, -5), standAt(beside, 1), standAt(beside, 40)];
    expect(inside.heard!.loudness).toBeGreaterThan(below.heard!.loudness);
    expect(below.heard!.loudness).toBeGreaterThan(above.heard!.loudness);
    expect(above.heard!.loudness).toBeGreaterThan(0.1);
    expect(away.heard!.loudness).toBe(0);
    const cutoffs = [inside, ajar, below, above].map(({ heard }) => heard!.cutoff);
    expect(cutoffs).toEqual(cutoffs.toSorted((a, b) => b - a));
    expect(above.heard!.cutoff).toBeLessThan(200);
  });

  it("makes people dance in the room and nobody above it", () => {
    expect(visit("music").standAt(0, -4).beat).not.toBeNull();
    expect(visit("music").standAt(0, 3).beat).toBeNull();
    expect(visit("light", "ball").standAt(0, -4)).toEqual({ heard: undefined, beat: null });
  });
});
