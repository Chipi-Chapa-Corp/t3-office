import type { Quad } from "./plan.ts";

export const SURFACE_PARTS = { position: 3, normal: 3, tone: 4, local: 4 } as const;
export type SurfaceVertices = Readonly<Record<keyof typeof SURFACE_PARTS, number[]>>;
export type Edge = readonly [awayX: number, awayZ: number, limit: number];

const PARTS = Object.entries(SURFACE_PARTS) as [keyof typeof SURFACE_PARTS, number][];

export function edgesOf({ x0, x1, z0, z1 }: Quad): Edge[] {
  return [[-1, 0, -x0], [1, 0, x1], [0, -1, -z0], [0, 1, z1]];
}

export function isBeyond(corners: readonly (readonly [x: number, z: number])[], hole: readonly Edge[]): boolean {
  return hole.some(([awayX, awayZ, limit]) => corners.every(([x, z]) => x * awayX + z * awayZ >= limit));
}

function between(vertices: SurfaceVertices, a: number, b: number, share: number): number {
  for (const [part, size] of PARTS) {
    const values = vertices[part];
    for (let i = 0; i < size; i += 1) values.push(values[a * size + i]! + (values[b * size + i]! - values[a * size + i]!) * share);
  }
  return vertices.position.length / 3 - 1;
}

function split(vertices: SurfaceVertices, corners: readonly number[], [awayX, awayZ, limit]: Edge): readonly [within: number[], beyond: number[]] {
  const beyondBy = corners.map((corner) => vertices.position[corner * 3]! * awayX + vertices.position[corner * 3 + 2]! * awayZ - limit);
  const [within, beyond]: [number[], number[]] = [[], []];
  corners.forEach((corner, i) => {
    const next = (i + 1) % corners.length;
    const [from, to] = [beyondBy[i]!, beyondBy[next]!];
    if (from <= 0) within.push(corner);
    if (from >= 0) beyond.push(corner);
    if (from * to >= 0) return;
    const crossing = between(vertices, corner, corners[next]!, from / (from - to));
    within.push(crossing);
    beyond.push(crossing);
  });
  return [within, beyond];
}

export function cutHole(vertices: SurfaceVertices, index: readonly number[], hole: readonly Edge[]): number[] {
  const { position } = vertices;
  const kept: number[] = [];
  const keep = (corners: readonly number[]) => {
    for (let i = 2; i < corners.length; i += 1) kept.push(corners[0]!, corners[i - 1]!, corners[i]!);
  };
  for (let i = 0; i < index.length; i += 3) {
    const triangle = index.slice(i, i + 3);
    if (isBeyond(triangle.map((corner) => [position[corner * 3]!, position[corner * 3 + 2]!] as const), hole)) {
      keep(triangle);
      continue;
    }
    let rest = triangle;
    for (const edge of hole) {
      const [within, beyond] = split(vertices, rest, edge);
      keep(beyond);
      rest = within;
    }
  }
  return kept;
}
