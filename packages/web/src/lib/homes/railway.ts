import type { Quad } from "../world/plan.ts";
import type { Piece } from "../venues/venue.ts";
import type { Doorway, Window } from "./flat.ts";
import { SHELF } from "./props/sizes.ts";

type Corner = readonly [x: number, z: number];

export interface Portal {
  readonly x: number;
  readonly z: number;
  readonly turn: number;
}

interface Leg {
  readonly from: Corner;
  readonly heading: Corner;
  readonly length: number;
  readonly turn: number;
}

const { piece } = SHELF;

function legsOf(corners: readonly Corner[]): Leg[] {
  return corners.map((from, i) => {
    const to = corners[(i + 1) % corners.length]!;
    const [dx, dz] = [to[0] - from[0], to[1] - from[1]];
    const length = Math.hypot(dx, dz);
    return { from, heading: [dx / length, dz / length], length, turn: Math.atan2(-dz, dx) };
  });
}

const leftOf = (a: Corner, b: Corner) => a[1] * b[0] - a[0] * b[1] > 0;

export class Railway {
  readonly #legs: readonly Leg[];
  readonly length: number;

  constructor(
    corners: readonly Corner[],
    readonly height: number,
    readonly radius: number = SHELF.radius,
  ) {
    this.#legs = legsOf(corners);
    this.length = this.#legs.reduce((sum, { length }) => sum + length - radius * 2 + radius * (Math.PI / 2), 0);
  }

  lay(openings: readonly (Doorway | Window)[], partitions: readonly Quad[]): Piece[] {
    const { radius } = this;
    const pieces: Piece[] = [];
    const isOver = (x: number, z: number) => openings.some((window) => Math.hypot(window.x - x, window.z - z) < window.w / 2 + 0.2);
    this.#legs.forEach(({ from, heading, length, turn }, i) => {
      const next = this.#legs[(i + 1) % this.#legs.length]!;
      const straight = length - radius * 2;
      const count = Math.max(1, Math.round(straight / piece));
      const at = (along: number): Corner => [from[0] + heading[0] * along, from[1] + heading[1] * along];
      for (let k = 0; k < count; k += 1) {
        const [x, z] = at(radius + ((k + 0.5) * straight) / count);
        pieces.push({ asset: isOver(x, z) ? "tram_bridge" : "tram_shelf", at: [x, this.height, z], turn, scale: [straight / count / piece, 1, 1] });
      }
      const isLeft = leftOf(heading, next.heading);
      const [x, z] = isLeft ? at(length - radius) : [next.from[0] + next.heading[0] * radius, next.from[1] + next.heading[1] * radius];
      pieces.push({ asset: "tram_bend", at: [x, this.height, z], turn: isLeft ? turn : next.turn + Math.PI });
      for (const { x0, x1, z0, z1 } of partitions) {
        const [mx, mz] = [(x0 + x1) / 2, (z0 + z1) / 2];
        const along = (mx - from[0]) * heading[0] + (mz - from[1]) * heading[1];
        const [px, pz] = heading[0] === 0 ? [from[0], mz] : [mx, from[1]];
        const isCrossed = along > 0 && along < length && px > x0 - 0.01 && px < x1 + 0.01 && pz > z0 - 0.01 && pz < z1 + 0.01;
        const thick = Math.min(x1 - x0, z1 - z0) / 2;
        if (isCrossed) for (const side of [-1, 1]) pieces.push({ asset: "tram_portal", at: [px + heading[0] * side * (thick + 0.002), this.height, pz + heading[1] * side * (thick + 0.002)], turn: turn + side * (Math.PI / 2) });
      }
    });
    return pieces;
  }

  at(travelled: number): { readonly x: number; readonly z: number; readonly turn: number } {
    const { radius } = this;
    let left = ((travelled % this.length) + this.length) % this.length;
    for (const [i, { from, heading, length, turn }] of this.#legs.entries()) {
      const next = this.#legs[(i + 1) % this.#legs.length]!;
      const straight = length - radius * 2;
      if (left <= straight) return { x: from[0] + heading[0] * (radius + left), z: from[1] + heading[1] * (radius + left), turn };
      left -= straight;
      const arc = radius * (Math.PI / 2);
      if (left <= arc) {
        const swing = left / radius;
        const [ahead, aside] = [length - radius + Math.sin(swing) * radius, radius - Math.cos(swing) * radius];
        return { x: from[0] + heading[0] * ahead + next.heading[0] * aside, z: from[1] + heading[1] * ahead + next.heading[1] * aside, turn: turn + (leftOf(heading, next.heading) ? swing : -swing) };
      }
      left -= arc;
    }
    return this.at(0);
  }
}
