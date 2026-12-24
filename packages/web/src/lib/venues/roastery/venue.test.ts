import { type Bench, defaultLook, encodeLook } from "@t3-office/protocol";
import { describe, expect, it } from "vitest";
import { bearerBodyOf, createSkeleton, gaitBodyOf } from "../../people/skeleton.ts";
import { ROOM, stubRoom } from "../testing/stubRoom.ts";
import type { Guest, LiveRoom, Piece, Room } from "../venue.ts";
import { POURS, readCup, SIPS } from "./cup.ts";
import { degreeAt, type Line, LINES, readBatch } from "./roast.ts";
import venue from "./venue.ts";

type Mover = keyof ReturnType<typeof venue.furnish>["moving"];

const FRAME = 1 / 60;
const ROASTERY: Room = { ...ROOM, halfWidth: 4.04, back: -13.84, parts: [{ x0: -4.04, x1: 4.04, z0: -13.84, z1: ROOM.front }] };

function openRoastery() {
  const notes = new Map<string, Bench>();
  const shown = new Map<Mover, boolean>();
  const placed = new Map<Mover, Piece>();
  const shining = new Map<number, number>();
  const skeleton = createSkeleton(encodeLook(defaultLook("Ann")));
  const bearer = bearerBodyOf(gaitBodyOf(skeleton.root, skeleton), skeleton);
  let clock = 1_766_620_000;
  const live: LiveRoom<Mover> = {
    ...stubRoom<Mover>(ROASTERY),
    notes: { read: (name) => notes.get(name) ?? null, write: (name, work) => void notes.set(name, { id: name, work, by: "you", at: clock * 1000 }) },
    show: (name, isShown) => void shown.set(name, isShown),
    move: (name, piece) => void placed.set(name, piece),
    shine: (light, strength) => void shining.set(light, strength),
    bend: (_, bend) => bend(skeleton, bearer),
  };
  const running = venue.run(live);
  const wait = (seconds: number, seat: string, held: readonly string[] = []) => {
    const you: Guest = { id: "you", name: "Ann", at: [0, 0, -2], facing: 0, seat, isYou: true };
    for (const until = clock + seconds - FRAME / 2; clock < until; clock += FRAME) running.step({ dt: FRAME, clock, hour: 12, day: 1, guests: [you], passers: [], held: new Set(held) });
  };
  const tap = (code: string, seat: string, seconds = 0.2) => {
    wait(FRAME, seat, [code]);
    wait(seconds, seat);
  };
  const follow = (line: Line, late: number) => {
    const seat = "operator_mat-1-1";
    tap("Space", seat);
    const since = clock;
    let level = 2;
    for (const change of LINES[line].changes) {
      wait(Math.max(0, since + change.at + late - clock), seat);
      for (; level !== change.level; level += Math.sign(change.level - level)) tap(change.level > level ? "KeyD" : "KeyA", seat, 0.15);
    }
    wait(since + LINES[line].drops - clock, seat);
    tap("Space", seat, 6);
  };
  return { notes, shown, placed, shining, wait, tap, follow };
}

describe("somebody at the roaster", () => {
  it("roasts beans that come out as dark as they were roasted", () => {
    const { follow, notes, shown, placed } = openRoastery();
    follow("house", 0.4);
    const batch = readBatch(notes.get("batch")!);
    expect(degreeAt(batch, batch.dropped!)).toBeCloseTo(1, 0);
    const brown = placed.get("tray_beans")!.tint;
    follow("ridge", 5);
    expect(placed.get("tray_beans")!.tint).not.toBe(brown);
    expect(shown.get("tray_beans")).toBe(true);
  });

  it("opens the shutter for the line on the photograph and for no other, and again whenever it is drawn", () => {
    const { follow, notes, shown, shining, wait } = openRoastery();
    follow("house", 0.3);
    follow("ridge", 4);
    expect(notes.has("dawn")).toBe(false);
    expect(shown.get("slat3")).toBe(true);
    expect(shown.get("sprout0")).toBe(false);
    follow("ridge", 0.6);
    expect(notes.get("dawn")!.work).toBe("1");
    wait(30, "farm_bench-1-1");
    expect([shown.get("slat3"), shown.get("sky"), shown.get("sprout0"), shown.get("sprout1")]).toEqual([false, true, true, false]);
    expect(shining.get(3)!).toBeGreaterThan(1);
    wait(80, "farm_bench-1-1");
    expect([shown.get("slat3"), shown.get("sky"), shown.get("sprout0")]).toEqual([true, false, true]);
    follow("ridge", 0.2);
    expect(notes.get("dawn")!.work).toBe("2");
  });
});

describe("somebody at the bar", () => {
  it("pours a cup in four rounds, drinks it, and starts another", () => {
    const { tap, notes, shown, placed } = openRoastery();
    const cup = () => readCup(notes.get("cup0")!);
    for (let i = 1; i <= POURS; i += 1) {
      tap("Space", "stool-1-1", 3.4);
      expect(cup()).toMatchObject({ pours: i, sips: 0 });
    }
    const full = placed.get("coffee0")!.at[1];
    for (let i = 1; i <= SIPS; i += 1) {
      tap("Space", "stool-1-1", 2);
      expect(cup()).toMatchObject({ pours: POURS, sips: i });
      if (i === 2) expect(placed.get("coffee0")!.at[1]).toBeLessThan(full);
    }
    expect(shown.get("coffee0")).toBe(false);
    tap("Space", "stool-1-1", 3);
    expect(cup()).toMatchObject({ pours: 1, sips: 0 });
  });

  it("lifts the cup off the bar to drink and puts it back", () => {
    const { tap, wait, placed } = openRoastery();
    for (let i = 0; i < POURS; i += 1) tap("Space", "stool-2-1", 3.4);
    const home = placed.get("cup1")!.at;
    tap("Space", "stool-2-1", 0.8);
    expect(Math.hypot(...placed.get("cup1")!.at.map((part, axis) => part - home[axis]!))).toBeGreaterThan(0.1);
    wait(3, "stool-2-1");
    expect(placed.get("cup1")!.at).toEqual(home);
  });
});
