import * as THREE from "three";
import { getMergedPbrMaterial } from "../models/modelShape.ts";

export interface Hem {
  readonly x: number;
  readonly rise: number;
}

export interface Sleeping {
  readonly hem: Hem;
  readonly turned: number;
  readonly breath: number;
}

export const BLANKET = { foot: 1.5, hem: -0.72, from: -0.55, to: 0.97, on: 0.625 } as const;
export const SLEEPS_AT = 0.43;
const CELLS = { along: 72, across: 48 } as const;
const THICK = 0.02;
const TUCKED = -0.06;
const WRINKLES = { height: 0.007, along: 21, across: 6 } as const;
const HEM_CELLS = 3;
const FLAT = 0.08;
type Shape = readonly (readonly [x: number, height: number, halfWidth: number])[];
export const SHAPES = {
  onTheBack: [[-0.72, 0.29, 0.31], [-0.45, 0.31, 0.31], [-0.15, 0.26, 0.27], [0.12, 0.2, 0.22], [0.27, 0.25, 0.23], [0.38, 0.31, 0.22], [0.5, 0.26, 0.21], [0.86, 0, 0.2]],
  onTheSide: [[-0.72, 0.5, 0.2], [-0.42, 0.48, 0.24], [-0.1, 0.43, 0.32], [0.16, 0.36, 0.36], [0.32, 0.23, 0.36], [0.46, 0.15, 0.33], [0.78, 0, 0.3]],
} as const satisfies Record<string, Shape>;
const PLAID = { repeat: 9, band: 4, threadAt: 6, bands: [0xe3b36a, 0xc98a4b, 0xa9643a], thread: 0xefd9ab, hem: 0xf3e6c8 } as const;
const ROUGH = 0.95;

const { smoothstep, lerp } = THREE.MathUtils;

function bodyAt(shape: Shape, x: number): readonly [height: number, halfWidth: number] {
  const next = shape.findIndex(([at]) => at >= x);
  if (next === 0) return [shape[0]![1], shape[0]![2]];
  if (next < 0) return [0, shape.at(-1)![2]];
  const [a, b] = [shape[next - 1]!, shape[next]!];
  const share = smoothstep(x, a[0], b[0]);
  return [lerp(a[1], b[1], share), lerp(a[2], b[2], share)];
}

export function coverAt(shape: Shape, x: number, z: number): number {
  const [height, halfWidth] = bodyAt(shape, x);
  const wrinkle = Math.sin(x * WRINKLES.along + Math.sin(z * WRINKLES.across) * 1.7) * Math.sin(z * WRINKLES.across * 1.3 + x * 2) * WRINKLES.height;
  return THICK + wrinkle + height * (1 - smoothstep(Math.abs(z - SLEEPS_AT), halfWidth * 0.72, halfWidth * 2.1));
}

const isBand = (cell: number) => cell % PLAID.repeat < PLAID.band;
const isThread = (cell: number) => cell % PLAID.repeat === PLAID.threadAt;

function colorAt(along: number, across: number): number {
  if (along < HEM_CELLS) return PLAID.hem;
  if (isThread(along) || isThread(across)) return PLAID.thread;
  return PLAID.bands[Number(isBand(along)) + Number(isBand(across))]!;
}

function weave(shape: Shape): THREE.BufferGeometry {
  const [positions, normals, colors, props, index]: [number[], number[], number[], number[], number[]] = [[], [], [], [], []];
  const [color, normal] = [new THREE.Color(), new THREE.Vector3()];
  const [length, width] = [BLANKET.foot - BLANKET.hem, BLANKET.to - BLANKET.from];
  const heightAt = (along: number, across: number): number =>
    along < 0 || across < 0 || along > CELLS.along || across > CELLS.across ? TUCKED : coverAt(shape, BLANKET.hem + (along / CELLS.along) * length, BLANKET.from + (across / CELLS.across) * width);
  const corner = (along: number, across: number): void => {
    const [i, k] = [THREE.MathUtils.clamp(along, 0, CELLS.along), THREE.MathUtils.clamp(across, 0, CELLS.across)];
    positions.push((i / CELLS.along - 1) * length, heightAt(along, across), BLANKET.from + (k / CELLS.across) * width);
    const [stepX, stepZ] = [length / CELLS.along, width / CELLS.across];
    normal.set((heightAt(i - 1, k) - heightAt(i + 1, k)) / (2 * stepX), 1, (heightAt(i, k - 1) - heightAt(i, k + 1)) / (2 * stepZ)).normalize();
    normals.push(...normal.toArray());
    colors.push(color.r, color.g, color.b);
    props.push(ROUGH, 0);
  };
  for (let along = -1; along <= CELLS.along; along += 1)
    for (let across = -1; across <= CELLS.across; across += 1) {
      const start = positions.length / 3;
      color.setHex(colorAt(Math.max(0, along), Math.max(0, across)));
      for (const [i, k] of [[0, 0], [0, 1], [1, 1], [1, 0]] as const) corner(along + i, across + k);
      index.push(start, start + 1, start + 2, start, start + 2, start + 3);
    }
  const geometry = new THREE.BufferGeometry();
  for (const [name, values, size] of [["position", positions, 3], ["normal", normals, 3], ["color", colors, 3], ["aMatProps", props, 2]] as const) geometry.setAttribute(name, new THREE.Float32BufferAttribute(values, size));
  return geometry.setIndex(index);
}

function drape(shape: Shape): THREE.Mesh {
  const mesh = new THREE.Mesh(weave(shape), getMergedPbrMaterial(THREE.FrontSide, false));
  mesh.receiveShadow = true;
  return mesh;
}

const stretchOf = ({ x, rise }: Hem) => ({ length: (BLANKET.foot - x) / (BLANKET.foot - BLANKET.hem), height: rise / coverAt(SHAPES.onTheBack, BLANKET.hem, SLEEPS_AT) });

export class Blanket {
  readonly root = new THREE.Group();
  readonly #flat = drape(SHAPES.onTheBack);
  readonly #ridge = drape(SHAPES.onTheSide);

  constructor() {
    this.root.add(this.#flat, this.#ridge);
  }

  lie(bed: THREE.Vector3, { hem, turned, breath }: Sleeping): void {
    const { length, height: opened } = stretchOf(hem);
    const height = opened + breath * length;
    this.root.position.set(bed.x + BLANKET.foot, BLANKET.on, bed.z);
    this.#flat.scale.set(length, height * lerp(1, FLAT, smoothstep(turned, 0.5, 1)), 1);
    this.#ridge.scale.set(length, height * lerp(FLAT, 1, smoothstep(turned, 0, 0.5)), 1);
  }

  hemAt(bed: THREE.Vector3, hem: Hem, z: number, into: THREE.Vector3): THREE.Vector3 {
    return into.set(bed.x + hem.x, BLANKET.on + coverAt(SHAPES.onTheBack, BLANKET.hem, z) * stretchOf(hem).height, bed.z + z);
  }
}
