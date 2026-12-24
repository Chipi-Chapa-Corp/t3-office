import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { type Act, Actor } from "../people/testing/actor.ts";
import { Doll } from "../people/testing/doll.ts";
import { LOOKS } from "../people/testing/looks.ts";
import { KINDS, carveThings } from "./catalog.ts";
import { type Solid, cutsBetween, gapBetween, solidOfCarving } from "./testing/clearance.ts";
import type { ThingSpec } from "./thing.ts";

const DEEPEST = 0.01;
const FARTHEST = 0.012;
const SETTLED = 1.6;
const ACTS: readonly Act[] = [{ pace: 0 }, { pace: 3 }];
const TURNING: Act = { pace: 3, turning: 1.6 };
const HANDS_ON = { bicycle: [true, true], scooter: [true, true], board: [false, false], blades: [false, false] } as const;

const EXCUSED: readonly { readonly what: RegExp; readonly upTo: number; readonly because: string }[] = [
  { what: /^\S*(guitar|dreadnought|ukulele) used by \w+: right hand off/, upTo: 0.04, because: "it strums above the strings" },
  { what: /^\S*(guitar|dreadnought) used by puffer: (torso|legs) inside/, upTo: 0.02, because: "a puffer is soft where the guitar leans on it" },
  { what: /^\S*(guitar|dreadnought) used by raincoat: torso inside/, upTo: 0.046, because: "the front of the coat rides up with the knee" },
  { what: /^ukulele used .*: left hand off/, upTo: 0.015, because: "its neck is thinner than a large hand" },
  { what: /^(ukulele|chalk) .*hand inside/, upTo: 0.013, because: "the fist does not close as tightly as it is thin" },
  { what: /^popcorn .*: left hand off/, upTo: 0.08, because: "it reaches for the popcorn and brings it to the mouth" },
  { what: /^tomato used .*: right hand off/, upTo: 0.023, because: "the bites are gone and the hand stays where it was" },
  { what: /^bicycle used .*: (legs|hem) inside/, upTo: 0.035, because: "the thighs and the skirt close round the saddle" },
  { what: /^rollerblades used .*: legs inside/, upTo: 0.06, because: "the foot is in the boot" },
];

const carving = carveThings();
const solids = new Map<string, Solid>();

function solidFor(asset: string): Solid {
  const solid = solids.get(asset) ?? solidOfCarving(carving[asset]!);
  solids.set(asset, solid);
  return solid;
}

function handsOn({ carry, use }: ThingSpec, isUsed: boolean): readonly [right: boolean, left: boolean] {
  if (isUsed && use.type === "ride") return HANDS_ON[use.on.type];
  if (carry.type === "beside") return [false, true];
  const hold = !isUsed ? carry : use.type === "play" ? use.hold(0, 1) : use.type === "raise" ? use.hold(0) : use.type === "throw" ? use.windUp! : "hold" in use ? use.hold : carry;
  return [hold.hands[0] !== null, hold.hands[1] !== null];
}

const isEverUsed = ({ use }: ThingSpec) => !(use.type === "release" || use.type === "wear" || (use.type === "throw" && !use.windUp));

function limitOf(name: string): number {
  return EXCUSED.find(({ what }) => what.test(name))?.upTo ?? (name.endsWith("off") ? FARTHEST : DEEPEST);
}

function worstOf(kind: string, spec: ThingSpec): Map<string, number> {
  const worst = new Map<string, number>();
  const note = (name: string, depth: number) => worst.set(name, Math.max(depth, worst.get(name) ?? 0));
  for (const [dress, look] of Object.entries(LOOKS)) for (const isUsed of isEverUsed(spec) ? [false, true] : [false]) for (const act of isUsed && spec.use.type === "ride" && handsOn(spec, isUsed)[0] ? [...ACTS, TURNING] : ACTS) {
    const actor = new Actor(look);
    const doll = new Doll(look, actor.skeleton);
    const id = actor.hold(kind, isUsed, isUsed ? 1 : 0);
    let frame = 0;
    for (const time of actor.play(act, SETTLED + (act.pace ? 0.4 : 0.03))) {
      if (time < SETTLED || (frame += 1) % 5 !== 1) continue;
      const { matrix, motion } = actor.bearers.carriageOf("me", id)!;
      const shown = spec.pieces(motion).flatMap(({ asset, matrix: offset }) => (offset ? [{ solid: solidFor(asset), place: matrix.clone().multiply(offset) }] : []));
      const doing = `${kind} ${isUsed ? "used" : "carried"} by ${dress}`;
      for (const { solid, place } of shown) for (const { limb, side, depth } of cutsBetween(solid, place, actor.body, doll)) note(`${doing}: ${side && `${side} `}${limb} inside`, depth);
      handsOn(spec, isUsed).forEach((isOn, i) => {
        if (isOn && !(spec.dribble && act.pace)) note(`${doing}: ${i ? "left" : "right"} hand off`, Math.min(...shown.map(({ solid, place }) => gapBetween(solid, place, actor.body, i as 0 | 1))));
      });
    }
  }
  return worst;
}

describe("a thing in the hands", () => {
  beforeAll(() => void vi.useFakeTimers({ toFake: ["performance"] }));
  afterAll(() => void vi.useRealTimers());

  it.each(Object.entries(KINDS).filter(([, { use }]) => use.type !== "fixed"))("touches the palm and nothing else: %s", (kind, spec) => {
    const wrong = [...worstOf(kind, spec)]
      .filter(([name, depth]) => depth > limitOf(name))
      .map(([name, depth]) => `${name} ${(depth * 100).toFixed(1)} cm`);
    expect(wrong, wrong.join(" | ")).toEqual([]);
  }, 60_000);
});
