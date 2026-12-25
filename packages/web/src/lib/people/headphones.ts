import { type Vec, blend, mix } from "../world/sculptor.ts";
import { type Body, NECK_BASE, SIDES, steps, torsoBind } from "./anatomy.ts";
import { type Bind, type Form, rigid, smooth } from "./form.ts";

const [BAND_BACK, EAR_HEIGHT, EAR_OUT] = [-0.012, 0.101, 0.119];
const [WIDE, TALL] = [0.134, 0.166];
const GROOVE = 0.0085;

export function pressUnderHeadphones(point: Vec): Vec {
  const [x, y, z] = point;
  const rise = y - NECK_BASE - EAR_HEIGHT;
  const reach = Math.hypot(x / (WIDE - GROOVE), Math.max(0, rise) / (TALL - GROOVE));
  const alongBand = rise > 0 && reach > 1 ? smooth(0.034, 0.016, Math.abs(z - BAND_BACK)) : 0;
  const share = mix(1, 1 / Math.max(1, reach), alongBand);
  const underCup = smooth(0.056, 0.042, Math.hypot(rise, z - BAND_BACK));
  const flat = x * share;
  const held = Math.sign(x) * Math.min(Math.abs(flat), EAR_OUT);
  return [mix(flat, held, underCup), y + rise * (share - 1), z];
}

function makePair(form: Form, color: number, band: readonly Vec[], cups: readonly { readonly center: Vec; readonly out: Vec }[], bind: Bind | ((point: Vec) => Bind)): void {
  const across = band.map((): Vec => [0, 0, 1]);
  form.tube(band, band.map(() => 0.0125), 8, { color, fabric: "gloss", bind }, 0.42, band.map((_, i) => outOf(band, i)));
  for (const { center, out } of cups) {
    const at = (away: number): Vec => [center[0] + out[0] * away, center[1] + out[1] * away, center[2] + out[2] * away];
    form.tube([at(0), at(0.004), at(0.017), at(0.0205)], [0.031, 0.036, 0.036, 0.031], 18, { color: blend(color, 0x10131c, 0.55), bind }, 1, across.slice(0, 4));
    form.tube([at(0.0185), at(0.021), at(0.031), at(0.0345)], [0.033, 0.0345, 0.032, 0.025], 18, { color, fabric: "gloss", bind }, 1, across.slice(0, 4));
  }
}

function outOf(band: readonly Vec[], i: number): Vec {
  const [before, after] = [band[Math.max(0, i - 1)]!, band[Math.min(band.length - 1, i + 1)]!];
  const [x, y, z] = [after[0] - before[0], after[1] - before[1], after[2] - before[2]];
  const length = Math.hypot(x, y, z);
  return Math.abs(z) > 0.6 * length || Math.abs(y) < 0.05 * length ? [0, 1, 0.001] : [y / length, -x / length, z / length];
}

export function makeHeadphones(form: Form, body: Body, isAroundNeck: boolean): void {
  const { headphones, headphonesColor } = body.look;
  if (headphones === "none") return;
  if (isAroundNeck) {
    const band = steps(-1, 1, 20).map((t): Vec => {
      const turn = Math.PI + t * 2.2;
      return [Math.sin(turn) * 0.112, 1.352 - 0.03 * Math.abs(t) ** 3, Math.cos(turn) * 0.112 - 0.012];
    });
    const cups = SIDES.map((side) => ({ center: [side * 0.074, 1.306, 0.082] as Vec, out: [side * 0.35, 0.2, 0.915] as Vec }));
    makePair(form, headphonesColor, band, cups, torsoBind);
    return;
  }
  const band = steps(-1, 1, 24).map((t): Vec => [Math.sin((t * Math.PI) / 2) * WIDE, NECK_BASE + EAR_HEIGHT + Math.cos((t * Math.PI) / 2) * TALL, BAND_BACK]);
  const cups = SIDES.map((side) => ({ center: [side * EAR_OUT, NECK_BASE + EAR_HEIGHT, BAND_BACK] as Vec, out: [side, 0, 0] as Vec }));
  makePair(form, headphonesColor, band, cups, rigid("head"));
}
