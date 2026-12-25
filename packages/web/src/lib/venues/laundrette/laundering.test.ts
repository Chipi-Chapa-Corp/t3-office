import { type Bench, defaultLook, encodeLook } from "@t3-office/protocol";
import { describe, expect, it } from "vitest";
import { bearerBodyOf, createSkeleton, gaitBodyOf } from "../../people/skeleton.ts";
import type { Vec } from "../../world/sculptor.ts";
import { ROOM, stubRoom } from "../testing/stubRoom.ts";
import type { Deed, Guest, LiveRoom, Piece } from "../venue.ts";
import { hangUp, heldIn, readRail, writeHeld } from "./chores.ts";
import { Laundering } from "./laundering.ts";
import { pileSpots } from "./room.ts";
import { BAR, INSIDE, PORTHOLES, RAIL, WHEEL } from "./sizes.ts";
import { CYCLE } from "./washCycle.ts";

const FRAME = 1 / 30;
const [across, into] = [PORTHOLES[0]!.x + 0.7, PORTHOLES[0]!.into];
const AT_THE_DRUM: Vec = [across, 0, -into];
const AT_THE_BAR: Vec = [BAR.x, 0, -(INSIDE.back - BAR.out - 0.7)];
const UNDER_THE_RAIL: Vec = [RAIL.x, 0, -5];

function openShop() {
  const notes = new Map<string, Bench>();
  const pieces = new Map<string, Piece>();
  const skeletons = new Map<string, ReturnType<typeof createSkeleton>>();
  let [clock, deeds, writer] = [1000, [] as Deed[], ""];
  const skeletonOf = (id: string) => {
    const skeleton = skeletons.get(id) ?? createSkeleton(encodeLook(defaultLook(id)));
    skeletons.set(id, skeleton);
    return skeleton;
  };
  const live: LiveRoom = {
    ...stubRoom(ROOM),
    notes: { read: (name) => notes.get(name) ?? null, write: (name, work) => void notes.set(name, { id: name, work, by: writer, at: clock * 1000 }) },
    move: (name, piece) => void pieces.set(name, piece),
    offer: (deed) => void deeds.push(deed),
    bend: ({ id }, bend) => {
      const skeleton = skeletonOf(id);
      bend(skeleton, bearerBodyOf(gaitBodyOf(skeleton.root, skeleton), skeleton));
    },
  };
  const laundering = new Laundering(live);
  const wait = (seconds: number, at: Vec, id = "ann") => {
    for (const until = clock + seconds; clock < until; clock += FRAME) {
      deeds = [];
      const guest: Guest = { id, name: id, at, facing: 0, seat: null, isYou: true };
      laundering.step({ dt: FRAME, clock, hour: 12, day: 1, guests: [guest], passers: [], away: [], held: new Set() });
    }
  };
  const press = (verb: RegExp, at: Vec, id = "ann") => {
    wait(FRAME, at, id);
    const near = deeds.filter((deed) => verb.test(deed.verb)).toSorted((a, b) => Math.hypot(a.at[0] - at[0], a.at[2] - at[2]) - Math.hypot(b.at[0] - at[0], b.at[2] - at[2]))[0];
    if (!near) throw new Error(`Nothing like ${verb} among ${deeds.map((deed) => deed.verb).join(", ")}`);
    writer = id;
    near.press();
    wait(FRAME, at, id);
  };
  return { notes, pieces, wait, press, verbs: () => deeds.map(({ verb }) => verb), pile: (i: number): Vec => [pileSpots(ROOM.doorX)[i]![0], 0, -pileSpots(ROOM.doorX)[i]![1]] };
}

describe("a load of washing", () => {
  it("goes from the basket through the drum onto the rail, dyed by what went in with it", () => {
    const shop = openShop();
    for (let i = 0; i < 2; i += 1) {
      shop.press(/^Take something/, shop.pile(0));
      shop.press(/^Throw it in/, AT_THE_DRUM);
    }
    shop.press(/^Take a scoop/, AT_THE_BAR);
    shop.press(/^Pour the soap/, AT_THE_DRUM);
    shop.press(/^Start/, AT_THE_DRUM);
    shop.wait(CYCLE.end / 2, AT_THE_DRUM);
    expect(shop.verbs()).not.toContain("Take the wash out");
    shop.wait(CYCLE.end / 2 + 1, AT_THE_DRUM);
    shop.press(/^Take the wash out/, AT_THE_DRUM);
    expect(shop.notes.get("drum0")!.work).toBe("l0");
    shop.press(/^Hang it/, UNDER_THE_RAIL);
    const [pink] = readRail(shop.notes.get("rail")!);
    const [red, green, blue] = [pink! >> 16, (pink! >> 8) & 255, pink! & 255];
    expect(red).toBeGreaterThan(green * 1.1);
    expect(red).toBeGreaterThan(blue * 1.1);
    expect(shop.pieces.get("hanger0")!.tint).toBe(pink);
  });

  it("is held in the hands of whoever took it, and of nobody else", () => {
    const shop = openShop();
    shop.press(/^Take something/, shop.pile(1));
    expect(shop.pieces.get("hold0")!.scale).toEqual([1, 1, 1]);
    shop.wait(FRAME, AT_THE_DRUM, "bob");
    expect(shop.pieces.get("hold0")!.scale).toEqual([0, 0, 0]);
    expect(shop.verbs().some((verb) => verb.startsWith("Throw"))).toBe(false);
    shop.press(/^Take something/, shop.pile(1), "bob");
    expect(heldIn(shop.notes.get("hand0")!, 1001)).not.toBeNull();
    expect(heldIn(shop.notes.get("hand1")!, 1001)).not.toBeNull();
  });

  it("lies still in the drum until somebody starts it", () => {
    const shop = openShop();
    shop.press(/^Take something/, shop.pile(0));
    shop.press(/^Throw it in/, AT_THE_DRUM);
    const before = shop.pieces.get("lump0_0")!;
    shop.wait(5, AT_THE_DRUM);
    expect(shop.pieces.get("lump0_0")).toEqual(before);
    expect(before.scale![0]).toBeGreaterThan(0);
  });
});

describe("the big wheel", () => {
  it("turns only while somebody runs in it", () => {
    const shop = openShop();
    shop.wait(1, UNDER_THE_RAIL);
    expect(shop.pieces.get("wheel")!.roll).toBe(0);
    shop.wait(3, [WHEEL.x, 0.2, -(INSIDE.back - 0.5)]);
    expect(shop.pieces.get("wheel")!.roll).toBeGreaterThan(2);
  });
});

describe("the notes", () => {
  it("survive being written down and read again", () => {
    for (const held of [{ kind: "piece", dye: 11 }, { kind: "soap", powder: 2 }, { kind: "wash", color: 0x0012ff }] as const) expect(heldIn({ id: "hand0", work: writeHeld(held), by: "ann", at: 1000 }, 1)).toEqual(held);
    expect(writeHeld(null)).toBe("");
  });

  it("keep as many colours as the rail has hangers, the newest first", () => {
    const rail = Array.from({ length: RAIL.hangers + 3 }, (_, i) => i).reduce<readonly number[]>((all, color) => readRail({ id: "rail", work: hangUp(all, color), by: "ann", at: 0 }), []);
    expect(rail).toHaveLength(RAIL.hangers);
    expect(rail[0]).toBe(RAIL.hangers + 2);
  });
});
