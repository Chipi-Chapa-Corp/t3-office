import type { Carver } from "../../world/carver.ts";
import { advanceOf } from "../../world/lettering.ts";
import type { Vec } from "../../world/sculptor.ts";
import { along, any, BRASS, CREAM, IRON, LIT, OAK, SIDES, STEEL, turned, UP, WALNUT } from "../../world/shopJoinery.ts";
import { made, type Recipes } from "./common.ts";

const BOX = { w: 0.42, h: 0.3 } as const;
const BOXES = [0x5b7488, 0x6c8a72, 0x8a5a4c, 0xb08a4a] as const;
const NOTES = [0xf6eec6, 0xf3f1ea, 0xf2c8c0, 0xcfe0d4, 0xf0c04c] as const;
const PLATES = [CREAM, BRASS, 0xf3f1ea] as const;

export type Post = "tidy" | "full" | "empty";

export interface Bell {
  readonly name: string;
  readonly post: Post;
}

function plate(a: Carver, name: string, wide: number, at: Vec, color: number): void {
  const [x, y, z] = at;
  a.box([wide, 0.008, 0.06], at, color, 0.002);
  const letters = [...name].reduce((sum, letter) => sum + advanceOf(letter), 0);
  a.write(name, Math.min(0.036, (wide * 0.9) / letters), [x, y - 0.0055, z], 0x23262d, [0, 0, 0], 0.0022);
}

function paper(a: Carver, w: number, h: number, at: Vec, lines: number): void {
  const tilt = (a.random() - 0.5) * 0.16;
  a.at(at, [0, tilt, 0], () => {
    a.quad(w, h, [0, 0, 0], any(a, NOTES));
    for (let i = 0; i < lines; i += 1) a.quad(w * (0.5 + a.random() * 0.3), 0.006, [-w * 0.08, -0.001, h * 0.3 - i * 0.026], 0x4a4d55);
    a.ball(0.007, [0, -0.004, h * 0.44], any(a, [0xd4443f, 0x3f86b8, 0xf0c04c]), 1);
  });
}

export function letterboxes(bells: readonly Bell[]): () => Carver {
  return made(80, (a) => {
    const columns = Math.min(2, bells.length);
    bells.forEach(({ name, post }, i) => {
      const x = ((i % columns) - (columns - 1) / 2) * (BOX.w + 0.02);
      const z = -Math.floor(i / columns) * (BOX.h + 0.02);
      const color = BOXES[i % BOXES.length]!;
      a.box([BOX.w, 0.14, BOX.h], [x, -0.07, z], color, 0.012);
      a.box([BOX.w - 0.05, 0.008, BOX.h - 0.05], [x, -0.143, z], color, 0.004);
      a.box([0.26, 0.006, 0.03], [x, -0.149, z + 0.09], 0x15171b);
      a.box([0.28, 0.014, 0.012], [x, -0.152, z + 0.111], BRASS, 0.003);
      a.cylinder(0.011, 0.01, [x + 0.15, -0.147, z - 0.06], BRASS, 0, 8, { turn: [UP, 0, 0] });
      plate(a, name, 0.24, [x - 0.03, -0.15, z], PLATES[i % PLATES.length]!);
      if (post === "empty") return;
      for (let k = 0; k < (post === "full" ? 6 : 1); k += 1) {
        a.box([0.17 + a.random() * 0.06, 0.13, 0.005], [x + (a.random() - 0.5) * 0.05, -0.185, z + 0.081 + k * 0.0065], any(a, [CREAM, 0xf3f1ea, 0xd4e0e8, 0xe8a08a]), 0, { turn: [0.25 + a.random() * 0.22, 0, (a.random() - 0.5) * 0.3] });
      }
    });
  }, 0.2);
}

function noticeBoard(a: Carver): void {
  a.box([0.9, 0.03, 0.62], [0, -0.015, 0], WALNUT, 0.008);
  a.box([0.84, 0.006, 0.56], [0, -0.032, 0], 0xb98d5f);
  for (const [x, z, w, h, lines] of [[-0.3, 0.13, 0.17, 0.22, 5], [-0.08, 0.15, 0.13, 0.13, 3], [-0.05, 0.0, 0.14, 0.12, 2], [0.13, 0.1, 0.16, 0.2, 5], [0.32, 0.16, 0.12, 0.16, 3], [-0.28, -0.14, 0.2, 0.14, 3], [0.08, -0.16, 0.13, 0.13, 2], [0.29, -0.1, 0.15, 0.2, 5]] as const) paper(a, w, h, [x, -0.038 - a.random() * 0.004, z], lines);
}

