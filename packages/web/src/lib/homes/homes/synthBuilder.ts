import { defaultLook, type Look } from "@t3-office/protocol";
import { CEILING, type Window } from "../flat.ts";
import type { Household } from "../fittings/fitting.ts";
import { bareWindow, beside, doormat, drawers, fridge, lamp, SEATS, sitOn, stand, steady, stove, tap, toilet } from "../fittings/household.ts";
import { atWork, livesBy, seatedAt, standing } from "../fittings/resident.ts";
import { OUT } from "../flats/outings.ts";
import { against, daylight, glow, put } from "../furnishing.ts";
import { STEP_PADS } from "../props/sizes.ts";
import type { Decor, Room, Shell } from "../rooms.ts";
import { LYING, pose } from "../../world/seatPoses.ts";
import { glowing, keyboard, partsWall, sequencer, solderIron } from "./synthHome.ts";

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
const BED = [0.42, 1].map((out) => pose([0.12, 0.6, out], HALF_PI, LYING));
const JUNO: Look = {
  ...defaultLook("Juno"),
  skin: 0xb0754b,
  build: "slim",
  brows: "arched",
  freckles: "light",
  hair: "bun",
  hairColor: 0xd9839a,
  top: "tee",
  topColor: 0x4a9a96,
  topPattern: "stripes",
  topAccent: 0xf5efe2,
  bottom: "overalls",
  bottomColor: 0x24304a,
  shoes: "boots",
  shoesColor: 0xe2a63d,
  headphones: "over-ear",
  headphonesColor: 0xe59aa0,
};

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

