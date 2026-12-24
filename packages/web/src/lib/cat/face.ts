import { type Form, type Ring, type Sheet, collapse, rigid, smooth } from "../people/form.ts";
import { type Vec, along, blend, cross, mix, unit } from "../world/sculptor.ts";
import { type CatBone, EYE_RADIUS, FLANKS, type Flank, JOINTS, SOLE, onHead } from "./anatomy.ts";
import { CREAM, calico } from "./coat.ts";

const INK = 0x1d1a22;
const PINK = 0xe59a92;
const MOUTH = 0xa8685f;
const EAR_PINK = 0xe7b3a6;
const IRIS = [0xf2e2a0, 0xf2e2a0, 0xecd98a, 0xdcd079, 0xc3c46a, 0xa6b45c, 0x7d8f4a, 0x4d5a36, INK, INK, INK];
const UP: Vec = [0, 1, 0];
const LID = { size: 1.035, slant: 0.22, upper: 0.02, lower: -0.66 };

const spread = <T>(count: number, at: (share: number) => T): T[] => Array.from({ length: count }, (_, i) => at(i / (count - 1)));

function cap(center: Vec, axis: Vec, radius: number, to: number, rings: number, sides: number, narrow = 1): Ring[] {
  const right = unit(cross(UP, axis));
  const up = cross(axis, right);
  return spread(rings, (share): Ring => {
    const angle = to * share;
    const [out, wide] = [Math.cos(angle) * radius, Math.sin(angle) * radius];
    return Array.from({ length: sides }, (_, i) => {
      const turn = (i / sides) * Math.PI * 2;
      return along(along(along(center, axis, out), right, Math.cos(turn) * wide * narrow), up, Math.sin(turn) * wide);
    });
  });
}

function sewEye(form: Form<CatBone>, flank: Flank, side: number): void {
  const pupil = `${flank}Pupil` as const;
  const center = JOINTS[pupil];
  const gaze = unit([side * 0.22, 0.02, 1]);
  form.sheet({ rings: cap(center, gaze, EYE_RADIUS, Math.PI * 0.62, 11, 22), color: (ring) => IRIS[ring]!, fabric: "gloss", bind: rigid("head") });
  form.sheet({ rings: cap(center, gaze, EYE_RADIUS + 0.0009, 0.62, 6, 20, 0.62), color: INK, fabric: "gloss", bind: rigid(pupil) });
  form.sheet({ rings: cap(center, unit([side * 0.22 + 0.27, 0.36, 1]), EYE_RADIUS + 0.0014, 0.2, 3, 10), color: 0xffffff, fabric: "glow", bind: rigid("head") });
  const lid = (from: number, to: number, bone: CatBone) => {
    const rings = spread(9, (rise): Ring =>
      spread(15, (share): Vec => {
        const around = mix(-Math.PI / 2, Math.PI / 2, share);
        const lift = mix(from + side * Math.sin(around) * LID.slant, to, rise);
        return along(center, [Math.sin(around), Math.cos(around) * Math.sin(lift), Math.cos(around) * Math.cos(lift)], EYE_RADIUS * LID.size);
      }),
    );
    form.sheet({ rings, color: (ring, column) => (ring < 1 ? INK : calico(rings[ring]![column]!, UP)), fabric: "fur", bind: rigid(bone), isOpen: true });
  };
  lid(LID.upper, Math.PI * 0.95, "lids");
  lid(LID.lower, -Math.PI * 0.95, "head");
}

