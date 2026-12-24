import type { Bench } from "@t3-office/protocol";
import * as THREE from "three";
import { describe, expect, it } from "vitest";
import type { Vec } from "../../world/sculptor.ts";
import type { Deed, Guest, LiveRoom, Moment } from "../venue.ts";
import { birdAt, FEATHERS } from "./birds.ts";
import { chanceOf, dayOf, type Note } from "./clockwork.ts";
import { expressAt, TERMINI } from "./express.ts";
import { type FishKind, NATURES, type Stir, swim } from "./fish.ts";
import { comeHome, dashFrom, houdiniAt, LAIRS } from "./houdini.ts";
import { growTrust, readTrust, TRUSTS } from "./moss.ts";
import { callHome, isOnTheLap, leadAt, pigAt, PIGS } from "./pigs.ts";
import { songOf, whistle } from "./professor.ts";
import { isKnocked, rabbitAt, RABBITS } from "./rabbits.ts";
import { DEN, HURDLES, MEADOW, RING, ROOM, RUN } from "./sizes.ts";
import { awayFrom } from "./stage.ts";
import { apart, wayRound } from "./track.ts";
import venue from "./venue.ts";
import { isInWater, WATERWAY } from "./water.ts";

const DAY = 86_400;
const NOON = 20_000 * DAY + DAY / 2;
const written = (work: string, seconds: number): Note => ({ work, at: seconds * 1000 });
const over = (from: number, seconds: number, step: number): number[] => Array.from({ length: Math.floor(seconds / step) }, (_, i) => from + i * step);
const everyFish = (Object.keys(NATURES) as FishKind[]).flatMap((kind) => Array.from({ length: NATURES[kind].count }, (_, i) => [kind, i] as const));

function longestJump(path: readonly Vec[]): number {
  return Math.max(...path.slice(1).map((at, i) => apart(at, path[i]!)));
}

describe("the fish", () => {
  const stirred = (pull: number): Stir => ({ way: WATERWAY.length * 0.4, share: 1, pull, rises: 1 });

  it("never leave the water, whether they are fed, frightened or left alone, and swim over the way in as well", () => {
    const dry = [[], [stirred(0.8)], [stirred(-1)]].flatMap((stirs) =>
      over(NOON, 140, 0.7).flatMap((clock) => everyFish.filter(([kind, i]) => !isInWater(swim(kind, i, clock, stirs).at, NATURES[kind].body * 0.5)).map(([kind, i]) => `${kind} ${i}`)),
    );
    expect([...new Set(dry)]).toEqual([]);
    const isOverhead = ([x, up]: Vec) => up > RING.arch.low && Math.abs(x) < 0.4;
    expect(over(NOON, 140, 0.7).some((clock) => isOverhead(swim("neon", 0, clock, []).at))).toBe(true);
  });

  it("come up to the food, and flee from a knock on the glass", () => {
    const spot = WATERWAY.at(stirred(1).way);
    const meanAway = (stirs: readonly Stir[]) => {
      const near = over(NOON, 60, 0.5).flatMap((clock) => everyFish.filter(([kind, i]) => apart(swim(kind, i, clock, []).at, spot) < 1.4).map(([kind, i]) => apart(swim(kind, i, clock, stirs).at, spot)));
      return near.reduce((sum, away) => sum + away, 0) / near.length;
    };
    expect(meanAway([stirred(0.8)])).toBeLessThan(meanAway([]) * 0.75);
    expect(meanAway([stirred(-1)])).toBeGreaterThan(meanAway([]) * 1.4);
  });
});

