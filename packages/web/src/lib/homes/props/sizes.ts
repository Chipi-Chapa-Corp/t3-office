export const DRAWER = { wide: 0.34, deep: 0.28, high: 0.17 } as const;
export const FRIDGE = { wide: 0.57, shelves: [0.36, 0.66, 0.98] } as const;
export const SPOUT = { across: 0.155, up: 0.15 } as const;
export const WARDROBE = { leaf: 0.47 } as const;
export const SHELF = { piece: 0.5, radius: 0.25, depth: 0.15 } as const;
export const DESTINATIONS = ["DEPOT", "HOME", "SORRY", "SOMEONE"] as const;
export const ROUTES: readonly (readonly (readonly [number, number])[])[] = [
  [[-0.62, 0.26], [-0.2, 0.26], [0.1, -0.04], [0.62, -0.04]],
  [[-0.56, -0.28], [-0.3, -0.28], [0.12, 0.14], [0.12, 0.32]],
  [[-0.4, 0.33], [-0.4, -0.12], [0.4, -0.12], [0.4, -0.33]],
  [[-0.64, 0.08], [0.24, 0.08], [0.42, 0.26], [0.62, 0.26]],
];
export const BENCH_DRAWERS = [0.2, 0.4, 0.6] as const;
export const DISPLAY = { long: 1.16, rows: [0, 0.27], deep: 0.14 } as const;
export const STEP_PADS = 8;
export const SIGNAL = { stop: 1.12, go: 0.95 } as const;
export const TRUNK = { wide: 0.74, deep: 0.4, high: 0.42 } as const;
export const TAPES = { wide: 1.12, rows: 4, row: 40, tall: 0.128 } as const;
