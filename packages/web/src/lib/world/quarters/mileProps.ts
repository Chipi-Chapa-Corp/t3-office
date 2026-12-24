import { POTTERY_PAVEMENT } from "../../venues/pottery/pavement.ts";
import { Carver } from "../carver.ts";
import { PAINT } from "../paints.ts";

const { cream, sky, amber, oak } = PAINT;
const [PLANKS, PLANK, HEIGHT, HOLE] = [8, 0.4, 2.2, 0.32];
const PEEPHOLES: ReadonlyMap<number, number> = new Map([[2, 1.52], [5, 0.98]]);

function siteHoarding(): Carver {
  const a = new Carver(71, 0.9);
  for (let i = 0; i < PLANKS; i += 1) {
    const x = (i - (PLANKS - 1) / 2) * PLANK;
    const eye = PEEPHOLES.get(i);
    const boards = eye ? [[0, eye - HOLE / 2], [eye + HOLE / 2, HEIGHT]] as const : [[0, HEIGHT]] as const;
    for (const [low, high] of boards) a.box([PLANK, 0.05, high - low], [x, 0, (low + high) / 2], i % 2 ? sky : cream);
    if (eye) a.ring(HOLE / 2 + 0.02, 0.035, [x, 0, eye], amber, 10, 4, [Math.PI / 2, 0, 0]);
  }
  a.box([PLANKS * PLANK, 0.1, 0.09], [0, 0, HEIGHT], oak);
  for (const x of [-1.2, 1.2]) a.box([0.09, 0.5, 0.04], [x, -0.27, 0.02], oak);
  return a;
}

export const MILE_PROPS = { site_hoarding: siteHoarding, ...POTTERY_PAVEMENT };
