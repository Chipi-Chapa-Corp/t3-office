import { describe, expect, it } from "vitest";
import { bakeVenue } from "../../../../bake/bakeVenue.ts";
import { Rehearsal } from "../../elsewhere/testing/rehearse.ts";
import { openParcel } from "../../world/parcel.ts";
import { FACES, HOLDS, partnerOf, readVoyage, say, SETTLES, SHIELDS, streakOf, type Trouble, type Voyage } from "./flight.ts";
import { MODELS } from "./models.ts";
import place from "./place.ts";
import { BOX, PORTS, readParting, readSighting } from "./ports.ts";
import { DAIS, GALLERY, HALL, HATCH, MALLET_HOOK, STANDS } from "./sizes.ts";

const { solids } = openParcel(bakeVenue(MODELS));
const RING = 2.3;
const STAIRS = (GALLERY.stair[0] + GALLERY.stair[1]) / 2;
const AT_THE_DOOR = [0, HALL.apothem - 0.9] as const;

class Pilot {
  readonly room = new Rehearsal(place, BOX.copy, "", solids);

  get voyage(): Voyage {
    return readVoyage("", this.room.log, this.room.clock);
  }

  walkTo(across: number, out: number): void {
    expect(this.room.walk(across, out), `to ${across.toFixed(2)}, ${out.toFixed(2)} from ${this.room.at.map((part) => part.toFixed(2)).join(", ")}`).toBe(true);
  }

