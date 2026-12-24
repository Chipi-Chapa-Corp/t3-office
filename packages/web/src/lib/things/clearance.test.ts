import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { Actor } from "../people/testing/actor.ts";
import { Doll } from "../people/testing/doll.ts";
import { LOOKS } from "../people/testing/looks.ts";
import { KINDS, carveThings } from "./catalog.ts";
import { type Solid, cutsBetween, gapBetween, solidOfCarving } from "./testing/clearance.ts";
import type { ThingSpec } from "./thing.ts";

const DEEPEST = 0.01;
const FARTHEST = 0.012;
const SETTLED = 0.7;
const PACES = { standing: 0, walking: 3 } as const;

const EXCUSED: Readonly<Record<string, { readonly upTo: number; readonly because: string }>> = {};

const carving = carveThings();
const solids = new Map<string, Solid>();

function solidFor(asset: string): Solid {
  const solid = solids.get(asset) ?? solidOfCarving(carving[asset]!);
  solids.set(asset, solid);
  return solid;
}

function handsOn({ carry, use }: ThingSpec, isUsed: boolean): readonly [right: boolean, left: boolean] {
  if (carry.type === "beside") return [isUsed, true];
  const hold = !isUsed ? carry : use.type === "play" ? use.hold(0, 1) : use.type === "raise" ? use.hold(0) : use.type === "throw" ? use.windUp! : "hold" in use ? use.hold : carry;
  return [hold.hands[0] !== null, hold.hands[1] !== null];
}

const isEverUsed = ({ use }: ThingSpec) => !(use.type === "release" || use.type === "wear" || (use.type === "throw" && !use.windUp));

interface Worst {
  readonly depth: number;
  readonly dress: string;
}

function worstOf(kind: string, spec: ThingSpec): Map<string, Worst> {
  const worst = new Map<string, Worst>();
  for (const [dress, look] of Object.entries(LOOKS)) for (const isUsed of isEverUsed(spec) ? [false, true] : [false]) for (const [act, pace] of Object.entries(PACES)) {
    const note = (name: string, depth: number) => {
      if (depth > (worst.get(name)?.depth ?? 0)) worst.set(name, { depth, dress });
    };
    const actor = new Actor(look);
    const doll = new Doll(look, actor.skeleton);
    const id = actor.hold(kind, isUsed, isUsed ? 1 : 0);
    let frame = 0;
    for (const time of actor.play({ pace }, SETTLED + (pace ? 0.4 : 0.03))) {
      if (time < SETTLED || (frame += 1) % 5 !== 1) continue;
      const { matrix, motion } = actor.bearers.carriageOf("me", id)!;
      const shown = spec.pieces(motion).flatMap(({ asset, matrix: offset }) => (offset ? [{ solid: solidFor(asset), place: matrix.clone().multiply(offset) }] : []));
      const doing = `${isUsed ? "used" : "carried"} ${act}`;
      for (const { solid, place } of shown) for (const { limb, side, depth } of cutsBetween(solid, place, actor, doll)) note(`${doing}: ${side && `${side} `}${limb} inside`, depth);
      handsOn(spec, isUsed).forEach((isOn, i) => {
        if (isOn) note(`${doing}: ${i ? "left" : "right"} hand off`, Math.min(...shown.map(({ solid, place }) => gapBetween(solid, place, actor.body, i as 0 | 1))));
      });
    }
  }
  return worst;
}

describe("a thing in the hands", () => {
  beforeAll(() => void vi.useFakeTimers({ toFake: ["performance"] }));
  afterAll(() => void vi.useRealTimers());

  it.each(Object.entries(KINDS))("touches the palm and nothing else: %s", (kind, spec) => {
    const wrong = [...worstOf(kind, spec)]
      .filter(([name, { depth }]) => depth > (EXCUSED[`${kind} ${name}`]?.upTo ?? (name.endsWith("off") ? FARTHEST : DEEPEST)))
      .map(([name, { depth, dress }]) => `${name} ${(depth * 100).toFixed(1)} cm (${dress})`);
    expect(wrong, wrong.join(" | ")).toEqual([]);
  });
});
