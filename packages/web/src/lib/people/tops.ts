import type { Look } from "@t3-office/protocol";
import { type Vec, along, blend, mix, unit } from "../world/sculptor.ts";
import { type Body, SIDES, type Side, WRIST_DROP, armBind, fingersOf, handOf, steps, torsoBind, turns } from "./anatomy.ts";
import { type Bind, type Fabric, type Form, type Ring, type Sheet, collapse, profile, rigid, smooth } from "./form.ts";

type Paint = Omit<Sheet, "rings">;

const SLEEVELESS_ARM = 0.03;
const FOLD = 0.0065;

interface Cut {
  readonly hem: number;
  readonly ease: (height: number) => number;
  readonly sleeve: number;
  readonly sleeveEase: number;
}

const CUTS: Readonly<Record<Look["top"], Cut>> = {
  tee: { hem: 0.775, ease: (height) => mix(0.016, 0.0065, smooth(0.86, 1.2, height)), sleeve: 0.175, sleeveEase: 0.0095 },
  shirt: { hem: 0.768, ease: (height) => mix(0.019, 0.0085, smooth(0.86, 1.2, height)), sleeve: WRIST_DROP - 0.012, sleeveEase: 0.0085 },
  hoodie: { hem: 0.83, ease: (height) => mix(0.021, 0.0165, smooth(0.9, 1.2, height)), sleeve: 0.425, sleeveEase: 0.0125 },
  knit: { hem: 0.82, ease: (height) => mix(0.02, 0.0165, smooth(0.9, 1.2, height)), sleeve: 0.425, sleeveEase: 0.0125 },
  blazer: { hem: 0.735, ease: (height) => mix(0.029, 0.0185, smooth(0.86, 1.15, height)), sleeve: WRIST_DROP - 0.02, sleeveEase: 0.0135 },
  dress: { hem: 0.9, ease: (height) => mix(0.008, 0.0065, smooth(0.92, 1.2, height)), sleeve: 0.11, sleeveEase: 0.009 },
};

export function hemOf(top: Look["top"]): number {
  return Math.min(CUTS[top].hem, 0.777);
}

const HOOD = profile([[1.14, 0.12], [1.172, 0.158], [1.205, 0.169], [1.25, 0.163], [1.292, 0.144], [1.328, 0.118], [1.36, 0.086]]);

export function reachBehind(body: Body, height: number): number {
  const { top } = body.look;
  const back = -body.torso(height, CUTS[top].ease(height), Math.PI)[2];
  const collar = top === "hoodie" ? 0 : 0.016 * smooth(1.26, 1.31, height);
  return Math.max(height < 1.34 ? back + collar : 0.066, top === "hoodie" && height > 1.14 && height < 1.4 ? HOOD(height)[0]! : 0);
}

function placeOn(body: Body, ease: (height: number) => number, x: number, height: number, isBack: boolean): { readonly point: Vec; readonly out: Vec } {
  let [low, high] = [0, Math.PI / 2];
  for (let i = 0; i < 18; i += 1) {
    const middle = (low + high) / 2;
    if (body.torso(height, ease(height), middle)[0] < Math.abs(x)) low = middle;
    else high = middle;
  }
  const at = (turn: number, y: number) => body.torso(y, ease(y), isBack ? Math.PI - turn : turn);
  const point = at(low, height);
  const [side, up] = [at(low + 0.03, height), at(low, height + 0.01)];
  const flat = unit([(side[2] - point[2]) * (isBack ? 1 : -1), 0, (side[0] - point[0]) * (isBack ? -1 : 1)]);
  const out = unit([Math.abs(flat[0]) * Math.sign(x), -(up[2] - point[2]) / 0.01 * (isBack ? -1 : 1), flat[2]]);
  return { point: [point[0] * (x < 0 ? -1 : 1), height, point[2]], out };
}

class Tailor {
  readonly cut: Cut;
  readonly body: Body;
  readonly fabric: Fabric;

  constructor(
    readonly form: Form,
    body: Body,
    readonly cloth: Paint & { readonly color: number },
  ) {
    this.body = body;
    this.cut = CUTS[body.look.top];
    this.fabric = cloth.fabric!;
  }

  shade(share: number): number {
    return blend(this.cloth.color, 0x10131c, share);
  }

  trim(share = 0.1): Paint & { readonly color: number } {
    return { color: this.shade(share), bind: torsoBind };
  }

