import { PRIZE_SPOTS } from "@t3-office/protocol";
import { GUITARS_ON } from "../guitar/rack.ts";
import { type Perch, perchOn } from "../world/perches.ts";
import type { Placement } from "../world/plan.ts";
import type { ThingHome } from "./thing.ts";

interface Good extends Perch {
  readonly kind: string;
}

const ON_FRUIT = 0.976;
const ON_CRAFTS = 1.034;
const FRONT_ROW = 0.25;
const BLANKET = 0.04;
const crate = (i: number) => -1 + i * 0.4;
const ON_COUNTER = 1.09;
const ON_TRAY = 1.21;
const ON_TABLE = 0.77;
const ON_SHOP_COUNTER = 0.993;
const BUS_STOP_FLOOR = 0.05;
const ON_SECOND_ROW = 0.805;
const ON_THE_PLINTH = 0.2;
const SPLASHES = { many: 12, from: 0.9, apart: 0.17 } as const;
const COINS = { heaps: 8, each: 2 } as const;
const ON_THE_RIM = { radius: 2.35, height: 0.632 } as const;
const LENGTHWAYS = Math.PI / 2;
const BEHIND_GLASS = { floor: 0.735, machine: ":claw_machine-" } as const;
const PLUSHES = ["plush_cat", "plush_bear", "plush_duck", "plush_rabbit"] as const;

