export interface Waypoint {
  readonly x: number;
  readonly z: number;
  readonly radius: number;
}

export interface PathPoint {
  readonly x: number;
  readonly z: number;
  readonly yaw: number;
}

interface Piece {
  readonly from: number;
  readonly x: number;
  readonly z: number;
  readonly yaw: number;
  readonly bend: number;
}

const STRAIGHT = 1e-6;

function turnFrom(from: number, to: number): number {
  return Math.atan2(Math.sin(to - from), Math.cos(to - from));
}

export interface PathPlan {
  readonly length: number;
  readonly pieces: readonly Piece[];
}

export class Path {
  readonly length: number;
  readonly #pieces: readonly Piece[];

  constructor({ length, pieces }: PathPlan) {
    this.length = length;
    this.#pieces = pieces;
  }

  static plan(waypoints: readonly Waypoint[]): PathPlan & { readonly marks: readonly number[] } {
    const pieces: Piece[] = [];
    const marks = [0];
    let { x, z } = waypoints[0]!;
    let at = 0;
    let yaw = Math.atan2(waypoints[1]!.x - x, waypoints[1]!.z - z);
    const roll = (length: number, bend: number) => {
      pieces.push({ from: at, x, z, yaw, bend });
      ({ x, z, yaw } = advance(pieces.at(-1)!, length));
      at += length;
    };
    for (let i = 1; i < waypoints.length; i += 1) {
      const corner = waypoints[i]!;
      const next = waypoints[i + 1];
      const turn = next ? turnFrom(yaw, Math.atan2(next.x - corner.x, next.z - corner.z)) : 0;
      const isStraight = Math.abs(turn) < STRAIGHT;
      const cut = isStraight ? 0 : corner.radius * Math.tan(Math.abs(turn) / 2);
      roll(Math.hypot(corner.x - x, corner.z - z) - cut, 0);
      const arc = isStraight ? 0 : corner.radius * Math.abs(turn);
      marks.push(at + arc / 2);
      if (!isStraight) roll(arc, turn / arc);
    }
    return { length: at, pieces, marks };
  }

  pointAt(at: number): PathPoint {
    const piece = this.#pieceAt(at);
    return advance(piece, at - piece.from);
  }

  yawAt(at: number): number {
    const piece = this.#pieceAt(at);
    return piece.yaw + piece.bend * (at - piece.from);
  }

  sharpestBend(from: number, to: number): number {
    return this.#pieces.reduce((most, piece, i) => {
      const end = this.#pieces[i + 1]?.from ?? this.length;
      return end < from || piece.from > to ? most : Math.max(most, Math.abs(piece.bend));
    }, 0);
  }

  #pieceAt(at: number): Piece {
    let i = this.#pieces.length - 1;
    while (i > 0 && this.#pieces[i]!.from > at) i -= 1;
    return this.#pieces[i]!;
  }
}

function advance({ x, z, yaw, bend }: Piece, length: number): PathPoint {
  if (bend === 0) return { x: x + Math.sin(yaw) * length, z: z + Math.cos(yaw) * length, yaw };
  const end = yaw + bend * length;
  return { x: x + (Math.cos(yaw) - Math.cos(end)) / bend, z: z + (Math.sin(end) - Math.sin(yaw)) / bend, yaw: end };
}
