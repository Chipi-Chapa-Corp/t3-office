import * as THREE from "three";
import { Carver, type Finish } from "../../world/carver.ts";
import { blend, LACQUER_CODE, type Vec } from "../../world/sculptor.ts";

export const DISH_SCALE = 0.25;
export const SMALL: Vec = [DISH_SCALE, DISH_SCALE, DISH_SCALE];
export const enlarged = (seed: number, reach: number): Carver => new Carver(seed, reach / DISH_SCALE, [new THREE.Matrix4().makeScale(1 / DISH_SCALE, 1 / DISH_SCALE, 1 / DISH_SCALE)]);
export const GLOSSY: Finish = { code: LACQUER_CODE, smooth: 80 };

const TAU = Math.PI * 2;
const YOLK = { firm: 0xf0861c, runny: 0xffab2e } as const;
const EGG = { stained: 0xc98a55, white: 0xfbf0dc } as const;
const PORK = { crust: 0x7d3b20, lean: 0xc27d58, grain: 0xa9613f, fat: 0xf3dab6 } as const;
const FISH_CAKE = { body: 0xfcf4ec, edge: 0xf6c9d2, swirl: 0xe9607f } as const;
const SEAWEED = [0x1c2b22, 0x1f2f25, 0x1a2820] as const;
const SCALLION = [0x5d9c33, 0x86bf4d, 0xc4dd8c, 0xe6efc4] as const;
const BAMBOO = [0xbd8344, 0xcf9a58, 0xa87036] as const;
const NOODLE = { light: 0xf8df9c, deep: 0xdba955 } as const;

export function scattered(a: Carver, count: number, reach: number, place: (x: number, y: number, i: number) => void): void {
  for (let i = 0; i < count; i += 1) {
    const [turn, away] = [i * 2.39996 + a.random() * 0.5, Math.sqrt((i + 0.4) / count) * reach];
    place(Math.cos(turn) * away, Math.sin(turn) * away, i);
  }
}

export function halfEgg(a: Carver, at: Vec, turn: Vec): void {
  const stretch: Vec = [1.26, 1, 1];
  a.at(at, turn, () => {
    a.lathe([[0, -0.1], [0.058, -0.086], [0.094, -0.048], [0.107, -0.004], [0.104, 0.001]], [0, 0, 0], EGG.stained, 24, { ...GLOSSY, stretch, isOpen: true });
    a.lathe([[0.105, 0], [0.098, 0.004], [0, 0.005]], [0, 0, 0], EGG.white, 24, { ...GLOSSY, stretch, isOpen: true });
    a.lathe([[0.07, 0.003], [0.066, 0.012], [0.04, 0.018], [0, 0.018]], [-0.006, 0, 0], YOLK.firm, 20, { ...GLOSSY, stretch: [1.15, 1, 1], isOpen: true });
    a.lathe([[0.043, 0.016], [0.034, 0.024], [0, 0.027]], [-0.004, 0.004, 0], YOLK.runny, 14, { ...GLOSSY, stretch: [1.2, 1, 1], isOpen: true });
  });
}

export function porkSlice(a: Carver, at: Vec, turn: Vec, size = 0.155): void {
  const wave = a.random() * 6;
  const outline = (share: number) => Array.from({ length: 22 }, (_, i): [number, number] => {
    const angle = (i / 22) * TAU;
    const r = size * share * (1 + 0.07 * Math.sin(angle * 2 + wave) + 0.03 * Math.sin(angle * 3 - wave));
    return [Math.cos(angle) * r, Math.sin(angle) * r * 0.9];
  });
  const layer = (share: number, from: number, to: number, color: number, thick: number) => {
    const path = Array.from({ length: 11 }, (_, i): Vec => {
      const angle = from + ((to - from) * i) / 10;
      const r = size * share * (1 + 0.07 * Math.sin(angle * 2 + wave));
      return [Math.cos(angle) * r, Math.sin(angle) * r * 0.9, 0.031];
    });
    a.tube(path, thick, color, 4, GLOSSY);
  };
  a.at(at, turn, () => {
    a.plate(outline(1), 0.028, [0, 0, 0], PORK.crust, 0.006, GLOSSY);
    a.plate(outline(0.93), 0.004, [0, 0, 0.027], PORK.lean, 0.002, GLOSSY);
    layer(0.76, wave, wave + 4.6, PORK.fat, 0.011);
    layer(0.57, wave + 0.4, wave + 3.6, PORK.grain, 0.005);
    layer(0.42, wave + 1.2, wave + 5.4, PORK.fat, 0.009);
    layer(0.18, wave, wave + 3.4, PORK.grain, 0.005);
  });
}

