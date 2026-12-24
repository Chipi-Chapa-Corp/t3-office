import { describe, expect, it } from "vitest";
import { type Look, lookOfIdentity } from "@t3-office/protocol";
import { LOOSE, fit } from "./testing/pokes.ts";
import { POSES, play } from "./testing/poses.ts";

const DEEP = 0.012;
const MOST_DEEP_SPOTS = 3;

const PLAIN: Partial<Look> = { outer: "none", scarf: "none", bag: "none", headphones: "none", pin: "none", hat: "none", sleeves: "down", cuffs: "down", print: "none" };

const OUTFITS: readonly Partial<Look>[] = [
  { top: "hoodie", bottom: "jeans", hair: "long", build: "medium", shoes: "sneakers" },
  { top: "shirt", bottom: "shorts", hair: "braids", build: "broad", shoes: "boots" },
  { top: "tee", bottom: "skirt", hair: "ponytail", build: "slight", shoes: "loafers" },
  { top: "blazer", bottom: "chinos", hair: "afro", build: "sturdy", shoes: "loafers" },
  { top: "blazer", bottom: "skirt", hair: "bob", build: "slim", shoes: "boots" },
  { top: "knit", bottom: "skirt", hair: "hijab", build: "curvy", shoes: "sneakers" },
  { top: "dress", bottom: "jeans", hair: "long", build: "curvy", shoes: "boots" },
  { top: "hoodie", bottom: "overalls", hair: "braids", build: "medium", outer: "denim", bag: "backpack" },
  { top: "tee", bottom: "overalls", hair: "long", build: "broad", bag: "satchel", pin: "star" },
  { top: "hoodie", bottom: "jeans", hair: "long", build: "sturdy", outer: "puffer", bag: "backpack", headphones: "over-ear" },
  { top: "dress", bottom: "jeans", hair: "ponytail", build: "curvy", outer: "raincoat", scarf: "knitted", bag: "satchel" },
  { top: "shirt", bottom: "skirt", hair: "afro", build: "slight", outer: "denim", scarf: "knitted", headphones: "over-ear" },
  { top: "knit", bottom: "skirt", hair: "bun", build: "medium", outer: "apron", pin: "heart" },
  { top: "shirt", bottom: "chinos", hair: "crop", build: "sturdy", outer: "apron" },
  { top: "knit", bottom: "chinos", hair: "crop", build: "broad", outer: "raincoat" },
  { top: "shirt", bottom: "jeans", hair: "long", build: "medium", shoes: "boots", sleeves: "rolled", cuffs: "rolled", hat: "bucket" },
  { top: "hoodie", bottom: "chinos", hair: "curly", build: "broad", shoes: "sneakers", outer: "denim", sleeves: "rolled", cuffs: "rolled", hat: "beanie" },
  { top: "tee", bottom: "chinos", hair: "ponytail", build: "slim", shoes: "loafers", outer: "denim", cuffs: "rolled", print: "peaks", hat: "cap" },
];

describe("nothing worn cuts through what is worn over it", () => {
  it.each(OUTFITS.map((outfit) => ({ name: Object.values(outfit).join(", "), outfit })))("$name", ({ outfit }) => {
    const { skeleton, findPokes } = fit({ ...lookOfIdentity("model"), ...PLAIN, ...outfit });
    for (const pose of POSES) {
      for (const moment of play(pose, skeleton)) {
        const deep = findPokes().filter(({ depth }) => depth > DEEP);
        expect(deep.length, `${pose}, ${moment}: ${JSON.stringify(deep.slice(0, 4))}`).toBeLessThanOrEqual(outfit.outer === "raincoat" ? 0 : MOST_DEEP_SPOTS);
      }
    }
  }, 40_000);
});

const UNDER_THE_RAINCOAT: readonly Partial<Look>[] = [
  { top: "knit", bottom: "overalls", build: "medium" },
  { top: "knit", bottom: "overalls", build: "slim" },
  { top: "knit", bottom: "overalls", build: "sturdy" },
  { top: "dress", bottom: "jeans", build: "curvy" },
  { top: "tee", bottom: "skirt", build: "medium" },
];

it.each(UNDER_THE_RAINCOAT)("a raised knee stays under a raincoat: $top, $bottom, $build", (outfit) => {
  const look = { ...lookOfIdentity("model"), ...PLAIN, ...outfit, outer: "raincoat" } as const;
  const { skeleton, findPokes } = fit(look, LOOSE);
  const coat = `gloss ${look.outerColor.toString(16)}`;
  for (const pace of ["walk", "run"]) {
    const spots = Array.from(play(pace, skeleton), () => findPokes().filter(({ inner, outer, at }) => outer === coat && !/^(skin|gloss)/.test(inner) && at[1]! < 0.8).length);
    expect(spots.reduce((sum, count) => sum + count, 0) / spots.length, pace).toBeLessThan(1);
  }
}, 40_000);
