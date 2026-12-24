import { GOOD_KINDS, type GoodKind } from "../things/goodKinds.ts";
import { MOUTHS } from "../things/goals.ts";
import { ARM_REACH } from "../things/goods.ts";
import { kindOf, specOf } from "../things/catalog.ts";
import type { ThingHome } from "../things/thing.ts";
import { USES } from "../things/uses.ts";
import { INTERACT_META } from "./easterEggs.ts";
import type { PackedKit, PackedModel } from "./kitFormat.ts";
import { PERENNIAL_RECIPES } from "./perennials.ts";
import { inQuad, type Placement, type Quad } from "./plan.ts";
import { type Answer, REGISTER } from "./register.ts";
import { SEAT_POSES } from "./seatPoses.ts";
import { SHRUB_RECIPES } from "./shrubs.ts";
import { TREE_FORMS } from "./trees.ts";
import { FLEET, HIRED, TWO_WHEELERS } from "./vehicles/catalog.ts";

export function answerTo(model: string): Answer {
  if (model in SEAT_POSES || model in MOUTHS || model in USES || model in INTERACT_META) return "use";
  if (model in TREE_FORMS || model in SHRUB_RECIPES || model in PERENNIAL_RECIPES) return "grown";
  if (model in FLEET || model in HIRED || model in TWO_WHEELERS) return "in traffic";
  return (REGISTER as Readonly<Record<string, Answer>>)[model]!;
}

export interface Counted {
  readonly place: string;
  readonly what: string;
  readonly on: string | null;
  readonly answer: Answer;
  readonly count: number;
}

export interface Site {
  readonly place: string;
  readonly placements: readonly Placement[];
  readonly things: readonly ThingHome[];
}

export function takeCensus(sites: readonly Site[], { models }: PackedKit, within: Quad, answerOf: (model: string) => Answer = answerTo, goodsAnswer: "take" | "owes take" = "take"): Counted[] {
  const byName = new Map(models.map((model) => [model.name, model]));
  const goodsOf = (asset: string): PackedModel[] => {
    const goods: PackedModel[] = [];
    for (let i = 1; byName.has(`${asset}#${i}`); i += 1) goods.push(byName.get(`${asset}#${i}`)!);
    return goods;
  };
  const counted = new Map<string, Counted>();
  const count = (one: Omit<Counted, "count">) => {
    const key = [one.place, one.what, one.on, one.answer].join("|");
    counted.set(key, { ...one, count: (counted.get(key)?.count ?? 0) + 1 });
  };
  for (const { place, placements, things } of sites) {
    for (const { asset, x, y, z } of placements) {
      if (!inQuad(within, x, z) || asset.includes("#")) continue;
      const goods = goodsOf(asset);
      const isWhole = goods.length === 1 && goods[0]!.count === byName.get(asset)!.count;
      if (!isWhole) count({ place, what: asset, on: null, answer: answerOf(asset) });
      for (const { good } of goods) {
        const height = y + good!.foot[1];
        count({ place, what: GOOD_KINDS[good!.kind as GoodKind].name, on: asset, answer: height > ARM_REACH ? "out of reach" : goodsAnswer });
      }
    }
    for (const { id } of things) count({ place, what: specOf(id)!.name, on: kindOf(id), answer: "take" });
  }
  return [...counted.values()];
}
