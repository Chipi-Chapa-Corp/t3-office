import { flat, type FloorPiece } from "../../world/floors.ts";
import type { Quad } from "../../world/plan.ts";
import type { Vec } from "../../world/sculptor.ts";
import type { Space } from "../hall.ts";
import { OLD_POTS } from "../pottery/song.ts";
import { KILN, KILN_AT } from "../pottery/sizes.ts";

export const LIFT = { half: 0.66, shaft: 0.97, sinks: 3.2, seconds: 7 } as const;
export const CRAWLWAY = { halfWidth: 0.55, length: 1.3 } as const;
export const PASSAGE = { halfWidth: 0.6, height: 1.98, steps: 3, riser: 0.2, tread: 0.27 } as const;
const FIRST = { halfWidth: 1.45, length: 2.6, height: 2.3 } as const;
const GROWS = { halfWidth: 0.17, length: 0.28, height: 0.26 } as const;
export const NICHE = { up: 1.04, tall: 0.5, deep: 0.4 } as const;
const ROOF = 0.86;
const EYES = { fromBricks: 0.14, inPassage: 0.12, opensBy: 2, underCrown: 0.95 } as const;
export const OVERLAP = 1.04;

export interface Chamber {
  readonly out: readonly [back: number, front: number];
  readonly floor: number;
  readonly halfWidth: number;
  readonly height: number;
  readonly niche: Vec;
}

export interface OldKiln {
  readonly pit: Quad;
  readonly pieces: readonly FloorPiece[];
  readonly spaces: readonly Space[];
  readonly chambers: readonly Chamber[];
  roomForEyes(out: number, up: number): number;
}

export interface Vault {
  readonly halfWidth: number;
  readonly height: number;
}

export function archAt({ halfWidth, height }: Vault, share: number): readonly [x: number, z: number] {
  const [cos, sin] = [Math.cos(Math.PI * (1 - share)), Math.sin(Math.PI * share)];
  return [halfWidth * Math.sign(cos) * Math.abs(cos) ** ROOF, height * Math.max(0, sin) ** ROOF];
}

export function wallAt({ halfWidth, height }: Vault, z: number): number {
  const sin = (z / height) ** (1 / ROOF);
  return halfWidth * Math.sqrt(1 - sin * sin) ** ROOF;
}

const across = (halfWidth: number, back: number, front: number): Quad => ({ x0: KILN_AT[0] - halfWidth, x1: KILN_AT[0] + halfWidth, z0: back, z1: front });

function stepDown(halfWidth: number, front: number, from: number, steps: number): FloorPiece[] {
  return Array.from({ length: steps }, (_, i) => flat(across(halfWidth, front - (i + 1) * PASSAGE.tread, front - i * PASSAGE.tread), from - (i + 1) * PASSAGE.riser));
}

export type LiftWork = "down" | "up";

export function sunkAt(lift: { readonly work: string; readonly at: number } | null, clock: number): number {
  const share = Math.max(0, Math.min(1, (clock - (lift?.at ?? -Infinity) / 1000) / LIFT.seconds));
  const gone = share * share * (3 - 2 * share);
  return LIFT.sinks * (lift?.work === "down" ? gone : 1 - gone);
}

export function digOldKiln(sunk: (clock: number) => number): OldKiln {
  const shaft = across(LIFT.half, KILN_AT[2] - LIFT.half, KILN_AT[2] + LIFT.half);
  const pieces: FloorPiece[] = [{ ...flat(shaft, KILN.floor), lift: (clock) => -sunk(clock) }];
  let [front, floor]: [number, number] = [shaft.z0, KILN.floor - LIFT.sinks];
  const spaces: Space[] = [{ quad: across(LIFT.shaft, KILN_AT[2] - LIFT.shaft, KILN_AT[2] + LIFT.shaft), low: floor, high: KILN.mouth.crown + 0.7 }];
  const dig = (quad: Quad, height: number, steps = 0) => spaces.push({ quad, low: floor - steps * PASSAGE.riser, high: floor + height });
  dig(across(CRAWLWAY.halfWidth, front - CRAWLWAY.length, front), PASSAGE.height);
  pieces.push(flat(across(CRAWLWAY.halfWidth, front - CRAWLWAY.length, front), floor));
  front -= CRAWLWAY.length;
  const chambers = OLD_POTS.map((_, i): Chamber => {
    if (i > 0) {
      dig(across(PASSAGE.halfWidth, front - PASSAGE.steps * PASSAGE.tread, front), PASSAGE.height, PASSAGE.steps);
      pieces.push(...stepDown(PASSAGE.halfWidth, front, floor, PASSAGE.steps));
      front -= PASSAGE.steps * PASSAGE.tread;
      floor -= PASSAGE.steps * PASSAGE.riser;
    }
    const halfWidth = FIRST.halfWidth + i * GROWS.halfWidth;
    const back = front - FIRST.length - i * GROWS.length;
    const side = i % 2 === 0 ? 1 : -1;
    const height = FIRST.height + i * GROWS.height;
    const chamber: Chamber = {
      out: [back, front],
      floor,
      halfWidth,
      height,
      niche: [KILN_AT[0] + side * (wallAt({ halfWidth, height }, NICHE.up + NICHE.tall) - NICHE.deep / 2), floor + NICHE.up, (back + front) / 2],
    };
    dig(across(halfWidth * OVERLAP, back, front), height * OVERLAP);
    pieces.push(flat(across(halfWidth, back, front), floor));
    front = back;
    return chamber;
  });
  const roomForEyes = (out: number, up: number): number => {
    const chamber = chambers.find(({ out: [back, front] }) => out > back && out < front);
    if (!chamber) return EYES.inPassage + Math.max(0, out - shaft.z0) * EYES.opensBy;
    const [back, front] = chamber.out;
    const wall = wallAt(chamber, Math.min(up - chamber.floor, chamber.height * EYES.underCrown)) - EYES.fromBricks;
    return Math.min(wall, EYES.inPassage + Math.max(0, Math.min(out - back, front - out) - EYES.fromBricks) * EYES.opensBy);
  };
  return { pit: shaft, pieces, spaces, chambers, roomForEyes };
}