function lightTimer(a: Carver): void {
  a.cylinder(0.05, 0.02, [0, 0, 0], CREAM, 0.005, 16, { turn: [UP, 0, 0] });
  a.cylinder(0.026, 0.014, [0, -0.02, 0], 0xffa040, 0.004, 12, { turn: [UP, 0, 0], ...LIT });
}

function wallLamp(a: Carver): void {
  a.cylinder(0.055, 0.02, [0, 0, 0], BRASS, 0.006, 14, { turn: [UP, 0, 0] });
  a.tube([[0, -0.02, 0], [0, -0.1, -0.02], [0, -0.13, 0.03]], 0.009, BRASS, 6);
  turned(a, [[0.03, 0], [0.075, 0.06], [0.07, 0.12], [0.04, 0.15]], [0, -0.13, 0.03], 0xffe4b4, 14, LIT);
}

function umbrellaStand(a: Carver): void {
  turned(a, [[0.13, 0], [0.14, 0.02], [0.12, 0.05], [0.13, 0.46], [0.14, 0.48], [0.12, 0.47], [0.11, 0.05], [0, 0.05]], [0, -0.16, 0], IRON, 16);
  for (const [x, y, color] of [[-0.04, 0.03, 0x24324f], [0.05, -0.02, 0xb0322c], [0, 0.06, 0x3d5a4c]] as const) {
    a.lathe([[0.008, 0.06], [0.032, 0.2], [0.03, 0.62], [0.012, 0.72]], [x, -0.16 + y, 0], color, 8, { turn: [y * 1.4, x * 1.6, 0] });
    a.tube([[x * 2.3, -0.16 - y * 0.1, 0.7], [x * 2.6, -0.16 - y * 0.3, 0.84], [x * 2.6 + 0.03, -0.16 - y * 0.3, 0.87], [x * 2.6 + 0.06, -0.16 - y * 0.3, 0.83]], 0.01, OAK, 6);
  }
}

function pram(a: Carver): void {
  for (const x of SIDES) for (const y of SIDES) {
    a.ring(0.13, 0.014, [x * 0.24, -0.4 + y * 0.28, 0.14], IRON, 16, 5, [0, UP, 0]);
    for (let i = 0; i < 4; i += 1) a.box([0.005, 0.006, 0.25], [x * 0.24, -0.4 + y * 0.28, 0.14], STEEL, 0, { turn: [(i * Math.PI) / 4, 0, 0] });
  }
  for (const x of SIDES) a.tube([[x * 0.22, -0.68, 0.14], [x * 0.2, -0.4, 0.42], [x * 0.2, -0.06, 0.98]], 0.012, STEEL, 6);
  a.tube([[-0.2, -0.06, 0.98], [0.2, -0.06, 0.98]], 0.02, WALNUT, 8);
  a.box([0.4, 0.7, 0.26], [0, -0.4, 0.56], 0x6f8f9c, 0.08, { taper: 1.12 });
  a.box([0.36, 0.44, 0.06], [0, -0.52, 0.69], CREAM, 0.028);
  a.ball(0.24, [0, -0.2, 0.68], 0x587482, 2, { stretch: [0.9, 0.95, 1.05] });
}

function fuseBox(a: Carver): void {
  a.box([0.5, 0.1, 0.7], [0, -0.05, 0], 0xc9c6b8, 0.01);
  a.box([0.44, 0.008, 0.28], [0, -0.103, 0.16], 0x2a2d35);
  along(4, 0.42, (x) => {
    a.cylinder(0.04, 0.02, [x, -0.105, 0.2], STEEL, 0.004, 12, { turn: [UP, 0, 0] });
    a.quad(0.05, 0.02, [x, -0.108, 0.1], CREAM);
  });
}

export const STAIRWELL_PROPS: Recipes = {
  stair_notices: made(81, noticeBoard, 0.1),
  stair_timer: made(82, lightTimer, 0),
  stair_lamp: made(83, wallLamp, 0.1),
  stair_umbrellas: made(84, umbrellaStand, 0.2),
  stair_pram: made(85, pram, 0.3),
  stair_fuses: made(86, fuseBox, 0.1),
};
