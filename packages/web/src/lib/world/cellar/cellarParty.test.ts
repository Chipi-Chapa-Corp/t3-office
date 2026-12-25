import { distanceToCollider, getOfficeFootprint, type Handle, HANDLES, PLAIN_CELLAR, WORLD_SCALE } from "@t3-office/protocol";
import * as THREE from "three";
import { describe, expect, it, vi } from "vitest";
import { createMap } from "../../physics/testing/officeMap.ts";
import { PLAYER_COLLISION_RADIUS } from "../../playerMotion.ts";
import { OfficeSoundEngine } from "../../soundEngine.ts";
import { BLOCK_Y } from "../levels.ts";
import { planPlace } from "../place.ts";
import { toWorldSpot } from "../plan.ts";
import { SHOP } from "../shopPlan.ts";
import { collideProps } from "../solids.ts";
import { furnishCellar } from "./cellarFittings.ts";
import { CellarParty } from "./cellarParty.ts";
import { Switchboard } from "./switchboard.ts";

const layout = createMap(3, 3);
const { cellar } = planPlace(layout, getOfficeFootprint(layout)).plan;
const NOW = 100_000;
const STRIDE = 0.2;
const JUMP = 1.2;
const calm = { sounds: new OfficeSoundEngine() };
const played = vi.spyOn(calm.sounds, "at");

function visit(...used: Handle[]) {
  const pulled: Handle[] = [];
  const [party, board] = [new CellarParty(cellar), new Switchboard((request) => request.type === "pull_lever" && pulled.push(request.lever))];
  board.hear(used.reduce((state, handle) => ({ ...state, [handle]: { isOn: true, at: 0, pulls: 1, by: "ann" } }), PLAIN_CELLAR));
  const standAt = (across: number, out: number, y = cellar.y, now = NOW) => {
    const { x, z } = toWorldSpot(cellar, across, out);
    const listener = new THREE.Vector3(x, y, z);
    party.live({ ...calm, board, selfId: "ann", now, listener, eye: listener });
    return { heard: party.broadcasts[0], beat: party.beatAt(listener), stance: party.stanceAt(listener), deed: party.deedNear(listener, 0), gloom: party.gloom };
  };
  return { standAt, pulled };
}

describe("the party in the cellar", () => {
  it("has room to stand at every handle, and the key works the handle that is nearest", () => {
    const solids = collideProps(furnishCellar(cellar));
    const { standAt, pulled } = visit();
    for (let across = -cellar.halfWidth; across < cellar.halfWidth; across += STRIDE) {
      for (let out = cellar.back; out < SHOP.front; out += STRIDE) {
        const { x, z } = toWorldSpot(cellar, across, out);
        if (solids.some((solid) => distanceToCollider(solid, x / WORLD_SCALE, z / WORLD_SCALE) < PLAYER_COLLISION_RADIUS)) continue;
        standAt(across, out).deed?.press();
      }
    }
    expect(new Set(pulled)).toEqual(new Set(HANDLES));
    expect(played).toHaveBeenCalled();
    expect(standAt(0, (SHOP.front + cellar.back) / 2).deed).toBeNull();
  });

  it("keeps the world lit when the clock of the computer is set back", () => {
    const { standAt } = visit("light");
    expect(standAt(0, -4).gloom).toBeGreaterThan(0.9);
    expect(standAt(0, -4, cellar.y, NOW - 3_600_000).gloom).toBeGreaterThan(0.9);
    expect(standAt(0, 3, BLOCK_Y).gloom).toBeCloseTo(0);
  });

  it("makes people dance on the floor, only nod by the wall, and leaves everybody above alone", () => {
    const { standAt } = visit("music");
    const [floor, wall, street] = [standAt(0, -4), standAt(cellar.halfWidth - 0.4, -2.2), standAt(0, 3, BLOCK_Y)];
    expect(floor.stance).toBe("dance");
    expect(wall.stance).toBeNull();
    expect(wall.beat!.closeness).toBeLessThan(floor.beat!.closeness);
    expect(street).toMatchObject({ stance: null, beat: null });
    expect(standAt(0, -4, BLOCK_Y)).toMatchObject({ stance: null, beat: null, deed: null });
    expect(standAt(0, -4, cellar.y + JUMP)).toMatchObject({ stance: "dance", heard: floor.heard });
    expect(visit("light", "ball").standAt(0, -4)).toMatchObject({ heard: undefined, stance: null, beat: null });
  });
});
