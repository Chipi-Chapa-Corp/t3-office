import { type Deed as Told, WORLD_SCALE } from "@t3-office/protocol";
import { describe, expect, it } from "vitest";
import { bakeVenue } from "../../../../../bake/bakeVenue.ts";
import { ColliderField } from "../../../colliderField.ts";
import { resolveCircleCollisions } from "../../../collisions.ts";
import type { Companion, Figure, LiveElsewhere, Setting } from "../../../elsewhere/elsewhere.ts";
import { collideBlock, STANCE } from "../../../elsewhere/livingElsewhere.ts";
import { PLAYER_COLLISION_RADIUS } from "../../../playerMotion.ts";
import { type FloorPiece, Floors, type Foothold } from "../../../world/floors.ts";
import { openParcel } from "../../../world/parcel.ts";
import type { Vec } from "../../../world/sculptor.ts";
import { collidePieces } from "../../livingVenue.ts";
import type { Deed, Piece, VenuePack } from "../../venue.ts";
import { onCounter, RING } from "../sizes.ts";
import { grown, shrunk } from "./growth.ts";
import { MODELS } from "./models.ts";
import place from "./place.ts";
import { BOWL, BUBBLE, BUBBLE_FLOOR, BUBBLE_FOOT, bubbleUp, CLIMB, CRICKET_HOME, HOME, intoHome, isHome, LANDING, MORTAR_FOOT, outOfHome, RAMP_WAY, START, THIMBLE } from "./sizes.ts";
import { DEEDS, LAPS } from "./waking.ts";

const EVERYWHERE = { x0: -400, x1: 400, z0: -400, z1: 400 };
const PACE = 0.06;
const setting: Setting = place.furnish();
const { solids } = openParcel<VenuePack>(bakeVenue(MODELS));
const field = new ColliderField([...setting.walls.map(collideBlock), ...collidePieces(STANCE, setting.pieces, solids)]);
const floors = new Floors([], () => 0);
floors.stand({ ...STANCE, pits: [EVERYWHERE], pieces: [...setting.floors, BUBBLE_FLOOR] });

const standAt = ([across, up, out]: Vec): Foothold => ({ x: STANCE.x + across, z: STANCE.z + out, floor: floors.under(STANCE.x + across, up + 0.2, STANCE.z + out, 0).floor });

function walk(from: Foothold, way: readonly Vec[], clock = 0): Foothold {
  let at = from;
  for (const [across, , out] of way) {
    const goal = { x: STANCE.x + across, z: STANCE.z + out };
    for (let left = Math.hypot(goal.x - at.x, goal.z - at.z), tries = 0; left > PACE && tries < 900; tries += 1) {
      const [x, z] = [at.x + ((goal.x - at.x) / left) * PACE, at.z + ((goal.z - at.z) / left) * PACE];
      const free = resolveCircleCollisions(x / WORLD_SCALE, z / WORLD_SCALE, PLAYER_COLLISION_RADIUS, field.around(x / WORLD_SCALE, z / WORLD_SCALE), floors.riseOf(at, clock));
      at = floors.walk(at, { x: free.x * WORLD_SCALE, z: free.y * WORLD_SCALE }, clock);
      left = Math.hypot(goal.x - at.x, goal.z - at.z);
    }
  }
  return at;
}

const missedBy = (at: Foothold, [across, up, out]: Vec, clock = 0): number => Math.hypot(at.x - STANCE.x - across, floors.levelOf(at, clock) - up, at.z - STANCE.z - out);
const onRing = (from: number, to: number, reach: number): Vec[] => Array.from({ length: 40 }, (_, i) => {
  const angle = from + ((to - from) * (i + 1)) / 40;
  return [Math.sin(angle) * reach, 0, Math.cos(angle) * reach];
});

describe("the way up", () => {
  it("leads all the way round the counter", () => {
    const once = walk(standAt(START), onRing(0, Math.PI * 2, 17.6));
    expect(missedBy(once, [0, 0, 17.6])).toBeLessThan(0.3);
  });

  it("leads up the ruler, over the rim into the mortar, and out again", () => {
    const start = standAt(RAMP_WAY[0]);
    const inside = walk(start, [RAMP_WAY[1], RAMP_WAY[2], [MORTAR_FOOT[0], 0, MORTAR_FOOT[2]]]);
    expect(missedBy(inside, [MORTAR_FOOT[0], BOWL.floor, MORTAR_FOOT[2]])).toBeLessThan(0.3);
    const outside = walk(inside, [RAMP_WAY[2], RAMP_WAY[1], RAMP_WAY[0]]);
    expect(missedBy(outside, RAMP_WAY[0])).toBeLessThan(0.3);
  });

  it("leads from the bubble at its highest through the whole coil into the kettle, and down again", () => {
    const highest = BUBBLE.stays + BUBBLE.rises + BUBBLE.waits / 2;
    const level = BUBBLE.foot + bubbleUp(highest);
    expect(level).toBeCloseTo(LANDING[0][1]);
    const aboard = { x: STANCE.x + BUBBLE_FOOT[0], z: STANCE.z + BUBBLE_FOOT[2], floor: setting.floors.length + 1 };
    const up = CLIMB.filter((_, i) => i % 5 === 0);
    const inside = walk(aboard, up, highest);
    expect(floors.levelOf(inside, highest)).toBeCloseTo(HOME.up, 1);
    const landed = walk(inside, up.toReversed(), highest);
    expect(floors.levelOf(landed, highest)).toBeCloseTo(LANDING[0][1], 1);
  });

  it("cannot be reached without the bubble", () => {
    const reach = walk(standAt(START), [BUBBLE_FOOT, LANDING[1], CLIMB[200]!]);
    expect(floors.levelOf(reach, 0)).toBeLessThan(1);
  });
});

