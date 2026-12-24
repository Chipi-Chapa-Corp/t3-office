import { BLANK, type Point } from "../../world/masonry.ts";
import { blend, mix } from "../../world/sculptor.ts";
import type { Site } from "../../world/site.ts";
import { KILN, KILN_AT } from "./sizes.ts";

const TURN = Math.PI * 2;
const STAVES = 48;
const COURSES = 24;
const SHOULDER = 1.42;
const BRICK = 0xa95a40;
export const NECK = 0.4;
export const SOOT = 0x2a1d1a;

export function girthAt(z: number): number {
  if (z < SHOULDER) return KILN.radius - 0.05 * Math.sin((z / SHOULDER) * Math.PI);
  const share = Math.min(1, (z - SHOULDER) / 1.65);
  return mix(KILN.radius, NECK, share * share * (3 - 2 * share) * 0.86 + share * 0.14);
}

function crownAt(x: number): number {
  const { half, spring, crown } = KILN.mouth;
  return spring + (crown - spring) * Math.sqrt(Math.max(0, 1 - (x / half) ** 2));
}

export function layKiln({ stone }: Site): void {
  const [across, , out] = KILN_AT;
  const size = [KILN.radius * TURN, KILN.height] as const;
  for (let course = 0; course < COURSES; course += 1) for (let side = 0; side < STAVES; side += 1) {
    const [low, high] = [course, course + 1].map((step) => (step / COURSES) * KILN.height) as [number, number];
    const [from, to] = [side, side + 1].map((step) => (step / STAVES - 0.5) * TURN) as [number, number];
    const [turn, z] = [(from + to) / 2, (low + high) / 2];
    const x = Math.sin(turn) * girthAt(z);
    if (Math.abs(turn) < 1 && Math.abs(x) < KILN.mouth.half && z > KILN.sill && z < crownAt(x)) continue;
    const corners = [[from, low], [to, low], [to, high], [from, high]] as const;
    const at = ([angle, up]: readonly [number, number]): Point => [across + Math.sin(angle) * girthAt(up), up, out + Math.cos(angle) * girthAt(up)];
    const spot = ([angle, up]: readonly [number, number]) => [(angle + Math.PI) * KILN.radius, up] as const;
    const soot = Math.max(0, 1 - Math.abs(turn) / 0.55) * Math.max(0, 1 - Math.abs(z - KILN.mouth.crown - 0.2) / 0.5) * 0.6 + Math.max(0, z - 2.7) * 0.35;
    stone.face([at(corners[0]), at(corners[1]), at(corners[2]), at(corners[3])], [spot(corners[0]), spot(corners[1]), spot(corners[2]), spot(corners[3])], size, { kind: "brick", color: blend(BRICK, SOOT, soot), plan: BLANK });
  }
}