const STOCK: Readonly<Record<string, readonly Good[]>> = {
  stall_fruit: [0, 1, 2, 3, 4, 5].map((i) => ({ kind: "apple", at: [crate(i), ON_FRUIT, FRONT_ROW], rotY: i * 1.7 })),
  stall_craft: [
    ...[0, 2, 4].map((i): Good => ({ kind: "book", at: [crate(i) + 0.085, ON_CRAFTS, FRONT_ROW], rotY: (i - 2) * 0.12 })),
    ...[1, 3].map((i): Good => ({ kind: "straw_hat", at: [crate(i), ON_CRAFTS, FRONT_ROW + 0.02] })),
    { kind: "instant_camera", at: [crate(5), ON_CRAFTS, FRONT_ROW + 0.03], rotY: -0.15 },
  ],
  stall_bread: [1, 3, 5].map((i) => ({ kind: "bread", at: [crate(i), ON_CRAFTS, FRONT_ROW], rotY: LENGTHWAYS + 0.3 - i * 0.1 })),
  fountain: Array.from({ length: COINS.heaps * COINS.each }, (_, i): Good => {
    const turn = (Math.floor(i / COINS.each) / COINS.heaps) * Math.PI * 2 + (i % COINS.each) * 0.05;
    return { kind: "coin", at: [Math.sin(turn) * ON_THE_RIM.radius, ON_THE_RIM.height, Math.cos(turn) * ON_THE_RIM.radius], rotY: i * 2.1 };
  }),
  balloon_stand: [
    ...[0, 1, 2, 3].map((i): Good => ({ kind: "party_balloon", at: [Math.sin(i * LENGTHWAYS) * 0.26, ON_TRAY, Math.cos(i * LENGTHWAYS) * 0.26], rotY: i * 1.9 })),
    { kind: "party_balloon", at: [0, ON_TRAY + 0.35, 0] },
    ...[1, 3, 5, 7].map((i): Good => ({ kind: "popper", at: [Math.sin((i * LENGTHWAYS) / 2) * 0.24, ON_TRAY, Math.cos((i * LENGTHWAYS) / 2) * 0.24], rotY: (i * LENGTHWAYS) / 2 })),
    ...Array.from({ length: SPLASHES.many }, (_, i): Good => {
      const [turn, away] = [SPLASHES.from + i * SPLASHES.apart, 0.46 + (i % 2) * 0.15];
      return { kind: "water_balloon", at: [Math.sin(turn) * away, 0, Math.cos(turn) * away], rotY: i * 1.3 };
    }),
    { kind: "chalk", at: [-1.05, 0, 0.35], rotY: 0.35 },
  ],
  food_truck: [
    ...[[-0.52, 1.2], [-0.36, 1.12], [-0.2, 1.22]].map(([x, z]): Good => ({ kind: "coffee", at: [x!, ON_COUNTER, z!], rotY: x! * 2 })),
    ...[0.98, 1.16, 1.34, 1.52].map((x, i): Good => ({ kind: "soft_ice", at: [x, ON_COUNTER, 1.14 + (i % 2) * 0.09], rotY: i })),
    { kind: "boombox", at: [0.36, ON_COUNTER, 1.17] },
  ],
  bus_stop: [
    { kind: "umbrella", at: [-1.2, BUS_STOP_FLOOR, -0.36], rotY: LENGTHWAYS },
    { kind: "umbrella", at: [-1.22, BUS_STOP_FLOOR, -0.18], rotY: -LENGTHWAYS + 0.1 },
  ],
  picnic_table: [
    { kind: "bubbles", at: [-0.62, ON_TABLE, 0.12] },
    ...[0, 1, 2].map((i): Good => ({ kind: "sparkler", at: [0.42 + i * 0.045, ON_TABLE, 0.02], rotY: 0.16 - i * 0.1 })),
    ...[[-0.28, -0.24, 2.5], [-0.1, 0.24, 0.4]].map(([x, z, rotY]): Good => ({ kind: "paper_plane", at: [x!, ON_TABLE, z!], rotY: rotY! })),
  ],
  swing_set: [
    { kind: "bubbles", at: [2, 0, 0.55] },
    ...[0, 1, 2, 3, 4].map((i): Good => ({ kind: "water_balloon", at: [2.35 + (i % 2) * 0.16, 0, 0.15 + i * 0.13], rotY: i })),
    ...[0, 1].map((i): Good => ({ kind: "kite", at: [-2.1 - i * 0.25, 0, -0.5 + i * 1.1], rotY: 0.6 + i })),
    ...[-1, 1].map((side): Good => ({ kind: "tug_rope", at: [side * 1.7, 0, 2.6 + side * 0.2], rotY: -side * LENGTHWAYS })),
  ],
  bleacher: [
    { kind: "skateboard", at: [0.45, 0, 1.2], rotY: LENGTHWAYS - 0.25 },
    { kind: "skateboard", at: [-0.75, 0, 1.45], rotY: 0.5 },
    { kind: "frisbee", at: [1.15, ON_SECOND_ROW, -0.62] },
    { kind: "boombox", at: [-1.15, ON_SECOND_ROW, -0.6] },
    ...[-1, 1].map((side): Good => ({ kind: "tug_rope", at: [side * 1.6, 0, 1.6], rotY: -side * LENGTHWAYS })),
  ],
  barrier: [{ kind: "traffic_cone", at: [1.25, 0, 0.25], rotY: 0.2 }],
  site_supplies: [{ kind: "traffic_cone", at: [0.4, 0, 1], rotY: 0.3 }],
  hoop: [
    { kind: "basketball", at: [1.1, 0, 1.4] },
    { kind: "ball", at: [-2.4, 0, 5.2] },
    { kind: "chalk", at: [-1.5, 0, 1.2], rotY: 0.6 },
    { kind: "tally", at: [1.85, 0, 0.55], rotY: -0.35 },
  ],
  book_box: [
    { kind: "book", at: [-0.12, 1.29, 0.02], rotY: 0.12 },
    { kind: "book", at: [0.12, 1.29, 0.02], rotY: -0.2 },
    { kind: "book", at: [0, 1.33, 0.02], rotY: 1.5 },
  ],
  boule_rack: [
    ...[0, 1, 2, 3, 4, 5].map((i): Good => ({ kind: "boule", at: [-0.32 + (i % 3) * 0.15, 0.44, i < 3 ? 0.08 : -0.08] })),
    { kind: "jack", at: [0.3, 0.03, 5.4] },
  ],
  duck_feed: [
    { kind: "bread", at: [-0.02, 1.05, 0.07], rotY: LENGTHWAYS + 0.15 },
    { kind: "bread", at: [0.02, 1.05, -0.07], rotY: LENGTHWAYS - 0.1 },
  ],
  vegetable_bed: [0, 1, 2].flatMap((i) => [-1, 1].map((side): Good => ({ kind: "tomato", at: [0.39 + i * 0.3, 0.5 + ((i + side) % 2) * 0.2, side * 0.24] }))),
  picnic_blanket: [
    { kind: "ball", at: [1.4, 0, 0.5] },
    { kind: "book", at: [0.72, BLANKET, 0.5], rotY: 0.5 },
    { kind: "apple", at: [0.34, BLANKET, 0.62] },
    { kind: "frisbee", at: [-1.35, 0, 0.75] },
    { kind: "instant_camera", at: [-0.45, BLANKET, -0.6], rotY: 0.5 },
    { kind: "kite", at: [1.5, 0, -0.75], rotY: 2.4 },
    { kind: "bubble_hoop", at: [-1.4, 0, -0.5], rotY: 0.4 },
  ],
  snack_counter: [0, 1, 2, 3].map((i): Good => ({ kind: "popcorn", at: [-0.68 + i * 0.17, ON_SHOP_COUNTER, 0.14 + (i % 2) * 0.05], rotY: i * 0.4 })),
  window_bike: [{ kind: "bicycle", at: [0, ON_THE_PLINTH, 0], rotY: LENGTHWAYS + 0.12 }],
  espresso_counter: [[0.06, 0.2], [0.2, 0.24], [0.34, 0.19], [0.86, 0.16]].map(([x, z]): Good => ({ kind: "coffee", at: [x!, ON_SHOP_COUNTER, z!], rotY: x! * 3 })),
  claw_machine: PRIZE_SPOTS.map(([x, z], i): Good => ({ kind: PLUSHES[(i * 3) % PLUSHES.length]!, at: [x / 100, BEHIND_GLASS.floor, z / 100], rotY: ((i * 1.9) % 1.6) - 0.8 })),
  ...GUITARS_ON,
};

export const isBehindGlass = (id: string): boolean => id.includes(BEHIND_GLASS.machine);

export function stockOn(placements: readonly Placement[], place = ""): ThingHome[] {
  return perchOn(STOCK, placements, place).map(({ name, perch: { kind }, spot }) => ({ id: `${kind}:${name}`, ...spot }));
}
