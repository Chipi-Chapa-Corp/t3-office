import type { Bench } from "@t3-office/protocol";
import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { bearerBodyOf, createSkeleton, gaitBodyOf } from "../../people/skeleton.ts";
import type { Vec } from "../../world/sculptor.ts";
import type { Figure } from "../../elsewhere/elsewhere.ts";
import type { Deed, Guest, LiveRoom, Moment, Piece, Room, Traveller } from "../venue.ts";
import { drawDose, SPECKS } from "./effects.ts";
import { BREWS, colorOf, EMPTY_MORTAR, GRINDS, INGREDIENTS, isFound, LASTS, MIXTURES, readMortar, SECRET, SIPS, withFound, writeMortar } from "./mixtures.ts";
import { GLOBES, globesInTurn, NIGHT_COUNTER, shineOf } from "./secret.ts";
import { coilAt, FLASK, onCounter, RING } from "./sizes.ts";
import venue from "./venue.ts";
import { NO_WARES } from "../testing/stubRoom.ts";

const ROOM: Room = { halfWidth: 2.6, back: -6.44, front: -0.3, height: 2.81, deep: 0.5, doorX: -1.2, paint: 0x4d7d68, seed: 7, parts: [{ quad: { x0: -2.6, x1: 2.6, z0: -6.44, z1: -0.3 }, low: 0, high: 2.81 }] };
const SHORTEST_NOTE = 64;
const [ANN, BOB] = ["ann", "bob"].map((id, i): Guest => ({ id, name: id, at: [i, 0, -1.8], facing: 0, seat: null, isYou: false })) as [Guest, Guest];

class Town {
  clock = 1000;
  readonly notes = new Map<string, Bench>();
  readonly seats = [ANN, BOB].map((guest) => this.#enter(guest.id));

  #enter(id: string) {
    const seen = new Map<string, Piece>(Object.entries(venue.furnish(ROOM).moving));
    const skeleton = createSkeleton("");
    const bearer = bearerBodyOf(gaitBodyOf(skeleton.root, skeleton), skeleton);
    const deeds: Deed[] = [];
    const bent = new Set<string>();
    const cast = new Map<string, Figure>();
    const entered: string[] = [];
    const ignore = () => undefined;
    const room: LiveRoom = {
      room: ROOM,
      inWorld: new THREE.Matrix4(),
      wares: NO_WARES,
      notes: {
        read: (name) => this.notes.get(name) ?? null,
        write: (name, work) => void (work === "" ? this.notes.delete(name) : this.notes.set(name, { id: name, work, by: id, at: this.clock * 1000 })),
      },
      isTaken: () => false,
      move: (mover, piece) => seen.set(mover, piece),
      sculpt: () => ignore,
      pose: ignore, signal: ignore, show: ignore, shine: ignore, play: ignore, direct: ignore,
      offer: (deed) => deeds.push(deed),
      bend: (guest, bend) => {
        bent.add(guest.id);
        bend(skeleton, bearer);
      },
      hang: ignore, prepare: ignore, noteFrom: () => null,
      cast: (key, figure) => void (figure ? cast.set(key, figure) : cast.delete(key)),
      enter: (place) => entered.push(place),
      inRoom: ({ x, y, z }) => [x, y, z],
    };
    return { id, seen, deeds, bent, cast, entered, running: venue.run(room) };
  }

  wait(seconds: number, isOutside: (id: string) => boolean = () => false, away: readonly Traveller[] = []): void {
    const dt = 0.1;
    for (let left = seconds; left > 0; left -= dt) {
      this.clock += dt;
      for (const { id, deeds, bent, running } of this.seats) {
        deeds.length = 0;
        bent.clear();
        const people = [ANN, BOB].map((guest) => ({ ...guest, isYou: guest.id === id }));
        const moment: Moment = { dt, clock: this.clock, hour: 12, day: 1, held: new Set(), guests: people.filter((guest) => !isOutside(guest.id)), passers: people.filter((guest) => isOutside(guest.id)), away };
        running.step(moment);
      }
    }
  }

  press(who: 0 | 1, verb: string): void {
    this.seats[who]!.deeds.find((deed) => deed.verb.startsWith(verb))!.press();
    this.wait(0.3);
  }

  mix(jars: string): void {
    [...jars].forEach((jar, i) => this.press((i % 2) as 0 | 1, `Add ${INGREDIENTS[Number(jar)]!.name}`));
    for (let i = 0; i < GRINDS; i += 1) this.press((i % 2) as 0 | 1, "Grind");
    this.wait(BREWS);
  }
}

const specksOf = (seen: ReadonlyMap<string, Piece>, asset: string) => [...seen].filter(([name, piece]) => name.startsWith("speck") && piece.asset === asset && piece.scale![0] > 0);

