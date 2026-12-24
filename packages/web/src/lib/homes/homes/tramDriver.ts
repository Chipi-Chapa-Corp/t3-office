import type { Decor, Room, Shell } from "../rooms.ts";
import { DAYLIGHT, Furnishing } from "../furnishing.ts";
import { CEILING, type Window } from "../flat.ts";
import { DISPLAY } from "../props/tramKeepsakes.ts";
import { Railway } from "../railway.ts";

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
const SHELF_HEIGHT = 2.2;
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

export function furnishTramDriver(windows: readonly Window[]): Furnishing {
  const home = new Furnishing();
  const { living, kitchen, bedroom, bath } = ROOMS;
  home.stand("tram_front", 1.98, 0.2);
  home.stand("tram_controller", 1.72, -0.28);
  home.stand("tram_crank", 1.72, -0.28, { up: 0.83, turn: 2.4 });
  home.stand("tram_stool", 1.98, -0.92);
  home.stand("tram_bench", 2.92, -1.12, { turn: Math.PI });
  home.stand("tram_bench", 2.92, -2.92);
  home.stand("home_table", 3.02, -2.02, { turn: HALF_PI, scale: [0.42, 0.88, 0.8] });
  home.stand("home_mug", 2.94, -1.94, { up: 0.665, tint: 0x2f5d46 });
  home.against(living, "right", 1.73, "tram_map", { up: 1.6 });
  home.stand("tram_stop", 3.2, -3.62, { turn: -0.7 });
  home.stand("home_door", -1.55, -3.2, { turn: HALF_PI, tint: 0x2f5d46 });
  home.against(living, "street", 4.1, "tram_workbench");
  home.stand("home_chair", -0.66, -1.32, { tint: 0x7a3b2e, turn: Math.PI });
  home.against(living, "left", 2.1, "tram_clock", { up: 1.72 });
  home.against(living, "back", 1.975, "tram_rail", { up: 1.72 });
  home.against(living, "back", 1.95, "tram_uniform", { up: 1.7, out: 0.04 });
  home.against(living, "left", 0.65, "tram_bag", { up: 1.6 });
  home.against(living, "back", 2.1, "tram_cap", { up: 1.849, out: 0.11, turn: 0.2 });
  home.against(living, "back", 4, "tram_display", { up: 1.3 });
  FLEET.forEach((tint, i) => home.against(living, "back", 3.62 + (i % 3) * 0.38, "tram_model", { up: 1.3 + DISPLAY.rows[Math.floor(i / 3)]!, out: DISPLAY.deep / 2, tint }));
  home.against(living, "street", 3.2, "tram_tickets", { up: 1.72 });
  home.against(living, "street", 2.755, "tram_gong", { up: 1.6 });
  home.against(living, "street", 2.755, "tram_gong_cord", { up: 1.6 });
  home.against(living, "right", 0.72, "tram_photo_0", { up: 1.72 });
  home.against(living, "right", 2.78, "tram_photo_1", { up: 1.76 });
  home.against(living, "right", 3.18, "tram_photo_2", { up: 1.6 });
  home.against(living, "street", 4.12, "tram_open", { up: 0.776, out: 0.36, turn: 0.12, scale: 1.1 });
  home.against(living, "street", 3.74, "tram_shell", { up: 0.768, out: 0.44, turn: -0.5, tint: GREEN, scale: 1.1 });
  home.against(living, "street", 4.5, "tram_tools", { up: 0.768, out: 0.42, turn: 0.2 });
  home.stand("home_shoes", 0.47, -3.58, { tint: 0x17181c, turn: Math.PI });
  home.stand("home_rug", 0.75, -2.35, { tint: 0x2f5d46, scale: [1.15, 1, 1] });
  home.stand("home_doormat", -1.02, -3.2, { turn: HALF_PI });
  home.stand("home_ceiling_lamp", 0.75, -2.2, { up: CEILING.storey, tint: 0x2f5d46 });
  for (const x of [-1.32, -0.48]) home.stand("home_curtain", x, -0.31, { turn: Math.PI, tint: 0xb0503c, scale: [0.42, 1, 1] });

  home.against(kitchen, "left", 0.62, "home_sink", { tint: 0x7d9a86 });
  home.against(kitchen, "left", 1.5, "home_stove");
  home.against(kitchen, "left", 1.52, "home_kettle", { up: 0.92, out: 0.4, tint: 0xb0322c });
  home.against(kitchen, "back", -0.34, "home_fridge", { tint: 0xe9e2d2 });
  home.stand("home_geranium", -2.62, -0.33, { up: 0.6 });
  home.stand("home_geranium", -2.9, -0.32, { up: 0.6, turn: 2, scale: 0.86 });
  home.stand("home_table", -2.02, -0.72, { scale: [0.62, 1, 0.86] });
  home.stand("home_plates", -2.05, -0.7, { up: 0.753 });
  home.stand("home_ceiling_lamp", -2.5, -1.5, { up: CEILING.storey, tint: 0xf1e9d8 });

  home.against(bedroom, "right", 0.54, "home_bed", { tint: 0x3f6b5a });
  home.against(bedroom, "right", 1.3, "home_nightstand");
  home.against(bedroom, "street", 0.75, "home_wardrobe", { tint: 0xd9c9a4 });
  home.against(bedroom, "left", 1.5, "home_radiator", { scale: 0.8 });
  home.stand("home_rug", 1.9, -4.85, { tint: 0xb0503c, scale: [0.7, 1, 0.5] });
  home.stand("home_ceiling_lamp", 2, -5, { up: CEILING.storey, tint: 0xb9cbd6 });

  home.against(bath, "left", 1.55, "home_tub");
  home.against(bath, "right", 1.15, "home_basin");
  home.against(bath, "back", -0.42, "home_toilet");
  home.stand("home_ceiling_lamp", -0.5, -5, { up: CEILING.storey, tint: 0xf1e9d8 });

  LINE_FOUR.lay(home, windows, PARTITIONS);
  home.light("night", 0.75, 1.9, -2.2, WARM, 3.2, 5.5);
  home.light("night", -0.7, 1.15, -0.75, WARM, 2.2, 2.4);
  home.light("night", 2.05, 1.9, -0.1, 0xffe2b0, 1.6, 2.4);
  home.light("night", 2, 1.9, -5, WARM, 1.5, 3.4);
  home.light("day", 2.05, 1.3, -0.9, DAYLIGHT, 1.1, 6);
  home.light("day", -0.92, 1.3, -0.7, DAYLIGHT, 1.1, 4.5);
  home.light("day", -2.75, 1.3, -0.7, DAYLIGHT, 1, 4);
  home.light("day", 2.4, 1.3, -5.9, DAYLIGHT, 1, 4);
  return home;
}
