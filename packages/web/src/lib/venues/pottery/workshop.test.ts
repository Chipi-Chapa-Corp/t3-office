import type { Bench } from "@t3-office/protocol";
import * as THREE from "three";
import { describe, expect, it } from "vitest";
import type { Vec } from "../../world/sculptor.ts";
import type { Kit } from "../../world/kitMesh.ts";
import type { Deed, Guest, LiveRoom, Piece, Ring, Room } from "../venue.ts";
import { LUMP_OF_CLAY } from "./clay.ts";
import { DOOR } from "./firing.ts";
import { FIRING } from "./making.ts";
import { BESIDE_THE_WHEELS, SHOP_ROOM, WHEELS } from "./sizes.ts";
import { songOf } from "./song.ts";
import { type Moving, openWorkshop } from "./workshop.ts";
import { NO_WARES } from "../testing/stubRoom.ts";

const ROOM: Room = { ...SHOP_ROOM, deep: 0, doorX: 2.3, paint: 0, seed: 1, parts: [] };
const FRAME = 1 / 30;
const START = 10_000;

class Watcher {
  readonly clays: Kit[] = [];
  readonly moved = new Map<Moving, Piece>();
  keeperAt: Vec = [0, 0, 0];
  fire = 0;
  deeds: Deed[] = [];
  heard: Ring[] = [];
  readonly #notes: Map<string, Bench>;
  readonly #name: string;
  readonly #running;
  #clock = START;

  constructor(notes: Map<string, Bench>, name: string) {
    this.#notes = notes;
    this.#name = name;
    const ignore = () => undefined;
    const live: LiveRoom<Moving> = {
      room: ROOM,
      inWorld: new THREE.Matrix4(),
      wares: NO_WARES,
      notes: { read: (note) => notes.get(note) ?? null, write: (note, work) => void notes.set(note, { id: note, work, by: name, at: this.#clock * 1000 }) },
      isTaken: () => false,
      move: (mover, piece) => void this.moved.set(mover, piece),
      pose: ignore,
      sculpt: (kit) => {
        this.clays.push(kit);
        return ignore;
      },
      signal: ignore,
      show: ignore,
      shine: (_, strength) => {
        this.fire = strength;
      },
      play: (ring) => void this.heard.push(ring),
      offer: (deed) => void this.deeds.push(deed),
      bend: ignore,
      direct: (at) => {
        this.keeperAt = at;
      },
      hang: ignore, cast: ignore, prepare: ignore, noteFrom: () => null, enter: ignore,
      inRoom: ({ x, y, z }) => [x, y, z],
    };
    this.#running = openWorkshop(live, { nth: 0, strength: 5 }, { tubs: [], racks: [] });
  }

  see(clock: number, seats: Readonly<Record<string, string>> = {}, keys: readonly string[] = []): void {
    this.#clock = clock;
    this.deeds = [];
    const guests = Object.entries(seats).map(([id, seat]): Guest => ({ id, name: id, seat, at: WHEELS[0]!, facing: 0, isYou: id === this.#name }));
    this.#running.step({ dt: FRAME, clock, hour: 12, day: 1, guests, passers: [], away: [], held: new Set(keys) });
  }

  widthOfClay(wheel: number): number {
    const position = this.clays[wheel]!.geometry.getAttribute("position");
    return Math.max(...Array.from({ length: position.count }, (_, i) => position.getX(i)));
  }

  get isKeeperAtTheWheel(): boolean {
    return this.keeperAt[0] === WHEELS[0]![0];
  }
}

describe("the pottery", () => {
  it("shows everybody the pot somebody throws, and leaves it on the wheel when they get up", () => {
    const notes = new Map<string, Bench>();
    const [ann, bob] = [new Watcher(notes, "ann"), new Watcher(notes, "bob")];
    const seats = { ann: "wheel-2-1" };
    ann.see(START, seats);
    const lump = ann.widthOfClay(1);
    for (let i = 1; i <= 90; i += 1) for (const watcher of [ann, bob]) watcher.see(START + i * FRAME, seats, ["KeyD"]);
    expect(ann.widthOfClay(1)).toBeGreaterThan(lump * 1.2);
    for (let i = 91; i <= 180; i += 1) for (const watcher of [ann, bob]) watcher.see(START + i * FRAME);
    expect(Math.abs(bob.widthOfClay(1) / ann.widthOfClay(1) - 1)).toBeLessThan(0.03);

    const cleo = new Watcher(notes, "cleo");
    for (let i = 181; i <= 270; i += 1) cleo.see(START + i * FRAME);
    expect(Math.abs(cleo.widthOfClay(1) / ann.widthOfClay(1) - 1)).toBeLessThan(0.03);
  });

  it("gives you new clay when you spoiled yours", () => {
    const ann = new Watcher(new Map(), "ann");
    const seats = { ann: "wheel-2-1" };
    ann.see(START, seats);
    const lump = ann.widthOfClay(1);
    for (let i = 1; i <= 60; i += 1) ann.see(START + i * FRAME, seats, ["KeyD"]);
    ann.see(START + 3, seats, ["Space"]);
    expect(ann.widthOfClay(1)).toBe(lump);
  });

  it("has a potter who hands you the wheel, watches, and works again when you are long gone", () => {
    const ann = new Watcher(new Map(), "ann");
    ann.see(START);
    expect(ann.isKeeperAtTheWheel).toBe(true);
    ann.see(START + 1, { ann: "wheel-1-1" }, ["KeyD"]);
    expect(ann.keeperAt).toEqual(BESIDE_THE_WHEELS);
    ann.see(START + 10);
    expect(ann.isKeeperAtTheWheel).toBe(false);
    ann.see(START + 200);
    expect(ann.isKeeperAtTheWheel).toBe(true);
  });

  it("lets everybody hear the song of the pot you hold a finger on, once, note by note", () => {
    const notes = new Map<string, Bench>();
    const [ann, bob] = [new Watcher(notes, "ann"), new Watcher(notes, "bob")];
    const seats = { ann: "wheel-1-1" };
    for (const watcher of [ann, bob]) watcher.see(START, seats);
    for (const watcher of [ann, bob]) watcher.heard = [];
    ann.see(START, seats, ["KeyQ"]);
    for (let i = 1; i < 150; i += 1) for (const watcher of [ann, bob]) watcher.see(START + i * FRAME, seats);
    expect(ann.heard).toHaveLength(songOf(LUMP_OF_CLAY).length);
    expect(bob.heard).toHaveLength(songOf(LUMP_OF_CLAY).length);
  });

  it("shuts the kiln, burns, and opens it again without anybody waiting for it", () => {
    const [notes, now] = [new Map<string, Bench>(), START];
    const [ann, bob] = [new Watcher(notes, "ann"), new Watcher(notes, "bob")];
    ann.see(now);
    expect(ann.moved.get("kilnDoor")!.turn).toBe(DOOR.open);
    ann.deeds[0]!.press();
    for (const watcher of [ann, bob]) {
      watcher.see(now + 10);
      expect(watcher.moved.get("kilnDoor")!.turn).toBe(DOOR.shut);
      expect(watcher.fire).toBeGreaterThan(2);
      expect(watcher.deeds).toEqual([]);
      watcher.see(now + FIRING / 1000 + 60);
      expect(watcher.moved.get("kilnDoor")!.turn).toBe(DOOR.open);
      expect(watcher.fire).toBe(0);
      expect(watcher.deeds).toHaveLength(1);
    }
  });
});
