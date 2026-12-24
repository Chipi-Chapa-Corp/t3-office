import type { Look } from "@t3-office/protocol";
import { type Vec, blend, mix } from "../world/sculptor.ts";
import { type Body, SIDES, WRIST_DROP, steps, torsoBind, turns } from "./anatomy.ts";
import { type Form, collapse, profile, smooth } from "./form.ts";
import { COATS, type Coat, type Paint, Tailor, coatOf, makeSkirt, outermostCut, skirtBind } from "./tailor.ts";
import { makeHood } from "./tops.ts";

const QUILT = 0.058;
const BRASS = 0xd9b45c;

const COVER = { to: 1.27, margin: 0.004, edge: 0.14 };
const OPENING = profile([[0.78, 0.2], [0.9, 0.16], [1.1, 0.19], [1.22, 0.3], [1.3, 0.5], [1.34, 0.72]]);

const COLLARS = [1.2, 1.226, 1.25, 1.272, 1.292, 1.308, 1.322, 1.336];

function flareOver({ top, bottom }: Look): number {
  if (top === "dress") return 0.118;
  return bottom === "skirt" ? 0.09 : 0.034;
}

function quilted(position: number): number {
  return 0.0085 * Math.sqrt(Math.abs(Math.sin((position / QUILT) * Math.PI)));
}

const MAKERS: Readonly<Record<Coat, (tailor: Tailor) => void>> = {
  denim(tailor) {
    const { body, cut } = tailor;
    const gap = OPENING;
    tailor.shell(gap, [...steps(cut.hem, 1.17, 11), ...COLLARS]);
    tailor.shell(gap, [cut.hem - 0.004, cut.hem + 0.001, cut.hem + 0.032, cut.hem + 0.036], 0.0025, tailor.shade(0.08));
    const stitch = { color: blend(tailor.cloth.color, 0xf0d9a8, 0.5), bind: torsoBind };
    for (const side of SIDES) {
      const edge = (inset: number) => steps(0.835, 1.25, 9).map((height) => [side * (body.torso(height, cut.ease(height), gap(height)[0]!)[0] + inset), height] as const);
      tailor.strip(edge(0.0125), 0.0125, 0.003, tailor.trim(0.06));
      tailor.strip(edge(0.028), 0.0014, 0.0014, stitch);
      tailor.strip([[side * 0.075, 1.172], [side * 0.142, 1.172]], 0.0125, 0.0045, tailor.trim(0.1));
      tailor.button(side * 0.108, 1.168, 0.0062, BRASS, 0.0065);
      tailor.sleeve(side, WRIST_DROP - 0.042, 0.004);
      tailor.cuff(side, WRIST_DROP - 0.05, WRIST_DROP - 0.012, cut.sleeveEase + 0.0015, false, tailor.shade(0.08));
    }
    for (const [height, x] of edgeButtons(body, cut.ease, gap)) tailor.button(x, height, 0.0062, BRASS, 0.005);
    if (body.look.top !== "hoodie") tailor.foldedCollar(0.0865, 0.62, 1.35);
  },
  puffer(tailor) {
    const { form, body, cut, cloth } = tailor;
    const columns = turns(36);
    const heights = [...steps(cut.hem, 1.265, 40), 1.285, 1.303, 1.318, 1.332];
    const row = (height: number, ease: number) => columns.map((turn) => body.torso(height, ease, turn));
    const rows = heights.map((height) => row(height, cut.ease(height) - 0.004 + quilted(height - cut.hem) * smooth(1.33, 1.26, height)));
    form.sheet({ ...cloth, bind: torsoBind, rings: [row(cut.hem + 0.03, cut.ease(cut.hem) - 0.014), row(cut.hem + 0.002, cut.ease(cut.hem) - 0.01), ...rows] });
    tailor.ribs(cut.hem - 0.018, cut.hem + 0.006, cut.ease(cut.hem) - 0.006);
    tailor.strip([[0, cut.hem + 0.004], [0, 1.3]], 0.0062, 0.0115, { color: tailor.shade(0.45), bind: torsoBind });
    for (const side of SIDES) {
      const drops = steps(0.012, WRIST_DROP - 0.03, 34);
      const sleeve = [-0.034, -0.03, -0.02, -0.006, ...drops].map((drop) => turns(16).map((turn) => body.arm(side, drop, cut.sleeveEase - 0.004 + quilted(drop) * smooth(-0.02, 0.03, drop), turn)));
      const arm = tailor.armPaint(side);
      form.sheet({ ...arm, rings: [collapse(sleeve[0]!), ...sleeve, ...[0.032, 0.06].map((up) => turns(16).map((turn) => body.arm(side, WRIST_DROP - up, cut.sleeveEase - 0.012, turn)))] });
      tailor.cuff(side, WRIST_DROP - 0.034, WRIST_DROP - 0.008, cut.sleeveEase - 0.008, true);
      tailor.strip([[side * 0.15, 0.885], [side * 0.112, 0.975]], 0.0055, 0.0105, { color: tailor.shade(0.4), bind: torsoBind });
    }
    if (body.look.top === "hoodie") return;
    for (const [height, tall] of [[1.34, 0.017], [1.368, 0.016]] as const) tailor.collarBand(0.0815, height, tall, 0.0155, { ...cloth, bind: torsoBind }, 0.008);
  },
  raincoat(tailor) {
    const { form, body, cut, cloth } = tailor;
    const waist = 0.9;
    tailor.bodice({ from: waist - 0.012 });
    const surface = makeSkirt(form, body, cloth, { hem: cut.hem, flare: flareOver(body.look), waist: waist + 0.012, opens: 0.86, ease: cut.ease(waist) + 0.0015, pleats: 0 });
    const flap = { color: tailor.shade(0.08), fabric: cloth.fabric!, bind: torsoBind };
    tailor.strip([[0, waist], [0, 1.3]], 0.0155, 0.0045, flap);
    const down = steps(waist + 0.01, cut.hem + 0.006, 9).map((height) => surface(0, height, 0.0015));
    form.tube(down, down.map(() => 0.0155), 6, { ...flap, bind: skirtBind }, 0.28, down.map((): Vec => [0, 0, 1]));
    for (const height of [0.93, 1.02, 1.11, 1.2]) tailor.button(0, height, 0.0082, tailor.shade(0.5), 0.0075);
    makeHood(tailor);
    for (const side of SIDES) {
      tailor.sleeve(side, WRIST_DROP - 0.014, 0.003);
      tailor.cuff(side, WRIST_DROP - 0.05, WRIST_DROP - 0.038, cut.sleeveEase + 0.003, false, tailor.shade(0.1));
      tailor.strip([[side * 0.075, 0.945], [side * 0.142, 0.945]], 0.0135, 0.005, flap);
    }
  },
};

