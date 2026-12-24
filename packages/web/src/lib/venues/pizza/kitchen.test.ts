import { describe, expect, it } from "vitest";
import { type Bench, defaultLook, encodeLook } from "@t3-office/protocol";
import { bearerBodyOf, createSkeleton, gaitBodyOf } from "../../people/skeleton.ts";
import type { Guest, LiveRoom, Piece } from "../venue.ts";
import { readFeast } from "./feast.ts";
import { cook, type Mover } from "./kitchen.ts";
import { FLIGHT, FULL, HUGE, readPie, SLICES } from "./pie.ts";

const ROOM = { halfWidth: 3.7, back: -6.4, front: -0.12, height: 2.8, doorX: 2.4, paint: 0, seed: 1 };
const FRAME = 1 / 60;
const TABLEWARE: readonly Piece[] = [{ asset: "turntable", at: [0, 1, 0], turn: 0 }];

function openPizzeria() {
  const notes = new Map<string, Bench>();
  const shown = new Map<Mover, boolean>();
  const skeleton = createSkeleton(encodeLook(defaultLook("Ann")));
  const bearer = bearerBodyOf(gaitBodyOf(skeleton.root, skeleton), skeleton);
  let clock = 1000;
  const live: LiveRoom<Mover> = {
    room: ROOM,
    notes: { read: (name) => notes.get(name) ?? null, write: (name, work) => void notes.set(name, { id: name, work, by: "you", at: clock * 1000 }) },
    show: (name, isShown) => void shown.set(name, isShown),
    bend: (_, bend) => bend(skeleton, bearer),
    inRoom: ({ x, y, z }) => [x, y, z],
    move: () => undefined,
    pose: () => undefined,
    signal: () => undefined,
    shine: () => undefined,
    play: () => undefined,
    offer: () => undefined,
    direct: () => undefined,
    hang: () => undefined,
  };
  const running = cook(live, [-1, 0, -4.7], { table: TABLEWARE, tallies: [] });
  const at = (seat: string): Guest => ({ id: "you", name: "Ann", at: [0, 0, -2], facing: 0, seat, isYou: true });
  const wait = (seconds: number, seat: string, held: readonly string[] = [], frame = FRAME) => {
    for (const until = clock + seconds - frame / 2; clock < until; clock += frame) running.step({ dt: frame, clock, hour: 12, day: 1, guests: [at(seat)], passers: [], held: new Set(held) });
  };
  const tap = (code: string, seat: string, seconds = 0.5) => {
    wait(FRAME, seat, [code]);
    wait(seconds, seat);
  };
  const pie = (place: number) => readPie(notes.get(`pie${place - 1}`)!);
  const throwAndCatch = (place: number, off = 0) => {
    tap("Space", `floor_mat-${place}-1`, FLIGHT - FRAME + off);
    tap("Space", `floor_mat-${place}-1`);
  };
  const feast = () => {
    const bench = notes.get("feast");
    return bench ? readFeast(bench.work) : null;
  };
  return { shown, wait, tap, pie, throwAndCatch, feast };
}

describe("somebody at the marble", () => {
  it("throws dough to its full size, dresses it, bakes it and eats it", () => {
    const { tap, wait, pie, throwAndCatch } = openPizzeria();
    for (let i = 0; i < FULL; i += 1) throwAndCatch(3, 0.13);
    expect(pie(3).size).toBe(FULL);
    tap("KeyF", "floor_mat-3-1");
    tap("KeyF", "floor_mat-3-1");
    tap("KeyA", "floor_mat-3-1");
    tap("KeyF", "floor_mat-3-1");
    expect(pie(3)).toMatchObject({ phase: "oven", toppings: ["sauce", "cheese"] });
    wait(6, "oven_mat-1-1");
    tap("KeyF", "oven_mat-1-1", 6);
    tap("Space", "oven_mat-1-1", 2);
    expect(pie(3)).toMatchObject({ phase: "board", eaten: 0 });
    expect(pie(3).baked).toBeGreaterThan(12);
    for (let bite = 1; bite <= SLICES; bite += 1) {
      tap("Space", "floor_mat-3-1");
      expect(pie(3).eaten).toBe(bite);
    }
    tap("KeyF", "floor_mat-3-1");
    expect(pie(3)).toMatchObject({ phase: "dough", size: 0 });
  });

  it("is served the great pizza for dough caught exactly in time, and gets the table back when it is eaten", () => {
    const { tap, wait, throwAndCatch, feast, shown } = openPizzeria();
    for (let i = 0; i < HUGE; i += 1) {
      expect(feast()).toBeNull();
      throwAndCatch(3);
    }
    expect(feast()).toMatchObject({ count: 1, eaten: 0 });
    wait(3, "floor_mat-3-1");
    expect(shown.get("table0")).toBe(false);
    tap("Space", "floor_mat-3-1");
    expect(feast()!.eaten).toBe(0);
    wait(9, "floor_mat-3-1");
    for (let bite = 0; bite < SLICES; bite += 1) tap("Space", "floor_mat-3-1");
    expect(feast()!.eaten).toBe(SLICES);
    wait(2, "floor_mat-3-1");
    expect(shown.get("table0")).toBe(true);
  });

  it("can always try again: after a late catch, and after a great pizza nobody eats", () => {
    const { wait, pie, throwAndCatch, feast, shown } = openPizzeria();
    for (let i = 0; i < HUGE - 1; i += 1) throwAndCatch(3);
    expect(pie(3).size).toBe(HUGE - 1);
    throwAndCatch(3, 0.13);
    expect(pie(3).size).toBe(0);
    expect(feast()).toBeNull();
    for (const round of [1, 2]) {
      for (let i = 0; i < HUGE; i += 1) throwAndCatch(3);
      expect(feast()!.count).toBe(round);
      wait(160, "floor_mat-3-1", [], 0.5);
      expect(shown.get("table0")).toBe(true);
    }
  });
});
