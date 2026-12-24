import type { Piece } from "../venue.ts";

type Finish = Pick<Piece, "tint" | "pitch" | "roll" | "scale">;

export const stand = (asset: string, across: number, deep: number, up = 0, turn = 0, finish: Finish = {}): Piece => ({ asset, at: [across, up, -deep], turn, ...finish });

export const on = ({ at: [across, up, out], turn = 0 }: Piece, asset: string, x: number, deep: number, rise: number, finish: Finish & Pick<Piece, "turn">): Piece => ({
  asset,
  at: [across + x * Math.cos(turn) - deep * Math.sin(turn), up + rise, out - x * Math.sin(turn) - deep * Math.cos(turn)],
  ...finish,
});
