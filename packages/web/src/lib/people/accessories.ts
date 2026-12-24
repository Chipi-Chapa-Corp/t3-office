import type { Look } from "@t3-office/protocol";
import { type Vec, blend, cross, mix, unit } from "../world/sculptor.ts";
import { type Body, SIDES, steps, torsoBind, turns } from "./anatomy.ts";
import { type Form, type Ring, type Sheet, collapse, rigid } from "./form.ts";
import { makeHeadphones } from "./headphones.ts";
import { BACKPACK, type Paint, Tailor, outermostCut, topOfBackpack } from "./tailor.ts";

const BRASS = 0xd9b45c;

interface Box {
  readonly center: Vec;
  readonly half: Vec;
  readonly turn: number;
}

function squircle(value: number, power: number): number {
  return Math.sign(value) * Math.abs(value) ** power;
}

function makeBox(form: Form, { center, half, turn }: Box, paint: Omit<Sheet, "rings">): void {
  const [cos, sin] = [Math.cos(turn), Math.sin(turn)];
  const rings = steps(-1, 1, 8).map((t): Ring => {
    const up = squircle(Math.sin((t * Math.PI) / 2), 0.6);
    const round = Math.max(0.001, Math.cos((t * Math.PI) / 2)) ** 0.34;
    return turns(20).map((a): Vec => {
      const [x, z] = [squircle(Math.sin(a), 0.5) * half[0] * round, squircle(Math.cos(a), 0.62) * half[2] * round];
      return [center[0] + x * cos + z * sin, center[1] + up * half[1], center[2] - x * sin + z * cos];
    });
  });
  form.sheet({ ...paint, rings: [collapse(rings[0]!), ...rings, collapse(rings.at(-1)!)] });
}

function makeScarf(tailor: Tailor): void {
  const { form, body } = tailor;
  const { scarfColor } = body.look;
  const paint: Paint = { color: scarfColor, fabric: "knit", bind: torsoBind };
  tailor.collarBand(0.086, 1.352, 0.027, 0.0235, paint, 0.01);
  tailor.collarBand(0.0885, 1.331, 0.022, 0.0225, { ...paint, color: blend(scarfColor, 0x10131c, 0.05) }, 0.016);
  for (const [x, end, lift] of [[0.056, 1.055, 0.0135], [0.022, 1.13, 0.0095]] as const) {
    tailor.strip([[x, 1.325], [x + 0.004, end]], 0.0275, lift, { ...paint, color: blend(scarfColor, 0x10131c, lift > 0.01 ? 0 : 0.07) });
    for (const across of [-0.018, -0.006, 0.006, 0.018]) tailor.strip([[x + 0.004 + across, end + 0.004], [x + 0.005 + across, end - 0.024]], 0.0042, 0.007, paint);
  }
}

function makeBackpack(tailor: Tailor): void {
  const { form, body, cut } = tailor;
  const { look } = body;
  const top = topOfBackpack(look);
  const [middle, tall] = [(BACKPACK.low + top) / 2, (top - BACKPACK.low) / 2];
  const back = Math.min(...steps(BACKPACK.low, top, 6).map((height) => body.torso(height, cut.ease(height), Math.PI)[2]));
  const paint: Paint & { readonly color: number } = { color: look.bagColor, bind: rigid("spine") };
  const [dark, light] = [blend(look.bagColor, 0x10131c, 0.22), blend(look.bagColor, 0xffffff, 0.12)];
  makeBox(form, { center: [0, middle, back - BACKPACK.deep / 2 + 0.006], half: [BACKPACK.wide, tall, BACKPACK.deep / 2], turn: 0 }, paint);
  makeBox(form, { center: [0, BACKPACK.low + tall * 0.62, back - BACKPACK.deep], half: [BACKPACK.wide * 0.76, tall * 0.48, 0.026], turn: 0 }, { ...paint, color: light });
  const zip = steps(-1, 1, 10).map((t): Vec => [t * BACKPACK.wide * 0.62, BACKPACK.low + tall * 0.88, back - BACKPACK.deep - 0.026]);
  form.tube(zip, zip.map(() => 0.0034), 6, { ...paint, color: dark });
  form.tube([[0, BACKPACK.low + tall * 0.87, back - BACKPACK.deep - 0.029], [0, BACKPACK.low + tall * 0.72, back - BACKPACK.deep - 0.03]], [0.0042, 0.0032], 6, { ...paint, color: BRASS, fabric: "gloss" });
  const handle = steps(0, Math.PI, 8).map((a): Vec => [Math.cos(a) * 0.026, top - 0.004 + Math.sin(a) * 0.024, back - BACKPACK.deep * 0.3]);
  form.tube(handle, handle.map(() => 0.0052), 6, { ...paint, color: dark });
  const strap: Paint = { color: dark, bind: torsoBind };
  for (const side of SIDES) {
    tailor.strap(side * 0.104, 1.03, top - 0.035, 0.0165, 0.0065, strap);
    const under = steps(0.62, Math.PI - 0.62, 12).map((turn) => body.torso(1.03 - 0.055 * Math.sin((turn - 0.62) / 1.9 * (Math.PI / 2)), cut.ease(1) + 0.002, turn)).map(([x, y, z]): Vec => [side * x, y, z]);
    form.tube(under, under.map(() => 0.0075), 6, strap, 0.4, under.map(([x, , z]) => unit([x, 0, z])));
  }
}

