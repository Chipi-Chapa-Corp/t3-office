import { type Form, type Ring, type Sheet, rigid } from "../people/form.ts";
import { type Vec, along, blend, cross, mix, unit } from "../world/sculptor.ts";
import { type CatBone, EYE_RADIUS, FLANKS, type Flank, JOINTS, onHead } from "./anatomy.ts";
import { settle } from "./body.ts";
import { calico } from "./coat.ts";

const INK = 0x1c171c;
const RIM = 0x33262a;
const LID_SHADE = 0x4a3440;
const NOSE = 0xd98d86;
const NOSTRIL = 0x5a3234;
const MOUTH = 0x7d5f59;
const WHISKER = 0xffffff;
const UP: Vec = [0, 1, 0];

export const spread = <T>(count: number, at: (share: number) => T): T[] => Array.from({ length: count }, (_, i) => at(i / (count - 1)));

const PUPIL = 0.46;
const IRIS_SIDES = 26;
const EYE_RINGS = [0, 0.3, PUPIL, 0.5, 0.6, 0.74, 0.88, 0.96, 1.04, 1.5, 2] as const;
const IRIS = { inner: 0xf0c65a, middle: 0xcfd06a, outer: 0x8aa552, shade: 0x2f3d20, light: 0xfaf3bd } as const;

function paintEye(ring: number, column: number): number {
  const angle = EYE_RINGS[ring]!;
  if (angle <= PUPIL || angle > 1) return INK;
  const share = (angle - PUPIL) / (1 - PUPIL);
  const height = Math.sin((column / IRIS_SIDES) * Math.PI * 2);
  const body = share < 0.35 ? blend(IRIS.inner, IRIS.middle, share / 0.35) : blend(IRIS.middle, IRIS.outer, (share - 0.35) / 0.65);
  const lit = blend(body, IRIS.light, Math.max(0, 0.25 - height) * 0.62 * Math.sin(share * Math.PI) ** 0.6);
  const fibre = Math.sin(column * 12.9898) * 0.5 + 0.5;
  return blend(lit, IRIS.shade, Math.max(0, height - 0.1) * 0.5 + fibre * 0.16 + (share > 0.85 ? 0.55 : 0));
}

const LID = { reach: 1.27, inner: -0.28, outer: 0.12, upper: 0.92, lower: 0.5 } as const;

function lidLine(across: number, arch: number): number {
  return mix(LID.inner, LID.outer, (across + 1) / 2) + arch * (1 - across * across) ** 0.65;
}

function sewEye(form: Form<CatBone>, flank: Flank, side: number): void {
  const pupil = `${flank}Pupil` as const;
  const center = JOINTS[pupil];
  const gaze = unit([side * 0.2, 0, 1]);
  const right = unit(cross(UP, gaze));
  const up = cross(gaze, right);
  const onEye = (radius: number, angle: number, turn: number, axis = gaze): Vec =>
    along(along(along(center, axis, Math.cos(angle) * radius), right, Math.cos(turn) * Math.sin(angle) * radius), up, Math.sin(turn) * Math.sin(angle) * radius);
  const rings = EYE_RINGS.map((angle): Ring => Array.from({ length: IRIS_SIDES }, (_, i) => onEye(EYE_RADIUS * (1 + 0.018 * Math.max(0, 1 - angle)), angle, (i / IRIS_SIDES) * Math.PI * 2)));
  const edge = Math.cos(0.5) * EYE_RADIUS;
  form.sheet({
    rings,
    color: paintEye,
    fabric: "gloss",
    bind: ([x, y, z]) => ["eyes", pupil, Math.min(1, Math.max(0, ((x - center[0]) * gaze[0] + (y - center[1]) * gaze[1] + (z - center[2]) * gaze[2] - edge * 0.93) / (edge * 0.08)))],
  });
  for (const [aside, tall, size, color] of [[0.24, 0.24, 0.15, 0xffffff], [-0.26, -0.26, 0.07, 0xf6f3d6]] as const) {
    const axis = unit([gaze[0] + aside, tall, 1]);
    form.sheet({ rings: [0, 0.6, 1].map((share): Ring => Array.from({ length: 8 }, (_, i) => onEye(EYE_RADIUS * 1.024, size * share, (i / 8) * Math.PI * 2, axis))), color, fabric: "glow", bind: rigid("eyes") });
  }
  const lid = (arch: number, sizes: readonly number[], lifts: readonly number[], bone: CatBone) => {
    const rows = sizes.map((size, row): Ring =>
      spread(17, (share): Vec => {
        const across = mix(-1, 1, share);
        const [around, lift] = [across * LID.reach, lidLine(across, arch) + lifts[row]!];
        return along(center, [side * Math.sin(around), Math.cos(around) * Math.sin(lift), Math.cos(around) * Math.cos(lift)], EYE_RADIUS * size);
      }),
    );
    form.sheet({ rings: rows, color: (ring, column) => (ring < 3 ? RIM : blend(calico(rows[3]![column]!, gaze), LID_SHADE, 0.12)), fabric: "hair", bind: rigid(bone), isOpen: true });
  };
  lid(LID.upper, [0.99, 1.03, 1.036, 1.036, 1.036, 1.036, 1.036, 1.036, 1.036, 1.036], [-0.02, -0.03, 0.02, 0.06, 0.4, 0.7, 1, 1.4, 1.9, 2.5], "lids");
  lid(-LID.lower, [0.99, 1.045, 1.055, 1.05, 1.03, 0.98], [0.03, 0.02, -0.07, -0.13, -0.5, -1.1], "head");
}

