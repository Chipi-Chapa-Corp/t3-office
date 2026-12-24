import { ELSEWHERE_X, WORLD_SCALE } from "@t3-office/protocol";
import { describe, expect, it } from "vitest";
import { collideBlock, STANCE } from "../../elsewhere/livingElsewhere.ts";
import { ColliderField } from "../../colliderField.ts";
import { resolveCircleCollisions } from "../../collisions.ts";
import { PLAYER_COLLISION_RADIUS } from "../../playerMotion.ts";
import { Floors, type Foothold } from "../../world/floors.ts";
import type { Setting } from "../../elsewhere/elsewhere.ts";
import { Rehearsal } from "../../elsewhere/testing/rehearse.ts";
import { descend, RIGHT_ANSWERS, rightWay, type Way } from "./descent.ts";
import place from "./place.ts";
import { ROOM, STOREY } from "./sizes.ts";

const setting: Setting = place.furnish();
const floors = new Floors([], () => 0);
floors.stand({ ...STANCE, pits: [{ x0: -400, x1: 400, z0: -400, z1: 400 }], pieces: setting.floors });
const solids = new ColliderField(setting.walls.map(collideBlock));

function walk(from: Foothold, towards: number, metres: number): Foothold & { readonly y: number } {
  let at = from;
  for (let gone = 0; gone < metres; gone += 0.05) {
    const [x, z] = [at.x / WORLD_SCALE, (at.z + towards * 0.05) / WORLD_SCALE];
    const free = resolveCircleCollisions(x, z, PLAYER_COLLISION_RADIUS, solids.around(x, z), floors.riseOf(at, 0));
    at = floors.walk(at, { x: free.x * WORLD_SCALE, z: free.y * WORLD_SCALE }, 0);
  }
  return { ...at, y: floors.levelOf(at, 0) };
}

describe("walking through the cellar", () => {
  it("lies far from the town", () => {
    expect(STANCE.x).toBe(ELSEWHERE_X * WORLD_SCALE);
  });

  it("leads down to the next cellar and up to the one before, always exactly one storey apart", () => {
    const middle = { x: STANCE.x + 1, z: STANCE.z, floor: 1 };
    const doorway = { ...middle, x: STANCE.x };
    const below = walk(doorway, -1, STOREY.out);
    expect(below.y).toBeCloseTo(-STOREY.down, 2);
    expect(below.z).toBeLessThan(STANCE.z - STOREY.out + 1);
    const above = walk(doorway, 1, STOREY.out);
    expect(above.y).toBeCloseTo(STOREY.down, 2);
  });

  it("has no way through the wall beside the stairs", () => {
    const beside = walk({ x: STANCE.x + 2, z: STANCE.z, floor: 1 }, -1, 8);
    expect(beside.y).toBe(0);
    expect(beside.z).toBeGreaterThan(STANCE.z - 2.6);
  });
});

describe("the first chapter from the first step to the door", () => {
  const [LANE, CLEAR] = [1.35, 1];
  const roundTheTable = (rehearsal: Rehearsal, towards: number) => {
    rehearsal.walk(LANE, -towards * 1.7);
    rehearsal.walk(LANE, towards * 1.7);
    rehearsal.walk(0, towards * 2.2);
  };

  it("lets nobody down before the cupboard is moved, and lets everybody out again", () => {
    const rehearsal = new Rehearsal(place, "party1");
    expect(rehearsal.at[1]).toBeGreaterThan(1);
    rehearsal.walk(0, 2.2);
    expect(rehearsal.at[1]).toBeCloseTo(0, 1);
    roundTheTable(rehearsal, -1);
    expect(rehearsal.walk(0, -4)).toBe(false);
    roundTheTable(rehearsal, 1);
    rehearsal.walk(0, 8, () => rehearsal.isLeft);
    expect(rehearsal.isLeft).toBe(true);
  });

  const descendOnFoot = (rehearsal: Rehearsal, copy: string) => {
    rehearsal.walk(0, 2.2);
    roundTheTable(rehearsal, -1);
    rehearsal.press("Push the cupboard");
    rehearsal.wait(2);
    let landing = descend(copy, rehearsal.log);
    let from = 1;
    for (let way: Way = "down"; landing.streak < RIGHT_ANSWERS; way = rightWay(landing.oddity)) {
      const towards = way === "down" ? -1 : 1;
      if (landing.turn > 0) {
        if (from === towards) rehearsal.walk(0, towards * 2.2);
        else roundTheTable(rehearsal, towards);
      }
      const before = landing.turn;
      rehearsal.walk(0, towards * 9, () => descend(copy, rehearsal.log).turn > before);
      landing = descend(copy, rehearsal.log);
      expect(landing).toMatchObject({ turn: before + 1, wasRight: true });
      expect(Math.abs(rehearsal.at[1])).toBeLessThan(0.05);
      from = -towards;
      rehearsal.walk(0, from * 2.1);
    }
    if (from === 1) roundTheTable(rehearsal, -1);
    else rehearsal.walk(0, -2.2);
  };

  it.each(["party1", "party2", "party3"])("is walked through on foot by %s, landing by landing", (copy) => {
    const rehearsal = new Rehearsal(place, copy);
    descendOnFoot(rehearsal, copy);
    expect(rehearsal.walk(0, -4)).toBe(false);
    rehearsal.press("Open");
    rehearsal.wait(3);
    expect(rehearsal.sung.get("typing")).toBeGreaterThan(0.9);
    rehearsal.wait(9);
    expect(rehearsal.sung.get("typing")).toBe(0);
    expect(rehearsal.verbs).toEqual(["Knock"]);
    for (const pause of [0.7, 0.35, 3]) {
      rehearsal.press("Knock");
      rehearsal.wait(pause);
    }
    rehearsal.press("Go in");
    expect(rehearsal.wentTo).toBe("congregation");
  });

  it.each(["party1", "party2", "party3"])("has Zaplatka one door ahead of %s all the way, on her feet and never caught", (copy) => {
    const rehearsal = new Rehearsal(place, copy);
    let before = { you: rehearsal.at, cat: rehearsal.cat! };
    let ahead = 0;
    rehearsal.watch = () => {
      const [you, cat, { turn, streak }] = [rehearsal.at, rehearsal.cat!, descend(copy, rehearsal.log)];
      const isOnTheStairs = Math.abs(you[2]) > ROOM.halfDepth + 0.55;
      const isNextRoom = Math.abs(you[2] - before.you[2]) > 1;
      if (turn > 0 && streak < RIGHT_ANSWERS) expect(Math.hypot(cat.x - you[0], cat.y - you[1], cat.z - you[2])).toBeGreaterThan(CLEAR);
      if (turn > 0 && isOnTheStairs) {
        expect((cat.z - you[2]) * Math.sign(you[2])).toBeGreaterThan(CLEAR);
        ahead += 1;
      }
      if (!isNextRoom && !isOnTheStairs) expect(Math.hypot(cat.x - before.cat.x, cat.y - before.cat.y, cat.z - before.cat.z)).toBeLessThan(0.9);
      const { floor } = floors.under(STANCE.x + cat.x, STANCE.y + cat.y + 0.3, STANCE.z + cat.z, 0);
      expect(Math.abs(floors.levelOf({ x: STANCE.x + cat.x, z: STANCE.z + cat.z, floor }, 0) - STANCE.y - cat.y)).toBeLessThan(0.21);
      before = { you, cat };
    };
    descendOnFoot(rehearsal, copy);
    expect(ahead).toBeGreaterThan(100);
    rehearsal.wait(3);
    expect(rehearsal.cat).toMatchObject({ y: 0, pitch: 0 });
  });
});