  bodice(options: { readonly from?: number; readonly to?: number; readonly slack?: number; readonly neck?: number } = {}): void {
    const { from = this.cut.hem, to = 1.334, slack = 0, neck = 0 } = options;
    const columns = turns(40);
    const { ease } = this.cut;
    const heights = [...steps(from, 0.99, 8), ...steps(0.99, 1.17, 5).slice(1), 1.2, 1.226, 1.25, 1.272, 1.292, 1.308, 1.322, to];
    const rows = heights.map((height) =>
      columns.map((turn) => {
        const crumple = slack * Math.exp(-(((height - from - 0.05) / 0.045) ** 2)) * Math.sin(turn * 8 + height * 40) * Math.abs(Math.sin(turn));
        const dip = neck * Math.max(0, Math.cos(turn)) ** 3 * smooth(1.27, to, height);
        return this.body.torso(height - dip, ease(height) + crumple, turn);
      }),
    );
    const inside = [columns.map((turn) => this.body.torso(from + 0.03, ease(from) - FOLD * 1.4, turn)), columns.map((turn) => this.body.torso(from + 0.001, ease(from) - FOLD, turn))];
    this.form.sheet({ ...this.cloth, bind: torsoBind, rings: [...inside, ...rows] });
  }

  ribs(low: number, high: number, ease: number, color = this.shade(0.07)): void {
    const columns = turns(84);
    const rows = ([[low + 0.02, ease - 0.012], [low, ease - 0.006], [low + 0.004, ease], [high - 0.006, ease], [high, ease - 0.006]] as const).map(([height, slack]) =>
      columns.map((turn, i) => this.body.torso(height, slack + (i % 2) * 0.0026, turn)),
    );
    this.form.sheet({ color, bind: torsoBind, rings: rows });
  }

  collarBand(radius: number, height: number, tall: number, thick: number, paint: Paint, dip = 0.014): void {
    const loop = turns(30).map((turn): Vec => [Math.sin(turn) * radius, height - dip * Math.cos(turn), Math.cos(turn) * radius * 0.94 - 0.008]);
    const rings = [...loop, loop[0]!].map((center, i): Ring => {
      const turn = (i / 30) * Math.PI * 2;
      return turns(8).map((a): Vec => [
        center[0] + Math.sin(turn) * Math.cos(a) * thick,
        center[1] + Math.sin(a) * tall,
        center[2] + Math.cos(turn) * Math.cos(a) * thick,
      ]);
    });
    this.form.sheet({ ...paint, rings });
  }

  sleeve(side: Side, end = this.cut.sleeve, gather = 0): void {
    const { body, form } = this;
    const { sleeveEase } = this.cut;
    const drops = [-0.034, -0.03, -0.02, -0.006, 0.014, 0.04, ...steps(0.075, Math.min(end, 0.2), end < 0.2 ? 3 : 4), ...(end > 0.2 ? [...steps(0.215, 0.3, 6), ...steps(0.32, end, 5)] : [])];
    const columns = turns(16);
    const rows = drops.map((drop) =>
      columns.map((turn) => {
        const elbow = 0.0035 * Math.exp(-(((drop - 0.255) / 0.04) ** 2)) * Math.sin(drop * 190 + Math.cos(turn) * 1.6);
        const wrist = gather * Math.exp(-(((drop - end + 0.035) / 0.034) ** 2)) * (1 + 0.55 * Math.sin(drop * 210 + Math.sin(turn) * 1.4));
        const flare = end < 0.2 ? 0.005 * smooth(0.02, end, drop) : 0;
        return body.arm(side, drop, sleeveEase + elbow + wrist + flare, turn);
      }),
    );
    const inside = [end - 0.001, end - 0.03].map((drop, i) => columns.map((turn) => body.arm(side, drop, (end < 0.2 ? sleeveEase + 0.005 : sleeveEase) - FOLD - i * 0.003, turn)));
    form.sheet({ ...this.cloth, bind: armBind(side, body), rings: [collapse(rows[0]!), ...rows, ...inside] });
  }

  cuff(side: Side, from: number, to: number, ease: number, isRibbed: boolean, color = this.shade(0.07)): void {
    const columns = turns(isRibbed ? 32 : 16);
    const rows = ([[from - 0.004, ease - 0.007], [from, ease], [to - 0.003, ease - 0.001], [to, ease - 0.004], [to - 0.02, ease - 0.008]] as const).map(([drop, slack]) =>
      columns.map((turn, i) => this.body.arm(side, drop, slack + (isRibbed ? (i % 2) * 0.0022 : 0), turn)),
    );
    this.form.sheet({ color, bind: armBind(side, this.body), rings: rows });
  }

