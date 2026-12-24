import { defaultLook, type Look } from "@t3-office/protocol";
import { CEILING, type Window } from "../flat.ts";
import type { Household } from "../fittings/fitting.ts";
import { bareWindow, curtains, doormat, drawers, fridge, lamp, radiator, SEATS, sitOn, stand, stove, tap, toilet, wardrobe } from "../fittings/household.ts";
import { atWork, livesBy, RESTING, seatedAt, standing } from "../fittings/resident.ts";
import { OUT } from "../flats/outings.ts";
import { against, daylight, glow, put } from "../furnishing.ts";
import { BENCH_DRAWERS, DISPLAY } from "../props/sizes.ts";
import { Railway } from "../railway.ts";
import type { Decor, Room, Shell } from "../rooms.ts";
import type { Vec } from "../../world/sculptor.ts";
import { AT_TABLE, pose } from "../../world/seatPoses.ts";
import { stopSignal, tramWheel, trunk } from "./salvage.ts";
import { lineFour, paintJob, photo, secondCap, stationClock, testBench, ticketBoard } from "./tramHome.ts";

const HALF_PI = Math.PI / 2;
const WARM = 0xffcf90;
const GREEN = 0x2f5d46;
const FLEET = [0x2f5d46, 0xb0322c, 0x3f6f9f, 0xe0a030, 0x6d5080, 0x7a3b2e] as const;
const CREAM: Decor = { wall: 0xcdb27c, pattern: 2, floor: "planks", ground: 0xa06a3c, joinery: 0xe0d3b6, ceiling: 0xcfc0a0 };
const ROOMS = {
  living: { x0: -1.5, x1: 3.5, z0: -3.75, z1: -0.3, decor: CREAM },
  kitchen: { x0: -3.5, x1: -1.6, z0: -2.65, z1: -0.3, decor: { ...CREAM, wall: 0x9db79a, pattern: 3, floor: "tiles", ground: 0x7d9a86 } },
  bedroom: { x0: 0.55, x1: 3.5, z0: -6.3, z1: -3.85, decor: { ...CREAM, wall: 0x93abba, pattern: 2 } },
  bath: { x0: -1.5, x1: 0.45, z0: -6.3, z1: -3.85, decor: { ...CREAM, wall: 0xc2cdc4, pattern: 3, floor: "tiles", ground: 0x4f7f78 } },
} as const satisfies Readonly<Record<string, Room>>;
const PARTITIONS = [
  { x0: -1.6, x1: -1.5, z0: -2.7, z1: -0.3 },
  { x0: -1.5, x1: 3.5, z0: -3.85, z1: -3.75 },
];
const PLATFORM_SEATS = [-0.24, 0.24].map((across) => pose([across, 0.46, 0.34], 0, AT_TABLE));
const EMIL: Look = {
  ...defaultLook("Emil"),
  skin: 0xf7d3ba,
  build: "sturdy",
  brows: "thick",
  nose: "broad",
  facialHair: "moustache",
  glasses: "round",
  hair: "sidePart",
  hairColor: 0xe4e2de,
  top: "knit",
  topColor: 0x2f5647,
  topAccent: 0xe2a63d,
  bottom: "chinos",
  bottomColor: 0x24304a,
  shoes: "loafers",
  shoesColor: 0x5a4336,
  sleeves: "rolled",
};
const SHELF_HEIGHT = 2.2;
const STOP_ON_THE_LINE = 21;
export const LINE_FOUR = new Railway([[3.39, -0.41], [-3.39, -0.41], [-3.39, -2.54], [-1.39, -2.54], [-1.39, -3.64], [0.68, -3.64], [0.68, -6.19], [3.39, -6.19]], SHELF_HEIGHT);

export function shapeTramDriver(windows: readonly Window[]): Shell {
  const door = { w: 0.86, h: 2.05 };
  return {
    height: CEILING.storey,
    rooms: Object.values(ROOMS),
    doors: [
      { x: -1.55, z: -3.2, turn: HALF_PI, w: 0.9, h: 2.05 },
      { x: -1.55, z: -1.6, turn: HALF_PI, ...door },
      { x: 1.3, z: -3.8, turn: 0, ...door },
      { x: -0.35, z: -3.8, turn: 0, ...door },
    ],
    windows,
  };
}

