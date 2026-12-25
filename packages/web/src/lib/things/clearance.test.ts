import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { inDetail } from "../world/carver.ts";
import { KINDS, carveThings } from "./catalog.ts";
import { solidOfCarving, solidsOf } from "./testing/clearance.ts";
import { DEEPEST, FARTHEST, worstOf } from "./testing/holding.ts";

const EXCUSED: readonly { readonly what: RegExp; readonly upTo: number; readonly because: string }[] = [
  { what: /^\S*(guitar|dreadnought|ukulele) used by \w+: right hand off/, upTo: 0.04, because: "it strums above the strings" },
  { what: /^\S*(guitar|dreadnought) used by puffer: (torso|legs) inside/, upTo: 0.02, because: "a puffer is soft where the guitar leans on it" },
  { what: /^\S*(guitar|dreadnought) used by raincoat: torso inside/, upTo: 0.036, because: "the front of the coat lies on the raised knee" },
  { what: /^chalk carried by raincoat: hem inside/, upTo: 0.013, because: "the arm brushes the hanging coat as it swings" },
  { what: /^skateboard carried by raincoat: right forearm inside/, upTo: 0.013, because: "the loose sleeve gives where the board leans on it" },
  { what: /^ukulele used .*: left hand off/, upTo: 0.015, because: "its neck is thinner than a large hand" },
  { what: /^(ukulele|chalk) .*hand inside/, upTo: 0.013, because: "the fist does not close as tightly as it is thin" },
  { what: /^popcorn .*: left hand off/, upTo: 0.08, because: "it reaches for the popcorn and brings it to the mouth" },
  { what: /^tomato used .*: right hand off/, upTo: 0.023, because: "the bites are gone and the hand stays where it was" },
  { what: /^bicycle used .*: (legs|hem) inside/, upTo: 0.038, because: "the thighs and the skirt close round the saddle" },
  { what: /^rollerblades used .*: legs inside/, upTo: 0.06, because: "the foot is in the boot" },
];

const carving = carveThings();
const solidFor = solidsOf((asset) => inDetail(() => solidOfCarving(carving[asset]!)));

function limitOf(name: string): number {
  return EXCUSED.find(({ what }) => what.test(name))?.upTo ?? (name.endsWith("off") ? FARTHEST : DEEPEST);
}

describe("a thing in the hands", () => {
  beforeAll(() => void vi.useFakeTimers({ toFake: ["performance"] }));
  afterAll(() => void vi.useRealTimers());

  it.each(Object.entries(KINDS).filter(([, { use }]) => use.type !== "fixed"))("touches the palm and nothing else: %s", (kind, spec) => {
    const wrong = [...worstOf(kind, `${kind}:one`, spec, solidFor)]
      .filter(([name, depth]) => depth > limitOf(name))
      .map(([name, depth]) => `${name} ${(depth * 100).toFixed(1)} cm`);
    expect(wrong, wrong.join(" | ")).toEqual([]);
  }, 60_000);
});
