import { type ClientMessage, type PlacedFurniture, WORLD_SCALE } from "@t3-office/protocol";
import * as THREE from "three";
import { describe, expect, it } from "vitest";
import type { ThingHint } from "../things/thingHands.ts";
import { offerThing } from "../things/thingOffers.ts";
import type { Carrier, TownSeat } from "../world/seats.ts";
import { chooseLift, choosePress, chooseTag, type Offer, type Surroundings } from "./offer.ts";
import { hintToUse } from "./furniture.ts";
import { offersAround } from "./offers.ts";

const GUARD_HEIGHT = 2.05;
const STANDING = [
  ["tram seat", "Sit down", "got on"],
  ["cat", "Pet Zaplatka", "petted"],
  ["handiwork", "Dip it in Celadon", "dipped"],
  ["egg's gift", "Share it", "shared"],
  ["gift", "Give it to Ann", "gave"],
  ["spring", "Wind it up", "wound it up"],
  ["thing", "Take", "took"],
  ["guard", "Talk", "talked"],
  ["handle", "Let off steam", "let off steam"],
  ["deed", "Ring the bell", "rang"],
  ["seat", "Sit down", "sat"],
  ["mirror", "Change your look", "changed the look"],
  ["letter", "Take your letter", "took the letter"],
  ["whiteboard", "Draw on the board", "used board"],
  ["gong", "Strike the gong", "used gong"],
  ["page", "Look at the page", "opened the page"],
  ["telescope", "Look through", "looked through"],
  ["egg", "Honk", "honked"],
  ["kerb", "Whistle for a cab", "whistled"],
] as const;
const SEATED = [
  ["map", "Drive to the cinema", "drove off"],
  ["doorstep", "Get off", "got off"],
  ["barber", "Done", "stood up"],
  ["piano", "Stand up", "stood up"],
  ["thing", "Take", "took"],
] as const;
const LIFTED = [
  ["cat", "Pick her up", "picked her up"],
  ["cat in arms", "Put her down", "put her down"],
] as const;
const SILENT =["paint", "sofa", "lamp", "notice", "full hands"] as const;

type Feature = (typeof STANDING | typeof SEATED | typeof LIFTED)[number][0] | (typeof SILENT)[number];

const spotOf = (feature: Feature): ThingHint["at"] => [0, 0, 10 + COUNTER.indexOf(feature)];
const says = (verb: string, at: ThingHint["at"] = [0, 0, 0]): ThingHint => ({ at, keys: [["E", verb]] });
const furniture = (id: string, kind: PlacedFurniture["kind"]): PlacedFurniture => ({ id, kind, x: 0, y: 0, rotation: 0, lit: true });

const COUNTER: readonly Feature[] = ["cat", "handle", "deed", "letter", "egg"];

interface Eyes {
  readonly sees: (spot: { readonly x: number; readonly z: number }) => boolean;
  readonly aimsAt: PlacedFurniture | null;
  readonly isRoomOpen?: boolean;
  readonly isOn?: Feature;
}