function sewEar(form: Form<CatBone>, flank: Flank, side: number): void {
  const ear = `${flank}Ear` as const;
  const base = JOINTS[ear];
  const rise = unit([side * 0.36, 1, -0.02]);
  const wide = unit(cross(rise, [side * 0.42, 0.05, 1]));
  const deep = cross(wide, rise);
  const spot = (share: number, around: number, thick: number): Vec => {
    const half = 0.0315 * (1 - share ** 1.7) ** 0.85;
    const reach = around * Math.PI * 0.5;
    const from = along(base, rise, mix(-0.016, 0.056, share));
    return along(along(from, wide, Math.sin(reach) * half), deep, 0.013 - Math.cos(reach) * half * 0.72 * (1 - share * 0.4) + thick - share * 0.006);
  };
  const shares = [0, 0.14, 0.28, 0.42, 0.56, 0.69, 0.8, 0.89, 0.955, 0.99];
  const columns = 11;
  const rings = shares.map((share): Ring => [
    ...spread(columns, (at) => spot(share, mix(-1, 1, at), 0)),
    ...spread(columns, (at) => spot(share, mix(0.92, -0.92, at), 0.0048 * (1 - share * 0.55) * Math.cos(mix(0.92, -0.92, at) * 1.3))),
  ]);
  const color = (ring: number, column: number) => {
    const [x, y, z] = rings[ring]![column]!;
    const outside = calico([x, Math.min(y, base[1] + 0.02), z], UP);
    if (column < columns) return outside;
    const edge = Math.abs((column - columns) / (columns - 1) - 0.5) * 2;
    return blend(blend(EAR_PINK, CREAM, smooth(0.62, 0.1, shares[ring]!) * 0.9), outside, smooth(0.75, 0.98, edge));
  };
  form.sheet({ rings: [...rings, collapse(rings.at(-1)!)], color: (ring, column) => color(Math.min(ring, rings.length - 1), column), fabric: "fur", bind: ([, y]) => ["head", ear, smooth(base[1] - 0.009, base[1] + 0.008, y)] });
}

function sewMuzzle(form: Form<CatBone>): void {
  const mouth: Omit<Sheet<CatBone>, "rings"> = { color: MOUTH, bind: rigid("head") };
  form.ball(onHead([0, 0.0185, 0.1128]), [0.0092, 0.0066, 0.0064], 8, 14, { color: PINK, fabric: "gloss", bind: rigid("head") }, ([x, y]) => 1 - 0.45 * smooth(0.1, 1, -y) * Math.abs(x));
  form.tube([[0, 0.014, 0.1162], [0, 0.0095, 0.1148], [0, 0.005, 0.1105]].map(([x, y, z]) => onHead([x!, y!, z!])), [0.0008, 0.0011, 0.0009], 5, mouth);
  for (const side of [1, -1]) {
    const lip: readonly Vec[] = [[0, 0.005, 0.1103], [side * 0.006, -0.0008, 0.1092], [side * 0.013, -0.0032, 0.1055], [side * 0.021, 0, 0.098]];
    form.tube(lip.map(onHead), [0.0009, 0.0011, 0.001, 0.0004], 5, mouth);
    for (const [i, [rise, sweep, long]] of ([[0.34, 0.12, 0.064], [0.13, 0.24, 0.078], [-0.08, 0.34, 0.076], [-0.28, 0.44, 0.06]] as const).entries()) {
      const root = onHead([side * (0.0225 + (i % 2) * 0.003), 0.0135 - i * 0.0032, 0.1035 - (i % 2) * 0.004]);
      const way = unit([side, rise, 0.25 - sweep]);
      form.tube(
        [0, 0.25, 0.5, 0.75, 1].map((share) => along(along(root, way, long * share), [0, 1, 0.4], -0.014 * share * share)),
        [0.0006, 0.00055, 0.00045, 0.00035, 0.0002],
        4,
        { color: 0xffffff, bind: rigid("head") },
      );
    }
  }
}

function sewPads(form: Form<CatBone>, flank: Flank, side: number): void {
  for (const [[x, , z], part] of [[SOLE.fore, "Paw"], [SOLE.hind, "Toes"]] as const) {
    const bind = rigid<CatBone>(`${flank}${part}`);
    form.ball([side * x, 0.0024, z - 0.005], [0.0088, 0.0028, 0.007], 6, 12, { color: PINK, bind });
    for (const [aside, ahead] of [[-0.0135, 0.0115], [-0.0048, 0.017], [0.0048, 0.017], [0.0135, 0.0115]] as const) {
      form.ball([side * x + aside, 0.0024, z + ahead], [0.0038, 0.0022, 0.0046], 5, 8, { color: PINK, bind });
    }
  }
}

export function sewDetails(form: Form<CatBone>): void {
  sewMuzzle(form);
  for (const flank of FLANKS) {
    const side = flank === "left" ? 1 : -1;
    sewEye(form, flank, side);
    sewEar(form, flank, side);
    sewPads(form, flank, side);
  }
}
