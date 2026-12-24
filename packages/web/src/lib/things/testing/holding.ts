import { type Act, Actor } from "../../people/testing/actor.ts";
import { Doll } from "../../people/testing/doll.ts";
import { LOOKS } from "../../people/testing/looks.ts";
import type { ThingSpec } from "../thing.ts";
import { type Solid, cutsBetween, gapBetween } from "./clearance.ts";

export const DEEPEST = 0.01;
export const FARTHEST = 0.012;
const SETTLED = 1.6;
const ACTS: readonly Act[] = [{ pace: 0 }, { pace: 3 }];
const TURNING: Act = { pace: 3, turning: 1.6 };
const HANDS_ON = { bicycle: [true, true], scooter: [true, true], board: [false, false], blades: [false, false], chair: [true, true] } as const;

function handsOn({ carry, use }: ThingSpec, isUsed: boolean): readonly [right: boolean, left: boolean] {
  if (isUsed && use.type === "ride") return HANDS_ON[use.on.type];
  if (carry.type === "beside") return [false, true];
  const hold = !isUsed ? carry : use.type === "play" ? use.hold(0, 1) : use.type === "raise" ? use.hold(0) : use.type === "throw" ? use.windUp! : "hold" in use ? use.hold : carry;
  return [hold.hands[0] !== null, hold.hands[1] !== null];
}

const isEverUsed = ({ use }: ThingSpec) => !(use.type === "release" || use.type === "wear" || (use.type === "throw" && !use.windUp));

export function worstOf(kind: string, id: string, spec: ThingSpec, solidFor: (asset: string) => Solid): Map<string, number> {
  const worst = new Map<string, number>();
  const note = (name: string, depth: number) => worst.set(name, Math.max(depth, worst.get(name) ?? 0));
  for (const [dress, look] of Object.entries(LOOKS)) for (const isUsed of isEverUsed(spec) ? [false, true] : [false]) for (const act of isUsed && spec.use.type === "ride" && handsOn(spec, isUsed)[0] ? [...ACTS, TURNING] : ACTS) {
    const actor = new Actor(look);
    const doll = new Doll(look, actor.skeleton);
    actor.hold(id, isUsed, isUsed ? 1 : 0);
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
