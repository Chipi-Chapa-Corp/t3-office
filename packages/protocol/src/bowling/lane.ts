const INCH = 0.0254;
const PROFILE = [
  [0, 2.031],
  [0.156, 2.343],
  [0.75, 2.828],
  [2.25, 3.906],
  [3.375, 4.51],
  [4.5, 4.766],
  [5.875, 4.563],
  [7.25, 3.703],
  [8.625, 2.472],
  [9.375, 1.965],
  [10, 1.797],
  [10.875, 1.87],
  [11.75, 2.094],
  [12.625, 2.406],
  [13.5, 2.547],
  [14.3, 2.18],
  [14.8, 1.25],
  [15, 0.1],
] as const;

export const LANE = {
  halfWidth: (41.5 * INCH) / 2,
  halfReach: (60.125 * INCH) / 2,
  gutterDepth: 3.5 * INCH,
  headPin: 12.8,
  deckEnd: 12.8 + 34.1875 * INCH,
  pitFloor: -0.16,
  cushion: 12.8 + (34.1875 + 34) * INCH,
  dryFrom: 8.2,
} as const;

export const BALL_RADIUS = 0.108;

export const PIN = {
  height: 15 * INCH,
  baseRadius: (2.031 * INCH) / 2,
  centre: 5.781 * INCH,
  mass: 1.5876,
  gyrationSquared: 13.9 * INCH * INCH,
  profile: PROFILE.map(([height, diameter]) => [height * INCH, (diameter * INCH) / 2] as const),
} as const;

const ROW_DEPTH = 10.392 * INCH;

export const PIN_SPOTS: readonly (readonly [across: number, along: number])[] = [0, 1, 2, 3].flatMap((row) =>
  Array.from({ length: row + 1 }, (_, i) => [(row / 2 - i) * 12 * INCH, LANE.headPin + row * ROW_DEPTH] as const),
);
