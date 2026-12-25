import type { Bench } from "@t3-office/protocol";
import * as THREE from "three";
import { beforeAll, describe, expect, it, vi } from "vitest";
import type { Deed, Guest, LiveRoom, Moment, Room, Running } from "../venue.ts";
import { ALLEY } from "./alley.ts";
import { RACK_OUT } from "./furnish.ts";
import { FOUL_LINE, HALL, LANES, PAIRS } from "./hall.ts";
import { NO_WARES } from "../testing/stubRoom.ts";

const ROOM: Room = { ...HALL, deep: 0.5, doorX: -2.3, paint: 0, seed: 1, parts: [{ quad: { x0: -HALL.halfWidth, x1: HALL.halfWidth, z0: HALL.back, z1: HALL.front }, low: 0, high: HALL.height }] };
const FRAME = 1 / 60;

class Client {
  readonly pins = new Map<string, THREE.Matrix4>();
  readonly #id: string;
  readonly #running: Running;
  deeds: Deed[] = [];

  constructor(id: string, notes: Map<string, Bench>, now: () => number) {
    this.#id = id;
    const ignore = () => undefined;
    const room: LiveRoom = {
      room: ROOM,
      inWorld: new THREE.Matrix4(),
      wares: NO_WARES,
      notes: { read: (name) => notes.get(name) ?? null, write: (name, work) => void (work ? notes.set(name, { id: name, work, by: id, at: now() * 1000 }) : notes.delete(name)) },
      pose: (name, place) => void (name.startsWith("pin") && this.pins.set(name, place.clone())),
      offer: (deed) => void this.deeds.push(deed),
      inRoom: ({ x, y, z }) => [x, y, z],
      sculpt: () => ignore,
      isTaken: () => false,
      move: ignore, signal: ignore, show: ignore, shine: ignore, play: ignore, bend: ignore, direct: ignore, hang: ignore, cast: ignore, prepare: ignore, noteFrom: () => null, enter: ignore,
    };
    this.#running = ALLEY.run(room);
  }

  step(clock: number, guests: readonly Omit<Guest, "isYou">[]): void {
    this.deeds = [];
    const moment: Moment = { dt: FRAME, clock, hour: 12, day: 1, held: new Set(), passers: [], away: [], guests: guests.map((guest) => ({ ...guest, isYou: guest.id === this.#id })) };
    this.#running.step(moment);
  }

  get verbs(): string[] {
    return this.deeds.map(({ verb }) => verb);
  }

  press(verb: string, across: number): void {
    this.deeds.filter((deed) => deed.verb === verb).toSorted((a, b) => Math.abs(a.at[0] - across) - Math.abs(b.at[0] - across))[0]!.press();
  }
}

class Evening {
  readonly notes = new Map<string, Bench>();
  readonly ann = new Client("ann", this.notes, () => this.clock);
  readonly bob = new Client("bob", this.notes, () => this.clock);
  readonly spots = { ann: [LANES[3]!, 0, RACK_OUT] as [number, number, number], bob: [LANES[3]!, 0, RACK_OUT + 2] as [number, number, number] };
  clock = 5000;

  wait(seconds: number): void {
    for (const until = this.clock + seconds; this.clock < until; this.clock += FRAME) {
      const guests = (["ann", "bob"] as const).map((id) => ({ id, name: id, at: [...this.spots[id]] as const, facing: 0, seat: null }));
      this.ann.step(this.clock, guests);
      this.bob.step(this.clock, guests);
    }
  }

  throwAs(id: "ann" | "bob"): void {
    this.spots[id][2] = RACK_OUT;
    this.wait(0.1);
    this[id].press("Take the heavy ball", LANES[3]!);
    this.spots[id][2] = FOUL_LINE + 0.4;
    this.wait(0.1);
    this[id].press("Swing", LANES[3]!);
    this.wait(1.08);
    this[id].press("Let go", LANES[3]!);
  }
}

describe("an evening at the alley", () => {
  beforeAll(() => {
    const pen = new Proxy({}, { get: () => () => ({ addColorStop: () => undefined }), set: () => true });
    vi.stubGlobal("document", { createElement: () => ({ getContext: () => pen }) });
  });

  it("lets somebody take a ball, swing and let go, and everybody sees the same pins fall", () => {
    const evening = new Evening();
    evening.throwAs("ann");
    evening.wait(4);
    const [hers, his] = [evening.ann.pins, evening.bob.pins];
    expect([...his.keys()]).toHaveLength(40);
    for (const [name, place] of hers) expect(his.get(name)!.elements, name).toEqual(place.elements);
    const lying = [...hers].filter(([name, place]) => name.startsWith("pin-3") && place.elements[5]! < 0.7);
    expect(lying.length).toBeGreaterThan(5);
  });

  it("gives the lane to nobody else while a ball is in the hand, and takes the ball back", () => {
    const evening = new Evening();
    evening.wait(0.1);
    evening.ann.press("Take the light ball", LANES[3]!);
    evening.spots.ann[0] = PAIRS[1]! + 0.6;
    evening.wait(0.1);
    expect(evening.ann.verbs).toEqual(["Put the ball back"]);
    expect(evening.notes.size).toBe(1);
    evening.bob.press("Take the middle ball", LANES[3]!);
    evening.wait(0.1);
    expect([...evening.notes.values()].map(({ by }) => by)).toEqual(["ann", "bob"]);
    evening.ann.press("Put the ball back", 0);
    evening.wait(0.1);
    expect([...evening.notes.values()].map(({ by }) => by)).toEqual(["bob"]);
  });

  it("lets go at the foul line at the latest", () => {
    const evening = new Evening();
    evening.wait(0.1);
    evening.ann.press("Take the heavy ball", LANES[3]!);
    evening.spots.ann[2] = FOUL_LINE + 0.4;
    evening.wait(0.1);
    evening.ann.press("Swing", 0);
    evening.wait(0.9);
    expect(evening.notes.has("lane-3-0")).toBe(false);
    evening.spots.ann[2] = FOUL_LINE - 0.05;
    evening.wait(0.05);
    expect(evening.notes.has("lane-3-0")).toBe(true);
  });

  it("lets go by itself when the arm is all the way up", () => {
    const evening = new Evening();
    evening.wait(0.1);
    evening.ann.press("Take the heavy ball", LANES[3]!);
    evening.spots.ann[2] = FOUL_LINE + 0.4;
    evening.wait(0.1);
    evening.ann.press("Swing", 0);
    evening.wait(1.6);
    expect(evening.notes.has("lane-3-0")).toBe(true);
  });
});