  #ringTo(turn: number): void {
    const [x, , z] = this.room.at;
    const from = Math.atan2(x, z);
    const by = Math.atan2(Math.sin(turn - from), Math.cos(turn - from));
    const parts = Math.max(1, Math.ceil(Math.abs(by) / 0.5));
    for (let i = 0; i <= parts; i += 1) this.room.walk(Math.sin(from + (by * i) / parts) * RING, Math.cos(from + (by * i) / parts) * RING);
  }

  go(across: number, up: number, out: number): void {
    const { room } = this;
    if (Math.hypot(room.at[0] - across, room.at[2] - out) < 0.2) return;
    const isUpstairs = (level: number) => level > (DAIS.height + GALLERY.height) / 2;
    if (isUpstairs(room.at[1])) {
      const side = Math.sign(room.at[0]);
      if (!isUpstairs(up) || side !== Math.sign(across)) {
        this.walkTo(side * STAIRS, -GALLERY.front - 0.5);
        this.walkTo(side * STAIRS, -2.4);
      }
    }
    if (isUpstairs(up)) {
      const side = Math.sign(across);
      if (!isUpstairs(room.at[1])) {
        this.#ringTo(Math.atan2(side * STAIRS, -2.4));
        this.walkTo(side * STAIRS, -2.4);
        this.walkTo(side * STAIRS, -GALLERY.front - 0.5);
      }
    } else this.#ringTo(Math.atan2(across, out));
    this.walkTo(across, out);
  }

  takeMallet(): void {
    this.go(MALLET_HOOK[0], 0, MALLET_HOOK[2] - 0.75);
    this.room.press("Take the mallet");
  }

  throwLever(): void {
    this.go(...STANDS[0]!);
    this.room.press("Throw the lever");
  }

  #isOpen({ at }: Trouble): boolean {
    return this.voyage.flight?.open.some((each) => each.at === at) ?? false;
  }

  mend(trouble: Trouble): void {
    const { station, kind, turns } = trouble;
    this.go(...STANDS[station]!);
    if (!this.#isOpen(trouble)) return;
    if (kind === "hit") this.room.press("Hit it");
    else if (kind === "turn") {
      for (let i = 0; i < turns; i += 1) {
        this.room.press("Turn");
        this.room.wait(0.25);
      }
      this.room.wait(SETTLES);
    } else if (kind === "hold") {
      this.room.press("Hold on");
      this.room.wait(HOLDS + 0.1);
    } else {
      this.room.press("Pull");
      this.go(...STANDS[partnerOf(station)]!);
      if (this.#isOpen(trouble)) this.room.press("Pull");
    }
  }

  flyAlone(isSpared: (trouble: Trouble) => boolean = () => false): void {
    while (this.voyage.flight) {
      const [next] = this.voyage.flight.open.filter((trouble) => !isSpared(trouble)).toSorted((a, b) => a.deadline - b.deadline);
      if (next) this.mend(next);
      else this.room.wait(0.2);
    }
  }
}

const boarded = (): Pilot => {
  const pilot = new Pilot();
  expect(pilot.room.at[2]).toBeCloseTo(AT_THE_DOOR[1], 1);
  pilot.takeMallet();
  return pilot;
};

describe("the room behind the door", () => {
  it("lets somebody walk to every station, up to the gallery and out again to where they came from", () => {
    const pilot = new Pilot();
    for (const [station, stand] of STANDS.entries()) {
      pilot.go(...stand);
      expect(pilot.room.at[1], `station ${station}`).toBeCloseTo(stand[1], 1);
    }
    pilot.go(0, 0, AT_THE_DOOR[1]);
    pilot.room.walk(0, HALL.apothem + 0.8, () => pilot.room.isLeft);
    expect(pilot.room.isLeft).toBe(true);
    expect(pilot.room.farewell).toBeNull();
  });

  it("keeps people off the console, inside the walls and on the gallery", () => {
    const { room } = new Pilot();
    room.walk(0, 0, () => room.clock > 1_006);
    expect(Math.hypot(room.at[0], room.at[2])).toBeGreaterThan(1.1);
    const pilot = new Pilot();
    pilot.go(...STANDS[8]!);
    pilot.room.walk(0, -GALLERY.front - 0.6);
    const until = pilot.room.clock + 3;
    pilot.room.walk(0, 0, () => pilot.room.clock > until);
    expect(pilot.room.at[1]).toBe(GALLERY.height);
  });

  it("is flown by one person on foot, who steps out where the dial pointed", () => {
    const pilot = boarded();
    pilot.go(...STANDS[0]!);
    pilot.room.press("Somewhere else");
    const { heading } = pilot.voyage;
    pilot.room.press("Throw the lever");
    expect(readSighting(pilot.room.notes.get(BOX.flightNote)!.work).isUp).toBe(true);
    pilot.flyAlone();
    expect(pilot.voyage).toMatchObject({ berth: heading, isCrash: false });
    expect(pilot.voyage.last!.blown).toEqual([]);
    pilot.room.wait(1);
    expect(pilot.room.notes.get("record")!.work).toBe("1");
    expect(readSighting(pilot.room.notes.get(BOX.flightNote)!.work)).toMatchObject({ isUp: false, port: heading });
    pilot.go(0, 0, AT_THE_DOOR[1]);
    pilot.room.walk(0, HALL.apothem + 0.8, () => pilot.room.isLeft);
    expect(pilot.room.isLeft).toBe(true);
    expect(readParting(pilot.room.farewell!)).toMatchObject({ port: heading, isCrash: false, wins: [expect.any(Number)] });
  });

  it("has a door that stays shut in the air", () => {
    const pilot = new Pilot();
    pilot.throwLever();
    pilot.go(0, 0, AT_THE_DOOR[1]);
    const until = pilot.room.clock + 2;
    expect(pilot.room.walk(0, HALL.apothem + 0.8, () => pilot.room.clock > until)).toBe(false);
    expect(pilot.room.isLeft).toBe(false);
  });

  it("loses its way when nobody lifts a hand, and lands somewhere else", () => {
    const pilot = new Pilot();
    pilot.throwLever();
    const { port } = pilot.voyage.flight!;
    while (pilot.voyage.flight) pilot.room.wait(0.5);
    pilot.room.wait(0.5);
    const parting = readParting(pilot.room.farewell!);
    expect(parting).toMatchObject({ isCrash: true, wins: [] });
    expect(parting.port).not.toBe(port);
    expect(PORTS[parting.port]).toBeDefined();
  });

  it("counts the hands of a second person", () => {
    const pilot = boarded();
    pilot.throwLever();
    const isTheirs = ({ station }: Pick<Trouble, "station">) => station >= FACES;
    const tellFor = (what: string) => pilot.room.log.push({ who: "friend", what, at: pilot.room.clock * 1000 });
    const helped = new Set<number>();
    while (pilot.voyage.flight) {
      for (const { station, kind, turns, at } of pilot.voyage.flight.open.filter(isTheirs)) {
        if (helped.has(at)) continue;
        helped.add(at);
        if (kind === "hold") tellFor(say("grab", station));
        else for (let i = 0; i < (kind === "turn" ? turns : 1); i += 1) tellFor(say("do", station));
      }
      const [mine] = pilot.voyage.flight.open.filter((trouble) => !isTheirs(trouble));
      if (mine) pilot.mend(mine);
      else pilot.room.wait(0.2);
    }
    expect(streakOf(pilot.voyage)).toBe(1);
    expect(pilot.voyage.last!.shields).toBe(SHIELDS);
  });

  it("can be flown several times in a row by one quick person, but not for ever", () => {
    const pilot = boarded();
    const rows: number[] = [];
    for (let i = 0; i < 12 && !pilot.voyage.isCrash; i += 1) {
      pilot.throwLever();
      pilot.flyAlone();
      rows.push(streakOf(pilot.voyage));
    }
    console.info(`alone in a row: ${rows.join(" ")}`);
    expect(Math.max(...rows)).toBeGreaterThanOrEqual(2);
    expect(pilot.voyage.isCrash).toBe(true);
  });

  it("hides something under the floor that saves one fault", () => {
    const pilot = new Pilot();
    pilot.go(HATCH[0] - 0.6, 0, HATCH[2] - 0.6);
    pilot.room.press("Lift the grating");
    pilot.room.press("Take the thing that hums");
    pilot.throwLever();
    while (pilot.voyage.flight) {
      const trouble = pilot.voyage.flight.open.find(({ kind }) => kind === "hit" || kind === "pair");
      if (!trouble) {
        pilot.room.wait(0.2);
        continue;
      }
      pilot.go(...STANDS[trouble.station]!);
      if (!pilot.room.verbs.includes("Hum at it")) break;
      const before = pilot.voyage.flight.mended.length;
      pilot.room.press("Hum at it");
      expect(pilot.voyage.flight.mended.length).toBe(before + 1);
      expect(pilot.room.verbs).not.toContain("Hum at it");
      return;
    }
    throw new Error("Nothing could be hummed at");
  });
});
