import { distanceToCollider, WORLD_SCALE } from "@t3-office/protocol";
import * as THREE from "three";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { characterCollider, PLAYER_COLLISION_RADIUS } from "../playerMotion.ts";
import { carveThings, KINDS } from "../things/catalog.ts";
import { cutsBetween, solidOf, solidOfCarving, solidsOf } from "../things/testing/clearance.ts";
import { Actor } from "./testing/actor.ts";
import { Doll, PARTS } from "./testing/doll.ts";
import { LOOKS } from "./testing/looks.ts";

const SETTLED = 1.2;
const CLOTH_GIVES = 0.03;
const TWO_DOWN_JACKETS = 0.07;
const EXCUSED: Readonly<Record<string, number>> = { tally: 0.11 };
const TURN = Math.PI / 180;
const WAYS = {
  "side by side": { towards: 90, turned: 0 },
  "passing each other": { towards: 90, turned: 180 },
  "face to face": { towards: 0, turned: 180 },
  "in a queue": { towards: 0, turned: 0 },
  "at an angle": { towards: 45, turned: 215 },
  "a shoulder to a chest": { towards: 90, turned: 270 },
} as const;
type Way = keyof typeof WAYS;

const carving = carveThings();
const solidFor = solidsOf((asset) => solidOfCarving(carving[asset]!));

function closestTo(way: Way) {
  const { towards, turned } = WAYS[way];
  const at = (away: number) => ({ x: (Math.sin(towards * TURN) * away) / WORLD_SCALE, y: (Math.cos(towards * TURN) * away) / WORLD_SCALE });
  let away = 0;
  while (distanceToCollider(characterCollider(at(away), turned * TURN), 0, 0) < PLAYER_COLLISION_RADIUS) away += 0.005;
  const { x, y } = at(away);
  return { collider: characterCollider({ x, y }, turned * TURN), place: new THREE.Matrix4().makeRotationY(turned * TURN).setPosition(x * WORLD_SCALE, 0, y * WORLD_SCALE) };
}

function stand(dress: string) {
  const look = LOOKS[dress]!;
  const actor = new Actor(look);
  return { actor, doll: new Doll(look, actor.skeleton) };
}

function settle({ actor }: ReturnType<typeof stand>) {
  for (const _ of actor.play({ pace: 0 }, SETTLED));
}

beforeAll(() => void vi.useFakeTimers({ toFake: ["performance"] }));
afterAll(() => void vi.useRealTimers());

describe("two people as close as they can walk up to each other", () => {
  const dresses = Object.keys(LOOKS);

  it.each(dresses)("do not reach into each other: %s", (dress) => {
    const other = stand(dress);
    settle(other);
    const triangles = other.doll.trianglesIn(new THREE.Matrix4());
    const parts = PARTS.flatMap((part) => (triangles[part].length > 0 ? [{ part, solid: solidOf(triangles[part]) }] : []));
    const wrong = dresses.slice(dresses.indexOf(dress)).flatMap((mine) => {
      const me = stand(mine);
      settle(me);
      return (Object.keys(WAYS) as Way[]).flatMap((way) => {
        const { place } = closestTo(way);
        return parts.flatMap(({ part, solid }) => cutsBetween(solid, place, me.actor.body, me.doll).flatMap(({ side, limb, depth }) => (depth > (dress === "puffer" && mine === "puffer" ? TWO_DOWN_JACKETS : CLOTH_GIVES) ? [`${way}, ${mine}: ${side} ${limb} ${(depth * 100).toFixed(1)} cm in the ${part}`] : [])));
      });
    });
    expect(wrong).toEqual([]);
  }, 60_000);
});

describe("a thing in the hands", () => {
  const other = stand("tee");
  const held = Object.entries(KINDS).filter(([, { carry }]) => carry.type !== "beside");

  it.each(held)("keeps out of the person next to it: %s", (kind, { pieces }) => {
    settle(other);
    const wrong = [false, true].flatMap((isUsed) => (["side by side", "passing each other", "face to face", "in a queue"] as const).flatMap((way) => {
      const { collider, place } = closestTo(way);
      const { actor } = stand("tee");
      actor.walls = [collider];
      actor.hold(`${kind}:one`, isUsed, Number(isUsed));
      settle({ actor, doll: other.doll });
      const { matrix, motion } = actor.bearers.carriageOf("me", `${kind}:one`)!;
      const toOther = place.clone().invert().multiply(matrix);
      return pieces(motion).flatMap(({ asset, matrix: offset }) => (offset && asset !== "water_drop" ? cutsBetween(solidFor(asset), toOther.clone().multiply(offset), other.actor.body, other.doll) : []).flatMap(({ limb, depth }) => (depth > (EXCUSED[kind] ?? CLOTH_GIVES) ? [`${isUsed ? "used" : "held"}, ${way}: ${asset} ${(depth * 100).toFixed(1)} cm in the ${limb}`] : [])));
    }));
    expect(wrong).toEqual([]);
  }, 60_000);
});
