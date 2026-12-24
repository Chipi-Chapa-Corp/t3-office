import type { Decor, Room, Shell } from "../rooms.ts";
import type { Quad } from "../../world/plan.ts";
import { DAYLIGHT, Furnishing, type Setting } from "../furnishing.ts";
import { CEILING, type Window } from "../flat.ts";
import { STEP_PADS } from "../props/synthBuilder.ts";

const HALF_PI = Math.PI / 2;
const TEAL = 0x40e0c8;
const PINK = 0xff4fa0;
const INK: Decor = { wall: 0x3d4668, pattern: 0, floor: "planks", ground: 0x5a4a44, joinery: 0x22262f, ceiling: 0x8790b2 };
const ROOMS = {
  studio: { x0: -1.5, x1: 3.5, z0: -4.1, z1: -0.3, decor: INK },
  kitchen: { x0: 0.55, x1: 3.5, z0: -6.3, z1: -4.2, decor: { ...INK, wall: 0xb5653f, floor: "tiles", ground: 0x2b3038, pattern: 3 } },
  nook: { x0: -3.5, x1: -1.6, z0: -2.65, z1: -0.3, decor: { ...INK, wall: 0x6a3f5e } },
  bath: { x0: -1.5, x1: 0.45, z0: -6.3, z1: -4.2, decor: { ...INK, wall: 0xd9b24a, pattern: 3, floor: "tiles", ground: 0x2b3038 } },
} as const satisfies Readonly<Record<string, Room>>;

const ON_THE_DESK: readonly (readonly [string, along: number, out: number, Setting])[] = [
  ["synth_parts", 0.95, 0.62, { turn: Math.PI }],
  ["synth_module", 0.45, 0.22, { turn: 0.3 }],
  ["synth_reel", 0.22, 0.2, { turn: 0.7 }],
  ["synth_solder", 1.1, 0.14, {}],
  ["home_mug", 1.36, 0.3, { tint: 0xd9486e }],
  ["home_mug", 1.24, 0.16, { tint: 0xe9e2d2, turn: 2 }],
  ["home_mug", 0.62, 0.42, { tint: 0x40a89a, turn: 4 }],
];

export function shapeSynthBuilder(windows: readonly Window[]): Shell {
  return {
    height: CEILING.underCornice,
    rooms: Object.values(ROOMS),
    doors: [
      { x: -1.55, z: -3.2, turn: HALF_PI, w: 0.9, h: 2.05 },
      { x: -1.55, z: -1.5, turn: HALF_PI, w: 1.9, h: 2.3 },
      { x: 2.0, z: -4.15, turn: 0, w: 2.5, h: 2.35 },
      { x: 0.5, z: -5.1, turn: HALF_PI, w: 0.8, h: 2.05 },
    ],
    windows,
  };
}

export function furnishSynthBuilder(): Furnishing {
  const home = new Furnishing();
  const { studio, kitchen, nook, bath } = ROOMS;
  const desk: Quad = { x0: 0.39, x1: 1.11, z0: -2.85, z1: -1.35 };
  for (let i = 0; i < 3; i += 1) home.against(studio, "right", 0.66 + i * 1.23, `synth_wall_${i % 2}`);
  home.against(studio, "right", 1.89, "synth_sequencer", { out: 0.02 });
  for (let i = 0; i < STEP_PADS; i += 1) home.against(studio, "right", 1.89 + (i - 3.5) * 0.136, "synth_pad", { out: 0.3, up: 0.79 });
  for (const along of [0.62, 3.14]) home.against(studio, "right", along, "synth_speaker", { scale: [1, 0.8, 1] });
  home.stand("home_chair", 2.4, -2.2, { tint: 0xf08a3c, turn: -HALF_PI });
  home.stand("synth_desk", 0.75, -2.1, { turn: -HALF_PI });
  home.stand("home_chair", 0.1, -2.1, { tint: 0x40a89a, turn: HALF_PI });
  for (const [asset, along, out, setting] of ON_THE_DESK) home.against(desk, "left", along, asset, { up: 0.82, out, ...setting });
  home.stand("synth_crate", 0.75, -3.25, { turn: 0.24 });
  for (const [x, z, turn] of [[0.62, -3.22, 0.1], [0.78, -3.3, 0.3], [0.88, -3.2, 0.2]] as const) home.stand("synth_panel", x, z, { up: 0.055, turn });
  home.stand("home_rug", 0.8, -2.1, { tint: 0x8a3a5c, scale: [1.3, 1, 1.5] });
  home.stand("synth_plant", 1.98, -0.12);
  home.against(studio, "street", 4.1, "synth_keys");
  home.against(studio, "back", 0.52, "synth_drawers");
  home.stand("synth_lava", -0.93, -3.98, { up: 1.2 });
  home.against(studio, "back", 0.95, "synth_neon", { up: 1.9 });
  home.stand("home_door", -1.55, -3.2, { turn: HALF_PI, tint: 0x40a89a });
  home.stand("home_doormat", -1.02, -3.2, { turn: HALF_PI });
  home.stand("home_shoes", -1.2, -2.5, { tint: 0xf4c430, turn: 1.1 });

  home.against(kitchen, "back", 0.33, "home_fridge", { tint: 0x40a89a });
  home.against(kitchen, "back", 1.22, "home_sink", { tint: 0x2f3a52 });
  home.against(kitchen, "back", 2.1, "home_stove");
  home.against(kitchen, "back", 2.6, "home_counter", { tint: 0x2f3a52, scale: [0.66, 1, 1] });
  home.against(kitchen, "back", 2.1, "home_kettle", { up: 0.92, out: 0.4, tint: 0xf4c430 });
  home.against(kitchen, "right", 1.3, "synth_cords");
  home.stand("home_ceiling_lamp", 2, -5.1, { up: CEILING.underCornice, tint: 0xf08a3c });

  home.against(nook, "left", 1.2, "synth_bed", { tint: 0x3f86b8 });
  for (let i = 0; i < 3; i += 1) for (let k = 0; k < 2; k += 1) home.against(nook, "left", 0.55 + i * 0.52, "synth_foam", { up: 1.3 + k * 0.52, tint: (i + k) % 2 ? 0x23262f : 0xd9486e });
  home.against(bath, "left", 1.2, "home_tub");
  home.against(bath, "back", -0.42, "home_toilet");
  home.against(bath, "street", 0.55, "home_basin");

  home.light("night", 2.7, 1.5, -2.2, TEAL, 2.4, 5);
  home.light("night", -0.7, 1.9, -3.7, PINK, 2.6, 4.6);
  home.light("night", 0.45, 1.4, -2.1, 0xfff0d8, 1.7, 2.6);
  home.light("night", -2.6, 1.5, -1.4, 0x8a5cff, 1.6, 3.2);
  home.light("night", 2, 2, -5.1, 0xffb070, 1.5, 3.4);
  home.light("day", 2.05, 1.25, -0.9, DAYLIGHT, 5, 6.5);
  home.light("day", -0.92, 1.25, -1, DAYLIGHT, 4.2, 5.5);
  home.light("day", -2.75, 1.6, -0.7, DAYLIGHT, 2.2, 3.5);
  home.light("day", 2.4, 1.6, -5.9, DAYLIGHT, 2.2, 3.5);
  return home;
}
