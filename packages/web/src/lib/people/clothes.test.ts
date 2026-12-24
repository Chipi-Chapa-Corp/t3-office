import { describe, expect, it } from "vitest";
import { type Look, lookOfIdentity } from "@t3-office/protocol";
import { fit } from "./testing/pokes.ts";
import { POSES, play } from "./testing/poses.ts";

const DEEP = 0.012;
const MOST_DEEP_SPOTS = 3;

const OUTFITS: readonly Partial<Look>[] = [
  { top: "hoodie", bottom: "jeans", hair: "long", build: "medium", shoes: "sneakers" },
  { top: "shirt", bottom: "shorts", hair: "braids", build: "broad", shoes: "boots" },
  { top: "tee", bottom: "skirt", hair: "ponytail", build: "slight", shoes: "loafers" },
  { top: "blazer", bottom: "chinos", hair: "afro", build: "sturdy", shoes: "loafers" },
  { top: "blazer", bottom: "skirt", hair: "bob", build: "slim", shoes: "boots" },
  { top: "knit", bottom: "skirt", hair: "hijab", build: "curvy", shoes: "sneakers" },
  { top: "dress", bottom: "jeans", hair: "long", build: "curvy", shoes: "boots" },
];

describe("nothing worn cuts through what is worn over it", () => {
  it.each(OUTFITS.map((outfit) => ({ name: Object.values(outfit).join(", "), outfit })))("$name", ({ outfit }) => {
    const { skeleton, findPokes } = fit({ ...lookOfIdentity("model"), ...outfit });
    for (const pose of POSES) {
      for (const moment of play(pose, skeleton)) {
        const deep = findPokes().filter(({ depth }) => depth > DEEP);
        expect(deep.length, `${pose}, ${moment}: ${JSON.stringify(deep.slice(0, 4))}`).toBeLessThanOrEqual(MOST_DEEP_SPOTS);
      }
    }
  }, 40_000);
});
