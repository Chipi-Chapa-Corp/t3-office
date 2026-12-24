import type { Vec } from "../../world/sculptor.ts";

export interface Piece {
  readonly asset: string;
  readonly at: Vec;
  readonly turn?: number;
  readonly pitch?: number;
  readonly roll?: number;
  readonly tint?: number;
  readonly scale?: Vec;
}