function edgeButtons(body: Body, ease: (height: number) => number, gap: (height: number) => number[]): readonly (readonly [number, number])[] {
  return [0.87, 0.95, 1.03, 1.11, 1.19].map((height) => [height, -body.torso(height, ease(height), gap(height)[0]!)[0] - 0.0125]);
}

function makeApron(form: Form, body: Body): void {
  const { look } = body;
  const cut = outermostCut(look);
  const paint: Paint & { readonly color: number } = { color: look.outerColor, fabric: "cloth", bind: torsoBind };
  const tailor = new Tailor(form, body, paint, cut);
  const [low, high, reach] = [0.945, 1.165, 1.12];
  const row = (height: number, lift: number) => {
    const wide = mix(reach, 0.5, smooth(0.96, 1.1, height));
    return turns(19, -wide, wide).map((turn) => body.torso(height, cut.ease(height) + lift, turn));
  };
  const heights = steps(low, high, 9);
  form.sheet({ ...paint, rings: [...heights.map((height) => row(height, 0)), row(high, -0.004)], isOpen: true });
  makeSkirt(form, body, paint, { hem: 0.545, flare: flareOver(look), waist: low + 0.004, opens: 0.86, ease: cut.ease(low) + 0.007, pleats: 0, reach });
  const band = tailor.trim(0.14);
  const belt = ([[low - 0.009, -0.004], [low - 0.009, 0.0022], [low + 0.011, 0.0022], [low + 0.011, -0.004]] as const).map(([height, lift]) => turns(40).map((turn) => body.torso(height, cut.ease(height) + lift, turn)));
  form.sheet({ ...band, rings: belt });
  const knot = body.torso(low, cut.ease(low) + 0.006, Math.PI);
  for (const side of SIDES) {
    tailor.strap(side * 0.07, high - 0.012, low, 0.0095, 0.0032, band);
    tailor.strip([[side * 0.052, 1.045], [side * 0.052, 1.0], [0, 0.994]], 0.002, 0.0016, tailor.trim(0.3));
    form.tube([knot, [side * 0.03, low + 0.02, knot[2] - 0.006], [side * 0.052, low + 0.004, knot[2] - 0.004], [side * 0.028, low - 0.012, knot[2] - 0.004], knot], [0.004, 0.006, 0.0065, 0.006, 0.004], 6, band);
    form.tube([knot, [side * 0.018, low - 0.045, knot[2] - 0.01], [side * 0.026, low - 0.09, knot[2] - 0.008]], [0.0045, 0.0062, 0.0062], 6, band);
  }
}

export function coverOf(body: Body): (point: Vec) => boolean {
  const coat = coatOf(body.look);
  if (coat === null) return () => false;
  const { ease } = outermostCut(body.look);
  return ([x, height, z]) => {
    if (height < COATS[coat].covers || height > COVER.to) return false;
    const around = Math.atan2(Math.abs(x), z);
    let [low, high] = [0, Math.PI];
    for (let i = 0; i < 10; i += 1) {
      const middle = (low + high) / 2;
      const [wide, , deep] = body.torso(height, ease(height), middle);
      if (Math.atan2(wide, deep) < around) low = middle;
      else high = middle;
    }
    const [wide, , deep] = body.torso(height, ease(height), low);
    const isBehindEdge = coat !== "denim" || low > OPENING(height)[0]! + COVER.edge;
    return isBehindEdge && Math.hypot(x, z) < Math.hypot(wide, deep) - COVER.margin;
  };
}

export function makeCoat(form: Form, body: Body): void {
  const { look } = body;
  if (look.outer === "apron") makeApron(form, body);
  const coat = coatOf(look);
  if (coat === null) return;
  const fabric = coat === "denim" ? "denim" : coat === "raincoat" ? "gloss" : "cloth";
  MAKERS[coat](new Tailor(form, body, { color: look.outerColor, fabric, bind: torsoBind }, outermostCut(look)));
}
