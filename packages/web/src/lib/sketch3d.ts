import type { GraffitiPoint } from "@t3-office/protocol";
import type * as THREE from "three";
import { createGraffitiStrokeObject } from "./graffiti3d.ts";

type Spot = readonly [across: number, up: number];

interface Line {
  readonly color: string;
  readonly path: readonly Spot[];
}

const ON_BOARD = 0.048;
const PEN = 0.011;
const circle = ([across, up]: Spot, radius: number): Spot[] => Array.from({ length: 19 }, (_, i): Spot => [across + Math.cos((i / 18) * Math.PI * 2) * radius, up + Math.sin((i / 18) * Math.PI * 2) * radius]);

export const SKETCH: readonly Line[] = [
  { color: "#2b2f3a", path: [[0.31, 1.29], [0.31, 1.14], [0.31, 1], [0.45, 1], [0.59, 1], [0.72, 1]] },
  { color: "#2f6fd0", path: Array.from({ length: 13 }, (_, i): Spot => [0.34 + i * 0.026, 1.03 + (i / 12) ** 2 * 0.2 + Math.sin(i) * 0.008]) },
  { color: "#d8433b", path: circle([0.652, 1.23], 0.038) },
  { color: "#2f9a5f", path: [[0.35, 1.21], [0.385, 1.17], [0.46, 1.27]] },
  { color: "#d8433b", path: [[0.6, 1.2], [0.55, 1.15], [0.5, 1.14], [0.53, 1.17], [0.5, 1.14], [0.535, 1.115]] },
  { color: "#8a4fd0", path: [[0.5, 1.29], [0.53, 1.27], [0.56, 1.29], [0.53, 1.31], [0.5, 1.29]] },
];

const drawn = new WeakMap<THREE.Object3D, THREE.Object3D[]>();

export function drawSketch(board: THREE.Object3D, lines: number): void {
  const shown = drawn.get(board) ?? [];
  if (shown.length === lines) return;
  board.remove(...shown.splice(lines));
  for (const { color, path } of SKETCH.slice(shown.length, lines)) {
    const points = path.map(([x, y]): GraffitiPoint => ({ x, y, z: ON_BOARD }));
    shown.push(createGraffitiStrokeObject({ color, radius: PEN, nx: 0, ny: 0, nz: 1, points }));
  }
  board.add(...shown);
  board.updateMatrixWorld(true);
  drawn.set(board, shown);
}