export function tramDriver(windows: readonly Window[]): Household {
  const { living, kitchen, bedroom, bath } = ROOMS;
  const bench = against(living, "street", 4.1, "tram_workbench");
  const map = against(living, "right", 1.73, "tram_map", { up: 1.6 });
  const crank = put("tram_crank", 1.72, -0.28, { up: 0.83 });
  const depot = FLEET.map((tint, i) => against(living, "back", 3.62 + (i % 3) * 0.38, "tram_model", { up: 1.3 + DISPLAY.rows[Math.floor(i / 3)]!, out: DISPLAY.deep / 2, tint }));
  const hung = (x: number, z: number, tint: number, strength: number, reach: number, handle: Vec) => lamp(put("home_ceiling_lamp", x, z, { up: CEILING.storey, tint }), glow(x, 1.95, z, WARM, strength, reach), handle);
  const chair = put("home_chair", -0.66, -1.32, { tint: 0x7a3b2e });
  const platform = put("tram_bench", 2.92, -2.92);
  const bed = against(bedroom, "right", 0.54, "home_bed", { tint: 0x3f6b5a });
  return {
    rooms: Object.values(ROOMS),
    resident: livesBy({
      look: EMIL,
      door: standing(-0.3, -3.4, -1.41),
      bed: seatedAt(bed, SEATS.home_bed[0]),
      out: OUT.tram_driver,
      asleep: [22, 5.2],
      tasks: [
        { ...seatedAt(chair, SEATS.home_chair[0]), hands: atWork(3.1) },
        { ...seatedAt(platform, PLATFORM_SEATS[0]!), hands: RESTING },
        { ...seatedAt(chair, SEATS.home_chair[0]), hands: atWork(3.1) },
        { ...standing(-2.5, -1.8, -HALF_PI), hands: atWork(1.7) },
      ],
    }),
    fittings: {
      line: lineFour(LINE_FOUR, STOP_ON_THE_LINE, { stool: put("tram_stool", 1.98, -1.06, { turn: Math.PI }), crank, gong: against(living, "street", 2.755, "tram_gong", { up: 1.6 }).at, roll: [1.98, 2.12, 0.2], handle: [1.38, 1.5, -0.55], walls: PARTITIONS }, [2.75, 1.4, -3.25], map, depot, [2.2, 1.5, -3.4]),
      track: stand(...LINE_FOUR.lay(windows, PARTITIONS)),
      cab: stand(put("tram_front", 1.98, 0.2), put("tram_controller", 1.72, -0.28), put("tram_stop", 3.2, -3.62, { turn: -0.7 }), against(living, "street", 2.755, "tram_gong", { up: 1.6 })),
      clock: stationClock(against(living, "left", 2.1, "tram_clock", { up: 1.72 })),
      benches: sitOn({ tram_bench: PLATFORM_SEATS }, put("tram_bench", 2.92, -0.94, { turn: Math.PI }), platform),
      photo_a: photo(against(living, "right", 0.72, "tram_photo_0", { up: 1.72 }), against(living, "right", 0.72, "tram_photo_3", { up: 1.72 })),
      photo_b: photo(against(living, "back", 0.42, "tram_photo_1", { up: 1.72 })),
      photo_c: photo(against(bedroom, "left", 0.72, "tram_photo_2", { up: 1.55 })),
      cap: secondCap(against(living, "back", 1.8, "tram_cap", { up: 1.849, out: 0.11, turn: -0.3 })),
      tickets: ticketBoard(against(living, "street", 3.2, "tram_tickets", { up: 1.72 }), 6),
      motor: testBench(against(living, "street", 4.12, "tram_open", { up: 0.776, out: 0.36, turn: 0.12, scale: [1.1, 1.1, 1.1] }), [-0.85, 0.9, -1]),
      paint: paintJob(against(living, "street", 3.74, "tram_shell", { up: 0.768, out: 0.44, turn: -0.5, scale: [1.1, 1.1, 1.1] }), FLEET, [-0.25, 0.9, -1]),
      desk: stand(put("home_table", 3.02, -1.93, { turn: HALF_PI, scale: [0.42, 0.88, 0.8] }), against(living, "back", 1.975, "tram_rail", { up: 1.72 }), against(living, "back", 4, "tram_display", { up: 1.3 }), put("home_rug", 0.75, -2.35, { tint: GREEN, scale: [1.15, 1, 1] })),
      wheel: tramWheel(against(living, "street", 2.5, "tram_wheel")),
      signal: stopSignal(against(living, "street", 3.1, "tram_signal", { out: 0.24 })),
      trunk: trunk(against(living, "back", 1.975, "tram_trunk", { out: 0.05 })),
      salvage: stand(against(living, "right", 1.73, "tram_numbers", { up: 0.98 }), against(living, "left", 2.1, "tram_umbrellas")),
      things: stand(
        put("home_mug", 2.94, -1.94, { up: 0.665, tint: GREEN }),
        against(living, "back", 1.95, "tram_uniform", { up: 1.7, out: 0.04 }),
        against(living, "left", 0.65, "tram_bag", { up: 1.6 }),
        against(living, "back", 2.1, "tram_cap", { up: 1.849, out: 0.11, turn: 0.2 }),
        put("home_shoes", 2.25, -3.56, { tint: 0x17181c, turn: Math.PI }),
        against(living, "street", 4.5, "tram_tools", { up: 0.768, out: 0.42, turn: 0.2 }),
        put("home_geranium", -2.62, -0.33, { up: 0.6 }),
        put("home_geranium", -2.9, -0.32, { up: 0.6, turn: 2, scale: [0.86, 0.86, 0.86] }),
        put("home_plates", -2.05, -0.7, { up: 0.753 }),
      ),
      mat: doormat(put("home_doormat", -1.02, -3.2, { turn: HALF_PI })),
      chair: sitOn({ home_chair: SEATS.home_chair }, chair),
      ceiling: hung(0.75, -2.2, GREEN, 4.6, 4.2, [-1.35, 1.2, -2.6]),
      bench: drawers(
        bench,
        [-0.4, 0.4].flatMap((across) => BENCH_DRAWERS.map((up) => ({ at: [across, up, 0.585] as const, scale: [0.94, 1, 1.5] as const, tint: 0xb98a5a }))),
        [-0.65, 0.6, 0.75],
      ),
      bench_lamp: { ...lamp(bench, glow(-0.7, 1.15, -0.75, WARM, 2.2, 2.4), [-1.15, 1.1, -1], "tram_workbench_bulb"), pieces: [] },
      curtain: curtains({ x: -0.91, z: -0.31, w: 1 }, 0xb0503c, daylight(-0.92, -0.7, 1.1, 4.5), [-0.55, 1.3, -1]),
      bay: bareWindow(daylight(2.05, -0.9, 1.1, 6)),

      sink: tap(against(kitchen, "left", 0.62, "home_sink", { tint: 0x7d9a86 }), [-0.2, 1.16, 0.23], 0.23, [-0.2, 1.05, 0.55]),
      stove: stove(against(kitchen, "left", 1.5, "home_stove"), { asset: "home_kettle", tint: 0xb0322c }),
      fridge: fridge(against(kitchen, "back", -0.34, "home_fridge", { tint: 0xe9e2d2 }), [{ asset: "home_milk" }, { asset: "home_cheese" }, { asset: "home_jar", tint: 0x8c3f38 }, { asset: "home_jar", tint: 0xc99a45 }]),
      dinner: stand(put("home_table", -2.02, -0.72, { scale: [0.62, 1, 0.86] })),
      kitchen: hung(-2.5, -1.5, 0xf1e9d8, 1.6, 3.4, [-1.7, 1.2, -1.05]),
      kitchen_window: bareWindow(daylight(-2.75, -0.7, 1, 4)),

      bed: sitOn({ home_bed: SEATS.home_bed }, bed),
      wardrobe: wardrobe(against(bedroom, "street", 0.75, "home_wardrobe", { tint: 0xd9c9a4 }), [0x24324f, 0x24324f, 0xe9e2d2, 0x7a3b2e, 0x24324f]),
      heating: radiator(against(bedroom, "left", 1.5, "home_radiator", { scale: [0.8, 0.8, 0.8] })),
      nightstand: drawers(against(bedroom, "right", 1.3, "home_nightstand"), [{ at: [0, 0.43, 0.385], scale: [1.02, 1, 1.1], tint: 0x6f4a33 }], [0, 0.5, 0.45]),
      bedside: stand(put("home_rug", 1.9, -4.85, { tint: 0xb0503c, scale: [0.7, 1, 0.5] })),
      bedroom: hung(2, -5, 0xb9cbd6, 1.5, 3.4, [0.9, 1.2, -4]),

      tub: { ...tap(against(bath, "left", 1.55, "home_tub"), [0.46, 0.74, 0.2], 0.32, [0.4, 0.85, 0.7]), seats: { home_tub: SEATS.home_tub } },
      basin: tap(against(bath, "right", 1.15, "home_basin"), [0, 0.91, 0.14], 0.17, [0, 0.95, 0.3]),
      toilet: toilet(against(bath, "back", -0.42, "home_toilet")),
      bathroom: hung(-0.5, -5, 0xf1e9d8, 1.4, 3, [-0.9, 1.2, -4]),
    },
  };
}
