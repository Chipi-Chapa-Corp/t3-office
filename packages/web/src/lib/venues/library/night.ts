import * as THREE from "three";
import { Carver } from "../../world/carver.ts";
import { blend, GLOW_CODE, type Vec } from "../../world/sculptor.ts";
import { FAR } from "./far.ts";

const TAU = Math.PI * 2;
const DOME = 130;

export function farCarver(seed: number, reach: number): Carver {
  return new Carver(seed, reach / FAR, [new THREE.Matrix4().makeScale(1 / FAR, 1 / FAR, 1 / FAR)]);
}

function facing(at: Vec): Vec {
  return [Math.atan2(at[2], Math.hypot(at[0], at[1])), 0, Math.atan2(at[1], at[0]) - Math.PI / 2];
}

export function onDome(turn: number, up: number): Vec {
  return [Math.cos(turn) * Math.cos(up) * DOME, Math.sin(turn) * Math.cos(up) * DOME, Math.sin(up) * DOME];
}

export function star(a: Carver, at: Vec, size: number, color: number): void {
  a.at(at, facing(at), () => a.quad(size, size, [0, 0, 0], color, { glow: true, turn: [0, Math.PI / 4, 0] }));
}

export function scatterStars(a: Carver, count: number): void {
  for (let i = 0; i < count; i += 1) {
    star(a, onDome(a.random() * TAU, Math.asin(0.03 + 0.97 * a.random())), 0.22 + a.random() ** 5 * 0.9, blend(0xffe9c9, 0xc4dcff, a.random()));
  }
}

export function vault(a: Carver, low: number, high: number): void {
  const [rows, columns, reach] = [26, 24, DOME + 6];
  const ring = (row: number): Vec[] => {
    const up = (row / rows) ** 1.4 * (Math.PI / 2) - 0.06;
    return Array.from({ length: columns + 1 }, (_, i): Vec => [Math.cos((i / columns) * TAU) * Math.cos(up) * reach, Math.sin((i / columns) * TAU) * Math.cos(up) * reach, Math.sin(up) * reach]);
  };
  a.sheet(Array.from({ length: rows + 1 }, (_, row) => ring(row)), [0, 0, 4000], (row) => ({ color: blend(low, high, Math.sqrt(row / rows)), code: GLOW_CODE }), 80);
}

export function moon(a: Carver, at: Vec, size: number, color: number, sky: number): void {
  a.at(at, facing(at), () => {
    for (const [i, share] of [2.6, 1.9, 1.45, 1.2].entries()) a.cylinder(size * share, 0.02, [0, 0.4 - i * 0.05, 0], blend(sky, color, 0.05 + i * 0.045), 0, 48, { turn: [Math.PI / 2, 0, 0], glow: true });
    a.cylinder(size, 0.02, [0, 0.1, 0], color, 0, 56, { turn: [Math.PI / 2, 0, 0], glow: true });
    for (const [x, z, spot] of [[-0.3, 0.25, 0.22], [0.2, 0.38, 0.13], [0.28, -0.15, 0.26], [-0.18, -0.4, 0.15]] as const) a.cylinder(size * spot, 0.02, [size * x, 0.06, size * z], blend(color, 0xb9b3a4, 0.35), 0, 24, { turn: [Math.PI / 2, 0, 0], glow: true });
  });
}
