import type * as THREE from "three";
import { blend, GLOW_CODE, Sculptor, type Vec } from "./sculptor.ts";

const STEEL = 0x3a414d;
const OAK = 0xb98f63;
const CONCRETE = 0xb3ada2;
const CREAM = 0xe6dccb;
const GLASS_CODE = 120;

function coded(m: Sculptor, code: number, draw: () => void): void {
  const before = m.code;
  m.code = code;
  draw();
  m.code = before;
}

function rod(m: Sculptor, from: Vec, to: Vec, radius: number, color: number, sides = 8): void {
  m.tube([from, to], [radius, radius], sides, () => color);
}

function busStop(): Sculptor {
  const m = new Sculptor();
  m.box(0, 0, 0, 4.1, 0.05, 1.36, 0xa7a197);
  for (const x of [-1.85, -0.6, 0.65, 1.85]) m.box(x, 0.05, -0.5, 0.07, 2.36, 0.07, STEEL);
  for (const x of [-1.85, 1.85]) m.box(x, 0.05, 0.44, 0.07, 2.36, 0.07, STEEL);
  m.box(0, 2.41, 0, 4.2, 0.09, 1.5, STEEL);
  m.box(0, 2.5, -0.02, 4.04, 0.05, 1.34, 0xd8d3c9);
  for (let i = 0; i < 12; i += 1) m.box(-1.86 + i * 0.338, 2.375, 0, 0.24, 0.03, 1.32, OAK);
  coded(m, GLOW_CODE, () => m.box(0, 2.36, 0.12, 3.4, 0.03, 0.06, 0xffe2b0));
  for (const [x, w] of [[-1.225, 1.16], [0.025, 1.16], [1.25, 1.1]] as const) {
    coded(m, GLASS_CODE, () => m.box(x, 0.36, -0.5, w, 1.86, 0.025, 0xb9cdd6));
    m.box(x, 0.3, -0.5, w, 0.05, 0.05, STEEL);
    m.box(x, 2.2, -0.5, w, 0.05, 0.05, STEEL);
    for (const y of [1.16, 1.24]) m.box(x, y, -0.482, w, 0.03, 0.01, CREAM);
  }
  m.box(-1.85, 0.3, -0.03, 0.12, 1.94, 0.86, STEEL);
  coded(m, GLOW_CODE, () => m.box(-1.785, 0.4, -0.03, 0.02, 1.74, 0.72, 0xe9d9b8));
  m.box(-1.772, 0.86, -0.03, 0.01, 0.9, 0.54, 0x54708a);
  m.box(-1.766, 0.98, -0.1, 0.01, 0.3, 0.22, 0xd98a4a);
  for (let i = 0; i < 4; i += 1) m.box(0.45, 0.5, -0.42 + i * 0.115, 2.2, 0.045, 0.09, OAK);
  for (let i = 0; i < 2; i += 1) m.box(0.45, 0.72 + i * 0.13, -0.45, 2.2, 0.09, 0.035, OAK);
  for (const x of [-0.45, 0.45, 1.35]) {
    m.box(x, 0.05, -0.25, 0.05, 0.45, 0.36, STEEL);
    m.box(x, 0.5, -0.44, 0.05, 0.42, 0.04, STEEL);
  }
  rod(m, [2.45, 0, 0.42], [2.45, 2.75, 0.42], 0.036, STEEL);
  m.box(2.45, 2.18, 0.42, 0.07, 0.62, 0.52, 0x2f3f5c);
  for (const side of [-1, 1]) {
    m.box(2.45 + side * 0.04, 2.36, 0.42, 0.006, 0.26, 0.4, CREAM);
    m.box(2.45 + side * 0.044, 2.42, 0.42, 0.006, 0.12, 0.3, 0x2f3f5c);
    for (const z of [0.33, 0.51]) m.box(2.45 + side * 0.044, 2.34, z, 0.006, 0.05, 0.05, 0x2f3f5c);
    m.box(2.45 + side * 0.04, 2.24, 0.42, 0.006, 0.05, 0.4, 0xd98a4a);
  }
  m.box(2.45, 1.2, 0.42, 0.05, 0.56, 0.36, CREAM);
  for (let i = 0; i < 6; i += 1) m.box(2.48, 1.26 + i * 0.075, 0.42, 0.006, 0.02, 0.28, 0x5c6470);
  m.tube([[2.45, 0, -0.35], [2.45, 0.02, -0.35], [2.45, 0.68, -0.35], [2.45, 0.7, -0.35]], [0.17, 0.18, 0.2, 0.16], 12, () => 0x4a5a4e);
  return m;
}

