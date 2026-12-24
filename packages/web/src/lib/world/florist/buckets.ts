import { Carver } from "../carver.ts";
import { blend } from "../sculptor.ts";
import { priceTag } from "../shopJoinery.ts";
import { bucket } from "./bucket.ts";
import { type Bloom, BLUSH, bunch, button, BUTTER, cloud, CORAL, daisy, eucalyptus, IVORY, LILAC, ranunculus, rose, spire, tulip, WHITE, WINE } from "./flowers.ts";

interface Sort {
  readonly price: string;
  readonly height: number;
  readonly spread: number;
  readonly blooms: readonly Bloom[];
}

const many = (count: number, ...blooms: readonly Bloom[]): readonly Bloom[] => Array.from({ length: count }, (_, i) => blooms[i % blooms.length]!);

const SORTS = {
  bucket_ranunculus: { price: "3", height: 0.27, spread: 0.105, blooms: many(8, ranunculus(CORAL, 3), ranunculus(BUTTER, 3), ranunculus(IVORY, 3)) },
  bucket_daisies: { price: "2", height: 0.27, spread: 0.115, blooms: many(11, daisy(WHITE)) },
  bucket_dark_tulips: { price: "4", height: 0.28, spread: 0.105, blooms: many(9, tulip(WINE), tulip(0xa84a63)) },
  bucket_buttons: { price: "2", height: 0.27, spread: 0.1, blooms: many(12, button(BUTTER), cloud(IVORY)) },
  bucket_pale_roses: { price: "5", height: 0.3, spread: 0.11, blooms: many(8, rose(BLUSH), rose(IVORY)) },
  bucket_yellow_tulips: { price: "4", height: 0.31, spread: 0.115, blooms: many(10, tulip(BUTTER), tulip(BUTTER, true), tulip(0xf3a35c)) },
  bucket_asters: { price: "4", height: 0.3, spread: 0.11, blooms: many(10, daisy(0xd99ac0), daisy(0xb77fc4)) },
  bucket_red_roses: { price: "5", height: 0.31, spread: 0.11, blooms: many(8, rose(WINE), rose(CORAL)) },
  bucket_larkspur: { price: "6", height: 0.36, spread: 0.12, blooms: many(7, spire(LILAC), spire(0x5f7ac0)) },
  bucket_white_larkspur: { price: "6", height: 0.37, spread: 0.12, blooms: many(7, spire(IVORY), spire(BLUSH)) },
  bucket_gypsophila: { price: "3", height: 0.36, spread: 0.12, blooms: many(9, cloud(IVORY)) },
  bucket_eucalyptus: { price: "2", height: 0, spread: 0, blooms: [] },
} as const satisfies Readonly<Record<string, Sort>>;

function filled({ price, height, spread, blooms }: Sort, seed: number): Carver {
  const a = new Carver(seed, 0.2);
  bucket(a, 0.088, 0.185, 15);
  a.good("bouquet", () => {
    if (blooms.length) return bunch(a, { blooms, from: [0, 0, 0.02], spread, height, dome: 0.06, lean: 0.6, foot: 0.04 });
    for (let k = 0; k < 6; k += 1) {
      const [x, y] = [Math.cos(k * 2.4), Math.sin(k * 2.4)];
      eucalyptus(a, [[x * 0.03, y * 0.03, 0.02], [x * 0.05, y * 0.05, 0.24], [x * 0.14, y * 0.14, 0.42 + (k % 3) * 0.03]], 0.034);
    }
  });
  priceTag(a, [0.012, -0.146, -0.036], 0.05, price);
  return a;
}

function wetRing(): Carver {
  const a = new Carver(970, 0);
  a.lathe([[0.071, 0], [0.074, 0.0022], [0.083, 0.0022], [0.087, 0]], [0, 0, 0], 0x7a5434, 26, { isOpen: true });
  for (const [x, y, turn] of [[0.03, -0.04, 0.4], [-0.045, 0.02, 2.1], [0.115, 0.035, 4]] as const) a.leaf(0.034, 0.024, [x, y, 0.004], [0.05, 0, turn], BLUSH, blend(BLUSH, WINE, 0.25), 0);
  return a;
}

export type Bucket = keyof typeof SORTS;

export const BUCKET_PROPS = {
  ...(Object.fromEntries(Object.entries(SORTS).map(([name, sort], i) => [name, () => filled(sort, 351 + i)])) as Readonly<Record<Bucket, () => Carver>>),
  wet_ring: wetRing,
};
