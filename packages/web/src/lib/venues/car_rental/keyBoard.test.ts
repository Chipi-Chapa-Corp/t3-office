import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { FOR_HIRE, keyOf } from "../../motoring/hire.ts";
import { ARM_REACH } from "../../things/goods.ts";
import type { LiveRoom, Moment, Room } from "../venue.ts";
import rental from "./venue.ts";

const ROOM: Room = { halfWidth: 3.84, back: -6.84, front: -0.3, height: 2.81, deep: 0.5, doorX: -0.95, paint: 0x2f5d74, seed: 1, parts: [] };
const MOMENT: Moment = { dt: 1 / 60, clock: 0, hour: 15.5, day: 1, guests: [], passers: [], held: new Set() };
const { pieces, moving } = rental.furnish(ROOM);

function watchBulbs(taken: readonly string[]): string[] {
  const ignore = () => undefined;
  const lit = new Set<string>();
  const room: LiveRoom = {
    room: ROOM,
    inWorld: new THREE.Matrix4(),
    notes: { read: () => null, write: ignore },
    isTaken: (asset) => taken.includes(asset),
    signal: (name, _, state) => void (state > 0 && name.startsWith("bulb") && lit.add(name)),
    inRoom: ({ x, y, z }) => [x, y, z],
    sculpt: () => ignore,
    move: ignore, pose: ignore, show: ignore, shine: ignore, play: ignore, offer: ignore, bend: ignore, direct: ignore, hang: ignore,
  };
  const running = rental.run(room);
  for (let clock = 0; clock < 3; clock += 0.1) running.step({ ...MOMENT, clock });
  return [...lit];
}

describe("the key board", () => {
  it("has one key for every car on hire, painted like the car and low enough to take", () => {
    const keys = pieces.filter(({ asset }) => asset.startsWith("key_") && asset !== "key_board" && asset !== "key_chains");
    expect(keys.map(({ asset, tint }) => [asset, tint])).toEqual(FOR_HIRE.map((car) => [keyOf(car), car.paint]));
    for (const { at } of keys) expect(at[1]).toBeLessThan(ARM_REACH);
  });

  it("hangs the enormous key where a hand reaches it, though no hook of the board is meant for it", () => {
    const sign = pieces.find(({ asset }) => asset === "winding_key")!;
    expect(sign.at[1]).toBeLessThan(ARM_REACH);
    expect(Object.keys(moving).filter((name) => name.startsWith("bulb"))).toHaveLength(FOR_HIRE.length);
  });

  it("blinks at the hook whose key is out, and at no other", () => {
    expect(watchBulbs([])).toEqual([]);
    expect(watchBulbs([keyOf(FOR_HIRE[2])])).toEqual(["bulb2"]);
  });
});