describe("the mixtures", () => {
  it("are 84, no two alike, each with a colour of its own hue to tell it by", () => {
    expect(new Set(MIXTURES).size).toBe(84);
    expect(new Set(MIXTURES.map(colorOf)).size).toBeGreaterThan(80);
  });

  it("fit into the notes everybody shares", () => {
    const fullest = { jars: "876", grinds: GRINDS, sips: SIPS, isSecret: true };
    expect(readMortar({ work: writeMortar(fullest) })).toEqual(fullest);
    expect(readMortar(null)).toEqual(EMPTY_MORTAR);
    const all = MIXTURES.reduce((found, _, i) => withFound(found, i), "");
    expect(all.length).toBeLessThanOrEqual(SHORTEST_NOTE);
    expect(MIXTURES.every((_, i) => isFound(all, i))).toBe(true);
  });

  it("are remembered one by one", () => {
    const two = withFound(withFound("", 5), 83);
    expect(MIXTURES.flatMap((_, i) => (isFound(two, i) ? [i] : []))).toEqual([5, 83]);
  });

  it("never need more specks than a drinker has", () => {
    const prints = Array.from({ length: 6 }, (): { at: Vec; since: number } => ({ at: [0, 0, 0], since: 1 }));
    for (const mixture of MIXTURES) expect(drawDose({ by: "ann", mixture, since: 5 }, { prints, isFaceSeen: true, locate: (offset) => offset }).length).toBeLessThanOrEqual(SPECKS);
  });
});

describe("the coil", () => {
  it("runs without a gap from the kettle down into the flask", () => {
    const path = Array.from({ length: 101 }, (_, i) => coilAt(i / 100));
    for (const [i, [x, up, out]] of path.slice(1).entries()) expect(Math.hypot(x - path[i]![0], up - path[i]![1], out - path[i]![2])).toBeLessThan(0.05);
    const [x, , out] = onCounter(FLASK.angle);
    expect(Math.hypot(path.at(-1)![0] - x, path.at(-1)![2] - out)).toBeLessThan(0.01);
  });
});

describe("a round at the counter", () => {
  it("takes three different jars, four turns of the pestle and a wait, whoever does what", () => {
    const town = new Town();
    town.wait(0.2);
    expect(town.seats[0]!.deeds.map(({ verb }) => verb)).toHaveLength(INGREDIENTS.length);
    town.press(0, "Add moon dust");
    expect(town.seats[1]!.deeds.some(({ verb }) => verb === "Add moon dust")).toBe(false);
    town.press(1, "Add soapwort");
    town.press(0, "Add star anise");
    expect(town.seats[0]!.deeds.map(({ verb }) => verb)).toEqual(["Grind"]);
    for (let i = 0; i < GRINDS; i += 1) town.press((i % 2) as 0 | 1, "Grind");
    expect(town.seats[0]!.deeds).toEqual([]);
    town.wait(BREWS);
    expect(town.seats[1]!.deeds.map(({ verb }) => verb)).toEqual(["Drink the bubbly, floating, starry tonic"]);
    expect(town.seats[0]!.seen.get("liquid")!.scale![1]).toBeCloseTo(1);
  });

  it("gives three sips, empties the flask and starts anew, and both people see the same", () => {
    const town = new Town();
    town.wait(0.2);
    town.mix("258");
    town.press(0, "Drink");
    town.press(1, "Drink");
    expect(town.seats[0]!.seen.get("liquid")!.scale![1]).toBeCloseTo(1 / 3);
    town.press(0, "Drink");
    expect(town.notes.has("mortar")).toBe(false);
    expect(town.seats[0]!.deeds).toHaveLength(INGREDIENTS.length);
    town.wait(1);
    const benchOf = ({ seen }: Town["seats"][number]) => [...seen].filter(([name]) => !name.startsWith("speck"));
    expect(benchOf(town.seats[0]!)).toEqual(benchOf(town.seats[1]!));
  });

  it("puts the phial of a new mixture on the wall for good, and only that one", () => {
    const town = new Town();
    town.wait(0.2);
    town.mix("012");
    town.press(1, "Drink");
    town.wait(2);
    const onTheWall = [...town.seats[0]!.seen].flatMap(([name, { scale }]) => (name.startsWith("phial") && scale![0] === 1 ? [name] : []));
    expect(onTheWall).toEqual([`phial${MIXTURES.indexOf("012")}`]);
  });

  it("shows what was drunk for a minute, also on whoever has left the shop, and then lets go", () => {
    const town = new Town();
    town.wait(0.2);
    town.mix("015");
    town.press(0, "Drink");
    town.wait(2, (id) => id === "ann");
    const { seen, bent } = town.seats[1]!;
    expect([...bent]).toEqual(["ann"]);
    expect(specksOf(seen, "star")).toHaveLength(3);
    expect(specksOf(seen, "ember")).toHaveLength(2);
    expect(specksOf(seen, "crescent")).toHaveLength(0);
    town.wait(LASTS);
    expect([...bent]).toEqual([]);
    expect([...seen].filter(([name, { scale }]) => name.startsWith("speck") && scale![0] > 0)).toEqual([]);
  });

  it("gives somebody who drinks again the new effect instead of the old", () => {
    const town = new Town();
    town.wait(0.2);
    town.mix("258");
    town.press(0, "Drink");
    town.press(0, "Drink");
    expect([...town.notes.keys()].filter((name) => name.startsWith("cup"))).toHaveLength(1);
  });
});

