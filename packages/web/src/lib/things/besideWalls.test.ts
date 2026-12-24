import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { LOOKS } from "../people/testing/looks.ts";
import { KINDS } from "./catalog.ts";
import { PLACES, standAt, TIGHT_PLACES } from "./testing/atTheWall.ts";
import type { ThingSpec } from "./thing.ts";

const DEEPEST = 0.03;
const OFF_THE_NECK = 0.001;
const INTO_THE_BODY = 0.025;
const INTO_THE_HAIR = 0.035;
const EXCUSED: readonly { readonly what: RegExp; readonly upTo: number; readonly because: string }[] = [
  { what: /^party_balloon/, upTo: 0.1, because: "it floats on a string and is soft" },
  { what: /^sparkler used/, upTo: 0.1, because: "it is held out at arm's length" },
  { what: /^bubble_hoop used/, upTo: 0.29, because: "it is a stick as long as an arm, swept through the air" },
  { what: /^book used in front/, upTo: 0.1, because: "it is read at the distance of the eyes" },
  { what: /^traffic_cone .* in front/, upTo: 0.145, because: "it is as wide as the space that is left" },
  { what: /^tally .* in front/, upTo: 0.18, because: "the board is as wide as the person and stands on legs" },
  { what: /^kite carried/, upTo: 0.085, because: "with its ribbon it is longer than the person is wide and only fits along the wall" },
  { what: / with walls on both sides/, upTo: 0.1, because: "a guitar and its player do not fit a doorway sideways" },
  { what: /^(tally|straw_hat|\w+_guitar used)/, upTo: 0.065, because: "the elbows stand out from the sides" },
];

const isHeldInUse = ({ use }: ThingSpec) => ["consume", "read", "raise", "play", "pour", "tune"].includes(use.type);
const limitOf = (name: string) => EXCUSED.find(({ what }) => what.test(name))?.upTo ?? DEEPEST;

beforeAll(() => void vi.useFakeTimers({ toFake: ["performance"] }));
afterAll(() => void vi.useRealTimers());

describe("full hands beside a wall", () => {
  it.each(Object.entries(KINDS).filter(([, { carry, use }]) => carry.type === "held" && use.type !== "fixed"))("keep out of it, and out of the clothes: %s", (kind, spec) => {
    const wrong: string[] = [];
    for (const isUsed of isHeldInUse(spec) ? [false, true] : [false]) for (const [where, place] of Object.entries(PLACES)) {
      const { past, inside, offTheNeck } = standAt(place, LOOKS.tee!, kind, isUsed);
      const name = `${kind} ${isUsed ? "used" : "carried"} ${where}`;
      for (const [what, depth] of Object.entries(past)) if (depth > limitOf(name)) wrong.push(`${name}: the ${what} is ${(depth * 100).toFixed(1)} cm in the wall`);
      if (offTheNeck > OFF_THE_NECK) wrong.push(`${name}: the head is ${(offTheNeck * 100).toFixed(1)} cm off the neck`);
      if (inside > INTO_THE_BODY) wrong.push(`${name}: ${(inside * 100).toFixed(1)} cm in the body`);
    }
    expect(wrong, wrong.join(" | ")).toEqual([]);
  }, 60_000);
});

describe("an open umbrella", () => {
  it.each(Object.keys(LOOKS))("leans away from a wall and folds in where it is too narrow, clear of the head: %s", (dress) => {
    for (const [where, place] of Object.entries(TIGHT_PLACES)) {
      const { past, inside } = standAt(place, LOOKS[dress]!, "umbrella", true);
      expect(past.thing, where).toBeLessThan(DEEPEST);
      expect(inside, where).toBeLessThan(INTO_THE_HAIR);
    }
  }, 60_000);
});
