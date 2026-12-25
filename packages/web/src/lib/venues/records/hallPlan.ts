import { flat, type FloorPiece } from "../../world/floors.ts";
import { insideOf, planStorefront } from "../storefront.ts";
import { PIT, RECORD_SHOP } from "./sizes.ts";

const quad = insideOf(RECORD_SHOP);
const ROWS = 14;
const STEPS = { half: 0.46, from: 1.38, tread: 0.41, risers: 3 } as const;

function layFloor(): FloorPiece[] {
  const depth = (PIT.wall * 2) / ROWS;
  const rows = Array.from({ length: ROWS }, (_, i) => {
    const [near, far] = [i * depth - PIT.wall, (i + 1) * depth - PIT.wall];
    const edge = Math.sqrt(Math.max(0, PIT.wall ** 2 - Math.max(near ** 2, far ** 2)));
    return { z0: PIT.z + near, z1: PIT.z + far, reach: far > 0 ? Math.max(edge, STEPS.half) : edge };
  });
  return [
    flat({ ...quad, z0: PIT.z + PIT.wall }, 0),
    flat({ ...quad, z1: PIT.z - PIT.wall }, 0),
    ...rows.flatMap(({ z0, z1, reach }) => [flat({ x0: quad.x0, x1: PIT.x - reach, z0, z1 }, 0), flat({ x0: PIT.x + reach, x1: quad.x1, z0, z1 }, 0)]),
  ];
}

function layPit(): FloorPiece[] {
  const { half, from, tread, risers } = STEPS;
  const inside = PIT.bench * Math.SQRT1_2;
  const steps = { x0: PIT.x - half, x1: PIT.x + half, z0: PIT.z + from, z1: PIT.z + from + tread * (risers + 1) };
  return [
    flat({ x0: PIT.x - inside, x1: PIT.x + inside, z0: PIT.z - PIT.bench, z1: PIT.z + PIT.bench }, -PIT.depth),
    flat({ x0: PIT.x - PIT.bench, x1: PIT.x + PIT.bench, z0: PIT.z - inside, z1: PIT.z + inside }, -PIT.depth),
    { quad: steps, rise: [-PIT.depth, -PIT.depth, 0, 0], treads: risers + 1 },
  ];
}

export const RECORD_HALL = planStorefront(RECORD_SHOP, { depth: PIT.depth, pieces: [...layFloor(), ...layPit()] });
