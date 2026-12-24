export const CEILING = 2.8;
export const BOARD = { width: 2.3, low: 0.98, high: 2.16, depth: 0.05, cell: 0.29, from: -0.9, outsized: 0.74 } as const;
export const KEY = { carved: 4, hung: 0.4 } as const;
export const HOOK = { up: 1.64, out: 0.092 } as const;
export const BULB = { up: 1.27, out: 0.066 } as const;
export const COUNTER = { width: 2.6, depth: 0.62, top: 1.02 } as const;
export const KEY_SIGN = { up: 1.8, loops: 0.15, rim: 0.442 } as const;
export const SEAT = { width: 1.5, up: 0.47 } as const;
export const PUMP = { globe: 1.78 } as const;
export const STAND = { radius: 0.66, top: 0.74, bays: 6, out: 0.43, toy: 0.08 } as const;
export const CLOCK = { radius: 0.19, out: 0.05 } as const;

export const bayTurn = (nth: number): number => ((nth + 0.5) / STAND.bays) * Math.PI * 2;
export const hookAcross = (nth: number): number => BOARD.from + nth * BOARD.cell;