export function synthBuilder(): Household {
  const { studio, kitchen, nook, bath } = ROOMS;
  const desk = put("synth_desk", 0.75, -2.1, { turn: -HALF_PI });
  const onDesk = (asset: string, across: number, out: number, turn: number, tint?: number) => ({ asset, at: beside(desk, [across, 0.82, out]), turn: turn - HALF_PI, ...(tint === undefined ? {} : { tint }) });
  const partsCabinet = against(studio, "back", 0.52, "synth_drawers");
  const board = beside(desk, [-0.12, 0.89, 0.1]);
  const atTheWall = put("home_chair", 2.4, -2.2, { tint: 0xf08a3c, turn: HALF_PI });
  const atTheDesk = put("home_chair", 0.1, -2.1, { tint: 0x40a89a, turn: HALF_PI });
  const bed = against(nook, "left", 1.2, "synth_bed", { tint: 0x3f86b8 });
  return {
    rooms: Object.values(ROOMS),
    resident: livesBy({
      look: JUNO,
      door: standing(-0.3, -3.4, -1.41),
      bed: seatedAt(bed, BED[1]!),
      out: OUT.synth_builder,
      asleep: [6, 13.5],
      tasks: [
        { ...seatedAt(atTheDesk, SEATS.home_chair[0]), hands: atWork(4.3) },
        { ...seatedAt(atTheWall, SEATS.home_chair[0]), hands: atWork(2.2) },
        { ...standing(-0.6, -1, 0), hands: atWork(5.1) },
        { ...seatedAt(atTheDesk, SEATS.home_chair[0]), hands: atWork(4.3) },
        { ...standing(2.65, -5.35, Math.PI), hands: atWork(1.7) },
      ],
    }),
    fittings: {
      loop: sequencer({
        pads: Array.from({ length: STEP_PADS }, (_, i) => against(studio, "right", 1.89 + (i - 3.5) * 0.136, "synth_pad", { out: 0.3, up: 0.79 })),
        tempo: [3.05, 1, -1.35],
        filter: [3.2, 1.6, -3.5],
        speaker: [3.2, 0.9, -0.95],
        plant: [1.7, 1.2, -0.45],
      }),
      wall: stand(
        ...[0, 1, 2].map((i) => against(studio, "right", 0.66 + i * 1.23, `synth_wall_${i % 2}`)),
        against(studio, "right", 1.89, "synth_sequencer", { out: 0.02 }),
        ...[0.62, 3.14].map((along) => against(studio, "right", along, "synth_speaker", { scale: [1, 0.8, 1] })),
        put("synth_plant", 1.98, -0.12),
      ),
      chairs: sitOn({ home_chair: SEATS.home_chair }, atTheWall, atTheDesk),
      keys: keyboard(against(studio, "street", 4.1, "synth_keys"), [-0.6, 0.95, -0.7]),
      neon: glowing(against(studio, "back", 0.95, "synth_neon", { up: 1.9 }), [-0.3, 1.7, -3.7], PINK, 2.6, "neon"),
      lava: glowing(put("synth_lava", -0.93, -3.98, { up: 1.2 }), [-0.95, 1.3, -3.75], 0xff7a4a, 0.8, "lava lamp"),
      solder: solderIron(onDesk("synth_iron", -0.38, 0.1, 0.35), board, beside(desk, [-0.2, 0.9, 0.42])),
      desk: stand(
        desk,
        put("synth_crate", 0.75, -3.25, { turn: 0.24 }),
        put("home_rug", 0.8, -2.1, { tint: 0x8a3a5c, scale: [1.3, 1, 1.5] }),
      ),
      parts: partsWall(partsCabinet, (nth) => beside(partsCabinet, [((nth % 6) / 6 - 5 / 12) * 0.58, 0.07 + Math.floor(nth / 6) * 0.115, 0.236]), 60, beside(partsCabinet, [0.1, 0.8, 0.4])),
      mat: doormat(put("home_doormat", -1.02, -3.2, { turn: HALF_PI })),
      things: stand(
        onDesk("synth_parts", -0.2, -0.26, 0),
        onDesk("synth_module", 0.3, 0.14, 0.3),
        onDesk("synth_reel", 0.53, 0.16, 0.7),
        onDesk("synth_solder", -0.35, 0.22, 0),
        onDesk("home_mug", -0.61, 0.06, 0, 0xd9486e),
        onDesk("home_mug", -0.49, 0.2, 2, 0xe9e2d2),
        onDesk("home_mug", 0.13, -0.06, 4, 0x40a89a),
        ...([[0.62, -3.22, 0.1], [0.78, -3.3, 0.3], [0.88, -3.2, 0.2]] as const).map(([x, z, turn]) => put("synth_panel", x, z, { up: 0.055, turn })),
        put("home_shoes", -1.2, -2.5, { tint: 0xf4c430, turn: 1.1 }),
      ),
      bay: bareWindow(daylight(2.05, -0.9, 5, 6.5)),
      window: bareWindow(daylight(-0.92, -1, 4.2, 5.5)),
      screens: steady(glow(2.7, 1.5, -2.2, TEAL, 2.4, 5)),

      fridge: fridge(against(kitchen, "back", 0.33, "home_fridge", { tint: 0x40a89a }), [{ asset: "home_milk" }, { asset: "home_jar", tint: 0xf4c430 }, { asset: "home_jar", tint: 0x59b36a }]),
      sink: tap(against(kitchen, "back", 1.22, "home_sink", { tint: 0x2f3a52 }), [-0.2, 1.16, 0.23], 0.23, [-0.2, 1.05, 0.55]),
      stove: stove(against(kitchen, "back", 2.1, "home_stove"), { asset: "home_kettle", tint: 0xf4c430 }),
      counter: drawers(against(kitchen, "back", 2.6, "home_counter", { tint: 0x2f3a52, scale: [0.66, 1, 1] }), [{ at: [0, 0.72, 0.575], scale: [1.07, 1.1, 1.6], tint: 0x2f3a52 }], [0, 0.8, 0.7]),
      cords: stand(against(kitchen, "right", 1.3, "synth_cords")),
      kitchen: lamp(put("home_ceiling_lamp", 2, -5.1, { up: CEILING.underCornice, tint: 0xf08a3c }), glow(2, 1.8, -5.1, 0xffb070, 1.5, 3.4), [0.75, 1.2, -4.45]),

      bed: sitOn({ synth_bed: BED }, bed),
      foam: stand(...[0, 1, 2].flatMap((i) => [0, 1].map((k) => against(nook, "left", 0.55 + i * 0.52, "synth_foam", { up: 1.3 + k * 0.52, tint: (i + k) % 2 ? 0x23262f : 0xd9486e })))),
      nook_window: bareWindow(daylight(-2.75, -0.7, 2.2, 3.5)),

      tub: { ...tap(against(bath, "left", 1.2, "home_tub"), [0.46, 0.74, 0.2], 0.32, [0.4, 0.85, 0.7]), seats: { home_tub: SEATS.home_tub } },
      toilet: toilet(against(bath, "back", -0.42, "home_toilet")),
      basin: tap(against(bath, "street", 0.55, "home_basin"), [0, 0.91, 0.14], 0.17, [0, 0.95, 0.3]),
    },
  };
}
