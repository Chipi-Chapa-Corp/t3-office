import type { SIGNS } from "./cityPlan.ts";
import type { FacadeKind } from "./facadeShader.ts";

export type Trade = (typeof SIGNS)[number];

export interface TradeLook {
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

const PLANKS = { floor: "planks", ground: 0x9a6d47 } as const;
const DARK_PLANKS = { floor: "planks", ground: 0x5f4230 } as const;
const FROM_ITS_VENUE = { back: [], side: [], window: [], middle: [], counter: [], hang: [] } as const;

export const TRADES: Readonly<Record<Trade, TradeLook>> = {
  CINEMA: { wall: [0x7a2f32], pattern: 2, floor: "planks", ground: 0x7a2a2c, back: [], side: [], window: [], middle: [], counter: ["snack_counter"], hang: ["lamp_globe"], paints: [0x8c3434] },
  BAKERY: { wall: [0xe9cf9f, 0xd9e0cf], pattern: 1, ...PLANKS, back: ["shelf_bread", "shelf_bread", "menu_board"], side: ["shelf_bread"], window: ["window_bread", "window_cakes"], middle: [], counter: ["case_pastry", "till_counter"], hang: ["lamp_dome"], paints: [0xb5763f, 0x5e7c6c] },
  BOOKS: { wall: [0x51685a, 0x6b4438], pattern: 1, ...DARK_PLANKS, back: ["shelf_books"], side: ["shelf_books"], window: ["window_books"], middle: ["table_books", "armchair"], counter: ["till_counter"], hang: ["lamp_dome"], paints: [0x7a4a2e, 0x2f4d44] },
  RAMEN: { wall: [0xe4d6b8], pattern: 0, ...DARK_PLANKS, ...FROM_ITS_VENUE, paints: [0x2f4468] },
  CAFÉ: { wall: [0xc9d2c2, 0xdcc3a4], pattern: 1, floor: "tiles", ground: 0x4c5358, back: ["shelf_jars", "menu_board"], side: ["shelf_jars"], window: ["cafe_table"], middle: ["cafe_table"], counter: ["espresso_counter", "case_pastry"], hang: ["lamp_dome"], paints: [0x3f5f58, 0x9a5a3c] },
  RECORDS: { wall: [0x3d4a63, 0xc58a3e], pattern: 0, ...PLANKS, ...FROM_ITS_VENUE, paints: [0xa8743a, 0x33405a] },
  FLOWERS: { wall: [0xcfdccb, 0xe3c9bd], pattern: 3, floor: "tiles", ground: 0x8a9a88, back: ["florist_wall", "flower_steps"], side: ["flower_steps"], window: ["flower_steps", "window_plants"], middle: ["window_plants"], counter: ["florist_counter"], hang: ["hanging_fern", "lamp_globe"], paints: [0x5f7d68, 0x4d6b78] },
  PIZZA: { wall: [0xe6d3b0], pattern: 3, floor: "tiles", ground: 0x9a3d30, ...FROM_ITS_VENUE, paints: [0xa03a2e, 0x3f6148] },
  HOTEL: { wall: [0x2f4a4a, 0x6a3c42], pattern: 2, floor: "tiles", ground: 0x3a3f46, back: ["key_wall", "shelf_left_behind"], side: ["shelf_left_behind", "shelf_books"], window: ["sofa_set", "palm_pot"], middle: ["palm_pot"], counter: ["reception_desk"], hang: ["chandelier"], paints: [0x6b4430] },
  DELI: { wall: [0xe4dccb, 0xb7c4b4], pattern: 3, floor: "tiles", ground: 0x54605a, ...FROM_ITS_VENUE, paints: [0x9b3f36, 0x37564a] },
  BARBER: { wall: [0xdfe3df, 0x35506a], pattern: 3, floor: "tiles", ground: 0x2f3338, back: ["mirror_station"], side: ["shelf_bottles"], window: ["barber_chair"], middle: ["barber_chair"], counter: ["barber_chair"], hang: ["lamp_globe"], paints: [0x8c3434, 0x2f4468] },
  "TEA HOUSE": { wall: [0xdccfae, 0x6f7f5e], pattern: 1, ...DARK_PLANKS, ...FROM_ITS_VENUE, paints: [0x4a3426, 0x5f6b46] },
  TOYS: { wall: [0x8fb9c4, 0xe3b85c], pattern: 2, ...PLANKS, back: ["shelf_toys", "shelf_games"], side: ["shelf_games", "shelf_toys"], window: ["window_toys", "window_train"], middle: ["teddy", "rocking_horse"], counter: ["gift_counter"], hang: ["plane_mobile", "lamp_globe"], paints: [0xc25a46, 0x3f7f8c, 0xd9a441] },
  PHARMACY: { wall: [0xd8e6dd, 0xe9e4d6], pattern: 1, floor: "tiles", ground: 0x5f8a7a, ...FROM_ITS_VENUE, paints: [0x4d7d68, 0xe4ddcc] },
  GELATO: { wall: [0xf0cfc6, 0xc8e2dc], pattern: 2, floor: "tiles", ground: 0xd98f86, back: ["menu_board", "shelf_jars"], side: ["menu_board"], window: ["gelato_case"], middle: ["cafe_table"], counter: ["gelato_case"], hang: ["lamp_globe"], paints: [0xe3a19a, 0x86bdb4] },
  GUITARS: { wall: [0x4d3a34, 0x74493a], pattern: 0, ...DARK_PLANKS, back: ["guitar_wall_electric", "guitar_bench", "guitar_wall_acoustic"], side: ["guitar_wall_acoustic", "guitar_wall_electric", "guitar_wall_small", "guitar_wall_low"], window: ["window_guitars"], middle: ["guitar_corner", "drum_kit"], counter: ["guitar_counter"], hang: ["lamp_dome"], paints: [0x8a5a34] },
  BICYCLES: { wall: [0xd9d3c6, 0x4f6b78], pattern: 0, ...PLANKS, back: ["wheel_wall"], side: ["wheel_wall"], window: ["window_bike"], middle: ["repair_stand"], counter: ["till_counter"], hang: ["lamp_dome"], paints: [0x3f7f8c, 0xc25a46, 0xd9a441] },
  ARCADE: { wall: [0x2b2946, 0x33264a], pattern: 0, floor: "tiles", ground: 0x3c3560, back: ["arcade_row"], side: ["arcade_row"], window: ["arcade_row", "claw_machine"], middle: ["dance_machine", "moon_cat_cabinet"], counter: [], hang: ["lamp_neon"], paints: [0x6a4fb0, 0xc2486a, 0x2f9a9a] },
  ANTIQUES: { wall: [0x6d5a48, 0x4b5b52], pattern: 2, ...DARK_PLANKS, back: ["shelf_curios", "grand_clock"], side: ["shelf_curios"], window: ["window_curios"], middle: ["carousel_horse", "armchair", "globe_stand"], counter: ["till_counter"], hang: ["chandelier"], paints: [0x6b4430, 0x3a4d46] },
  "THE LANTERN": { wall: [0xe9dfca], pattern: 0, floor: "tiles", ground: 0xd8c6a4, ...FROM_ITS_VENUE, paints: [0x2b3a57] },
  POTTERY: { wall: [0xf1e8d8], pattern: 0, floor: "tiles", ground: 0xa8927a, ...FROM_ITS_VENUE, paints: [0x6f8f7c] },
  PETS: { wall: [0xd9b98c, 0x5f8f78], pattern: 1, floor: "tiles", ground: 0x7d5a42, ...FROM_ITS_VENUE, paints: [0x4a7864, 0xd9774e] },
  "CAR RENTAL": { wall: [0x2c505c], pattern: 2, floor: "tiles", ground: 0x33404a, ...FROM_ITS_VENUE, paints: [0x7a3f2c] },
  BOWLING: { wall: [0x4a7c8c], pattern: 0, floor: "planks", ground: 0xb9836d, ...FROM_ITS_VENUE, paints: [0x2b426b] },
  LAUNDRY: { wall: [0xf3e6cf], pattern: 0, floor: "tiles", ground: 0xd9c7ac, ...FROM_ITS_VENUE, paints: [0x2f5a55] },
  LIBRARY: { wall: [0xd8c59c], pattern: 0, floor: "planks", ground: 0x8f5f41, ...FROM_ITS_VENUE, paints: [0x3a4a58] },
};