function makeSatchel(tailor: Tailor): void {
  const { form, body, cut } = tailor;
  const { bagColor } = body.look;
  const turn = -2.35;
  const [x, , z] = body.torso(0.86, cut.ease(0.86) + 0.027, turn);
  const paint: Paint & { readonly color: number } = { color: bagColor, bind: rigid("body") };
  makeBox(form, { center: [x, 0.835, z], half: [0.082, 0.058, 0.027], turn }, paint);
  const [out, side]: readonly [Vec, Vec] = [[Math.sin(turn), 0, Math.cos(turn)], [Math.cos(turn), 0, -Math.sin(turn)]];
  const at = (across: number, height: number, away: number): Vec => [x + side[0] * across + out[0] * away, height, z + side[2] * across + out[2] * away];
  const flap = ([[0.893, 0.004], [0.8935, 0.02], [0.888, 0.0295], [0.862, 0.031], [0.842, 0.031], [0.838, 0.026]] as const).map(([height, away]) => steps(-0.079, 0.079, 10).map((across) => at(across, height, away)));
  form.sheet({ ...paint, color: blend(bagColor, 0x10131c, 0.14), rings: flap, isOpen: true });
  form.tube([at(0, 0.852, 0.031), at(0, 0.852, 0.036)], [0.0085, 0.0085], 10, { ...paint, color: BRASS, fabric: "gloss" });
  const strap: Paint = { color: blend(bagColor, 0x10131c, 0.24), bind: torsoBind };
  const [shoulder, hip] = [0.1, -0.142];
  tailor.strap(shoulder, 1.2, 1.2, 0.0115, 0.0052, strap);
  for (const [low, isBack] of [[0.93, false], [0.905, true]] as const) {
    const end = isBack ? hip + 0.03 : hip - 0.012;
    const path = steps(0, 1, 9).map((t) => [mix(shoulder, end, t * t), mix(mix(1.205, 1.1, t), mix(1.1, low, t), t)] as const);
    tailor.strip(path, 0.0115, 0.0052, strap, isBack);
  }
  const round = steps(-1.05, turn + 0.25, 8).map((a, i) => body.torso(0.93 - 0.028 * (i / 8), cut.ease(0.92) + 0.0015, a));
  form.tube(round, round.map(() => 0.0115), 6, strap, 0.45, round.map(([px, , pz]) => unit([px, 0, pz])));
}

type Outline = readonly (readonly [number, number])[];

const PINS: Readonly<Record<Exclude<Look["pin"], "none">, { readonly color: number; readonly outline: Outline }>> = {
  star: { color: 0xe2a63d, outline: turns(10).map((a, i) => [Math.sin(a) * (i % 2 ? 0.0095 : 0.02), Math.cos(a) * (i % 2 ? 0.0095 : 0.02)] as const) },
  heart: { color: 0xd4504a, outline: turns(22).map((a) => [Math.sin(a) ** 3 * 0.0175, (13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a)) * 0.00108] as const) },
  smile: { color: 0xf2c744, outline: turns(18).map((a) => [Math.sin(a) * 0.0175, Math.cos(a) * 0.0175] as const) },
  leaf: { color: 0x5c8468, outline: turns(18).map((a) => [Math.sin(a) * 0.0105 * (0.6 + 0.4 * Math.cos(a / 2) ** 2), Math.cos(a) * 0.02] as const) },
};

function makePin(tailor: Tailor): void {
  const { form, body } = tailor;
  const { pin } = body.look;
  if (pin === "none") return;
  const { point, out } = tailor.spotOn(-0.066, 1.158);
  const right = unit(cross([0, 1, 0], out));
  const up = cross(out, right);
  const at = ([x, y]: readonly [number, number], scale: number, lift: number): Vec =>
    [0, 1, 2].map((axis) => point[axis]! + right[axis]! * x * scale + up[axis]! * y * scale + out[axis]! * lift) as [number, number, number];
  const { color, outline } = PINS[pin];
  const plate = ([[1.1, 0], [1.1, 0.0062], [1, 0.0078], [0.9, 0.0088]] as const).map(([scale, lift]) => outline.map((spot) => at(spot, scale, lift)));
  form.sheet({ rings: [...plate, collapse(plate.at(-1)!)], color: [blend(color, 0x10131c, 0.35), blend(color, 0x10131c, 0.35), color, color], fabric: "gloss", bind: torsoBind });
  if (pin !== "smile") return;
  const ink = { color: 0x22252c, bind: torsoBind };
  for (const side of SIDES) form.tube([at([side * 0.0058, 0.005], 1, 0.008), at([side * 0.0058, 0.005], 1, 0.0098)], [0.0023, 0.0023], 6, ink);
  const mouth = steps(-1, 1, 6).map((t) => at([t * 0.0085, mix(-0.0085, -0.003, t * t)], 1, 0.009));
  form.tube(mouth, mouth.map(() => 0.0015), 5, ink);
}

export function makeExtras(form: Form, body: Body, hasHat: boolean): void {
  const { look } = body;
  const tailor = new Tailor(form, body, { color: look.outerColor, fabric: "cloth", bind: torsoBind }, outermostCut(look));
  if (look.scarf !== "none") makeScarf(tailor);
  if (look.bag === "backpack") makeBackpack(tailor);
  if (look.bag === "satchel") makeSatchel(tailor);
  makePin(tailor);
  makeHeadphones(form, body, hasHat);
}
