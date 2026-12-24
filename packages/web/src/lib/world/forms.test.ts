import { expect, it } from "vitest";
import { ballForm, boxForm, type Form } from "./forms.ts";

type Spot = readonly [number, number, number];

function volumeWithin({ corners, ends }: Form, spots: readonly Spot[]): number {
  const edges = new Map<string, number>();
  let volume = 0;
  let start = 0;
  for (const end of ends) {
    const face = corners.slice(start, end);
    face.forEach((from, i) => {
      const to = face[(i + 1) % face.length]!;
      const [key, way] = from < to ? [`${from} ${to}`, 1] : [`${to} ${from}`, -1];
      edges.set(key, (edges.get(key) ?? 0) + way);
    });
    for (let i = 2; i < face.length; i += 1) {
      const [a, b, c] = [spots[face[0]!]!, spots[face[i - 1]!]!, spots[face[i]!]!];
      volume += (a[0] * (b[1] * c[2] - b[2] * c[1]) + a[1] * (b[2] * c[0] - b[0] * c[2]) + a[2] * (b[0] * c[1] - b[1] * c[0])) / 6;
    }
    start = end;
  }
  expect([...edges.values()].every((balance) => balance === 0)).toBe(true);
  return volume;
}

it.each([1, 2, 3, 4])("closes a box rounded in %i steps on all sides and turns it outwards", (steps) => {
  const round = 0.3;
  const form = boxForm(steps);
  const spots = Array.from({ length: 8 }, (_, corner) =>
    form.directions.map(([x, y, z]): Spot => [(corner & 1 ? 1 : -1) * (1 - round * (1 - x)), (corner & 2 ? 1 : -1) * (1 - round * (1 - y)), (corner & 4 ? 1 : -1) * (1 - round * (1 - z))]),
  ).flat();
  const volume = volumeWithin(form, spots);
  expect(volume).toBeGreaterThan(7);
  expect(volume).toBeLessThan(8);
});

it("comes closer to a round ball with every side", () => {
  const share = (sides: number) => {
    const form = ballForm(sides);
    const spots = Array.from({ length: form.directions.length / 3 }, (_, i) => Array.from(form.directions.slice(i * 3, i * 3 + 3)) as unknown as Spot);
    return volumeWithin(form, spots) / ((4 / 3) * Math.PI);
  };
  const shares = [6, 9, 14, 22, 32].map(share);
  expect(shares).toEqual(shares.toSorted((a, b) => a - b));
  expect(shares.at(-1)!).toBeGreaterThan(0.97);
  expect(shares.at(-1)!).toBeLessThan(1);
});
