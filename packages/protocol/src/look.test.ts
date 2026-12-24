import { describe, expect, it } from "vitest";
import { colorForUser } from "./userColor.ts";
import { LOOK_OPTIONS, LOOK_SLOTS, LookCodeSchema, decodeLook, defaultLook, encodeLook, lookOfIdentity, lookOfShopkeeper, randomLook } from "./look.ts";

function isWearable(code: string): boolean {
  const look = decodeLook(code);
  return LOOK_SLOTS.every((slot) => (LOOK_OPTIONS[slot] as readonly unknown[]).includes(look[slot]));
}

describe("a look code", () => {
  it("keeps every option of every slot", () => {
    const base = lookOfIdentity("someone");
    for (const slot of LOOK_SLOTS) {
      expect(new Set<unknown>(LOOK_OPTIONS[slot]).size, `${slot} repeats an option`).toBe(LOOK_OPTIONS[slot].length);
      for (const option of LOOK_OPTIONS[slot]) {
        const look = { ...base, [slot]: option };
        expect(decodeLook(encodeLook(look))).toEqual(look);
      }
    }
  });

  it("is a few dozen bytes that the schema accepts", () => {
    const code = encodeLook(lookOfIdentity("someone"));
    expect(code.length).toBeLessThanOrEqual(48);
    expect(LookCodeSchema.safeParse(code).success).toBe(true);
  });

  it("dresses a person whatever the schema lets through", () => {
    let seed = 7;
    const random = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
    const letters = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz-_";
    for (let i = 0; i < 400; i += 1) {
      const code = Array.from({ length: Math.floor(random() * 65) }, () => letters[Math.floor(random() * 64)]).join("");
      expect(LookCodeSchema.safeParse(code).success && isWearable(code), code).toBe(true);
    }
    expect(isWearable("")).toBe(true);
  });
});

it("gives strangers in the street different looks and each of them always the same one", () => {
  const codes = Array.from({ length: 200 }, (_, i) => encodeLook(lookOfIdentity(`discord:${1000 + i}`)));
  expect(new Set(codes).size).toBe(codes.length);
  expect(encodeLook(lookOfIdentity("discord:1000"))).toBe(codes[0]);
  const seen = (slot: "skin" | "hair" | "top" | "topColor") => new Set(codes.map((code) => decodeLook(code)[slot])).size;
  expect(seen("skin")).toBe(LOOK_OPTIONS.skin.length);
  expect(seen("hair")).toBeGreaterThan(9);
  expect(seen("top")).toBe(LOOK_OPTIONS.top.length);
  expect(seen("topColor")).toBeGreaterThan(10);
});

it("chooses nothing for a person but the colour of their hoodie", () => {
  const { topColor: ann, ...known } = defaultLook("Ann");
  const { topColor: bob, ...same } = defaultLook("bob");
  expect(known).toEqual(same);
  expect(known).toMatchObject({ skin: 0xf0c3a0, build: "medium", hair: "tousled", top: "hoodie", topPattern: "plain" });
  expect([ann, bob].map((color) => `#${color.toString(16)}`)).toEqual([colorForUser("Ann"), colorForUser("bob")]);
  expect(decodeLook(encodeLook(defaultLook("Ann")))).toEqual(defaultLook("Ann"));
});

it("never surprises anybody with a head covering", () => {
  let seed = 3;
  const random = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
  expect(Array.from({ length: 2000 }, () => randomLook(random).hair)).not.toContain("hijab");
});

it("dresses a shopkeeper in an apron over a look that stays the same for the same shop", () => {
  const keeper = lookOfShopkeeper("bakery", 0xe2a63d);
  expect(keeper).toEqual(lookOfShopkeeper("bakery", 0xe2a63d));
  expect(keeper).toMatchObject({ outer: "apron", outerColor: 0xe2a63d, bag: "none", hair: lookOfIdentity("bakery").hair });
  expect(decodeLook(encodeLook(keeper))).toEqual(keeper);
});

it("shows a look saved before a choice existed without that choice", () => {
  const before = encodeLook(lookOfIdentity("someone")).slice(0, LOOK_SLOTS.indexOf("outer"));
  expect(decodeLook(before)).toMatchObject({ outer: "none", scarf: "none", bag: "none", headphones: "none", pin: "none", hat: "none", sleeves: "down", cuffs: "down", print: "none" });
});
