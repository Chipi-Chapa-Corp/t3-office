import { Carver } from "../carver.ts";
import type { PackedGeometry } from "../kitFormat.ts";
import { spot } from "./bodyPlan.ts";
import { CRATE, FAR, GROUND, PORTER } from "./catalog.ts";
import { carveFarHead, carveHead, TOWNSPEOPLE } from "./people.ts";

const APRON = 0xf6f1e4;
const TROUSERS = 0x39435e;
const HIP = 0.9;

function carveCrate(a: Carver): void {
  const wood = 0xcf9a5b;
  a.box([0.48, 0.34, 0.02], [0, 0, 0], 0x9a6a3e);
  for (const s of [1, -1]) {
    for (const up of [0.03, 0.12]) {
      a.box([0.5, 0.02, 0.07], [0, s * 0.17, up], wood, 0.005);
      a.box([0.02, 0.36, 0.07], [s * 0.24, 0, up], wood, 0.005);
    }
  }
  for (const [i, tint] of [0xc98046, 0xd9a05a, 0xb9713c].entries()) a.ball(0.08, [-0.15 + i * 0.15, 0, 0.15], tint, 2, { stretch: [0.85, 1.75, 0.85] });
}

function carveBody(a: Carver, isFar: boolean): void {
  const who = TOWNSPEOPLE.baker;
  a.lathe([[0.13, -0.06], [0.16, 0.06], [0.16, 0.24], [0.19, 0.42], [0.15, 0.52], [0.055, 0.58]], [0, 0, HIP], who.top, isFar ? 6 : 12, { stretch: [1.08, 0.74, 1], smooth: 70 });
  a.box([0.27, 0.03, 0.52], spot(0.125, 0, HIP - 0.06), APRON, 0.012);
  for (const s of [1, -1]) {
    a.tube([spot(0.01, s * 0.18, HIP + 0.46), spot(-0.02, s * 0.245, HIP + 0.24), spot(0.26, s * 0.25, HIP + 0.17)], 0.046, who.top, isFar ? 4 : 8);
    a.ball(0.043, spot(0.29, s * 0.25, HIP + 0.17), who.skin, 1);
    if (isFar) a.tube([spot(0, s * 0.09, HIP), spot(0.02, s * 0.1, 0.05)], 0.06, TROUSERS, 4);
  }
  (isFar ? carveFarHead : carveHead)(a, spot(0.02, 0, HIP + 0.76), who);
}

export function carvePorter(shade: PackedGeometry): [string, PackedGeometry][] {
  const carve = (draw: (a: Carver) => void): PackedGeometry => {
    const a = new Carver(64, 0.15);
    draw(a);
    return a.build();
  };
  return [[PORTER, carve((a) => carveBody(a, false))], [PORTER + FAR, carve((a) => carveBody(a, true))], [PORTER + GROUND, shade], [CRATE, carve(carveCrate)]];
}