describe("the two sizes", () => {
  it("fit into each other: the counter in the kettle stands where the kettle's own counter stands", () => {
    const spot: Vec = [1.1, 0, 3.2];
    for (const [a, b] of [[shrunk(grown(spot)), spot], [outOfHome(intoHome(spot)), spot]] as const) a.forEach((value, axis) => expect(value).toBeCloseTo(b[axis]!));
    expect(grown(onCounter(0))[1]).toBe(0);
    expect(intoHome([0, 0, 0])[1]).toBeCloseTo(HOME.up + RING.top);
    expect(isHome(intoHome(grown([0, 0, RING.out])))).toBe(true);
  });
});

class Night {
  clock = 5000;
  told: Told[] = [];
  bubble: FloorPiece | null = null;
  hasLeft = false;
  readonly seen = new Map<string, Piece>(Object.entries(setting.moving));
  readonly cast = new Map<string, Figure>();
  deeds: Deed[] = [];
  readonly #running: ReturnType<typeof place.run>;

  constructor() {
    const ignore = () => undefined;
    const live: LiveElsewhere = {
      copy: "7",
      brief: "",
      log: {
        read: () => this.told,
        tell: (what) => void (this.told = [...this.told, { who: "ann", what, at: this.clock * 1000 }]),
        restart: () => void (this.told = []),
      },
      notes: { read: () => null, write: ignore },
      move: (name, piece) => void this.seen.set(name, piece),
      lay: (_, piece) => void (this.bubble = piece),
      offer: (deed) => void this.deeds.push(deed),
      cast: (key, figure) => void (figure ? this.cast.set(key, figure) : this.cast.delete(key)),
      leave: () => void (this.hasLeft = true),
      inRoom: ({ x, y, z }) => [x, y, z],
      pose: ignore, signal: ignore, show: ignore, shine: ignore, play: ignore, bend: ignore, bar: ignore, sing: ignore, breathe: ignore, wake: ignore, rest: ignore, shift: ignore, become: ignore, go: ignore,
    };
    this.#running = place.run(live);
  }

  spend(seconds: number, whereabouts: (since: number) => Vec, isRunning = false): void {
    const dt = 0.05;
    for (let since = 0; since < seconds; since += dt) {
      this.clock += dt;
      this.deeds = [];
      const guest: Companion = { id: "ann", name: "Ann", at: whereabouts(since), facing: 0, turn: 0, speed: isRunning ? 5 : 0, seat: null, isYou: true };
      this.#running.step({ dt, clock: this.clock, hour: 22, day: 0, guests: [guest], held: new Set(), beat: 0, overhead: [], upstairs: [] });
    }
  }

  listen = (): void => this.spend(6, () => [CRICKET_HOME[0] * 0.85, 0, CRICKET_HOME[2] * 0.85]);
  grind = (): void => this.spend(3.2 * LAPS, (since) => [MORTAR_FOOT[0] + Math.sin(since * 2.1) * 2.2, BOWL.floor, MORTAR_FOOT[2] + Math.cos(since * 2.1) * 2.2], true);
  tip = (): void => {
    this.spend(0.1, () => THIMBLE);
    this.deeds.find(({ verb }) => verb === "Tip the thimble")!.press();
    this.spend(0.1, () => START);
  };
}

describe("waking the still", () => {
  const whats = ({ told }: Night) => told.map(({ what }) => what);

  it("takes the cricket's song, a hot mortar and the suds, in any order, and only then the bubble rises", () => {
    for (const order of [["listen", "grind", "tip"], ["tip", "listen", "grind"], ["grind", "tip", "listen"]] as const) {
      const night = new Night();
      for (const step of order) {
        night.spend(0.1, () => START);
        expect(night.bubble).toBeNull();
        night[step]();
      }
      night.spend(0.1, () => START);
      expect(night.bubble).toBe(BUBBLE_FLOOR);
    }
  });

  it("hears no song while somebody runs about", () => {
    const night = new Night();
    night.spend(20, () => [CRICKET_HOME[0] * 0.85, 0, CRICKET_HOME[2] * 0.85], true);
    expect(whats(night)).toEqual([]);
    night.listen();
    expect(whats(night)).toEqual([DEEDS.song]);
  });

  it("does not take standing in the mortar for grinding", () => {
    const night = new Night();
    night.spend(20, (since) => [MORTAR_FOOT[0] + Math.sin(since) * 0.3 + 2, BOWL.floor, MORTAR_FOOT[2]], true);
    expect(whats(night)).toEqual([]);
  });

  it("sleeps again when nobody has been there for a while, and stays awake for friends who follow", () => {
    const night = new Night();
    night.told = [DEEDS.song, DEEDS.suds].map((what) => ({ who: "bob", what, at: (night.clock - 60) * 1000 }));
    night.spend(0.1, () => START);
    expect(night.told).toHaveLength(2);
    const later = new Night();
    later.told = [{ who: "bob", what: DEEDS.song, at: (later.clock - 7200) * 1000 }];
    later.spend(0.1, () => START);
    expect(later.told).toEqual([]);
  });

  it("shows a giant outside for whoever is in the kettle, and offers the way back only there", () => {
    const night = new Night();
    night.spend(0.1, () => START);
    expect([...night.cast.keys()]).toEqual(["small_ann"]);
    expect(night.deeds.some(({ verb }) => verb === "Drink, and grow")).toBe(false);
    night.spend(0.1, () => [0.4, HOME.up, 2.4]);
    expect([...night.cast.keys()]).toEqual(["giant_ann"]);
    expect(night.cast.get("giant_ann")!.place.elements[5]).toBeCloseTo(20);
    night.deeds.find(({ verb }) => verb === "Drink, and grow")!.press();
    expect(night.hasLeft).toBe(true);
  });
});
