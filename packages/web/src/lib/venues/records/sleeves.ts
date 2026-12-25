import type { VinylTrackId } from "@t3-office/protocol";
import { Carver } from "../../world/carver.ts";
import { BRASS, CREAM, TAU, UP, WHITE } from "../../world/shopJoinery.ts";
import type { Recipes } from "../venue.ts";
import { ALBUMS, SLEEVE, sleeveOf } from "./sizes.ts";

const HALF = SLEEVE.side / 2;
const LAYER = 0.0012;

type Spot = readonly [x: number, z: number];

class Cover {
  readonly #a: Carver;
  #layers = 0;

  constructor(a: Carver, ground: number) {
    this.#a = a;
    a.box([SLEEVE.side, SLEEVE.thick, SLEEVE.side], [0, 0, HALF], ground, 0.001);
  }

  get #front(): number {
    this.#layers += 1;
    return -SLEEVE.thick / 2 - this.#layers * LAYER;
  }

  disc([x, z]: Spot, radius: number, color: number, sides = 22): this {
    return this.shape(Array.from({ length: sides }, (_, i): Spot => [x + Math.cos((i / sides) * TAU) * radius, z + Math.sin((i / sides) * TAU) * radius]), color);
  }

  bar([x, z]: Spot, width: number, height: number, color: number, turn = 0): this {
    this.#a.box([width * SLEEVE.side, LAYER, height * SLEEVE.side], [x * HALF, this.#front, HALF + z * HALF], color, 0, { turn: [0, turn, 0] });
    return this;
  }

  shape(outline: readonly Spot[], color: number): this {
    this.#a.at([0, this.#front, HALF], [UP, 0, 0], () => this.#a.plate(outline.map((spot): Spot => [clamp(spot[0]) * HALF, clamp(spot[1]) * HALF]), LAYER, [0, 0, 0], color));
    return this;
  }

  line(path: readonly Spot[], thickness: number, color: number): this {
    const y = this.#front;
    this.#a.tube(path.map(([x, z]) => [x * HALF, y, HALF + z * HALF]), thickness * HALF, color, 4);
    return this;
  }
}

const clamp = (share: number): number => Math.max(-1, Math.min(1, share));

const starAt = ([x, z]: Spot, radius: number, points = 5): Spot[] =>
  Array.from({ length: points * 2 }, (_, i): Spot => {
    const [turn, reach] = [(i / (points * 2)) * TAU + UP, i % 2 ? radius * 0.42 : radius];
    return [x + Math.cos(turn) * reach, z + Math.sin(turn) * reach];
  });

const hill = (from: number, to: number, top: number, foot = -1): Spot[] => [[from, foot], [to, foot], [to, foot + (top - foot) * 0.4], [from + (to - from) * 0.62, top], [from + (to - from) * 0.34, top * 0.92 - 0.06], [from, foot + (top - foot) * 0.3]];

