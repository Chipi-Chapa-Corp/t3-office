import type { Site } from "../../site.ts";
import { BRASS } from "../ornaments.ts";

export interface Axis {
  readonly x: number;
  readonly z: number;
}

export type Profile = readonly (readonly [height: number, reach: number])[];

export function around(site: Site, at: Axis, reach: number, sides: number, draw: (turn: number) => void): void {
  for (let i = 0; i < sides; i += 1) {
    const turn = (i * Math.PI * 2) / sides;
    site.within(at.x + Math.sin(turn) * reach, 0, at.z + Math.cos(turn) * reach, turn, () => draw(turn));
  }
}

export function spin(site: Site, { x, z }: Axis, y: number, profile: Profile, sides: number, color: number): void {
  site.within(x, y, z, Math.PI / sides, () => {
    for (let i = 1; i < profile.length; i += 1) {
      const [[low, wide], [high, narrow]] = [profile[i - 1]!, profile[i]!];
      site.stone.tube(0, low, 0, high - low, wide, narrow, sides, color, i === profile.length - 1);
    }
  });
}

export function finial(site: Site, at: Axis, y: number, size: number): void {
  spin(site, at, y, [[0, 0.03], [0, size], [size * 0.7, size * 1.25], [size * 1.6, size * 0.9], [size * 2, 0.03], [size * 5, 0.02]], 8, BRASS);
}
