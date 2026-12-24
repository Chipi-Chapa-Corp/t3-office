import { type Clay, heightOf, radiusAt } from "../../venues/pottery/clay.ts";
import { clayIn, lookOfPot, POT } from "../../venues/pottery/making.ts";
import type { GoodShape } from "../../world/kitFormat.ts";
import { gripHeights, trayGrip } from "../handling.ts";
import { smallThing } from "../smallThing.ts";
import type { ThingSpec } from "../thing.ts";

const HALF_A_HAND = 0.035;
const WRIST_OUT = 0.06;
const PROFILE = 24;
const specs = new Map<string, ThingSpec>();

function shapeOf(clay: Clay): GoodShape {
  const height = heightOf(clay);
  const radius = (up: number) => radiusAt(clay, up / height);
  const widest = Math.max(...Array.from({ length: PROFILE + 1 }, (_, i) => radius((i / PROFILE) * height)));
  const size = [widest * 2, height, widest * 2] as const;
  const inAHand = (up: number) => Math.max(...[-HALF_A_HAND, 0, HALF_A_HAND].map((off) => radius(up + off)));
  const at = gripHeights("vase", size).reduce((least, up) => (inAHand(up) < inAHand(least) ? up : least));
  const held = inAHand(at);
  const out = held - Math.min(held, WRIST_OUT);
  const aside = Math.sqrt(held ** 2 - out ** 2);
  return {
    foot: [0, 0, 0],
    turn: [0, 0, 0, 1],
    size,
    girth: { at: [0, at, 0], half: [held, HALF_A_HAND, held], outside: [-aside, at, -out], under: [0, 0, trayGrip(size)], ends: [[out, at, -aside], [out, at, aside]] },
  };
}

export function potSpec(id: string): ThingSpec {
  const shape = id.slice(0, id.indexOf("-"));
  const known = specs.get(shape);
  if (known) return known;
  const spec = { ...smallThing(POT, shapeOf(clayIn(id)), { name: "Pot", material: "china" }, [1, 1, 1], 0xffffff), looks: lookOfPot };
  specs.set(shape, spec);
  return spec;
}
