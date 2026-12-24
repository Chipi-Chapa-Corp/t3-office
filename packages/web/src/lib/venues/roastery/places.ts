import type { Vec } from "../../world/sculptor.ts";
import { on, stand } from "../kitchen/stand.ts";
import type { Piece } from "../venue.ts";

export const QUARTER = Math.PI / 2;
export const ROASTER = stand("roaster", -3.2, 4.2, 0, QUARTER);
export const DRUM = { up: 1.28, radius: 0.4, front: -0.47, back: 0.42 } as const;
export const GLASS = { x: -0.16, up: 1.34, radius: 0.085 } as const;
export const TRAY = { ahead: 0.98, top: 0.84, radius: 0.46 } as const;
export const CHUTE = { x: 0, up: 1.05, ahead: 0.56 } as const;
export const HOPPER = { up: 2.02, ahead: 0.2 } as const;
export const LEVER = { x: 0.49, ahead: 0.42, up: 1.12, long: 0.2 } as const;
export const CHART = { width: 1.4, height: 0.8 } as const;
export const chart = stand("chart", -4, 6.05, 1.62, QUARTER);
export const operatorMat = stand("operator_mat", -2.32, 5.22, 0, QUARTER);

export const BAR = { front: 2.2, depth: 0.62, top: 1, from: 1.75, length: 3.7 } as const;
export const bar = stand("bar", BAR.front + BAR.depth / 2, BAR.from + BAR.length / 2, 0, -QUARTER);
export const STOOL_HEIGHT = 0.69;
export const PLACES = [2.2, 3.1, 4, 4.9] as const;
export const KEEPER: Vec = [3.36, 0, -3.55];
export const DRIPPER = { away: 0.24, bed: 0.172 } as const;
export const dripperAt = (seat: number): Vec => [BAR.front + DRIPPER.away, BAR.top, -PLACES[seat]!];

export const OUTLOOK = { deep: 12.5, half: 1.7, low: 0.78, high: 2.06, slats: 12 } as const;
export const SLAT = (OUTLOOK.high - OUTLOOK.low) / OUTLOOK.slats;

export const onRoaster = (asset: string, x: number, ahead: number, up: number, finish: Pick<Piece, "tint" | "pitch" | "roll" | "scale"> & { readonly turn?: number } = {}): Piece =>
  on(ROASTER, asset, x, -ahead, up, { ...finish, turn: QUARTER + (finish.turn ?? 0) });
