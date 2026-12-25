import { Carver } from "../carver.ts";
import { blend } from "../sculptor.ts";
import { along, IRON, OAK, PAINTED, SIDES, WALNUT, WHITE } from "../shopJoinery.ts";
import { framed, planks, screw, ticket } from "./fittings.ts";

export type Fill = (a: Carver, z: number, row: number) => void;

export const COUNTER_TOP = 0.99;
const PRICES = ["1.20", "2.40", "3.10", "0.90", "4.50", "2.80"] as const;

function worktop(a: Carver, w: number, top: number): void {
  a.box([w + 0.05, 0.585, 0.018], [0, 0, 0.93], WHITE, 0.007, PAINTED);
  if (top !== OAK) {
    a.box([w + 0.1, 0.64, 0.054], [0, 0, COUNTER_TOP - 0.027], top, 0.015);
    return;
  }
  for (const [i, y] of [-0.2135, 0, 0.2135].entries()) a.box([w - 0.06, 0.2125, 0.054], [0, y, COUNTER_TOP - 0.027], blend(top, i % 2 ? WALNUT : WHITE, 0.05 + a.random() * 0.08), 0.004);
  for (const s of SIDES) {
    a.box([0.078, 0.64, 0.054], [s * (w / 2 + 0.01), 0, COUNTER_TOP - 0.027], blend(top, WALNUT, 0.2), 0.009);
    for (const y of [-0.22, 0, 0.22]) a.cylinder(0.007, 0.0012, [s * (w / 2 + 0.01), y, COUNTER_TOP - 0.0004], WALNUT, 0, 8);
  }
}

export function counter(a: Carver, w: number, top = OAK): void {
  a.closeUp(() => {
    const count = Math.round(w / 0.45);
    a.box([w - 0.03, 0.48, 0.86], [0, 0.005, 0.49], WHITE, 0.004, PAINTED);
    along(count, w - 0.008, (x) => framed(a, (w - 0.008) / count - 0.006, 0.78, [x, -0.238, 0.515], WHITE, [0, 0, 0], PAINTED));
    for (const s of SIDES) framed(a, 0.47, 0.78, [s * (w / 2 - 0.018), 0.005, 0.515], WHITE, [0, 0, (s * Math.PI) / 2], PAINTED);
    a.box([w + 0.012, 0.532, 0.012], [0, 0, 0.112], WHITE, 0.005, PAINTED);
    a.box([w + 0.004, 0.524, 0.096], [0, 0, 0.056], IRON, 0.004);
    a.box([w - 0.06, 0.46, 0.012], [0, 0, 0.004], IRON);
    worktop(a, w, top);
  }, () => {
    a.box([w, 0.52, 0.94], [0, 0, 0.47], WHITE, 0.01, PAINTED);
    a.box([w + 0.1, 0.64, 0.055], [0, 0, 0.965], top, 0.015);
    a.box([w + 0.02, 0.54, 0.1], [0, 0, 0.05], IRON);
    along(Math.round(w / 0.45), w, (x) => a.box([0.34, 0.03, 0.6], [x, -0.265, 0.5], WHITE, 0.012, PAINTED));
  });
}

export function plinths(a: Carver, heights: readonly number[], color: number): void {
  const pitch = 1.44 / heights.length;
  along(heights.length, 1.44, (x, i) => {
    const h = heights[i]!;
    a.closeUp(() => {
      a.box([pitch - 0.05, 0.54, h - 0.024], [x, 0.004, (h - 0.024) / 2], WHITE, 0.004, PAINTED);
      framed(a, pitch - 0.036, h - 0.1, [x, -0.262, 0.05 + (h - 0.1) / 2 + 0.014], WHITE, [0, 0, 0], PAINTED);
      a.box([pitch - 0.018, 0.572, 0.05], [x, 0, 0.025], WHITE, 0.012, PAINTED);
      a.box([pitch - 0.022, 0.568, 0.014], [x, 0, h - 0.027], color, 0.005);
      a.box([pitch - 0.004, 0.6, 0.036], [x, 0, h], color, 0.01);
      a.box([pitch - 0.06, 0.54, 0.002], [x, 0, h + 0.0175], blend(color, IRON, 0.18));
      ticket(a, PRICES[Math.floor(a.random() * PRICES.length)]!, [x, -0.303, h], 0.026);
    }, () => {
      a.box([pitch - 0.03, 0.56, h], [x, 0, h / 2], WHITE, 0.012, PAINTED);
      a.box([pitch, 0.6, 0.035], [x, 0, h], color, 0.01);
    });
  });
}

