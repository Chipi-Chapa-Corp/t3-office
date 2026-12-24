import { describe, expect, it } from "vitest";
import { orderAgainst, orderWeights, readOrder, tiltAt, TIMES, wireAt, writeOrder } from "./cutting.ts";
import { WHEEL } from "./sizes.ts";

const LONG_AFTER = 30;
const played = Array.from({ length: 40 }).reduce<ReturnType<typeof readOrder>[]>((orders) => [...orders, orderWeights({ ...orders.at(-1)!, cut: 2 + ((orders.length * 7) % 19) })], [readOrder(null)]);

describe("cutting a piece as heavy as the weights", () => {
  it("offers every piece in turn, so that every order can be met", () => {
    const seen = new Set(Array.from({ length: 600 }, (_, i) => wireAt(i / 60)));
    for (const { wanted } of played) expect(seen).toContain(wanted);
    expect(Math.max(...seen)).toBe(WHEEL.slices);
  });

  it("orders something else after every cut, always as much as the four weights can show", () => {
    for (const { wanted } of played) expect(wanted > 0 && wanted <= 15).toBe(true);
    expect(new Set(played.map(({ wanted }) => wanted)).size).toBeGreaterThan(5);
  });

  it("comes to rest level only when both pans weigh the same, and hangs towards the heavier one", () => {
    const order = readOrder(null);
    expect(tiltAt({ ...order, cut: order.wanted }, LONG_AFTER)).toBeCloseTo(0);
    expect(tiltAt({ ...order, cut: order.wanted - 1 }, LONG_AFTER)).toBeGreaterThan(0.03);
    expect(tiltAt({ ...order, cut: order.wanted + 1 }, LONG_AFTER)).toBeLessThan(-0.03);
  });

  it("moves the beam without a jump from one order to the next", () => {
    for (const cut of [2, 9, 20]) {
      const done = { ...readOrder(null), cut };
      for (const next of [orderWeights(done), orderAgainst(done, cut)]) expect(tiltAt(next, 0)).toBeCloseTo(tiltAt(done, LONG_AFTER));
      expect(tiltAt(done, TIMES.lands)).toBeCloseTo(tiltAt({ ...done, cut: null }, LONG_AFTER));
    }
  });

  it("survives being written down and read again", () => {
    for (const order of [...played, orderAgainst({ ...played[3]!, cut: 20 }, 20), { ...played[5]!, cut: 11 }]) expect(readOrder({ work: writeOrder(order), at: 0 })).toEqual(order);
  });
});