  strip(path: readonly (readonly [number, number])[], width: number, lift: number, paint: Paint, isBack = false, taper = false): void {
    const dense = path.flatMap(([x, y], i) => {
      const next = path[i + 1];
      if (!next) return [[x, y] as const];
      const pieces = Math.max(1, Math.round(Math.hypot(next[0] - x, next[1] - y) / 0.028));
      return steps(0, 1, pieces).slice(0, -1).map((t) => [mix(x, next[0], t), mix(y, next[1], t)] as const);
    });
    const hits = dense.map(([x, y]) => placeOn(this.body, this.cut.ease, x, y, isBack));
    this.form.tube(
      hits.map(({ point, out }) => along(point, out, lift * 0.35)),
      hits.map((_, i) => width * (taper ? Math.sin(Math.PI * (0.12 + (0.76 * i) / (hits.length - 1))) : 1)),
      6,
      paint,
      lift / width,
      hits.map(({ out }) => out),
    );
  }

  button(x: number, height: number, size: number, color: number, lift = 0.004): void {
    const { point, out } = placeOn(this.body, this.cut.ease, x, height, false);
    this.form.tube([along(point, out, lift - 0.004), along(point, out, lift + 0.0015)], [size, size * 0.92], 10, { color, fabric: "gloss", bind: torsoBind }, 1, [[0, 1, 0], [0, 1, 0]]);
  }
}

function makeArms(form: Form, body: Body, from: number): void {
  const { skin } = body.look;
  for (const side of SIDES) {
    const paint: Paint = { color: skin, fabric: "skin", bind: armBind(side, body) };
    const drops = [...[-0.036, -0.022, 0, 0.03, 0.08, 0.13, 0.18, 0.22, 0.255, 0.29, 0.33, 0.37, 0.41].filter((drop) => drop > from - 0.045), WRIST_DROP - 0.012, WRIST_DROP + 0.004];
    form.sheet({ ...paint, rings: drops.map((drop) => turns(14).map((turn) => body.arm(side, drop, 0, turn))) });
    const hand = { ...paint, bind: rigid(side < 0 ? "leftElbow" : "rightElbow") };
    form.sheet({ ...hand, rings: handOf(body, side) });
    for (const { path, radii } of fingersOf(body, side)) form.tube(path, radii, 7, hand);
  }
}

function printMark(tailor: Tailor, paint: Paint): void {
  const [low, high] = [0.978, 1.118];
  const curl = [0, 35, 70, 105, 140, 180, 220, 245].map((degrees): [number, number] => {
    const a = (-degrees * Math.PI) / 180;
    return [-0.06 + 0.036 * Math.sin(a), 1.021 + 0.042 * Math.cos(a)];
  });
  const strokes: readonly (readonly (readonly [number, number])[])[] = [
    [[0.108, high], [0.012, high]],
    [[0.06, high], [0.06, low]],
    [[-0.018, high], [-0.092, high], [-0.052, 1.063], ...curl],
  ];
  for (const stroke of strokes) tailor.strip(stroke, 0.0125, 0.0035, paint, true);
}

function makeHood(tailor: Tailor): void {
  const { form, cloth, body } = tailor;
  const lining = body.look.topAccent;
  const collar = steps(-164, 164, 24).map((degrees): Ring => {
    const turn = (degrees * Math.PI) / 180;
    const behind = (1 + Math.cos(turn)) / 2;
    const center: Vec = [Math.sin(turn) * 0.092, 1.302 + 0.018 * behind - 0.012 * (1 - behind), -Math.cos(turn) * 0.084 - 0.004];
    const out: Vec = [Math.sin(turn), 0, -Math.cos(turn)];
    const [thick, tall] = [0.017 + 0.016 * behind, 0.03 + 0.022 * behind];
    return turns(10).map((a) => {
      const [across, up] = [Math.cos(a) * thick + 0.55 * behind * Math.sin(a) * tall, Math.sin(a) * tall];
      return [center[0] + out[0] * across, center[1] + up, center[2] + out[2] * across];
    });
  });
  form.sheet({ ...cloth, bind: torsoBind, rings: [collapse(collar[0]!), ...collar, collapse(collar.at(-1)!)] });
  const pouch = ([[1.158, 0.03, 0.012, 0.016, 0.128], [1.172, 0.068, 0.022, 0.03, 0.128], [1.205, 0.102, 0.034, 0.041, 0.126], [1.25, 0.12, 0.042, 0.043, 0.118], [1.292, 0.118, 0.046, 0.04, 0.102], [1.328, 0.096, 0.04, 0.032, 0.084], [1.346, 0.06, 0.022, 0.018, 0.074]] as const).map(
    ([height, wide, ahead, back, depth]) =>
      turns(18).map((turn): Vec => {
        const [s, c] = [Math.sin(turn), Math.cos(turn)];
        return [Math.sign(s) * Math.abs(s) ** 0.92 * wide, height, -depth + Math.sign(c) * Math.abs(c) ** 0.92 * (c > 0 ? ahead : back)];
      }),
  );
  form.sheet({ ...cloth, bind: torsoBind, rings: [collapse(pouch[0]!), ...pouch, collapse(pouch.at(-1)!)] });
  const mouth = ([[1.3, 0.082], [1.331, 0.08]] as const).map(([height, r]) => turns(16).map((turn): Vec => [Math.sin(turn) * r, height, Math.cos(turn) * r * 0.93 - 0.006]));
  form.sheet({ color: blend(lining, 0, 0.35), bind: torsoBind, rings: [...mouth, collapse(mouth[1]!)] });
  tailor.collarBand(0.063, 1.342, 0.011, 0.006, { color: 0xf5efe2, bind: torsoBind }, 0.003);
}

