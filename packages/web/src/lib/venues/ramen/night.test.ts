import * as THREE from "three";
import { describe, expect, it } from "vitest";
import type { Bench } from "@t3-office/protocol";
import type { KeeperPose } from "../../world/keeper.ts";
import type { Guest, LiveRoom, Piece } from "../venue.ts";
import { LANTERN } from "./counter.ts";
import { type Item, type Meal, writeMeal } from "./meal.ts";
import { NIGHT, writeMoons } from "./moon.ts";
import { nightfall, type NightMover } from "./night.ts";

const ROOM = { halfWidth: 4.1, back: -6.4, front: -0.12, height: 2.8, deep: 0.5, doorX: -2.9, paint: 0, seed: 1, parts: [{ x0: -4.1, x1: 4.1, z0: -6.4, z1: -0.12 }] };
const TABLET: Piece = { asset: "tablet_egg", at: [0, 2, -6] };
const guest: Guest = { id: "you", name: "Ann", at: [0, 0, -2], facing: 0, seat: "stool-1-0", isYou: true };

function openNight() {
  const notes = new Map<string, Bench>();
  const [states, shown, placed, lights] = [new Map<string, number>(), new Map<string, boolean>(), new Map<string, Piece>(), [0, 0]];
  let [clock, played, bow] = [1000, 0, null as KeeperPose | null];
  const live: LiveRoom<NightMover | `lantern${number}`> = {
    room: ROOM,
    inWorld: new THREE.Matrix4(),
    sculpt: () => () => undefined,
    notes: { read: (name) => notes.get(name) ?? null, write: () => undefined },
    isTaken: () => false,
    move: (name, piece) => void placed.set(name, piece),
    show: (name, isShown) => void shown.set(name, isShown),
    signal: (name, _, state) => void states.set(name, state),
    shine: (light, strength) => void (lights[light] = strength),
    play: () => void (played += 1),
    direct: (_, pose) => void (bow = pose),
    offer: () => undefined,
    pose: () => undefined,
    bend: () => undefined,
    hang: () => undefined,
    inRoom: ({ x, y, z }) => [x, y, z],
  };
  const step = nightfall(live, { lanterns: 8, tablets: [TABLET, TABLET], keeper: [0, 0, -3.7], lamps: [{ strength: 4 }, { strength: 2 }] });
  const wait = (seconds: number, guests: readonly Guest[]) => {
    for (const until = clock + seconds; clock < until; clock += 0.05) step(guests, clock, 0.05);
  };
  const tell = (id: string, work: string) => void notes.set(id, { id, work, by: "you", at: clock * 1000 });
  const fill = (items: readonly Item[], mouthfuls = 0) => tell("bowl0", writeMeal({ bowl: 0, items, mouthfuls } satisfies Meal));
  const moons = () => [...states.values()].filter((state) => state === LANTERN.moon).length;
  return { wait, fill, tell, moons, lights, shown, placed, played: () => played, bow: () => bow };
}

describe("the ramen bar", () => {
  it("turns two more lanterns into moons with every sign read right, and all back with a wrong one", () => {
    const { wait, fill, moons, played } = openNight();
    wait(0.1, [guest]);
    const signs: readonly Item[] = ["miso", "noodles", "seaweed", "egg"];
    expect(moons()).toBe(0);
    for (let read = 1; read <= signs.length; read += 1) {
      const before = played();
      fill(signs.slice(0, read));
      wait(5, [guest]);
      expect(moons()).toBe(read * 2);
      expect(played()).toBeGreaterThan(before);
    }
    fill(["miso", "noodles", "pork"]);
    wait(1, [guest]);
    expect(moons()).toBe(0);
  });

  it("makes the cook bow for the whole bowl, and leaves no trace when the guest walks out", () => {
    const { wait, fill, moons, bow } = openNight();
    fill(["miso", "noodles", "seaweed", "egg"]);
    wait(3, [guest]);
    expect(bow()!.headPitch).toBeGreaterThan(0.5);
    wait(1, []);
    expect(moons()).toBe(0);
  });

  it("goes dark under a moon and stars for everybody inside, then it is an ordinary evening again with one more blue tablet", () => {
    const { wait, tell, moons, lights, shown, placed } = openNight();
    wait(0.1, []);
    tell("moons", writeMoons({ count: 1, seat: 4 }));
    wait(NIGHT.seconds / 2, []);
    expect([moons(), shown.get("risen_moon"), shown.get("star3")]).toEqual([8, true, true]);
    expect(lights[0]).toBeLessThan(1);
    wait(NIGHT.seconds, []);
    expect([moons(), shown.get("risen_moon"), shown.get("star3")]).toEqual([0, false, false]);
    expect(lights[0]).toBeGreaterThan(3.9);
    expect(placed.get("tablet0")!.tint).toBeDefined();
    expect(placed.has("tablet1")).toBe(false);
  });
});