function standAmong(features: readonly Feature[], sittingOnId: string | null = null, eyes: Eyes | null = null, isNewlySeated = false) {
  const done: string[] = [];
  const has = (feature: Feature) => features.includes(feature);
  const does = (deed: string) => () => void done.push(deed);
  const seat: TownSeat = { id: "seat:barber_chair-0-0", x: 0, z: 0, yaw: 0, floor: 0, height: 0.5, posture: { verb: "Sit down" } as TownSeat["posture"], moved: [0, 0], rose: 0 };
  const carrier = { doorstep: () => (has("doorstep") ? [0, 0] : null) } as unknown as Carrier;
  const cabs = {
    ...carrier,
    isAtKerb: () => has("kerb"),
    hail: () => () => undefined,
    pointed: has("map") ? { name: "the cinema", take: does("drove off") } : null,
    stopHere: does("asked to stop"),
  };
  const placed = [has("sofa") && furniture("sofa", "sofa"), has("lamp") && furniture("lamp", "neon_sign")].filter((item) => item !== false);
  const isThingOffered = (rivalDistance: number) => has("thing") && (rivalDistance > 0 || eyes?.isOn === "thing");
  const aimedLabel = eyes?.aimsAt ? hintToUse(eyes.aimsAt, eyes.isRoomOpen ?? true) : null;
  const around = {
    selfId: "me",
    self: { x: 0, y: 0, floor: 0, vx: 0, vy: 0, angle: 0, sittingOnId },
    at: [0, 0],
    feet: new THREE.Vector3(5, 0, 0),
    isNewlySeated,
    freeHands: 2,
    freeSeat: !sittingOnId && (has("seat") || has("tram seat")) ? seat : null,
    ride: sittingOnId === "tram" || sittingOnId === "cab" ? { id: sittingOnId, carrier: sittingOnId === "cab" ? cabs : carrier } : null,
    rivalDistance: Infinity,
    aimed: aimedLabel && { label: aimedLabel, press: does(`used ${eyes?.aimsAt?.id}`) },
    furniture: new Map(placed.map((item) => [item.id, item])),
    props: {
      openBoard: null,
      layout: { hallwayRect: { x: 0, y: 0, w: 1000, h: 1000 } },
      onSelectVakhter: has("guard") ? does("talked") : undefined,
      focusedStand: null,
      onUseMirror: does("changed the look"),
      onInteractFurniture: (id: string) => done.push(`used ${id}`),
      onSelectStand: does("opened the page"),
      send: (request: ClientMessage) => {
        if (request.type === "carry_cat") done.push(request.isCarrying ? "picked her up" : "put her down");
        if (request.type === "pet_cat") done.push("petted");
      },
      avatarStore: new Map([["ann", { name: "Ann" }]]),
      mailStore: { take: does("took the letter") },
    },
    body: {
      tellWhereIAm: () => undefined,
      carrierOf: () => (has("tram seat") ? carrier : null),
      getOn: does("got on"),
      getOff: does("got off"),
      sitDown: does("sat"),
      standUp: does("stood up"),
      whistle: does("whistled"),
      aimPaint: () => (has("paint") ? does("painted") : null),
      lookThrough: does("looked through"),
      operate: ({ id }: PlacedFurniture) => done.push(`used ${id}`),
    },
    things: {
      hands: {
        isWishingForSeat: () => false,
        hint: (_: unknown, rivalDistance: number) => (isThingOffered(rivalDistance) ? says("Take") : null),
        isUsable: (_: unknown, rivalDistance: number) => isThingOffered(rivalDistance) || has("full hands"),
        noticed: (_: unknown, rivalDistance: number) => (isThingOffered(rivalDistance) ? "ball:1" : null),
        pressUse: does("took"),
        giftFor: () => (has("gift") ? "pot:1" : null),
        give: does("gave"),
      },
      bearers: { company: () => [["ann", new THREE.Vector3(5, 0, 1)]] },
    },
    place: {
      balloon: null,
      flow: { cabs },
      cellarParty: { deedNear: () => (has("handle") ? { hint: says("Let off steam", spotOf("handle")), press: does("let off steam") } : null) },
      seatOf: () => (has("barber") ? seat : null),
      noticeNear: () => (has("notice") ? { at: [0, 0, 0], keys: [], note: "Next tram at noon" } : null),
      plan: { placements: has("telescope") ? [{ asset: "telescope", x: 0, y: 0, z: 0, rotY: 0, scale: 1 }] : [] },
      shops: { venues: { hintInSeat: () => null, deedNear: () => null } },
      open: { shops: { venues: { handiworkNear: () => (has("handiwork") ? { away: 1, hint: says("Dip it in Celadon"), press: does("dipped") } : null), hintInSeat: () => (has("piano") ? says("Stand up") : null), deedNear: () => (has("deed") ? { away: 1, hint: says("Ring the bell", spotOf("deed")), press: does("rang") } : null) } } },
    },
    motors: has("spring") ? { keyholeNear: () => ({ motor: { keyhole: { x: 0, y: 0, z: 0 } }, spring: { hasKey: true, isFull: false } }), lockedNear: () => null, crank: does("wound it up") } : null,
    stage: {
      mirrorNear: () => (has("mirror") ? { x: 0, y: 0, z: 0 } : undefined),
      eggs: { offerNear: ({ isForGifts }: { isForGifts: boolean }) => (has(isForGifts ? "egg's gift" : "egg") ? { label: isForGifts ? says("Share it") : says("Honk", spotOf("egg")), press: does(isForGifts ? "shared" : "honked") } : null) },
    },
    viewpoint: { caption: [0, 0, 0], isInsideHead: true, isFirstPerson: eyes !== null, isAhead: eyes?.sees ?? (() => true), missOf: ([, y, z]: ThingHint["at"]) => (eyes?.isOn && (eyes.isOn === "guard" ? y === GUARD_HEIGHT : z === spotOf(eyes.isOn)[2]) ? 0 : Infinity) },
    zaplatka: {
      hint: () => (has("cat in arms") ? { at: [0, 0, 0], keys: [["Q", "Put her down"]] } : has("cat") ? { at: spotOf("cat"), keys: [["E", "Pet Zaplatka"], ["Q", "Pick her up"]] } : null),
      isPettedBy: () => false,
      isCarriedBy: () => has("cat in arms"),
    },
    whiteboards: { near: () => (has("whiteboard") ? furniture("board", "whiteboard") : null) },
    gongs: { near: () => (has("gong") ? furniture("gong", "gong") : null) },
    mailCorner: { canTake: () => has("letter"), hint: says("Take your letter", spotOf("letter")) },
    pageBoards: { near: () => (has("page") ? { placement: { x: 0, z: 0, scale: 1 }, hit: {} } : null), open: () => true },
    elsewhere: { deedNear: () => null },
  } as unknown as Surroundings;
  const tag = chooseTag(offersAround(around));
  choosePress(offersAround(around))?.();
  const verbOn = (key: string) => tag?.label.keys.find(([shown]) => shown === key)?.[1];
  const lift = () => {
    chooseLift(offersAround(around))?.();
    return done.at(-1);
  };
  return { keys: tag?.label.keys ?? [], note: tag?.label.note, shines: tag?.shines, verb: verbOn("E"), liftVerb: verbOn("Q"), done, lift };
}

