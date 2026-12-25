import type { Recipes } from "../../venues/venue.ts";
import { Carver } from "../../world/carver.ts";
import type { Vec } from "../../world/sculptor.ts";
import { advanceOf, STROKES } from "../../world/lettering.ts";
import { SIDES } from "../../world/shopJoinery.ts";
import { KNOCK_BEATS } from "../motif.ts";
import { NOTHING } from "../solids.ts";
import { LETTER_GAP, letterModel, LID, TOMB } from "./sizes.ts";

const [WORN, POLISHED, MOSS, LICHEN, EARTH, CRACK, DARK, EMBER] = [0x7a8078, 0x9a9c8e, 0x4f6638, 0x8c8f62, 0x5a4a38, 0x232826, 0x050506, 0xff9a40] as const;
const STONES = [0x868d85, 0x7a817a, 0x90968c, 0x7e8374] as const;
const SUNK: Vec = [0.028, 0.05, 0];
const COURSES = 2;
const HOLLOW: Vec = [0, 0.34, LID.height];
const CRACKED = [[-0.54, 0.02], [-0.3, 0.14], [-0.08, -0.04], [0.2, 0.09], [0.33, -0.03], [0.54, 0.07]] as const;
const GAPE = 0.014;
const ENGRAVED = 0x24272b;
const GROOVE = 0.1;

function mossy(a: Carver, count: number, spot: () => Vec, size = 0.05): void {
  for (let i = 0; i < count; i += 1) a.ball(size + a.random() * size, spot(), a.random() < 0.3 ? LICHEN : MOSS, 1, { stretch: [1.4, 1.1, 0.3] });
}

function wallOfBlocks(a: Carver, along: "x" | "y", at: number, length: number, blocks: number): void {
  const { height, wall } = TOMB;
  for (let course = 0; course < COURSES; course += 1) for (let i = 0; i < blocks; i += 1) {
    const [long, tall] = [length / blocks, height / COURSES];
    const [middle, out] = [-length / 2 + (i + 0.5) * long, at + (a.random() - 0.5) * 0.018];
    const size: Vec = along === "x" ? [long - 0.012, wall, tall - 0.01] : [wall, long - 0.012, tall - 0.01];
    a.box(size, along === "x" ? [middle, out, (course + 0.5) * tall] : [out, middle, (course + 0.5) * tall], STONES[Math.floor(a.random() * STONES.length)]!, 0.018 + a.random() * 0.012);
  }
}

const letters: Recipes = Object.fromEntries(Object.keys(STROKES).map((letter) => [letterModel(letter), () => {
  const a = new Carver(9001, 0);
  a.write(letter, 1, [(advanceOf(letter) - LETTER_GAP) / 2, 0, 0], ENGRAVED, [0, 0, 0], GROOVE);
  return a.standAs(NOTHING);
}]));

export const MODELS = {
  ...letters,
  tomb: () => {
    const a = new Carver(9101, 0.35);
    const { width, length, height, wall } = TOMB;
    a.at([0, 0, 0], SUNK, () => {
      for (const side of SIDES) {
        wallOfBlocks(a, "y", side * (width / 2 - wall / 2), length, 4);
        wallOfBlocks(a, "x", side * (length / 2 - wall / 2), width - wall * 2, 2);
      }
      a.box([width + 0.14, length + 0.14, 0.09], [0, 0, 0.02], STONES[1], 0.03);
      a.box([width - wall * 2, length - wall * 2, 0.012], [0, 0, 0.09], DARK);
      for (let i = 0; i < 4; i += 1) a.box([width - wall * 2, 0.2, 0.09 - i * 0.012], [0, -length / 2 + wall + 0.1 + i * 0.2, height - 0.14 - i * 0.085], i < 2 ? STONES[0] : 0x3a3f40, 0.01);
      a.ball(0.02, [0, length / 2 - wall - 0.2, 0.12], EMBER, 1, { glow: true });
      for (const side of SIDES) mossy(a, 9, () => [side * (width / 2 + 0.02), (a.random() - 0.5) * length, a.random() ** 2 * height * 0.8]);
      mossy(a, 6, () => [(a.random() - 0.5) * width, -length / 2 - 0.02, a.random() * 0.2]);
    });
    for (let i = 0; i < 9; i += 1) a.ball(0.1 + a.random() * 0.07, [width / 2 + 0.03 - a.random() * 0.1, length / 2 - i * 0.12, -0.02], EARTH, 1, { stretch: [1.2, 1.4, 0.7], rough: 0.12 });
    return a;
  },
  tomb_lid: () => {
    const a = new Carver(9102, 0.3);
    const [x, y] = [LID.width / 2, LID.length / 2];
    const head = [...CRACKED.map(([across, along]) => [across, along + GAPE] as const), [x, y - 0.2], [x - 0.07, y - 0.13], [x - 0.12, y - 0.02], [x - 0.26, y], [-x + 0.03, y], [-x, y - 0.04]] as const;
    const foot = [...CRACKED.map(([across, along]) => [across, along - GAPE] as const).toReversed(), [-x, -y + 0.1], [-x + 0.06, -y], [x - 0.02, -y], [x, -y + 0.03]] as const;
    a.at([0, 0, 0], SUNK, () => {
      a.plate(head, LID.height, [0, 0, 0], STONES[2], 0.018);
      a.plate(foot, LID.height, [0, 0, -0.012], STONES[0], 0.018, { turn: [0.012, -0.008, 0] });
      a.box([LID.width - 0.1, 0.12, LID.height * 0.5], [0, 0.04, LID.height * 0.3], CRACK);
      a.at(HOLLOW, [0, 0, 0], () => {
        a.lathe([[0.235, -0.004], [0.215, 0.012], [0.185, 0.015], [0.14, 0.008], [0.07, 0.003], [0.0001, 0.002]], [0, 0, 0], POLISHED, 22, { smooth: 80, isOpen: true, stretch: [1.15, 0.9, 1] });
        a.ring(0.2, 0.007, [0, 0, 0.012], WORN, 22, 5);
        for (const beat of KNOCK_BEATS) a.ball(0.026, [(beat - 0.75) * 0.13, 0, 0.005], CRACK, 1, { stretch: [1, 1.2, 0.22] });
      });
      mossy(a, 12, () => {
        const [across, along] = CRACKED[Math.floor(a.random() * CRACKED.length)]!;
        return [across * 0.92, along + (a.random() - 0.5) * 0.1, LID.height * 0.96];
      }, 0.03);
      mossy(a, 14, () => [(a.random() - 0.5) * LID.width * 0.94, -y + 0.06 + a.random() ** 2 * 0.6, LID.height * 0.96]);
      mossy(a, 7, () => [(a.random() < 0.5 ? -1 : 1) * (x - 0.05), (a.random() - 0.2) * y, LID.height * 0.9], 0.04);
    });
    return a;
  },
} satisfies Recipes;
