import { expect, it, vi } from "vitest";
import { carveRecipes, joinKits, packModel } from "../world/kitFormat.ts";
import { Kit } from "../world/kitMesh.ts";
import { PARK_PROPS } from "../world/parkProps.ts";
import { SHOP_PROPS } from "../world/shopProps.ts";
import { specOf } from "./catalog.ts";
import { knowGoodsOf } from "./goods.ts";
import { solidOfModel } from "./testing/clearance.ts";
import { worstOf } from "./testing/holding.ts";
it("grip", () => {
  vi.useFakeTimers({ toFake: ["performance"] });
  const packed = joinKits(carveRecipes({ vegetable_bed: PARK_PROPS.vegetable_bed, pizza_counter: SHOP_PROPS.pizza_counter }).map(([n, g]) => packModel(n, g)));
  knowGoodsOf(new Kit(packed));
  const say = (o: unknown) => process.stdout.write(`GRIP ${JSON.stringify(o, (_k, v) => (typeof v === "number" ? Math.round(v * 1000) / 1000 : v))}\n`);
  for (const { name, good, start, count } of packed.models) {
    if (!good) continue;
    const [shelf, n] = name.split("#");
    const id = `goods:${shelf}-0-0-0-${n}`;
    const solid = solidOfModel({ position: packed.position, index: packed.index.subarray(start, start + count) });
    const worst = worstOf(name, id, specOf(id)!, () => solid);
    say({ name, size: good.size, ends: good.girth.ends, under: good.girth.under, worst: [...worst].filter(([, d]) => d > 0.012) });
  }
  expect(1).toBe(1);
}, 100_000);