describe("the mixture in nobody's book", () => {
  const DAY = 86_400;
  const asShown = (clock: number): string => {
    const lit = Array.from({ length: 110 }, (_, i) => GLOBES.findIndex((_globe, globe) => shineOf(globe, clock - (clock % 11) + i / 10) > 0.5)).filter((globe) => globe >= 0);
    return lit.filter((globe, i) => globe !== lit[i - 1]).map((globe) => GLOBES[globe]!.jar).join("");
  };

  function brewed(jars: string, clock: number): Town {
    const town = new Town();
    town.clock = clock;
    town.wait(0.2);
    town.mix(jars);
    return town;
  }

  it("is poured in the order in which the globes in the window light up, which is another one the next day", () => {
    for (let day = 0; day < 12; day += 1) {
      const clock = day * DAY + 40_000;
      expect(asShown(clock)).toHaveLength(GLOBES.length);
      expect(asShown(clock)).not.toBe(asShown(clock + DAY));
      expect(brewed(asShown(clock), clock).seats[0]!.deeds.map(({ verb }) => verb)).toEqual(["Drink what ran up the glass"]);
      expect(globesInTurn(clock)).toHaveLength(3);
    }
  });

  it("is only the ordinary tonic in any other order", () => {
    const right = asShown(40_000);
    for (const jars of ["640", "604", "460", "406", "064", "046"].filter((order) => order !== right)) expect(brewed(jars, 40_000).seats[0]!.deeds.map(({ verb }) => verb)).toEqual(["Drink the bubbly, steaming, chirping tonic"]);
  });

  it("runs up the coil instead of down", () => {
    const heightsOf = (jars: string) => {
      const town = new Town();
      town.clock = 40_000;
      town.wait(0.2);
      [...jars].forEach((jar) => town.press(0, `Add ${INGREDIENTS[Number(jar)]!.name}`));
      for (let i = 0; i < GRINDS; i += 1) town.press(0, "Grind");
      return Array.from({ length: 5 }, () => {
        town.wait(0.2);
        return town.seats[0]!.seen.get("drop0")!.at[1];
      });
    };
    const [secret, ordinary] = [heightsOf(asShown(40_000)), heightsOf("012")];
    expect(secret).toEqual(secret.toSorted((a, b) => a - b));
    expect(ordinary).toEqual(ordinary.toSorted((a, b) => b - a));
  });

  it("takes only whoever drinks it to the counter at night, and leaves a phial above the others", () => {
    const town = brewed(asShown(40_000), 40_000);
    town.press(1, "Drink");
    town.wait(2);
    expect(town.seats.map(({ entered }) => entered)).toEqual([[], [NIGHT_COUNTER]]);
    expect(town.seats[0]!.seen.get(`phial${SECRET}`)!.scale![0]).toBe(1);
    expect(MIXTURES.some((_, i) => town.seats[0]!.seen.get(`phial${i}`)!.scale![0] > 0)).toBe(false);
  });

  it("shows whoever is down there on the counter, a twentieth of their size, until they come back", () => {
    const town = new Town();
    const small: Traveller = { ...BOB, place: NIGHT_COUNTER, copy: String(ROOM.seed), at: [0, 0, 21] };
    town.wait(0.2, () => false, [small, { ...small, id: "eve", copy: "8" }]);
    const { cast } = town.seats[0]!;
    expect([...cast.keys()]).toEqual(["small_bob"]);
    const { elements } = cast.get("small_bob")!.place;
    expect(elements[13]).toBeCloseTo(RING.top);
    expect(Math.hypot(elements[12]!, elements[14]! - RING.out)).toBeCloseTo(21 / 20);
    expect(elements[5]).toBeCloseTo(1 / 20);
    town.wait(0.2);
    expect(cast.size).toBe(0);
  });
});