function buttonDown(tailor: Tailor): void {
  const { form, cut, body } = tailor;
  const trim = tailor.trim(0.06);
  tailor.strip([[0, cut.hem + 0.006], [0, 1.31]], 0.0135, 0.0035, trim);
  for (const height of [0.85, 0.93, 1.01, 1.09, 1.17, 1.25]) tailor.button(0, height, 0.0052, blend(body.look.topAccent, 0xffffff, 0.35), 0.0055);
  tailor.collarBand(0.066, 1.338, 0.017, 0.006, trim, 0.01);
  for (const side of SIDES) {
    const outline = steps(0, 1, 9).map((t) => {
      const turn = side * mix(0.1, Math.PI, t);
      const tip = Math.max(0, 1 - t * 3.4);
      return { turn, drop: mix(0.036, 0.03, t) + tip * 0.024, spread: mix(0.016, 0.02, t) };
    });
    const rows = [0, 0.35, 1, 1.02, 0.4].map((share, i) =>
      outline.map(({ turn, drop, spread }): Vec => {
        const r = 0.0705 + spread * smooth(0, 1, share) * 1.25 - (i > 2 ? 0.005 : 0) + (i === 1 ? 0.004 : 0);
        return [Math.sin(turn) * r, 1.353 - 0.01 * Math.cos(turn) - drop * share, Math.cos(turn) * r * 0.96 - 0.006 + 0.008 * share * Math.max(0, Math.cos(turn))];
      }),
    );
    form.sheet({ ...trim, color: tailor.shade(0.02), rings: rows, isOpen: true });
  }
}

function openFront(tailor: Tailor): void {
  const { form, body, cut, cloth } = tailor;
  const gap = profile([[0.73, 0.62], [0.8, 0.3], [0.88, 0.05], [0.96, 0.03], [1.05, 0.16], [1.15, 0.36], [1.25, 0.55], [1.31, 0.74], [1.34, 0.95]]);
  const heights = [...steps(cut.hem, 0.99, 9), ...steps(0.99, 1.17, 6).slice(1), 1.2, 1.226, 1.25, 1.272, 1.292, 1.308, 1.322, 1.338];
  const outline = (height: number, ease: number) => {
    const open = gap(height)[0]!;
    return turns(37, open, Math.PI * 2 - open).map((turn) => body.torso(height, ease, turn));
  };
  const outer = heights.map((height) => outline(height, cut.ease(height)));
  const inner = [...heights].reverse().map((height) => outline(height, cut.ease(height) - FOLD));
  form.sheet({ ...cloth, bind: torsoBind, rings: [...outer, ...inner, outer[0]!], isOpen: true });
  for (const side of SIDES) {
    const edge = heights.filter((height) => height > 0.93).map((height) => {
      const turn = side * gap(height)[0]!;
      const wide = 0.05 * smooth(0.935, 1.13, height) * (1 - 0.35 * smooth(1.24, 1.34, height));
      const reach = Math.max(0.12, body.torso(height, 0, Math.PI / 2)[0]);
      const spread = side * (wide / reach);
      const lift = cut.ease(height) + 0.0055;
      return [body.torso(height, lift - 0.007, turn), body.torso(height, lift + 0.001, turn - side * 0.012), body.torso(height, lift + 0.003, turn + spread * 0.5), body.torso(height, lift, turn + spread), body.torso(height, lift - 0.007, turn + spread * 1.02)];
    });
    form.sheet({ color: tailor.shade(0.09), bind: torsoBind, rings: edge, isOpen: true });
    const pocket: [number, number][] = [[side * 0.088, 0.885], [side * 0.152, 0.885]];
    tailor.strip(pocket, 0.011, 0.005, tailor.trim(0.09));
  }
  const nape = steps(-1, 1, 14).map((t): Ring => {
    const turn = Math.PI + t * 1.95;
    const center: Vec = [Math.sin(turn) * 0.078, 1.337 + 0.006 * Math.cos(turn), Math.cos(turn) * 0.074 - 0.012];
    return turns(8).map((a): Vec => [center[0] + Math.sin(turn) * (Math.cos(a) * 0.007 - Math.sin(a) * 0.007), center[1] + Math.sin(a) * 0.02, center[2] + Math.cos(turn) * (Math.cos(a) * 0.007 - Math.sin(a) * 0.007)]);
  });
  form.sheet({ color: tailor.shade(0.09), bind: torsoBind, rings: [collapse(nape[0]!), ...nape, collapse(nape.at(-1)!)] });
  for (const height of [0.905, 0.955]) tailor.button(-0.016, height, 0.0075, tailor.shade(0.45), 0.005);
}

