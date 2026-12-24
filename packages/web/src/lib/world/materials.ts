import type * as THREE from "three";

interface Answer {
  readonly roughness: number;
  readonly strength: number;
  readonly ownColour: number;
  readonly clothRim: number;
}

const answer = (roughness: number, strength: number, ownColour = 0, clothRim = 0): Answer => ({ roughness, strength, ownColour, clothRim });

export const MATERIALS = {
  oak: answer(0.55, 0.3, 0.2),
  varnish: answer(0.15, 0.75, 0.1),
  paintedWood: answer(0.4, 0.45),
  brass: answer(0.3, 1, 1),
  brushedSteel: answer(0.38, 0.9, 0.6),
  castIron: answer(0.6, 0.45, 0.2),
  enamel: answer(0.18, 0.8),
  ceramic: answer(0.1, 0.9),
  plastic: answer(0.45, 0.35),
  rubber: answer(0.7, 0.2),
  leather: answer(0.5, 0.4, 0.1),
  felt: answer(1, 0, 0, 0.5),
  velvet: answer(1, 0, 0, 1),
  linen: answer(0.9, 0.05, 0, 0.2),
  wool: answer(1, 0, 0, 0.6),
  wicker: answer(0.7, 0.2, 0.2),
  paper: answer(0.95, 0.03),
  card: answer(0.95, 0.03),
  stone: answer(0.8, 0.15),
  terrazzo: answer(0.22, 0.5),
  plaster: answer(1, 0),
} as const satisfies Record<string, Answer>;

export type Material = keyof typeof MATERIALS;

const AXES = ["x", "y", "z"] as const;
export type Axis = (typeof AXES)[number];

const PLACES = new Map(Object.keys(MATERIALS).map((name, i) => [name as Material, i]));

export function materialCode(material: Material, grain: Axis = "z"): number {
  return 1 + PLACES.get(material)! * AXES.length + AXES.indexOf(grain);
}

export function longestSide(points: ArrayLike<number>, count: number): Axis {
  const spans = AXES.map((_, axis) => {
    let [low, high] = [Infinity, -Infinity];
    for (let at = axis; at < count * 3; at += 3) {
      low = Math.min(low, points[at]!);
      high = Math.max(high, points[at]!);
    }
    return high - low;
  });
  return AXES[spans.indexOf(Math.max(...spans))]!;
}

export function turnedAxis(axis: Axis, { elements }: THREE.Matrix4): Axis {
  const from = AXES.indexOf(axis) * 4;
  const shares = AXES.map((_, i) => Math.abs(elements[from + i]!));
  return AXES[shares.indexOf(Math.max(...shares))]!;
}
