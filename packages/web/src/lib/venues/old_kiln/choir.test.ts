import type { Bench } from "@t3-office/protocol";
import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { readClay, writeClay } from "../pottery/clay.ts";
import { namePot, NOTE_THROWN, noteFired } from "../pottery/making.ts";
import { formOf } from "../pottery/potter.ts";
import { MISSING, OLD_POTS, PHRASE_SECONDS, songOf } from "../pottery/song.ts";
import type { LyingWare, Ware } from "../../things/wares.ts";
import type { Vec } from "../../world/sculptor.ts";
import { NO_WARES } from "../testing/stubRoom.ts";
import type { Deed, LiveRoom, Room } from "../venue.ts";
import { openChoir } from "./choir.ts";
import { digOldKiln } from "./plan.ts";

const { chambers } = digOldKiln(() => 0);
const ROOM: Room = { halfWidth: 3, back: -34, front: -6, height: 4, deep: 0, doorX: 0, paint: 0, seed: 1, parts: [] };
const FRAME = 1 / 30;
const START = 5_000;
const FIRED = [{ what: noteFired(1, []), at: 0 }];

class Listener {
  heard: Vec[] = [];
  lights: number[] = [];
  deeds: Deed[] = [];
  readonly #running;
  #clock = START;
  held: Ware | null = null;
  standing: readonly LyingWare[] = [];

  constructor(readonly notes: Map<string, Bench>) {
    const ignore = () => undefined;
    const live: LiveRoom = {
      room: ROOM,
      inWorld: new THREE.Matrix4(),
      notes: { read: (note) => notes.get(note) ?? null, write: (note, work) => this.write(note, work) },
      wares: {
        ...NO_WARES,
        held: () => this.held,
        lying: () => this.standing,
        put: (id, at) => {
          [this.held, this.standing] = [null, [{ id, made: FIRED, at }]];
        },
      },
      move: ignore,
      pose: ignore,
      sculpt: () => ignore,
      signal: ignore,
      show: ignore,
      shine: (nth, strength) => {
        this.lights[nth] = strength;
      },
      play: (_, at) => void this.heard.push(at),
      offer: (deed) => void this.deeds.push(deed),
      bend: ignore,
      direct: ignore,
      hang: ignore,
      inRoom: ({ x, y, z }) => [x, y, z],
    };
    this.#running = openChoir(live, chambers, 1);
  }

  write(note: string, work: string): void {
    this.notes.set(note, { id: note, work, by: "ann", at: this.#clock * 1000 });
  }

  listen(seconds: number): void {
    for (const until = this.#clock + seconds; this.#clock < until; this.#clock += FRAME) {
      this.deeds = [];
      this.#running.step({ dt: FRAME, clock: this.#clock, hour: 12, day: 1, guests: [], passers: [], held: new Set() });
    }
  }

  notesFrom(nth: number): number {
    return this.heard.filter((at) => at === chambers[nth]!.niche).length;
  }
}

describe("the old pots", () => {
  it("sing their phrase once when somebody blows across them, light up their own chamber, and grow quiet again", () => {
    const ann = new Listener(new Map());
    ann.listen(1);
    expect(ann.heard).toEqual([]);
    const asleep = [...ann.lights];
    ann.deeds.find(({ at }) => at === chambers[1]!.niche)!.press();
    ann.listen(PHRASE_SECONDS / 2);
    expect(ann.lights[1]).toBeGreaterThan(asleep[1]! * 2);
    expect(ann.lights.toSpliced(1, 1)).toEqual(asleep.toSpliced(1, 1));
    ann.listen(PHRASE_SECONDS * 2);
    expect(ann.notesFrom(1)).toBe(songOf(OLD_POTS[1]!).length);
    expect(ann.heard).toHaveLength(ann.notesFrom(1));
    expect(ann.lights[1]).toBeCloseTo(asleep[1]!);
  });

  it("leave one niche silent until somebody stands a pot there: a wrong one sings its own phrase, the missing one wakes them all", () => {
    const ann = new Listener(new Map());
    const inTheGap = () => ann.deeds.find(({ at }) => at === chambers[MISSING]!.niche);
    ann.listen(1);
    expect(inTheGap()).toBeUndefined();

    ann.held = { id: namePot(OLD_POTS[MISSING]!, 1), made: [{ what: NOTE_THROWN, at: 0 }] };
    ann.listen(1);
    expect(inTheGap()).toBeUndefined();

    ann.held = { id: namePot(formOf(2), 1), made: FIRED };
    ann.listen(1);
    inTheGap()!.press();
    ann.listen(20);
    expect(ann.heard).toEqual([]);
    inTheGap()!.press();
    ann.listen(20);
    expect(ann.heard).toHaveLength(songOf(readClay(writeClay(formOf(2)))).length);

    [ann.heard, ann.standing, ann.held] = [[], [], { id: namePot(OLD_POTS[MISSING]!, 1), made: FIRED }];
    ann.listen(1);
    inTheGap()!.press();
    ann.listen(PHRASE_SECONDS * (OLD_POTS.length + 1));
    for (let nth = 0; nth < OLD_POTS.length; nth += 1) expect(ann.notesFrom(nth)).toBeGreaterThan(2);
  });

  it("keep the song when somebody takes the missing pot away again", () => {
    const ann = new Listener(new Map());
    ann.write("gap", writeClay(OLD_POTS[MISSING]!));
    ann.listen(60);
    expect(ann.deeds.filter(({ verb }) => verb === "Blow across it")).toHaveLength(OLD_POTS.length);
  });

  it("sing one after the other and then all together when the song is whole, and the light stays", () => {
    const ann = new Listener(new Map());
    ann.listen(1);
    const [dark] = ann.lights;
    ann.write("gap", writeClay(OLD_POTS[MISSING]!));
    for (let nth = 0; nth < OLD_POTS.length; nth += 1) {
      ann.heard = [];
      ann.listen(PHRASE_SECONDS);
      expect(ann.notesFrom(nth)).toBeGreaterThan(ann.heard.length - 3);
      expect(ann.lights.filter((light) => light > dark! * 2)).toHaveLength(nth + 1);
    }
    ann.heard = [];
    ann.listen(PHRASE_SECONDS + 5);
    for (let nth = 0; nth < OLD_POTS.length; nth += 1) expect(ann.notesFrom(nth)).toBeGreaterThan(2);
    ann.heard = [];
    ann.listen(20);
    expect(ann.heard).toEqual([]);
    for (const light of ann.lights) expect(light).toBeGreaterThan(dark! * 2);
  });
});