describe("the guinea pigs", () => {
  const notes = (gate: Note) => ({ gate, lettuce: null, alarm: null });
  const isInMeadow = ([x, up, z]: Vec) => up === MEADOW.floor && x > MEADOW.x0 && x < MEADOW.x1 && z > MEADOW.z0 && z < MEADOW.z1;

  it("run round the tank in a line and come home by themselves", () => {
    const gate = written("out", NOON);
    const times = over(NOON - 1, 180, 0.1);
    for (const i of PIGS.keys()) {
      const run = times.map((clock) => pigAt(i, clock, notes(gate)).at);
      expect(longestJump(run)).toBeLessThan(0.4);
      expect(run.filter((at) => awayFrom(at, [RING.x, 0, RING.z]) < RING.outer + 0.2)).toEqual([]);
      expect(run.some(([, up]) => up === 0)).toBe(true);
      expect(isInMeadow(run.at(-1)!)).toBe(true);
    }
    expect(leadAt(gate, NOON + 600)).toBeNull();
  });

  it("come home at once when they are called, wherever on the lap they are", () => {
    const gate = written("out", NOON);
    for (const calledAt of over(NOON + 8, 80, 6).filter((clock) => isOnTheLap(leadAt(gate, clock)!))) {
      const call = written(callHome(leadAt(gate, calledAt)!), calledAt);
      for (const i of PIGS.keys()) {
        expect(apart(pigAt(i, calledAt, notes(gate)).at, pigAt(i, calledAt, notes(call)).at)).toBeLessThan(0.1);
        expect(isInMeadow(pigAt(i, calledAt + 32, notes(call)).at)).toBe(true);
      }
    }
  });

  it("hide together from somebody who runs at them, and line up for a lettuce", () => {
    const [hidden, dining] = ["alarm", "lettuce"].map((name) => PIGS.map((_, i) => pigAt(i, NOON + 4, { ...notes(null), [name]: written(name === "alarm" ? "1" : "-5", NOON) }).at));
    for (const at of [hidden!, dining!]) expect(Math.max(...at.map((one) => Math.max(...at.map((other) => apart(one, other)))))).toBeLessThan(0.55);
    expect(awayFrom(hidden![0]!, dining![0]!)).toBeGreaterThan(1);
  });
});

describe("the rabbits", () => {
  it("stay in their run, hop from place to place and never leap out of nowhere", () => {
    for (const i of RABBITS.keys()) {
      const life = over(NOON, 400, 0.1).map((clock) => rabbitAt(i, clock, { course: written("go", NOON + 100), alarm: written("1", NOON + 220) }));
      expect(life.filter(({ at: [x, , z] }) => x < RUN.x0 || x > RUN.x1 || z < RUN.z0 || z > RUN.z1)).toEqual([]);
      expect(longestJump(life.map(({ at }) => at))).toBeLessThan(0.4);
      expect(new Set(life.map(({ mood }) => mood)).size).toBeGreaterThan(4);
    }
  });

  it("clear every bar of the course, but for the ones that fall", () => {
    const outcomes = Array.from({ length: 30 }, (_, race) => written("go", NOON + race * 100)).flatMap((course) =>
      RABBITS.flatMap((_, i) => HURDLES.map(({ x, high }, hurdle) => {
        const above = over(course!.at / 1000, 25, 0.02).map((clock) => rabbitAt(i, clock, { course, alarm: null })).filter(({ mood, at }) => mood === "leap" && Math.abs(at[0] - x) < 0.03).map(({ lift }) => lift);
        return { isKnocked: isKnocked(course, i, hurdle), isOver: Math.min(...above) > high };
      })),
    );
    expect(outcomes.filter(({ isKnocked, isOver }) => isKnocked === isOver)).toEqual([]);
    expect(outcomes.filter(({ isKnocked }) => isKnocked).length).toBeGreaterThan(5);
  });
});

describe("the birds", () => {
  const flock = (clock: number, hour: number) => FEATHERS.map((_, i) => birdAt(i, clock, hour));

  it("never sit on each other, and keep under the ceiling", () => {
    for (const clock of over(NOON, 600, 1.7)) {
      const birds = flock(clock, 12);
      const perched = birds.filter(({ flap }) => flap === 0);
      expect(perched.flatMap((one, i) => perched.slice(i + 1).filter((other) => apart(one.at, other.at) < 0.2))).toEqual([]);
      expect(Math.max(...birds.map(({ at }) => at[1]))).toBeLessThan(ROOM.height - 0.1);
    }
  });

  it("sleep in their tree at night", () => {
    const [one, other] = [flock(NOON, 23), flock(NOON + 5000, 23)];
    expect(one).toEqual(other.map((bird, i) => ({ ...bird, look: one[i]!.look })));
  });
});