export function fishCake(a: Carver, at: Vec, turn: Vec, size = 0.1): void {
  const outline = Array.from({ length: 42 }, (_, i): [number, number] => {
    const angle = (i / 42) * TAU;
    const r = size * (1 + 0.055 * Math.cos(angle * 14));
    return [Math.cos(angle) * r, Math.sin(angle) * r];
  });
  const swirl = Array.from({ length: 24 }, (_, i): Vec => {
    const [angle, r] = [i * 0.54, size * (0.08 + (i / 23) * 0.62)];
    return [Math.cos(angle) * r, Math.sin(angle) * r, 0.034];
  });
  a.at(at, turn, () => {
    a.plate(outline, 0.032, [0, 0, 0], FISH_CAKE.edge, 0.004);
    a.lathe([[size * 0.92, 0], [size * 0.88, 0.003], [0, 0.003]], [0, 0, 0.031], FISH_CAKE.body, 28, { ...GLOSSY, isOpen: true });
    a.tube(swirl, 0.0085, FISH_CAKE.swirl, 4, GLOSSY);
  });
}

export function seaweedSheet(a: Carver, at: Vec, turn: Vec, [width, height]: readonly [number, number]): void {
  const [across, up] = [5, 6];
  const curl = 0.05 + a.random() * 0.05;
  const rows = [1, -1].map((side) => Array.from({ length: up }, (_, row) => Array.from({ length: across }, (__, i): Vec => {
    const [u, v] = [i / (across - 1) - 0.5, row / (up - 1)];
    return [u * width, side * 0.003 + curl * (u * u * 3 - v * v) + 0.012 * Math.sin(v * 9 + u * 7), v * height + 0.008 * Math.sin(u * 17 + curl * 90) * v];
  })));
  a.at(at, turn, () => {
    for (const [i, face] of rows.entries()) a.sheet(face, [0, i ? 1 : -1, height / 2], (row, column) => ({ color: SEAWEED[(row * 5 + column * 3 + i) % SEAWEED.length]!, code: LACQUER_CODE }), 70);
  });
}

export function scallionRing(a: Carver, at: Vec): void {
  const [size, shade] = [0.017 + a.random() * 0.017, a.random()];
  const color = shade < 0.75 ? blend(SCALLION[0], SCALLION[1], shade / 0.75) : blend(SCALLION[2], SCALLION[3], (shade - 0.75) * 4);
  a.ring(size, 0.0062, at, color, 8, 3, [(a.random() - 0.5) * 1.1, (a.random() - 0.5) * 1.1, a.random() * TAU]);
  if (a.random() < 0.35) a.ring(size * 0.5, 0.004, at, SCALLION[2], 6, 3, [(a.random() - 0.5) * 0.8, 0, 0]);
}

export function bambooShoot(a: Carver, at: Vec, turn: Vec, length = 0.24): void {
  const color = BAMBOO[Math.floor(a.random() * BAMBOO.length)]!;
  a.at(at, turn, () => {
    a.box([length, 0.046, 0.02], [0, 0, 0.01], color, 0.007, GLOSSY);
    for (const y of [-0.012, 0.004]) a.box([length * 0.92, 0.004, 0.004], [0, y, 0.021], blend(color, 0x6b3f18, 0.4), 0, GLOSSY);
  });
}

export function cornKernel(a: Carver, at: Vec): void {
  const color = blend(0xef9d0e, 0xffc832, a.random());
  a.ball(0.023, at, color, 1, { ...GLOSSY, foot: blend(color, 0xffeaa0, 0.45), stretch: [0.85, 1, 1.15], turn: [a.random() * TAU, a.random() * TAU, 0] });
}

export function noodleStrand(a: Carver, path: readonly Vec[], thickness = 0.0125): void {
  a.tube(path, thickness, blend(NOODLE.deep, NOODLE.light, 0.35 + a.random() * 0.65), 4, { ...GLOSSY, foot: NOODLE.deep });
}

export function noodleNest(a: Carver, at: Vec, size: number, strands: number, thickness?: number): void {
  a.at(at, [0, 0, a.random() * TAU], () => {
    for (let i = 0; i < strands; i += 1) {
      const [lean, phase, r] = [(a.random() - 0.5) * 0.35, a.random() * TAU, size * (0.35 + (i / strands) * 0.62)];
      const path = Array.from({ length: 13 }, (_, k): Vec => {
        const angle = phase + (k / 12) * TAU * 0.86;
        const wave = 1 + 0.09 * Math.sin(k * 1.9 + phase);
        return [Math.cos(angle) * r * wave, Math.sin(angle) * r * wave * 0.92, size * (0.12 + 0.5 * (1 - (r / size) ** 2) * (i % 3) * 0.5 + lean * Math.cos(angle))];
      });
      noodleStrand(a, path, thickness);
    }
  });
}