const COVERS: Readonly<Record<VinylTrackId, (a: Carver) => void>> = {
  new_year: (a) => {
    const cover = new Cover(a, 0x1f2f5c);
    for (const [spot, reach, tone] of [[[-0.3, 0.32], 0.5, 0xf2b63d], [[0.45, 0.02], 0.34, 0xe85d6c], [[-0.42, -0.42], 0.24, 0x5fc6c0]] as const) cover.shape(starAt(spot, reach, 12), tone).disc(spot, reach * 0.28, 0xfff3d6, 12);
    cover.bar([0, -0.8], 0.8, 0.06, 0xfff3d6);
  },
  lofi_chill: (a) => {
    const cover = new Cover(a, 0xe9c6a5).disc([0.28, 0.36], 0.34, 0xe2714d);
    cover.shape(hill(-1, 0.4, 0.1), 0x8f7aa8).shape(hill(-0.4, 1, -0.12), 0x5f5a86).bar([0, -0.72], 1, 0.28, 0x3a3a5c);
    cover.bar([-0.42, -0.46], 0.2, 0.18, 0xf6e7cf).line([[-0.2, -0.38], [-0.1, -0.42], [-0.12, -0.54], [-0.22, -0.56]], 0.022, 0xf6e7cf);
  },
  november_snow: (a) => {
    const cover = new Cover(a, 0xa9bccd);
    for (const [x, tall] of [[-0.62, 1.1], [-0.12, 1.5], [0.46, 1.2]] as const) for (let i = 0; i < 3; i += 1) cover.shape([[x - 0.34 + i * 0.07, -0.72 + i * tall * 0.26], [x + 0.34 - i * 0.07, -0.72 + i * tall * 0.26], [x, -0.72 + (i + 1.5) * tall * 0.28]], [0x2f5a55, 0x3c6d63, 0x4f8475][i]!);
    cover.bar([0, -0.84], 1, 0.16, 0xf7fafc);
    for (const spot of [[-0.8, 0.7], [-0.36, 0.84], [0.22, 0.62], [0.76, 0.76], [0.84, 0.2], [-0.86, 0.14]] as const) cover.disc(spot, 0.05, 0xffffff, 8);
  },
  bossa_cafe: (a) => {
    const cover = new Cover(a, 0xf4e3bd);
    [0xe2603d, 0xf0a63c, 0x2f8a7d, 0x23566b].forEach((tone, i) => cover.disc([-0.06, -0.94], 1.5 - i * 0.34, tone, 30));
    cover.bar([0, -0.96], 1, 0.06, 0xf4e3bd).disc([0.64, 0.66], 0.2, 0xe2603d);
  },
  jazz_blues: (a) => {
    const cover = new Cover(a, 0x1c2b4a).disc([0.42, 0.42], 0.34, 0xf3e2b0).disc([0.28, 0.5], 0.3, 0x1c2b4a);
    cover.line([[-0.62, 0.52], [-0.4, 0.62], [-0.3, 0.3], [-0.2, -0.3], [0, -0.62], [0.3, -0.52], [0.36, -0.2]], 0.075, 0xe0a63a).shape([[0.2, -0.24], [0.52, -0.24], [0.66, 0.06], [0.08, 0.06]], 0xe0a63a);
    for (const z of [0.12, -0.08, -0.28]) cover.disc([-0.24, z], 0.05, 0xfff0c4, 8);
  },
  synth_drive: (a) => {
    const cover = new Cover(a, 0x2a1747).disc([0, 0.16], 0.6, 0xff6b7d, 30);
    for (let i = 0; i < 4; i += 1) cover.bar([0, 0.12 - i * 0.13], 0.62, 0.022 + i * 0.012, 0x2a1747);
    cover.bar([0, -0.66], 1, 0.34, 0x451f73);
    for (const x of [-1, -0.5, 0, 0.5, 1]) cover.line([[x * 0.3, -0.33], [x, -0.99]], 0.012, 0x57e0e6);
    for (const z of [-0.33, -0.48, -0.72]) cover.line([[-0.99, z], [0.99, z]], 0.012, 0x57e0e6);
  },
  snowfall_piano: (a) => {
    const cover = new Cover(a, 0xf3f1ec);
    for (let i = 0; i < 7; i += 1) cover.bar([-0.84 + i * 0.28, -0.42], 0.004, 0.56, 0x9aa3b4);
    for (const i of [0, 1, 3, 4, 5]) cover.bar([-0.7 + i * 0.28, -0.24], 0.075, 0.36, 0x262b38);
    cover.bar([0, 0.2], 1, 0.035, 0xc0504a).disc([0.5, 0.62], 0.22, 0xb9cfe4);
  },
  funk_jam: (a) => {
    const cover = new Cover(a, 0xf5c945);
    for (let i = 0; i < 12; i += 1) if (i % 2) cover.shape([[0, -0.1], [Math.cos((i / 12) * TAU) * 1.02, -0.1 + Math.sin((i / 12) * TAU) * 0.89], [Math.cos(((i + 1) / 12) * TAU) * 1.02, -0.1 + Math.sin(((i + 1) / 12) * TAU) * 0.89]], 0xef7b45);
    for (const [x, z] of [[-0.24, 0.1], [0.24, 0.1], [0, 0.14], [-0.14, -0.14], [0.14, -0.14], [0, -0.38]] as const) cover.disc([x, z], 0.19, 0xc42f63, 14).disc([x - 0.05, z + 0.06], 0.05, 0xf7a3bd, 7);
    cover.shape(starAt([0, 0.36], 0.26), 0x3d8a52);
  },
  acoustic_cider: (a) => {
    const cover = new Cover(a, 0xdfe6c6).disc([0, -0.06], 0.56, 0xc7432f, 28).disc([-0.2, 0.12], 0.14, 0xf0a08a, 12);
    cover.line([[0, 0.42], [0.04, 0.6], [0.14, 0.76]], 0.04, 0x6f4a33).shape([[0.08, 0.6], [0.3, 0.78], [0.6, 0.72], [0.4, 0.54]], 0x5d8c46).disc([0, -0.08], 0.2, 0xf6e3b4).disc([0, -0.08], 0.09, 0x3b2a20, 12);
  },
  retro_arcade: (a) => {
    const cover = new Cover(a, 0x16223c);
    ["0011100", "0111110", "1101011", "1111111", "0100010", "1010101"].forEach((row, line) => [...row].forEach((bit, i) => bit === "1" && cover.bar([-0.6 + i * 0.2, 0.6 - line * 0.2], 0.1, 0.1, line % 2 ? 0x57d18a : 0x7be3a4)));
    cover.bar([0, -0.76], 0.26, 0.08, 0xf5c945).bar([0, -0.64], 0.08, 0.08, 0xf5c945);
  },
};

export const SLEEVES: Recipes = {
  ...Object.fromEntries(
    ALBUMS.map((album) => [
      sleeveOf(album),
      () => {
        const a = new Carver(1201, 0);
        COVERS[album](a);
        return a;
      },
    ]),
  ),
  sleeve_own: () => {
    const a = new Carver(1202, 0);
    a.box([SLEEVE.side - 0.002, SLEEVE.thick, SLEEVE.side - 0.002], [0, 0, HALF], WHITE, 0.001, { paint: true });
    a.at([0, -SLEEVE.thick / 2 - LAYER, HALF], [UP, 0, 0], () => {
      a.cylinder(0.12, LAYER, [0, 0, 0], CREAM, 0, 28);
      a.cylinder(0.075, LAYER, [0, 0, LAYER], 0x17181d, 0, 24);
      for (let i = 0; i < 16; i += 1) a.cylinder(0.006, LAYER, [Math.cos((i / 16) * TAU) * 0.097, Math.sin((i / 16) * TAU) * 0.097, LAYER], BRASS, 0, 7);
    });
    return a;
  },
};
