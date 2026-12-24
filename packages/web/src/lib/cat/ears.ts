import { type Form, type Ring, collapse, rigid, smooth } from "../people/form.ts";
import { type Vec, along, blend, cross, mix, unit } from "../world/sculptor.ts";
import { type CatBone, FLANKS, type Flank, JOINTS, SOLE } from "./anatomy.ts";
import { CREAM, calico } from "./coat.ts";
import { spread } from "./face.ts";

const PAD = 0xdc9a92;
const EAR_PINK = 0xe3ab9f;
const EAR_DEEP = 0xb97f78;
const UP: Vec = [0, 1, 0];

function sewEar(form: Form<CatBone>, flank: Flank, side: number): void {
  const ear = `${flank}Ear` as const;
  const base = JOINTS[ear];
  const rise = unit([side * 0.4, 1, -0.04]);
  const wide = unit(cross(rise, [side * 0.42, 0.05, 1]));
  const deep = cross(wide, rise);
  const spot = (share: number, around: number, thick: number): Vec => {
    const half = 0.0325 * (1 - share ** 1.55) ** 0.9 * (1 + 0.05 * Math.sin(share * Math.PI));
    const from = along(base, rise, mix(-0.017, 0.057, share));
    const reach = around * Math.PI * 0.5;
    return along(along(from, wide, Math.sin(reach) * half), deep, 0.014 - Math.cos(reach) * half * 0.78 * (1 - share * 0.35) + thick - share * 0.007);
  };
  const shares = [0, 0.2, 0.42, 0.62, 0.79, 0.91, 0.985];
  const columns = 9;
  const rings = shares.map((share): Ring => [
    ...spread(columns, (at) => spot(share, mix(-1, 1, at), 0)),
    ...spread(columns, (at) => spot(share, mix(0.9, -0.9, at), 0.005 * (1 - share * 0.55) * Math.cos(mix(0.9, -0.9, at) * 1.3))),
  ]);
  const color = (ring: number, column: number) => {
    const [x, y, z] = rings[ring]![column]!;
    const outside = calico([x, Math.min(y, base[1] + 0.02), z], UP);
    if (column < columns) return outside;
    const edge = Math.abs((column - columns) / (columns - 1) - 0.5) * 2;
    return blend(blend(EAR_DEEP, EAR_PINK, smooth(0.15, 0.7, shares[ring]!) * 0.7 + edge * 0.3), outside, smooth(0.8, 1, edge));
  };
  form.sheet({
    rings: [...rings, collapse(rings.at(-1)!)],
    color: (ring, column) => color(Math.min(ring, rings.length - 1), column),
    fabric: "hair",
    bind: ([, y]) => ["head", ear, smooth(base[1] - 0.009, base[1] + 0.008, y)],
  });
  for (const [from, to, share, long] of [[0.96, 0.25, 0.16, 0.3], [0.94, 0.3, 0.27, 0.32], [0.92, 0.35, 0.38, 0.3], [0.9, 0.4, 0.49, 0.26]] as const) {
    const path = [0, 0.3, 0.65, 1].map((step) => spot(share + long * step, -side * mix(from, to, step), 0.0035 + 0.006 * Math.sin(step * 2.6)));
    form.tube(path, [0.0006, 0.0042, 0.003, 0.0002], 6, { color: blend(CREAM, EAR_PINK, 0.3), fabric: "hair", bind: rigid(ear) }, 0.3, path.map(() => deep));
  }
}

export function sewEarsAndPads(form: Form<CatBone>): void {
  for (const flank of FLANKS) {
    const side = flank === "left" ? 1 : -1;
    sewEar(form, flank, side);
    for (const [[x, , z], part] of [[SOLE.fore, "Paw"], [SOLE.hind, "Toes"]] as const) {
      const bind = rigid<CatBone>(`${flank}${part}`);
      form.ball([side * x, 0.0032, z - 0.005], [0.0088, 0.0028, 0.007], 4, 9, { color: PAD, bind });
      for (const [aside, ahead] of [[-0.0135, 0.0115], [-0.0048, 0.017], [0.0048, 0.017], [0.0135, 0.0115]] as const) form.ball([side * x + aside, 0.0032, z + ahead], [0.0038, 0.0024, 0.0046], 3, 6, { color: PAD, bind });
    }
  }
}