describe("Houdini", () => {
  it("gets out some minutes after he was put back, and hides somewhere else every time", () => {
    const home = written(comeHome(3), NOON);
    expect(houdiniAt(home, NOON + 60).lair).toBeNull();
    const lairs = over(NOON + 800, 1600, 40).map((clock) => houdiniAt(home, clock).lair);
    expect(lairs).not.toContain(null);
    expect(new Set(lairs).size).toBe(LAIRS.length);
    expect(houdiniAt(home, NOON + 900).times).toBe(3);
  });

  it("runs from his hiding place to another one when somebody startles him", () => {
    for (const now of over(NOON, 3000, 170)) {
      const before = houdiniAt(null, now);
      const dash = written(dashFrom(before), now);
      expect(apart(houdiniAt(dash, now).place.at, LAIRS[before.lair!]!.at)).toBeLessThan(0.01);
      expect(houdiniAt(dash, now + 5).lair).not.toBe(before.lair);
      expect(houdiniAt(dash, now + 5).dashes).toBe(1);
    }
  });
});

describe("Express", () => {
  it("is at the window on every other half hour and at the curtain on the ones between, and never hurries", () => {
    const hour = 20_000 * DAY;
    expect(apart(expressAt(hour).at, TERMINI[0]!)).toBeLessThan(0.01);
    expect(apart(expressAt(hour + 1799).at, TERMINI[1]!)).toBeLessThan(0.01);
    expect(apart(expressAt(hour + 1801).at, TERMINI[1]!)).toBeLessThan(0.02);
    expect(longestJump(over(hour, 3600, 1).map((clock) => expressAt(clock).at))).toBeLessThan(0.02);
  });
});

describe("the Professor", () => {
  it("learns a tune with its rhythm, and starts a new one after a pause", () => {
    const beats = [[0, 0], [0.24, 3], [0.96, 1], [1.2, 2]] as const;
    const learnt = beats.reduce<Note>((note, [at, pitch]) => written(whistle(note, NOON + at, pitch), NOON + at), null);
    const song = songOf(learnt);
    expect(song.map(({ pitch }) => pitch)).toEqual([0, 3, 1, 2]);
    for (const [i, [at]] of beats.entries()) expect(song[i]!.at).toBeCloseTo(at, 5);
    expect(whistle(learnt, NOON + 30, 1)).toHaveLength(1);
    expect(learnt!.work).toMatch(/^[ -~]{1,64}$/);
  });
});

describe("the one in the back room", () => {
  it("trusts a visitor who keeps still a little more, once a day, and stops at the end", () => {
    const today = dayOf(NOON, 12);
    let note: Note = null;
    for (let day = 0; day < 9; day += 1) {
      const grown = growTrust(readTrust(note), today + day, 20);
      if (grown) note = written(grown, NOON + day * DAY);
      expect(growTrust(readTrust(note), today + day, 20)).toBeNull();
      expect(readTrust(note).level).toBe(Math.min(TRUSTS, day + 1));
    }
    expect(growTrust({ level: 0, day: 0 }, today, 3)).toBeNull();
  });
});

class Visit {
  readonly benches = new Map<string, Bench>();
  readonly deeds: Deed[] = [];
  readonly shown = new Map<string, boolean>();
  readonly posed = new Map<string, THREE.Vector3>();
  clock = NOON;
  at: Vec = [0, 0, -1];
  readonly #running: ReturnType<typeof venue.run>;

  constructor() {
    const ignore = () => undefined;
    const room: LiveRoom = {
      room: { halfWidth: 5, back: -12, front: 0, height: 4.2, deep: 0.5, doorX: 0, paint: 0, seed: 1, parts: [{ x0: -5, x1: 5, z0: -12, z1: 0 }] },
      isTaken: () => false,
      inWorld: new THREE.Matrix4(),
      notes: {
        read: (name) => this.benches.get(name) ?? null,
        write: (id, work) => (work === "" ? this.benches.delete(id) : this.benches.set(id, { id, work, by: "ann", at: this.clock * 1000 })),
      },
      move: ignore,
      pose: (name, place) => this.posed.set(name, new THREE.Vector3().setFromMatrixPosition(place)),
      sculpt: () => ignore,
      signal: ignore,
      show: (name, isShown) => this.shown.set(name, isShown),
      shine: ignore,
      play: ignore,
      offer: (deed) => this.deeds.push(deed),
      bend: ignore,
      direct: ignore,
      hang: ignore,
      inRoom: ({ x, y, z }) => [x, y, z],
    };
    this.#running = venue.run(room);
  }

