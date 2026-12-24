import type { Carver } from "../../world/carver.ts";
import { along, any, BRASS, CREAM, IRON, LIT, OAK, SIDES, STEEL, turned, UP } from "../../world/shopJoinery.ts";
import { made, type Recipes } from "./common.ts";

const TRAYS = [0x3f86b8, 0xe8b23c, 0xd9486e, 0x40a89a, 0xe9e2d2] as const;
const CORDS = [0xe8483f, 0x3fa7d6, 0xf4c430, 0x59b36a] as const;

function partsDrawers(a: Carver): void {
  a.box([0.34, 0.15, 0.32], [0, 0, 0.16], 0x2a2d35, 0.008);
  for (let row = 0; row < 4; row += 1) along(4, 0.32, (x, column) => {
    const isOpen = row === 2 && column === 1;
    const y = isOpen ? -0.12 : -0.078;
    a.box([0.072, isOpen ? 0.09 : 0.008, 0.066], [x, y + (isOpen ? 0.01 : 0), 0.045 + row * 0.076], any(a, TRAYS), 0.004);
    a.box([0.022, 0.012, 0.008], [x, y - (isOpen ? 0.04 : 0.008), 0.045 + row * 0.076], CREAM);
  });
}

function cableReel(a: Carver): void {
  a.at([0, 0, 0.09], [UP, 0, 0], () => {
    for (const z of [-0.055, 0.045]) a.cylinder(0.09, 0.01, [0, 0, z], OAK, 0.003, 16);
    a.cylinder(0.064, 0.09, [0, 0, -0.045], 0xe8483f, 0, 16);
    for (let i = 0; i < 5; i += 1) a.ring(0.064, 0.009, [0, 0, -0.036 + i * 0.018], 0xe8483f, 16, 5);
  });
  a.tube([[0.066, 0, 0.09], [0.1, 0.01, 0.03], [0.13, -0.05, 0.007], [0.13, -0.11, 0.007], [0.06, -0.13, 0.007]], 0.006, 0xe8483f, 5);
}

function halfBuiltModule(a: Carver): void {
  a.at([0, 0, 0.004], [0, 0, 0], () => {
    a.box([0.15, 0.2, 0.012], [0, 0, 0.055], 0xd9d6cc, 0.002);
    for (const x of SIDES) for (const y of SIDES) a.cylinder(0.005, 0.05, [x * 0.062, y * 0.086, 0], BRASS, 0, 6);
    a.box([0.13, 0.17, 0.006], [0, 0, 0.026], 0x2f7a4a);
    for (const x of SIDES) for (const y of [-0.06, 0]) turned(a, [[0.016, 0], [0.013, 0.02], [0, 0.02]], [x * 0.036, y, 0.061], x > 0 && y < 0 ? 0xf08a3c : 0x1c1e24, 8);
    for (const x of [-0.036, 0, 0.036]) a.cylinder(0.008, 0.004, [x, 0.06, 0.061], 0x0c0d10, 0, 8);
    a.box([0.05, 0.012, 0.004], [0, 0.085, 0.062], 0xff4f6d, 0, LIT);
  });
  CORDS.forEach((color, i) => a.tube([[-0.07, 0.05 - i * 0.03, 0.03], [-0.13, 0.06 - i * 0.025, 0.05 + (i % 2) * 0.03], [-0.17 - i * 0.012, 0.07 - i * 0.05, 0.006]], 0.0035, color, 4));
}

function solderReel(a: Carver): void {
  a.cylinder(0.034, 0.006, [0, 0, 0], 0x3f86b8, 0, 12);
  a.cylinder(0.022, 0.036, [0, 0, 0.006], STEEL, 0, 12);
  a.cylinder(0.034, 0.006, [0, 0, 0.042], 0x3f86b8, 0, 12);
  a.tube([[0.022, 0, 0.03], [0.05, 0.02, 0.06], [0.09, 0.0, 0.03]], 0.0025, STEEL, 4);
}

function crate(a: Carver): void {
  const [w, d, h] = [0.52, 0.36, 0.3];
  a.box([w, d, 0.015], [0, 0, 0.012], OAK);
  for (const s of SIDES) {
    for (const z of [0.07, 0.17, 0.27]) {
      a.box([w, 0.014, 0.078], [0, (s * d) / 2, z], z > 0.1 ? OAK : 0xa87848, 0.003);
      a.box([0.014, d, 0.078], [(s * w) / 2, 0, z], z > 0.1 ? 0xa87848 : OAK, 0.003);
    }
    a.box([0.03, 0.03, h], [s * (w / 2 - 0.02), s * (d / 2 - 0.02), h / 2], OAK);
  }
}

function sparePanel(a: Carver): void {
  a.box([0.11, 0.006, 0.38], [0, 0, 0.19], 0xc7cbd0, 0.002);
  for (let row = 0; row < 4; row += 1) for (const x of SIDES) a.cylinder(0.014, 0.003, [x * 0.026, -0.003, 0.33 - row * 0.075], IRON, 0, 8, { turn: [UP, 0, 0] });
}

export const SYNTH_CLUTTER: Recipes = {
  synth_parts: made(93, partsDrawers, 0.1),
  synth_reel: made(94, cableReel, 0.1),
  synth_module: made(95, halfBuiltModule, 0),
  synth_solder: made(96, solderReel, 0),
  synth_crate: made(97, crate, 0.2),
  synth_panel: made(98, sparePanel, 0),
};