const SOLD = 0.09;
const PULLED_OUT = 0.26;

export function stocked(a: Carver, count: number, width: number, put: (x: number, y: number) => void): void {
  along(count, width, (x) => {
    const [luck, reach] = [a.random(), a.random()];
    if (luck >= SOLD) put(x, luck < PULLED_OUT ? -0.035 - reach * 0.05 : (reach - 0.5) * 0.02);
  });
}

function cabinet(a: Carver, back: number): void {
  a.box([1.28, 0.012, 2.1], [0, 0.18, 1.06], blend(back, IRON, 0.4));
  planks(a, 7, [1.2, 0.02, 1.98], [0, 0.165, 1.1], back);
  for (const s of SIDES) {
    a.box([0.04, 0.33, 2.02], [s * 0.625, 0.008, 1.08], WHITE, 0.003, PAINTED);
    a.box([0.056, 0.022, 1.96], [s * 0.621, -0.164, 1.09], WHITE, 0.005, PAINTED);
    a.box([0.008, 0.004, 1.84], [s * 0.621, -0.1755, 1.09], WHITE, 0.0015, PAINTED);
    for (const z of [0.24, 1.94]) screw(a, [s * 0.608, -0.05, z], [0, -s * (Math.PI / 2), 0]);
  }
  a.box([1.3, 0.36, 0.026], [0, 0, 2.085], WHITE, 0.009, PAINTED);
  a.box([1.326, 0.378, 0.03], [0, -0.004, 2.113], WHITE, 0.014, PAINTED);
  a.box([1.36, 0.4, 0.075], [0, -0.01, 2.1675], WHITE, 0.022, PAINTED);
  a.box([1.29, 0.326, 0.1], [0, -0.004, 0.055], WHITE, 0.004, PAINTED);
  a.box([1.31, 0.344, 0.022], [0, -0.006, 0.112], WHITE, 0.009, PAINTED);
  a.box([1.24, 0.3, 0.012], [0, 0, 0.004], IRON);
}

function board(a: Carver, z: number, price: string | null): void {
  a.box([1.202, 0.31, 0.034], [0, 0.002, z], OAK, 0.003);
  a.box([1.186, 0.014, 0.042], [0, -0.16, z - 0.004], blend(OAK, WALNUT, 0.25), 0.006);
  if (price) for (const x of [-0.36, 0.3]) ticket(a, price, [x + (a.random() - 0.5) * 0.1, -0.169, z - 0.002], 0.026);
}

export function shelves(seed: number, fill: Fill, rows = 4, back = WALNUT, isPriced = true): () => Carver {
  return () => {
    const a = new Carver(seed, 0.4);
    const gap = 1.9 / rows;
    a.closeUp(() => cabinet(a, back), () => {
      a.box([1.3, 0.03, 2.12], [0, 0.17, 1.06], back);
      for (const s of SIDES) a.box([0.05, 0.34, 2.12], [s * 0.625, 0, 1.06], WHITE, 0, PAINTED);
      a.box([1.36, 0.4, 0.09], [0, -0.01, 2.16], WHITE, 0.015, PAINTED);
      a.box([1.3, 0.32, 0.12], [0, 0, 0.06], WHITE, 0, PAINTED);
    });
    for (let row = 0; row < rows; row += 1) {
      const z = 0.14 + row * gap;
      a.closeUp(() => board(a, z, isPriced ? PRICES[row % PRICES.length]! : null), () => a.box([1.22, 0.33, 0.035], [0, 0, z], OAK));
      fill(a, z + 0.018, row);
    }
    return a;
  };
}

