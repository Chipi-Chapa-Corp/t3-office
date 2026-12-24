type Point = readonly [across: number, up: number];

const TAU = Math.PI * 2;
const POINTS = 5;

function along(corners: readonly Point[], share: number): Point {
  const at = Math.min(share, 0.9999) * (corners.length - 1);
  const [a, b] = [corners[Math.floor(at)]!, corners[Math.floor(at) + 1]!];
  const part = at - Math.floor(at);
  return [a[0] + (b[0] - a[0]) * part, a[1] + (b[1] - a[1]) * part];
}

const star = Array.from({ length: POINTS + 1 }, (_, i): Point => [Math.sin((i * 2 * TAU) / POINTS), Math.cos((i * 2 * TAU) / POINTS)]);

const heart = (share: number): Point => {
  const turn = share * TAU;
  return [Math.sin(turn) ** 3, (13 * Math.cos(turn) - 5 * Math.cos(2 * turn) - 2 * Math.cos(3 * turn) - Math.cos(4 * turn)) / 16 + 0.1];
};
const spiral = (share: number): Point => [Math.sin(share * TAU * 3) * share, Math.cos(share * TAU * 3) * share];
const flower = (share: number): Point => {
  const reach = 0.62 + 0.38 * Math.cos(share * TAU * 5);
  return [Math.sin(share * TAU) * reach, Math.cos(share * TAU) * reach];
};

export const FIGURES: readonly ((share: number) => Point)[] = [heart, (share) => along(star, share), spiral, flower];