function planter(): Sculptor {
  const m = new Sculptor();
  m.box(0, 0, 0, 2.4, 0.46, 0.9, CONCRETE);
  m.box(0, 0.46, 0.4, 2.46, 0.05, 0.14, 0x8d9299);
  m.box(0, 0.46, -0.4, 2.46, 0.05, 0.14, 0x8d9299);
  m.box(0, 0.44, 0, 2.2, 0.04, 0.68, 0x4a3a2e);
  return m;
}

function bleacher(): Sculptor {
  const m = new Sculptor();
  for (let i = 0; i < 3; i += 1) {
    m.box(0, 0, -i * 0.62, 4.6, 0.38 + i * 0.38, 0.62, blend(CONCRETE, 0x8a857c, i * 0.2));
    for (let k = 0; k < 3; k += 1) m.box(0, 0.38 + i * 0.38, -i * 0.62 - 0.16 + k * 0.16, 4.4, 0.045, 0.13, OAK);
  }
  return m;
}

function chainFence(): Sculptor {
  const m = new Sculptor();
  for (const x of [-1.5, 1.5]) rod(m, [x, 0, 0], [x, 2.5, 0], 0.035, STEEL);
  for (const y of [0.12, 1.3, 2.46]) rod(m, [-1.5, y, 0], [1.5, y, 0], 0.024, STEEL, 6);
  for (let i = -8; i <= 8; i += 1) {
    for (const slope of [-1, 1]) {
      const x = i * 0.32;
      const [low, high] = [Math.max(-1.48, x - 1.17), Math.min(1.48, x + 1.17)];
      if (low >= high) continue;
      const at = (px: number): Vec => [px, 1.29 + slope * (px - x), 0];
      m.tube([at(low), at(high)], [0.007, 0.007], 3, () => 0x7c838d);
    }
  }
  return m;
}

function picnicTable(): Sculptor {
  const m = new Sculptor();
  for (let i = 0; i < 4; i += 1) m.box(0, 0.72, -0.3 + i * 0.2, 1.8, 0.05, 0.18, OAK);
  for (const z of [-0.72, 0.72]) for (const dz of [-0.09, 0.09]) m.box(0, 0.43, z + dz, 1.8, 0.05, 0.16, OAK);
  for (const x of [-0.62, 0.62]) {
    m.box(x, 0.38, 0, 0.07, 0.06, 1.7, STEEL);
    for (const z of [-0.5, 0.5]) m.box(x, 0, z, 0.07, 0.72, 0.07, STEEL);
  }
  return m;
}

function bollard(): Sculptor {
  const m = new Sculptor();
  const ring = (y: number) => (y > 0.62 && y < 0.78 ? CREAM : STEEL);
  const heights = [-0.02, 0.61, 0.63, 0.77, 0.79, 0.88, 0.93];
  m.tube(heights.map((y): Vec => [0, y, 0]), [0.12, 0.12, 0.12, 0.12, 0.12, 0.115, 0.03], 10, (i) => ring(heights[i]!));
  return m;
}

const PIECES: Record<string, () => Sculptor> = {
  bollard,
  bus_stop: busStop,
  planter,
  bleacher,
  chain_fence: chainFence,
  picnic_table: picnicTable,
};

export function buildStreetFurniture(): Map<string, THREE.BufferGeometry> {
  return new Map(Object.entries(PIECES).map(([name, make]) => [name, make().build()]));
}