function skirtBind(point: Vec): Bind {
  const [x, height, depth] = point;
  if (height > 0.835) return torsoBind(point);
  const hold = smooth(0.835, 0.7, height);
  const around = Math.atan2(depth, Math.abs(x));
  if (hold < 1) return ["body", depth > 0 ? "skirtFront" : "skirtBack", hold * smooth(0, 0.5, Math.abs(around))];
  return ["skirtBack", "skirtFront", smooth(-0.95, 0.75, around)];
}

export function makeSkirt(form: Form, body: Body, cloth: Paint, hem: number, flare: number, waist: number, opens: number, ease: number, pleats = 9): void {
  const columns = turns(48);
  const at = (height: number, slack: number) =>
    columns.map((turn): Vec => {
      const down = smooth(opens, hem, height) * 0.45 + 0.55 * Math.max(0, (opens - height) / (opens - hem));
      const base = body.torso(height > opens ? height : mix(opens, 0.86, smooth(opens, opens - 0.06, height)), ease + slack, turn, mix(0.84, 0.95, down));
      const wave = 0.016 * down * down * Math.cos(turn * pleats);
      const spread = 1 + (flare * down + wave) / 0.17;
      return [base[0] * spread, height, base[2] * (1 + (flare * 1.15 * down + wave) / 0.12)];
    });
  const heights = steps(waist, hem, 14);
  const rows = heights.map((height) => at(height, 0));
  const lining = [...heights].reverse().filter((height) => height < 0.8).map((height, i) => at(height + (i === 0 ? 0.001 : 0), -FOLD));
  form.sheet({ ...cloth, bind: skirtBind, rings: [...rows, ...lining] });
}

