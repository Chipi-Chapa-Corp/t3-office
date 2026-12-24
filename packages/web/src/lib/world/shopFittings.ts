import type { SIGNS } from "./cityPlan.ts";
import type { FacadeKind } from "./facadeShader.ts";
import { SHOP_ROOM, type Site } from "./site.ts";

export type Trade = (typeof SIGNS)[number];

interface Interior {
  readonly wall: readonly number[];
  readonly pattern: 0 | 1 | 2 | 3;
  readonly floor: FacadeKind;
  readonly ground: number;
  readonly back: readonly string[];
  readonly side: readonly string[];
  readonly window: readonly string[];
  readonly middle: readonly string[];
  readonly counter: readonly string[];
  readonly hang: readonly string[];
  readonly paints: readonly number[];
}

export interface ShopRoom {
  readonly halfWidth: number;
  readonly cells: number;
  readonly bay: number;
  readonly door: number;
}

const UNIT = 1.3;
const WINDOW_UNIT = 1.5;
const PLANKS = { floor: "planks", ground: 0x9a6d47 } as const;
const DARK_PLANKS = { floor: "planks", ground: 0x5f4230 } as const;

const INTERIORS: Readonly<Record<Trade, Interior>> = {
  CINEMA: { wall: [0x7a2f32], pattern: 2, floor: "planks", ground: 0x7a2a2c, back: ["poster_wall", "popcorn", "poster_wall"], side: ["poster_wall"], window: ["rope"], middle: [], counter: ["till_counter"], hang: ["lamp_globe"], paints: [0x8c3434] },
  BAKERY: { wall: [0xe9cf9f, 0xd9e0cf], pattern: 1, ...PLANKS, back: ["shelf_bread", "shelf_bread", "menu_board"], side: ["shelf_bread"], window: ["window_bread", "window_cakes"], middle: [], counter: ["case_pastry", "till_counter"], hang: ["lamp_dome"], paints: [0xb5763f, 0x5e7c6c] },
  BOOKS: { wall: [0x51685a, 0x6b4438], pattern: 1, ...DARK_PLANKS, back: ["shelf_books"], side: ["shelf_books"], window: ["window_books"], middle: ["table_books", "armchair"], counter: ["till_counter"], hang: ["lamp_dome"], paints: [0x7a4a2e, 0x2f4d44] },
  RAMEN: { wall: [0x8f3a2d, 0x34424c], pattern: 2, ...DARK_PLANKS, back: ["shelf_bottles", "menu_strips"], side: ["menu_strips"], window: ["ramen_bar"], middle: ["ramen_bar"], counter: ["kitchen_line"], hang: ["lantern_red"], paints: [0x5c3a28] },
  CAFÉ: { wall: [0xc9d2c2, 0xdcc3a4], pattern: 1, floor: "tiles", ground: 0x4c5358, back: ["shelf_jars", "menu_board"], side: ["shelf_jars"], window: ["cafe_table"], middle: ["cafe_table"], counter: ["espresso_counter", "case_pastry"], hang: ["lamp_dome"], paints: [0x3f5f58, 0x9a5a3c] },
  RECORDS: { wall: [0x3d4a63, 0xc58a3e], pattern: 0, ...PLANKS, back: ["sleeve_wall"], side: ["sleeve_wall"], window: ["window_records"], middle: ["record_bin"], counter: ["turntable_counter"], hang: ["lamp_globe"], paints: [0xa8743a, 0x33405a] },
  FLOWERS: { wall: [0xcfdccb, 0xe3c9bd], pattern: 3, floor: "tiles", ground: 0x8a9a88, back: ["flower_steps"], side: ["flower_steps"], window: ["flower_steps", "window_plants"], middle: ["window_plants"], counter: ["till_counter"], hang: ["hanging_fern"], paints: [0x6f8a6a, 0xb98a5e] },
  PIZZA: { wall: [0xe6d3b0, 0xb5503c], pattern: 3, floor: "tiles", ground: 0x9a3d30, back: ["pizza_oven", "shelf_bottles", "menu_board"], side: ["shelf_bottles"], window: ["pizza_table"], middle: ["pizza_table"], counter: ["pizza_counter"], hang: ["lamp_dome"], paints: [0xa03a2e, 0x3f6148] },
  HOTEL: { wall: [0x2f4a4a, 0x6a3c42], pattern: 2, floor: "tiles", ground: 0x3a3f46, back: ["key_wall", "shelf_books"], side: ["shelf_books"], window: ["sofa_set", "palm_pot"], middle: ["palm_pot"], counter: ["till_counter"], hang: ["chandelier"], paints: [0x6b4430] },
  DELI: { wall: [0xe4dccb, 0xb7c4b4], pattern: 3, floor: "tiles", ground: 0x54605a, back: ["ham_rail", "shelf_jars"], side: ["shelf_jars"], window: ["window_cheese"], middle: [], counter: ["case_cheese", "case_cheese"], hang: ["lamp_dome"], paints: [0x9b3f36, 0x37564a] },
  BARBER: { wall: [0xdfe3df, 0x35506a], pattern: 3, floor: "tiles", ground: 0x2f3338, back: ["mirror_station"], side: ["shelf_bottles"], window: ["barber_chair"], middle: ["barber_chair"], counter: [], hang: ["lamp_globe"], paints: [0x8c3434, 0x2f4468] },
  "TEA HOUSE": { wall: [0xdccfae, 0x6f7f5e], pattern: 1, ...DARK_PLANKS, back: ["shelf_tins"], side: ["shelf_tins"], window: ["tea_table"], middle: ["tea_table"], counter: ["till_counter"], hang: ["lantern_paper"], paints: [0x4a3426, 0x5f6b46] },
  TOYS: { wall: [0x8fb9c4, 0xe3b85c], pattern: 2, ...PLANKS, back: ["shelf_toys"], side: ["shelf_toys"], window: ["window_toys", "window_train"], middle: ["teddy", "rocking_horse"], counter: ["till_counter"], hang: ["plane_mobile", "lamp_globe"], paints: [0xc25a46, 0x3f7f8c, 0xd9a441] },
  PHARMACY: { wall: [0xd8e6dd, 0xe9e4d6], pattern: 1, floor: "tiles", ground: 0x5f8a7a, back: ["shelf_bottles", "apothecary"], side: ["shelf_bottles"], window: ["window_globes"], middle: [], counter: ["till_counter"], hang: ["lamp_globe"], paints: [0x4d7d68, 0xe4ddcc] },
  GELATO: { wall: [0xf0cfc6, 0xc8e2dc], pattern: 2, floor: "tiles", ground: 0xd98f86, back: ["menu_board", "shelf_jars"], side: ["menu_board"], window: ["gelato_case"], middle: ["cafe_table"], counter: ["gelato_case"], hang: ["lamp_globe"], paints: [0xe3a19a, 0x86bdb4] },
  GUITARS: { wall: [0x4d3a34, 0x74493a], pattern: 0, ...DARK_PLANKS, back: ["guitar_wall"], side: ["guitar_wall"], window: ["window_guitars"], middle: ["drum_kit"], counter: ["till_counter"], hang: ["lamp_dome"], paints: [0x8a5a34] },
  BICYCLES: { wall: [0xd9d3c6, 0x4f6b78], pattern: 0, ...PLANKS, back: ["wheel_wall"], side: ["wheel_wall"], window: ["window_bike"], middle: ["window_bike"], counter: ["till_counter"], hang: ["lamp_dome"], paints: [0x3f7f8c, 0xc25a46, 0xd9a441] },
  ARCADE: { wall: [0x2b2946, 0x33264a], pattern: 0, floor: "tiles", ground: 0x3c3560, back: ["arcade_row"], side: ["arcade_row"], window: ["arcade_row"], middle: ["claw_machine"], counter: [], hang: ["lamp_neon"], paints: [0x6a4fb0, 0xc2486a, 0x2f9a9a] },
  ANTIQUES: { wall: [0x6d5a48, 0x4b5b52], pattern: 2, ...DARK_PLANKS, back: ["shelf_curios", "grand_clock"], side: ["shelf_curios"], window: ["window_curios"], middle: ["armchair", "globe_stand"], counter: ["till_counter"], hang: ["chandelier"], paints: [0x6b4430, 0x3a4d46] },
};

