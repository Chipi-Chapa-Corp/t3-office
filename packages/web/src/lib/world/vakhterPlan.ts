export const BOOTH = { width: 2.24, depth: 1.6, top: 1.048, desk: 0.968, rail: 1.5, floor: 0.04 } as const;
export const PHONE = { x: 0.46, y: -0.34, cradle: 0.098 } as const;
export const SCREEN = { x: -0.74, y: -0.44, up: 1.25, turn: 0.36, width: 0.46, height: 0.27 } as const;
export const BEACON = { x: BOOTH.width / 2 - 0.045, y: BOOTH.depth / 2 - 0.045, up: 1.79 } as const;

export const FINE = 4;
export const RACK = { width: 0.35, height: 0.33, depth: 0.2, board: 0.018, foot: 1.545, back: -0.8, beside: 0.27 } as const;
export const RACK_LABEL = { width: 0.33, height: 0.082 } as const;

export function middleOfHole(place: number): readonly [x: number, y: number, z: number] {
  const [column, row] = [place % 4, Math.floor(place / 4)];
  const fromHim = column < 2 ? column - 2 : column - 1;
  const across = Math.sign(fromHim) * (RACK.beside + (Math.abs(fromHim) - 0.5) * RACK.width);
  return [across, RACK.foot + (1.5 - row) * RACK.height, RACK.back + RACK.depth / 2];
}
