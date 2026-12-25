import { type Deed as Told, WORLD_SCALE } from "@t3-office/protocol";
import * as THREE from "three";
import { describe, expect, it, vi } from "vitest";
import { bakeVenue } from "../../../../../bake/bakeVenue.ts";
import { BenchStore } from "../../../benchStore.ts";
import { ColliderField } from "../../../colliderField.ts";
import { resolveCircleCollisions } from "../../../collisions.ts";
import { ElsewhereStore } from "../../../elsewhere/chronicle.ts";
import type { Companion, Figure, LiveElsewhere, Setting } from "../../../elsewhere/elsewhere.ts";
import { collideBlock, LivingElsewhere, STANCE } from "../../../elsewhere/livingElsewhere.ts";
import { Rehearsal } from "../../../elsewhere/testing/rehearse.ts";
import { Crowd } from "../../../people/crowd.ts";
import { PLAYER_COLLISION_RADIUS } from "../../../playerMotion.ts";
import { OfficeSoundEngine } from "../../../soundEngine.ts";
import { type FloorPiece, Floors, type Foothold } from "../../../world/floors.ts";
import { openVenue } from "../../venuePack.ts";
import { shopGlass } from "../../../world/glass.ts";
import { Kit } from "../../../world/kitMesh.ts";
import type { Vec } from "../../../world/sculptor.ts";
import { collidePieces } from "../../livingVenue.ts";
import type { Deed, Piece } from "../../venue.ts";
import { MODELS as LENT } from "../models.ts";
import { onCounter, RING } from "../sizes.ts";
import { grown, shrunk } from "./growth.ts";
import { MODELS } from "./models.ts";
import place from "./place.ts";
import { BOWL, BUBBLE, BUBBLE_FLOOR, BUBBLE_FOOT, bubbleUp, CLIMB, CRICKET_HOME, HOME, intoHome, isHome, LANDING, MORTAR_FOOT, MIRROR, RAMP_FRONT, RAMP_WAY, START, THIMBLE, throughTheWindow } from "./sizes.ts";
import { DEEDS, LAPS } from "./waking.ts";

const EVERYWHERE = { x0: -400, x1: 400, z0: -400, z1: 400 };
const PACE = 0.06;
const setting: Setting = place.furnish();
const { solids, kit } = openVenue(bakeVenue(MODELS));
const { solids: lentSolids, kit: lentKit } = openVenue(bakeVenue(LENT));
const field = new ColliderField([...setting.walls.map(collideBlock), ...collidePieces(STANCE, setting.pieces, solids), ...collidePieces(STANCE, setting.borrowed, lentSolids)]);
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

describe("the furniture", () => {
  it("is carved once: what the pharmacy already has is borrowed from it", () => {
    const missing = (pieces: readonly Piece[], models: object) => pieces.map(({ asset }) => asset).filter((asset) => !(asset in models));
    expect(missing([...setting.pieces, ...Object.values(setting.moving)], MODELS)).toEqual([]);
    expect(missing(setting.borrowed, LENT)).toEqual([]);
  });
});