const deedWithSecondKey = { label: { at: [0, 0, 0], keys: [["E", "Next record"], ["F", "Take the sleeve"]] }, press: () => {}, also: () => {} } as const satisfies Offer;

const subsetsOf = <T>(all: readonly T[]): T[][] => all.reduce<T[][]>((sets, one) => [...sets, ...sets.map((set) => [...set, one])], [[]]);

describe("what one can do here", () => {
  it("answers the second key only while its tag is the one shown", () => {
    const cat: Offer = { label: says("Pet Zaplatka"), press: () => {} };
    expect(chooseTag([deedWithSecondKey, cat])?.also).toBe(deedWithSecondKey.also);
    expect(chooseTag([cat, deedWithSecondKey])?.also).toBeNull();
  });

  it.each(STANDING.map(([feature, verb, deed], i) => ({ feature, verb, deed, rest: STANDING.slice(i).map(([name]) => name) })))("offers the $feature before everything after it in the list", ({ verb, deed, rest }) => {
    expect(standAmong([...rest, "notice", "lamp"])).toMatchObject({ verb, done: [deed] });
  });

  it.each([
    { on: "tram", features: ["doorstep", "thing", "egg"], verb: "Get off", deed: "got off" },
    { on: "tram", features: ["thing", "egg"], verb: "Take", deed: "took" },
    { on: "cab", features: ["map", "doorstep", "egg"], verb: "Drive to the cinema", deed: "drove off" },
    { on: "cab", features: ["doorstep", "thing"], verb: "Get off", deed: "got off" },
    { on: "cab", features: ["thing", "egg"], verb: "Stop here", deed: "asked to stop" },
    { on: "seat:barber_chair-0-0", features: ["barber", "piano", "thing", "egg"], verb: "Done", deed: "stood up" },
    { on: "seat:stool-0-0", features: ["piano", "thing", "egg"], verb: "Stand up", deed: "stood up" },
    { on: "seat:bench-0-0", features: ["thing", "egg"], verb: "Take", deed: "took" },
    { on: "seat:bench-0-0", features: ["mirror", "cat", "handle", "deed", "lamp"], verb: undefined, deed: "stood up" },
    { on: "sofa", features: ["sofa", "thing", "lamp"], verb: undefined, deed: "used sofa" },
  ] as const)("offers $deed first to somebody sitting on $on among $features", ({ on, features, verb, deed }) => {
    const { verb: said, done } = standAmong(features, on);
    expect([said, done]).toEqual([verb, [deed]]);
  });

  it.each(LIFTED)("lifts and puts down what the label names: %s", (feature, verb, deed) => {
    const { liftVerb, lift } = standAmong([feature, "thing", "mirror", "lamp"]);
    expect([liftVerb, lift()]).toEqual([verb, deed]);
  });

  it("still sits down with E while the cat is in the arms", () => {
    expect(standAmong(["cat in arms", "seat"]).done).toEqual(["sat"]);
  });

  it("uses furniture without a label when nothing else is near, and still reads the notice", () => {
    expect(standAmong(["notice", "lamp"])).toMatchObject({ verb: undefined, note: "Next tram at noon", done: ["used lamp"] });
    expect(standAmong(["seat", "notice"])).toMatchObject({ verb: "Sit down", note: "Next tram at noon", done: ["sat"] });
  });

  it("lets a thing that is only somewhere near give way to a nearer deed", () => {
    const reaches: number[] = [];
    const hands = { isWishingForSeat: () => false, hint: (_: unknown, reach: number) => void reaches.push(reach), isUsable: () => false, noticed: () => null };
    const beside = (away: number | null) => ({ self: { angle: 0, sittingOnId: null }, feet: new THREE.Vector3(), rivalDistance: 25, place: { open: { shops: { venues: { deedNear: () => away && { away } } } } }, things: { hands } }) as unknown as Surroundings;
    for (const away of [null, 0.4, 2]) offerThing(beside(away));
    expect(reaches.map((reach) => reach * WORLD_SCALE)).toEqual([1, 0.4, 1].map((metres) => expect.closeTo(metres)));
  });

  describe("through one's own eyes", () => {
    const lookingAt = (aimsAt: PlacedFurniture | null): Eyes => ({ sees: () => true, aimsAt });

    it("offers nothing that is behind one's back, except to get up from where one sits", () => {
      const lookingAway: Eyes = { sees: () => false, aimsAt: null };
      expect(standAmong(["cat", "handle", "deed", "seat", "mirror", "whiteboard", "page", "telescope", "egg", "lamp"], null, lookingAway)).toMatchObject({ verb: undefined, done: [] });
      expect(standAmong(["doorstep"], "tram", lookingAway)).toMatchObject({ verb: "Get off", done: ["got off"] });
    });

    it("uses only the furniture in the middle of the view, and says what will happen", () => {
      expect(standAmong(["lamp"], null, lookingAt(null)).done).toEqual([]);
      expect(standAmong(["lamp"], null, lookingAt(furniture("tank", "aquarium")))).toMatchObject({ verb: "Feed the fish", done: ["used tank"] });
      expect(standAmong([], null, lookingAt({ ...furniture("fire", "fireplace"), lit: false })).verb).toBe("Light the fire");
      expect(standAmong([], null, lookingAt(furniture("rack", "ride_rack"))).done).toEqual([]);
    });

    it("prefers the thing the eye is on, then the furniture in the middle of the view, then everything that is only near", () => {
      const tank = lookingAt(furniture("tank", "aquarium"));
      expect(standAmong(["thing", "seat"], null, { ...tank, isOn: "thing" })).toMatchObject({ verb: "Take", done: ["took"] });
      for (const feature of ["thing", "handle", "deed", "seat", "mirror", "whiteboard", "page", "telescope", "egg"] as const) expect(standAmong([feature], null, tank), feature).toMatchObject({ verb: "Feed the fish", done: ["used tank"] });
    });
  });

  it.each(STANDING.filter(([feature]) => ["thing", "guard", ...COUNTER].includes(feature)))("does what the eye is on at a counter where everything is within reach: %s", (isOn, verb, deed) => {
    const counter = [...STANDING.map(([feature]) => feature), "paint", "lamp"] as const;
    for (const aimsAt of [null, furniture("tank", "aquarium")]) expect(standAmong(counter, null, { sees: () => true, aimsAt, isOn })).toMatchObject({ verb, done: [deed] });
  });

  it("goes on with what is in the hands, whoever the eye is on", () => {
    expect(standAmong(["full hands", "guard"], null, { sees: () => true, aimsAt: null, isOn: "guard" }).done).toEqual(["took"]);
  });

  it("tells somebody who has just sat down how to get up again, and then keeps quiet", () => {
    expect(standAmong([], "seat:bench-0-0", null, true)).toMatchObject({ verb: "Stand up", done: ["stood up"] });
    expect(standAmong(["sofa"], "sofa", null, true).keys).toEqual([["W A S D", "Get up"]]);
    for (const seat of ["seat:bench-0-0", "sofa"]) expect(standAmong(["sofa"], seat).keys).toEqual([]);
  });

  it("promises nothing that a locked room refuses, but still lets one sit and play there", () => {
    const inLockedRoom = (kind: PlacedFurniture["kind"]) => standAmong([], null, { sees: () => true, aimsAt: furniture("it", kind), isRoomOpen: false }).verb;
    expect((["fireplace", "neon_sign", "espresso_bar", "plant"] as const).map(inLockedRoom)).toEqual([undefined, undefined, undefined, undefined]);
    expect([inLockedRoom("armchair"), inLockedRoom("chess_table")]).toEqual(["Sit down", "Play chess"]);
  });

  it("lights up a thing only while its label is the one shown", () => {
    expect(standAmong(["thing", "mirror"]).shines).toBe("ball:1");
    expect(standAmong(["thing", "cat"]).shines).toBeNull();
  });

  it("never names a deed that the key does not do", () => {
    const isTrue = (features: readonly Feature[], on: string | null) => {
      const { verb, done } = standAmong(features, on);
      return verb === undefined || [...STANDING, ...SEATED].some(([, said, deed]) => said === verb && deed === done[0]);
    };
    expect(subsetsOf<Feature>([...STANDING.map(([name]) => name), "paint", "lamp", "full hands"]).filter((features) => !isTrue(features, null))).toEqual([]);
    for (const on of ["tram", "sofa", "seat:bench-0-0"]) expect(subsetsOf<Feature>([...SEATED.map(([name]) => name), "sofa", "egg", "paint", "full hands"]).filter((features) => !isTrue(features, on)), on).toEqual([]);
  });
});
