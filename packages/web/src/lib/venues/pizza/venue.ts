import type { Vec } from "../../world/sculptor.ts";
import { pose, type Posture, UPRIGHT } from "../../world/seatPoses.ts";
import { DISH_SCALE } from "../kitchen/ingredients.ts";
import type { Furnishing, Piece, Venue } from "../venue.ts";
import { cook, equipment, MARBLE_KEYS, type Mover, OVEN_KEYS } from "./kitchen.ts";
import { ovenAt, PLACES } from "./places.ts";
import { BENCH, MARBLE, OVEN } from "./sizes.ts";

const QUARTER = Math.PI / 2;
const TAU = Math.PI * 2;
const STANDING: Posture = { ...UPRIGHT, verb: "Step up" };
const LAMPLIGHT = { color: 0xffd9a6, strength: 4.4, reach: 9 } as const;
const FIRELIGHT = { color: 0xff7f30, strength: 2.6, reach: 5 } as const;
const KEEPER: Vec = [-1.05, 0, -4.68];
const TUBS = ["tub_sauce", "tub_cheese", "tub_salami", "tub_mushrooms", "tub_olives"] as const;
const LABELS = [0xb5382a, 0x2f5a4c, 0xe0a83e] as const;
const PANTRY = -3;
const BOXES = 3.45;
const SMALL: Vec = [DISH_SCALE, DISH_SCALE, DISH_SCALE];

const stand = (asset: string, across: number, deep: number, up = 0, turn = 0, finish: Pick<Piece, "tint" | "pitch" | "roll" | "scale"> = {}): Piece => ({ asset, at: [across, up, -deep], turn, ...finish });

export default {
  furnish(room): Furnishing<Mover> {
    const { halfWidth, back, height } = room;
    const wall = -back;
    const bench = wall - BENCH.depth / 2 - 0.02;
    const [ovenAcross, , ovenOut] = ovenAt(room);
    const table = MARBLE.top + 0.056;
    return {
      pieces: [
        stand("marble", MARBLE.across, MARBLE.deep),
        stand("turntable", MARBLE.across, MARBLE.deep, MARBLE.top),
        ...TUBS.map((tub, i) => stand(tub, MARBLE.across + Math.sin((i / 5) * TAU) * 0.275, MARBLE.deep + Math.cos((i / 5) * TAU) * 0.275, table, i, { scale: SMALL })),
        stand("basil_pot", MARBLE.across, MARBLE.deep, table, 0, { scale: SMALL }),
        ...PLACES.map(({ at: [across, up, out], turn }) => stand("floor_mat", across, -out, up, turn)),
        stand("oven_mat", ovenAcross + 0.1, -ovenOut - OVEN.depth / 2 - 0.36),
        stand("oven", ovenAcross, -ovenOut),
        stand("lamp", MARBLE.across, MARBLE.deep, height, 0, { scale: [1.35, 1, 1.35] }),
        stand("lamp", PANTRY, bench - 0.5, height),
        stand("lamp", halfWidth - 0.7, BOXES, height),

        stand("wood_pile", -1.38, wall - 0.24),
        stand("prep_bench", PANTRY, bench),
        ...[0, 1, 2].map((i) => stand("dough_tray", PANTRY - 0.45, bench, BENCH.top + i * 0.086, (i - 1) * 0.03)),
        stand("dough_tray", PANTRY + 0.2, bench - 0.02, BENCH.top, 0.05),
        stand("cheese_wheel", PANTRY + 0.64, bench + 0.04, BENCH.top, 0.6),
        stand("cheese_wheel", PANTRY + 0.64, bench + 0.04, BENCH.top + 0.122, 2.4, { scale: [0.86, 0.9, 0.86] }),
        stand("oil_can", PANTRY + 0.42, bench - 0.19, BENCH.top, -0.7),
        stand("wall_shelf", PANTRY, wall - 0.13, 1.8),
        ...Array.from({ length: 13 }, (_, i) => stand("tomato_can", PANTRY - 0.62 + (i % 7) * 0.17 + (i > 6 ? 0.085 : 0), wall - 0.13, 1.818 + (i > 6 ? 0.172 : 0), (i % 5) * 0.12 - 0.2, { tint: LABELS[(i + (i > 6 ? 1 : 0)) % 3]! })),
        ...[-0.66, -0.44, -0.2, 0.3, 0.52].map((aside, i) => stand("salami_string", PANTRY + aside, wall - 0.13, 1.784, i * 1.3, { scale: [1, 0.86 + (i % 3) * 0.12, 1] })),

        ...[0, 1, 2].map((i) => stand("tomato_crate", 0.2 - halfWidth, 3.55 + (i === 2 ? 0.05 : 0) + (i === 1 ? 0.62 : 0), i === 2 ? 0.182 : 0, QUARTER + (i - 1) * 0.04)),
        stand("flour_sack", 0.22 - halfWidth, 4.82, 0, QUARTER),

        stand("peel_rack", 1.98, wall - 0.02, 1.8),
        ...[-0.24, 0.24].map((aside) => stand("peel", 1.98 + aside, wall - 0.075, 0.53, 0, { pitch: -QUARTER })),
        stand("soda_fridge", 2.98, wall - 0.3),
        ...[0, 1].map((i) => stand("flour_sack", halfWidth - 0.2, 5.05 - i * 0.44, 0, -QUARTER + i * 0.12)),

        stand("prep_bench", halfWidth - BENCH.depth / 2 - 0.02, BOXES, 0, -QUARTER),
        ...Array.from({ length: 19 }, (_, i) => stand("pizza_box", halfWidth - 0.32 + (i % 3) * 0.006, BOXES - 0.52 + (i > 11 ? 0.42 : 0), BENCH.top + (i > 11 ? i - 12 : i) * 0.0372, -QUARTER + ((i * 5) % 7 - 3) * 0.018)),
        stand("menu_board", halfWidth - 0.03, BOXES, 1.95, -QUARTER),
        stand("basil_pot", halfWidth - 0.34, BOXES + 0.62, BENCH.top, 1, { scale: [0.4, 0.4, 0.4] }),

        stand("prep_bench", 2.3, 0.55, 0, Math.PI),
        ...[0, 1, 2].map((i) => stand("basil_pot", 1.72 + i * 0.36, 0.42, BENCH.top, i * 2, { scale: [0.42, 0.42, 0.42] })),
        ...[0, 1, 2, 3].map((i) => stand("pizza_box", 2.86, 0.55, BENCH.top + i * 0.0372, Math.PI + (i % 2) * 0.05)),
      ],
      moving: equipment(room),
      panes: [],
      seats: { floor_mat: [pose([0, 0, 0], Math.PI, STANDING)], oven_mat: [pose([0, 0, 0], Math.PI, STANDING)] },
      keys: { floor_mat: MARBLE_KEYS, oven_mat: OVEN_KEYS },
      keeper: { at: KEEPER, turn: 0 },
      lights: [
        { ...LAMPLIGHT, at: [MARBLE.across, 2.05, -MARBLE.deep] },
        { ...FIRELIGHT, at: [ovenAcross - 0.2, OVEN.floor + 0.3, ovenOut + OVEN.depth / 2 + 0.15] },
      ],
    };
  },
  run: (live) => cook(live, KEEPER),
} satisfies Venue<Mover>;