describe("the way up", () => {
  it("leads all the way round the counter", () => {
    const once = walk(standAt(START), onRing(0, Math.PI * 2, 17.4));
    expect(missedBy(once, [0, 0, 17.4])).toBeLessThan(0.3);
  });

  it("leads up the ruler, over the rim into the mortar, and out again", () => {
    const inside = walk(standAt(RAMP_FRONT), [RAMP_WAY[0], RAMP_WAY[1], RAMP_WAY[2], [MORTAR_FOOT[0], 0, MORTAR_FOOT[2]]]);
    expect(missedBy(inside, [MORTAR_FOOT[0], BOWL.floor, MORTAR_FOOT[2]])).toBeLessThan(0.3);
    const outside = walk(inside, [RAMP_WAY[2], RAMP_WAY[1], RAMP_WAY[0], RAMP_FRONT]);
    expect(missedBy(outside, RAMP_FRONT)).toBeLessThan(0.3);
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

describe("the face in the window", () => {
  it("stands outside the counter and inside the shop, on the side where you stand, with its eyes as high as yours", () => {
    for (const reach of [1.6, 3, HOME.radius]) {
      const [across, up, out] = throughTheWindow([Math.sin(1) * reach, HOME.up, Math.cos(1) * reach]);
      expect(Math.atan2(across, out)).toBeCloseTo(1);
      expect(Math.hypot(across, out)).toBeGreaterThan(RING.outer * 20 + 3);
      expect(Math.hypot(across, out)).toBeLessThan(54);
      expect(Math.abs(up + 1.6 * MIRROR.size - (HOME.up + 1.6))).toBeLessThan(2.5);
    }
  });
});

describe("the whole night", () => {
  it("is played on foot from the first step to the drink that leads home", () => {
    const night = new Rehearsal(place, "7", "", solids, lentSolids);
    const go = (across: number, out: number) => {
      if (!night.walk(across, out)) throw new Error(`Stuck at ${night.at.map((part) => part.toFixed(2)).join(", ")} on the way to ${across.toFixed(2)}, ${out.toFixed(2)}`);
    };
    const round = (from: number, to: number) => {
      for (const [across, , out] of onRing(from, to, 17.4)) go(across, out);
    };
    const angleOf = ([across, , out]: Vec) => Math.atan2(across, out);
    const [ramp, cricket, thimble, bubble] = [angleOf(RAMP_FRONT), angleOf(CRICKET_HOME), angleOf(THIMBLE), angleOf(BUBBLE_FOOT)];

    round(0, cricket);
    go(CRICKET_HOME[0] * 0.85, CRICKET_HOME[2] * 0.85);
    night.wait(6);
    expect(night.log.map(({ what }) => what)).toEqual([DEEDS.song]);

    round(cricket, ramp);
    for (const [across, , out] of [RAMP_FRONT, ...RAMP_WAY]) go(across, out);
    expect(night.at[1]).toBeCloseTo(BOWL.floor, 1);
    for (let i = 0; i <= (LAPS + 0.5) * 16; i += 1) go(MORTAR_FOOT[0] + Math.sin((i / 16) * Math.PI * 2) * 2.1, MORTAR_FOOT[2] + Math.cos((i / 16) * Math.PI * 2) * 2.1);
    expect(night.log.filter(({ what }) => what === DEEDS.lap)).toHaveLength(LAPS);
    for (const [across, , out] of [RAMP_FRONT, ...RAMP_WAY].toReversed()) go(across, out);
    expect(night.at[1]).toBeCloseTo(0, 1);

    round(ramp, thimble - 0.03);
    go(Math.sin(thimble - 0.03) * 22, Math.cos(thimble - 0.03) * 22);
    night.press("Tip the thimble");
    go(Math.sin(bubble) * 17.4, Math.cos(bubble) * 17.4);
    while (bubbleUp(night.clock) < 1) night.wait(0.2);
    while (bubbleUp(night.clock) > 0.02) night.wait(0.2);
    go(BUBBLE_FOOT[0], BUBBLE_FOOT[2]);
    for (let waited = 0; waited < 40 && night.at[1] < LANDING[0][1] - 0.05; waited += 0.2) night.wait(0.2);
    expect(night.at[1]).toBeCloseTo(LANDING[0][1], 1);

    for (const [across, , out] of CLIMB.filter((_, i) => i % 4 === 0)) go(across, out);
    expect(night.at[1]).toBeCloseTo(HOME.up, 1);
    for (const [across, , out] of onRing(angleOf(night.at), 0.42, 1.9)) go(across, out);
    night.press("Drink, and grow");
    expect(night.isLeft).toBe(true);
  }, 60_000);
});

describe("the two sizes", () => {
  it("fit into each other: the counter in the kettle stands where the kettle's own counter stands", () => {
    const spot: Vec = [1.1, 0, 3.2];
    shrunk(grown(spot)).forEach((value, axis) => expect(value).toBeCloseTo(spot[axis]!));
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
      pose: ignore, signal: ignore, lead: ignore, show: ignore, shine: ignore, play: ignore, bend: ignore, hang: ignore, bar: ignore, sing: ignore, breathe: ignore, wake: ignore, rest: ignore, shift: ignore, become: ignore, go: ignore,
    };
    this.#running = place.run(live);
  }

  spend(seconds: number, whereabouts: (since: number) => Vec, isRunning = false): void {
    const dt = 0.05;
    for (let since = 0; since < seconds; since += dt) {
      this.clock += dt;
      this.deeds = [];
      const guest: Companion = { id: "ann", name: "Ann", at: whereabouts(since), facing: 0, turn: 0, speed: isRunning ? 5 : 0, seat: null, isYou: true, isSeen: true };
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
    expect(night.cast.get("giant_ann")!.place.elements[5]).toBeCloseTo(MIRROR.size);
    night.deeds.find(({ verb }) => verb === "Drink, and grow")!.press();
    expect(night.hasLeft).toBe(true);
  });
});

describe("the blown glass", () => {
  it("is drawn where the place stands, and the film rises with the bubble", () => {
    vi.stubGlobal("Worker", class { postMessage(): void {} terminate(): void {} });
    const store = new ElsewhereStore(() => undefined);
    const whole = [DEEDS.song, DEEDS.suds, ...Array.from({ length: LAPS }, () => DEEDS.lap)];
    store.hear({ type: "chronicle_opened", chronicle: { place: "night_counter", copy: "7", brief: "", visit: 0, deeds: whole.map((what) => ({ who: "ann", what, at: 0 })) } });
    const ignore = () => undefined;
    const living = new LivingElsewhere({ plan: place, kit: new Kit(kit), solids, walls: null }, { kit: new Kit(lentKit), solids: lentSolids }, store, new BenchStore(ignore, () => 0), { shift: ignore, become: ignore, go: ignore, leave: ignore, wake: ignore, rest: ignore });
    const guest: Companion = { id: "ann", name: "Ann", at: START, facing: 0, turn: 0, speed: 0, seat: null, isYou: true, isSeen: true };
    const glassAt = (clock: number): Vec[] => {
      living.step({ dt: 0.05, clock, hour: 22, day: 0, beat: 0, overhead: [], upstairs: [], guests: [guest], sounds: new OfficeSoundEngine(), crowd: new Crowd(async () => new THREE.BufferGeometry()), originalOf: ignore });
      const spots: Vec[] = [];
      living.root.traverse((part) => {
        if (part instanceof THREE.Mesh && part.material === shopGlass) spots.push(living.toLocal(...new THREE.Vector3().setFromMatrixPosition(part.matrixWorld).toArray()));
      });
      return spots;
    };
    const [low, high] = [0, BUBBLE.stays + BUBBLE.rises + BUBBLE.waits / 2].map((clock) => glassAt(clock + 100 * (BUBBLE.stays + BUBBLE.rises + BUBBLE.waits + BUBBLE.sinks)));
    const reach = Math.hypot(...grown(onCounter(0))) * 1.5;
    expect([...low!, ...high!].filter((spot) => Math.hypot(...spot) > reach)).toEqual([]);
    const climbs = high!.map(([, up], i) => up - low![i]![1]);
    expect(Math.max(...climbs)).toBeCloseTo(LANDING[0][1] - BUBBLE.foot, 0);
    expect(climbs.filter((climb) => climb === 0)).toHaveLength(2);
    living.dispose();
    vi.unstubAllGlobals();
  });
});
