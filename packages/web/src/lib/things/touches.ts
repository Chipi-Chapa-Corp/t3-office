import type { Material } from "./goodKinds.ts";

type Ring = readonly [pitch: number, peak: number, seconds: number];
type Rustle = readonly [from: number, to: number, peak: number, seconds: number];

export const TOUCHES: Readonly<Record<Material, { readonly rings: readonly Ring[]; readonly rustle: Rustle }>> = {
  paper: { rings: [[180, 0.05, 0.06]], rustle: [3200, 1500, 0.1, 0.09] },
  crust: { rings: [[150, 0.06, 0.07]], rustle: [2100, 700, 0.09, 0.07] },
  glass: { rings: [[2350, 0.05, 0.28], [4120, 0.03, 0.18]], rustle: [5200, 3000, 0.02, 0.03] },
  china: { rings: [[1480, 0.06, 0.16], [2790, 0.03, 0.1]], rustle: [3800, 1800, 0.03, 0.03] },
  wood: { rings: [[310, 0.12, 0.09], [640, 0.05, 0.05]], rustle: [1500, 500, 0.06, 0.04] },
  metal: { rings: [[1130, 0.05, 0.4], [1870, 0.035, 0.3], [3010, 0.02, 0.2]], rustle: [4200, 2000, 0.03, 0.04] },
  cloth: { rings: [[95, 0.05, 0.08]], rustle: [900, 350, 0.09, 0.12] },
  plastic: { rings: [[430, 0.09, 0.08]], rustle: [2400, 900, 0.05, 0.04] },
  flesh: { rings: [[125, 0.09, 0.08]], rustle: [700, 260, 0.05, 0.07] },
  leaf: { rings: [[110, 0.02, 0.05]], rustle: [4300, 2200, 0.09, 0.14] },
  stone: { rings: [[240, 0.13, 0.07], [520, 0.05, 0.04]], rustle: [1900, 600, 0.12, 0.06] },
};