export function fitOut(site: Site, trade: Trade, { halfWidth, cells, bay, door }: ShopRoom, rnd: () => number): { readonly wall: number; readonly pattern: number; readonly floor: FacadeKind; readonly ground: number } {
  const theme = INTERIORS[trade];
  const pick = <T>(list: readonly T[]): T => list[Math.floor(rnd() * list.length)]!;
  const { depth, height, floor } = SHOP_ROOM;
  const paint = pick(theme.paints);
  const stand = (asset: string, x: number, z: number, turn = 0, scale: readonly [number, number, number] = [1, 1, 1], y: number = floor) => site.put(site.indoors, asset, x, y, z, turn, paint, scale);
  const cellAt = (cell: number) => (cell + 0.5 - cells / 2) * bay;
  const start = Math.floor(rnd() * 6);

  const units = Math.floor((halfWidth * 2) / UNIT);
  const step = (halfWidth * 2) / units;
  for (let i = 0; i < units; i += 1) stand(theme.back[(i + start) % theme.back.length]!, -halfWidth + (i + 0.5) * step, -depth + 0.22, 0, [step / UNIT, 1, 1]);
  for (const side of [-1, 1]) {
    for (let i = 0; i < 2; i += 1) stand(theme.side[(i + start) % theme.side.length]!, side * (halfWidth - 0.21), -depth + 1.15 + i * UNIT, (-side * Math.PI) / 2);
  }
  for (let cell = 0; cell < cells; cell += 1) {
    if (cell !== door) stand(theme.window[(cell + start) % theme.window.length]!, cellAt(cell), -0.82, 0, [Math.min(1.2, (bay - 0.25) / WINDOW_UNIT), 1, 1]);
    for (const z of [-1.25, -2.5]) stand(theme.hang[(cell + start) % theme.hang.length]!, cellAt(cell), z, 0, [1, 1, 1], height);
  }
  const inner = halfWidth - 0.55;
  theme.counter.forEach((asset, i) => {
    const x = (door < cells / 2 ? 1 : -1) * (inner - 1 - i * 2.05);
    if (Math.abs(x) < inner - 0.6) stand(asset, x, -depth + 1.35);
  });
  if (theme.middle.length > 0) {
    for (let cell = 0; cell < cells; cell += 1) {
      const x = Math.max(-inner + 0.5, Math.min(inner - 0.5, cellAt(cell)));
      if (cell !== door && rnd() < 0.85) stand(theme.middle[(cell + start) % theme.middle.length]!, x, -1.95 + rnd() * 0.2, (rnd() - 0.5) * 0.3);
    }
  }
  return { wall: pick(theme.wall), pattern: theme.pattern, floor: theme.floor, ground: theme.ground };
}