  stay(seconds: number, hour = 12): this {
    const ann: Guest = { id: "ann", name: "Ann", at: this.at, facing: 0, seat: null, isYou: true };
    for (let i = 0; i < seconds * 30; i += 1) {
      this.clock += 1 / 30;
      this.deeds.length = 0;
      const moment: Moment = { dt: 1 / 30, clock: this.clock, hour: hour + ((this.clock - NOON) % DAY) / 3600, day: 1, guests: [ann], passers: [], held: new Set() };
      this.#running.step(moment);
    }
    return this;
  }

  goTo(at: Vec): this {
    this.at = at;
    return this;
  }

  press(verb: RegExp): this {
    const deed = this.deeds.find((offered) => verb.test(offered.verb));
    expect(this.deeds.map((offered) => offered.verb), String(verb)).toContain(deed?.verb);
    deed!.press();
    return this;
  }

  get tallies(): number {
    return [...this.shown].filter(([name, isShown]) => name.startsWith("tally_") && isShown).length;
  }
}

describe("a visitor", () => {
  it("catches Houdini by keeping still beside him, carries him home, and gets a mark on the board", () => {
    const visit = new Visit().stay(0.1);
    const houdini = () => visit.posed.get("hamster_0_body")!;
    const isAtHand = () => visit.deeds.some(({ verb }) => verb === "Catch Houdini");
    for (let tries = 0; tries < 8 && !isAtHand(); tries += 1) {
      const { x, z } = houdini();
      visit.goTo([x + (x > 0 ? -1.15 : 1.15), 0, z]).stay(1.5);
    }
    visit.press(/Catch/);
    visit.goTo([0, 0, -1]).stay(0.2);
    expect(houdini().distanceTo(new THREE.Vector3(0, 1.1, -1))).toBeLessThan(0.6);
    expect(visit.tallies).toBe(0);
    visit.goTo([3.8, 0, -3.1]).stay(0.2).press(/Put Houdini back/).stay(0.2);
    expect(visit.tallies).toBe(1);
    expect(houdini().y).toBeGreaterThan(0.8);
  });

  it("makes a friend in the dark over five days, and takes home a pebble a day from the third on", () => {
    const visit = new Visit();
    const eyes = () => visit.posed.get("moss_0_eyes")!;
    const spots: THREE.Vector3[] = [];
    for (let day = 0; day < TRUSTS; day += 1) {
      visit.clock = NOON + day * DAY;
      visit.goTo([DEN.x0 + 0.9, 0, DEN.z1 - 0.9]).stay(0.1);
      if (day === 0) visit.press(/Pull the cord/);
      visit.stay(25);
      spots.push(eyes().clone());
      expect(readTrust(visit.benches.get("moss")!).level).toBe(day + 1);
      const canTake = visit.deeds.some(({ verb }) => verb === "Pick up the pebble");
      expect(canTake).toBe(day >= 2);
      if (canTake) visit.press(/Pick up/).stay(0.1).press(/Drop the pebble/).stay(0.1);
    }
    expect(visit.benches.get("jar")!.work).toBe("3");
    const away = spots.map((spot) => Math.hypot(spot.x - DEN.x0 - 0.9, spot.z - DEN.z1 + 0.9));
    expect(away.at(-1)!).toBeLessThan(0.8);
    expect(away.at(-1)!).toBeLessThan(away[0]! - 1);
    visit.press(/Hold out your hand/);
  });
});

it("picks its chances evenly", () => {
  const chances = Array.from({ length: 4000 }, (_, i) => chanceOf(i, 7));
  expect(chances.reduce((sum, chance) => sum + chance, 0) / chances.length).toBeCloseTo(0.5, 1);
  expect(Math.abs(wayRound(WATERWAY, 0.1, WATERWAY.length - 0.1))).toBeCloseTo(0.2, 5);
});