const MAKERS: Readonly<Record<Look["top"], (tailor: Tailor) => void>> = {
  tee(tailor) {
    tailor.bodice({ slack: 0.004, neck: 0.012 });
    tailor.collarBand(0.0665, 1.334, 0.0085, 0.0062, tailor.trim(0.1));
    for (const side of SIDES) tailor.sleeve(side);
  },
  shirt(tailor) {
    tailor.bodice({ slack: 0.004 });
    buttonDown(tailor);
    for (const side of SIDES) {
      tailor.sleeve(side, WRIST_DROP - 0.045, 0.004);
      tailor.cuff(side, WRIST_DROP - 0.05, WRIST_DROP - 0.004, 0.0115, false, tailor.shade(0.05));
    }
  },
  hoodie(tailor) {
    const { body } = tailor;
    tailor.bodice({ slack: 0.007 });
    tailor.ribs(0.77, 0.842, 0.0175);
    makeHood(tailor);
    const [dark, pale] = [tailor.shade(0.62), 0xf5efe2];
    tailor.strip([[0, 0.842], [0, 1.27]], 0.0055, 0.0042, { color: dark, bind: torsoBind });
    for (const side of SIDES) {
      const [length, eyelet] = [side < 0 ? 0.128 : 0.108, [side * 0.04, 1.292, 0.098] as Vec];
      const fall = ([[0.03, 0.004], [0.07, 0.006], [length, 0.003]] as const).map(([drop, sway]) => {
        const { point } = placeOn(body, tailor.cut.ease, side * (0.04 + sway), 1.292 - drop, false);
        return [point[0], point[1], point[2] + 0.006] as Vec;
      });
      tailor.form.tube([eyelet, ...fall], [0.0042, 0.0042, 0.0042, 0.0042], 6, { color: pale, bind: torsoBind });
      const tip = fall.at(-1)!;
      tailor.form.tube([[tip[0], tip[1] + 0.004, tip[2]], [tip[0], tip[1] - 0.02, tip[2]]], [0.0058, 0.0052], 6, { color: 0xcfd7e2, fabric: "gloss", bind: torsoBind });
      tailor.strip([[side * 0.146, 0.868], [side * 0.112, 0.99]], 0.0072, 0.005, { color: dark, bind: torsoBind });
      tailor.strip([[side * 0.1, 0.99], [side * 0.04, 0.99], [side * 0.034, 0.982], [side * 0.034, 0.85]], 0.0028, 0.002, tailor.trim(0.3));
      tailor.sleeve(side, 0.425, 0.009);
      tailor.cuff(side, 0.418, WRIST_DROP + 0.004, 0.0105, true);
    }
    if (body.look.topPattern !== "plain") return;
    const print: Paint = { color: body.look.topAccent, bind: torsoBind };
    printMark(tailor, print);
    tailor.strip([[0.084, 1.166], [0.1, 1.155], [0.084, 1.144]], 0.0032, 0.0022, print);
    tailor.strip([[0.107, 1.143], [0.127, 1.143]], 0.0032, 0.0022, print);
  },
  knit(tailor) {
    tailor.bodice({ slack: 0.005 });
    tailor.ribs(0.768, 0.832, 0.0175);
    tailor.collarBand(0.0685, 1.34, 0.0155, 0.0095, tailor.trim(0.07), 0.009);
    for (const side of SIDES) {
      tailor.sleeve(side, 0.425, 0.008);
      tailor.cuff(side, 0.418, WRIST_DROP + 0.004, 0.0105, true);
    }
  },
  blazer(tailor) {
    const { form, body } = tailor;
    const { topAccent } = body.look;
    const under: Paint = { color: topAccent, bind: torsoBind };
    const rows = [...steps(0.775, 1.17, 9), 1.22, 1.262, 1.294, 1.318, 1.334].map((height) =>
      turns(36).map((turn) => body.torso(height - 0.012 * Math.max(0, Math.cos(turn)) ** 3 * smooth(1.27, 1.334, height), height < 0.86 ? 0.0065 : 0.0045, turn)),
    );
    form.sheet({ ...under, rings: rows });
    tailor.collarBand(0.0655, 1.334, 0.0085, 0.0058, { ...under, color: blend(topAccent, 0, 0.1) });
    openFront(tailor);
    for (const side of SIDES) {
      tailor.sleeve(side);
      tailor.cuff(side, WRIST_DROP - 0.03, WRIST_DROP - 0.004, 0.0075, false, topAccent);
    }
  },
  dress(tailor) {
    const { form, body, cloth } = tailor;
    tailor.bodice({ from: 0.955, neck: 0.03 });
    tailor.collarBand(0.0665, 1.33, 0.006, 0.0055, tailor.trim(0.1), 0.02);
    makeSkirt(form, body, cloth, 0.5, 0.098, 0.968, 0.86, 0.0085, 11);
    const belt = ([[0.95, 0.006], [0.952, 0.0125], [0.978, 0.0125], [0.98, 0.006]] as const).map(([height, ease]) => turns(40).map((turn) => body.torso(height, ease, turn)));
    form.sheet({ color: body.look.topAccent, bind: torsoBind, rings: belt });
    for (const side of SIDES) tailor.sleeve(side);
  },
};

const WEAVES: Readonly<Record<Look["topPattern"], Fabric>> = { plain: "cloth", stripes: "stripes", check: "check", dots: "dots" };

export function makeTop(form: Form, body: Body): void {
  const { top, topColor, topPattern } = body.look;
  const fabric = top === "knit" && topPattern === "plain" ? "knit" : WEAVES[topPattern];
  const tailor = new Tailor(form, body, { color: topColor, fabric, accent: 0, bind: torsoBind });
  MAKERS[top](tailor);
  makeArms(form, body, Math.min(tailor.cut.sleeve, WRIST_DROP) - SLEEVELESS_ARM);
}