function sewNose(form: Form<CatBone>): void {
  form.ball(onHead([0, 0.0212, 0.1075]), [0.0112, 0.0078, 0.0085], 7, 14, { color: NOSE, fabric: "gloss", bind: rigid("head") }, ([x, y]) => 1 - 0.55 * Math.max(0, 0.35 - y) ** 0.8 * Math.abs(x) - 0.1 * Math.max(0, y));
  for (const side of [1, -1]) {
    const nostril = onHead([side * 0.0052, 0.0188, 0.1145]);
    form.tube([along(nostril, [side, 0.35, -0.5], -0.0016), nostril, along(nostril, [side, 0.7, -0.9], 0.0022)], [0.0008, 0.0012, 0.0004], 5, { color: NOSTRIL, bind: rigid("head") });
  }
}

function sewMouth(form: Form<CatBone>): void {
  const paint: Omit<Sheet<CatBone>, "rings"> = { color: MOUTH, bind: rigid("head") };
  const line = (spots: readonly Vec[], radii: readonly number[]) => {
    const hits = spots.map((spot) => settle(onHead(spot), 0.0001));
    form.tube(hits.map(({ point }) => point), radii, 4, paint, 0.6, hits.map(({ out }) => out));
  };
  line([[0, 0.0155, 0.115], [0, 0.0105, 0.115], [0, 0.0045, 0.112]], [0.0006, 0.0007, 0.0007]);
  for (const side of [1, -1]) {
    line([[0, 0.0045, 0.112], [side * 0.005, 0.0002, 0.112], [side * 0.011, -0.0022, 0.109], [side * 0.0175, -0.0024, 0.103], [side * 0.0235, 0.0002, 0.096]], [0.0007, 0.0008, 0.0007, 0.0006, 0.0002]);
    const hair = (root: Vec, toward: Vec, long: number, thick: number) => {
      const { point, out } = settle(onHead(root), -0.0006);
      const way = unit(along(toward, out, 0.45));
      form.tube([0, 0.35, 0.7, 1].map((share) => along(along(point, way, long * share), [0, 1, 0.4], -0.2 * long * share * share)), [thick, thick * 0.85, thick * 0.6, thick * 0.25], 3, { color: WHISKER, bind: rigid("head") });
    };
    for (const [row, [rise, sweep]] of ([[0.34, 0.1], [0.12, 0.02], [-0.1, -0.06], [-0.3, -0.14]] as const).entries()) {
      for (const [column, long] of [0.072, 0.056].entries()) {
        const root: Vec = [side * (0.018 + column * 0.0055 - row * 0.0008), 0.0165 - row * 0.0036, 0.108 - column * 0.004];
        if (column === 0 || row === 1 || row === 2) hair(root, [side, rise, sweep - column * 0.2], long * (1 - Math.abs(row - 1.3) * 0.1), 0.00055);
        const { point, out } = settle(onHead(root), 0.0001);
        form.tube([along(point, out, -0.0005), along(point, out, 0.0002)], [0.0009, 0.0007], 4, { color: 0xb99f92, bind: rigid("head") });
      }
    }
    for (const [aside, rise, long] of [[0.02, 0.9, 0.034], [0.03, 0.6, 0.028]] as const) hair([side * aside, 0.054, 0.08], [side * 0.3, rise * 0.7, 0], long, 0.0004);
  }
}

export function sewFace(form: Form<CatBone>): void {
  sewNose(form);
  sewMouth(form);
  for (const flank of FLANKS) sewEye(form, flank, flank === "left" ? 1 : -1);
}
