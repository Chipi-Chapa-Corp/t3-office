import type { Look } from "@t3-office/protocol";
import type { Girth } from "../things/bearerBody.ts";
import { type Vec, along, blend, cross, mix, unit } from "../world/sculptor.ts";
import { type Body, SIDES, type Side, WRIST_DROP, armBind, steps, torsoBind, turns } from "./anatomy.ts";
import { type Bind, type Fabric, type Form, type Ring, type Sheet, collapse, profile, smooth } from "./form.ts";

export type Paint = Omit<Sheet, "rings">;

export const FOLD = 0.0065;
const INTO_THE_SKIN = -0.004;
const SLEEVE_TOP = [-0.034, -0.03, -0.02, -0.006, 0.014, 0.04];

export interface Cut {
  readonly hem: number;
  readonly ease: (height: number) => number;
  readonly sleeve: number;
  readonly sleeveEase: number;
}

export const CUTS: Readonly<Record<Look["top"], Cut>> = {
  tee: { hem: 0.775, ease: (height) => mix(0.016, 0.0065, smooth(0.86, 1.2, height)), sleeve: 0.175, sleeveEase: 0.0095 },
  shirt: { hem: 0.768, ease: (height) => mix(0.019, 0.0085, smooth(0.86, 1.2, height)), sleeve: WRIST_DROP - 0.012, sleeveEase: 0.0085 },
  hoodie: { hem: 0.83, ease: (height) => mix(0.021, 0.0165, smooth(0.9, 1.2, height)), sleeve: 0.425, sleeveEase: 0.0125 },
  knit: { hem: 0.82, ease: (height) => mix(0.02, 0.0165, smooth(0.9, 1.2, height)), sleeve: 0.425, sleeveEase: 0.0125 },
  blazer: { hem: 0.735, ease: (height) => mix(0.029, 0.0185, smooth(0.86, 1.15, height)), sleeve: WRIST_DROP - 0.02, sleeveEase: 0.0135 },
  dress: { hem: 0.9, ease: (height) => mix(0.008, 0.0065, smooth(0.92, 1.2, height)), sleeve: 0.11, sleeveEase: 0.009 },
};

export const COATS = {
  denim: { room: 0.013, sleeveRoom: 0.0215, hem: 0.785, covers: 0.797 },
  puffer: { room: 0.017, sleeveRoom: 0.0235, hem: 0.8, covers: 0.812 },
  raincoat: { room: 0.013, sleeveRoom: 0.0205, hem: 0.62, covers: 0.86 },
} as const;
export type Coat = keyof typeof COATS;

export function coatOf({ outer }: Look): Coat | null {
  return outer === "none" || outer === "apron" ? null : outer;
}

export const ROLLED = 0.3;

export function areSleevesRolled(look: Look): boolean {
  const coat = coatOf(look);
  return look.sleeves === "rolled" && (coat === "denim" || (coat === null && CUTS[look.top].sleeve > ROLLED));
}

export const BIB = 0.0115;

export function hasBib({ top, bottom }: Look): boolean {
  return bottom === "overalls" && top !== "blazer" && top !== "dress";
}

export function outermostCut(look: Look): Cut {
  const under = CUTS[look.top];
  const coat = coatOf(look);
  const bibs = (hasBib(look) ? 1 : 0) + (look.outer === "apron" ? 1 : 0);
  if (coat === null) return { ...under, ease: (height) => under.ease(height) + bibs * BIB };
  const { room, sleeveRoom, hem } = COATS[coat];
  return { hem, ease: (height) => under.ease(height) + room, sleeve: WRIST_DROP - 0.02, sleeveEase: sleeveRoom };
}

export const BACKPACK = { low: 0.93, deep: 0.1, wide: 0.118 };

export function topOfBackpack(look: Look): number {
  return look.top === "hoodie" || look.outer === "raincoat" ? 1.15 : 1.225;
}

export function hemOf(top: Look["top"]): number {
  return Math.min(CUTS[top].hem, 0.777);
}

const HOOD = profile([[1.14, 0.12], [1.172, 0.158], [1.205, 0.169], [1.25, 0.163], [1.292, 0.144], [1.328, 0.118], [1.36, 0.086]]);

export function reachBehind(body: Body, height: number): number {
  const { look } = body;
  const isHooded = look.top === "hoodie" || look.outer === "raincoat";
  const back = -body.torso(height, outermostCut(look).ease(height), Math.PI)[2];
  const collar = isHooded ? 0 : 0.016 * smooth(1.26, 1.31, height);
  const bag = look.bag === "backpack" ? BACKPACK.deep * smooth(topOfBackpack(look) + 0.05, topOfBackpack(look) - 0.01, height) : 0;
  const wrap = look.scarf === "none" ? 0 : 0.112 * smooth(1.3, 1.325, height);
  return Math.max((height < 1.34 ? back + collar : 0.066) + bag, isHooded && height > 1.14 && height < 1.4 ? HOOD(height)[0]! : 0, wrap);
}

const HELD_AT = [1.02, 1.2] as const;
const HEM_SWINGS = 0.07;
const COAT_SWAYS = 0.006;
const BARE = { aside: 0.175, ahead: 0.115, behind: 0.16 } as const;

export function flareOver({ top, bottom }: Look): number {
  if (top === "dress") return 0.118;
  return bottom === "skirt" ? 0.09 : 0.034;
}

export function girthOf(body: Body): Girth {
  const { outer, bottom, top } = body.look;
  const { ease } = outermostCut(body.look);
  const widest = (angle: number, axis: 0 | 2, bare: number) => Math.max(0, ...HELD_AT.map((height) => body.torso(height, ease(height), angle)[axis] - bare));
  const swings = bottom === "skirt" || top === "dress" || outer === "apron" ? HEM_SWINGS : 0;
  const behind = Math.max(0, reachBehind(body, HELD_AT[0]) - BARE.behind);
  return { aside: widest(Math.PI / 2, 0, BARE.aside), ahead: widest(0, 2, BARE.ahead), behind, hem: outer === "raincoat" ? flareOver(body.look) + COAT_SWAYS : swings };
}

export function placeOn(body: Body, ease: (height: number) => number, x: number, height: number, isBack: boolean): { readonly point: Vec; readonly out: Vec } {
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

export class Tailor {
  readonly body: Body;
  readonly fabric: Fabric;

  constructor(
    readonly form: Form,
    body: Body,
    readonly cloth: Paint & { readonly color: number },
    readonly cut: Cut = CUTS[body.look.top],
    readonly sewsSleeves = true,
  ) {
    this.body = body;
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
    const columns = turns(36);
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
      return turns(thick < 0.01 ? 6 : 8).map((a): Vec => [
        center[0] + Math.sin(turn) * Math.cos(a) * thick,
        center[1] + Math.sin(a) * tall,
        center[2] + Math.cos(turn) * Math.cos(a) * thick,
      ]);
    });
    this.form.sheet({ ...paint, rings });
  }

  sleeve(side: Side, end = this.cut.sleeve, gather = 0, folds = 1): void {
    if (!this.sewsSleeves) return;
    if (areSleevesRolled(this.body.look)) return this.#rolledSleeve(side);
    const drops = [...SLEEVE_TOP, ...steps(0.075, Math.min(end, 0.2), end < 0.2 ? 3 : 4), ...(end > 0.2 ? [...steps(0.215, 0.3, 6), ...steps(0.32, end, 5)] : [])];
    this.#sleeveDownTo(side, end, gather, drops, folds);
  }

  #rolledSleeve(side: Side): void {
    this.#sleeveDownTo(side, ROLLED, 0, [...SLEEVE_TOP, ...steps(0.075, 0.2, 4), ...steps(0.215, ROLLED, 6)]);
    const { body, form, cut } = this;
    const roll = ([[-0.054, -0.002], [-0.055, 0.005], [-0.03, 0.0085], [-0.028, 0.0065], [-0.003, 0.0105], [0.002, 0.006], [-0.02, -0.008]] as const).map(([drop, ease]) =>
      turns(16).map((turn) => body.arm(side, ROLLED + drop, cut.sleeveEase + ease, turn)),
    );
    form.sheet({ color: body.look.top === "blazer" && this.cloth.color === body.look.topColor ? body.look.topAccent : this.shade(0.08), bind: armBind(side, body), rings: roll });
  }

  #sleeveDownTo(side: Side, end: number, gather: number, drops: readonly number[], folds = 1): void {
    const { body, form } = this;
    const { sleeveEase } = this.cut;
    const columns = turns(16);
    const rows = drops.map((drop) =>
      columns.map((turn) => {
        const elbow = folds * 0.0035 * Math.exp(-(((drop - 0.255) / 0.04) ** 2)) * Math.sin(drop * 190 + Math.cos(turn) * 1.6);
        const wrist = gather * Math.exp(-(((drop - end + 0.035) / 0.034) ** 2)) * (1 + 0.55 * Math.sin(drop * 210 + Math.sin(turn) * 1.4));
        const flare = end < 0.2 ? 0.005 * smooth(0.02, end, drop) : 0;
        return body.arm(side, drop, sleeveEase + elbow + wrist + flare, turn);
      }),
    );
    const mouth = (end < 0.2 ? sleeveEase + 0.005 : sleeveEase) - FOLD;
    const inside = ([[end - 0.001, mouth], [end - 0.03, INTO_THE_SKIN]] as const).map(([drop, ease]) => columns.map((turn) => body.arm(side, drop, ease, turn)));
    form.sheet({ ...this.cloth, bind: armBind(side, body), rings: [collapse(rows[0]!), ...rows, ...inside] });
  }

  armPaint(side: Side): Paint {
    return { ...this.cloth, bind: armBind(side, this.body) };
  }

  cuff(side: Side, from: number, to: number, ease: number, isRibbed: boolean, color = this.shade(0.07)): void {
    if (!this.sewsSleeves || areSleevesRolled(this.body.look)) return;
    const columns = turns(isRibbed ? 32 : 16);
    const rows = ([[from - 0.004, ease - 0.007], [from, ease], [to - 0.003, ease - 0.001], [to, ease - 0.004], [to - 0.02, INTO_THE_SKIN]] as const).map(([drop, slack]) =>
      columns.map((turn, i) => this.body.arm(side, drop, slack + (isRibbed ? (i % 2) * 0.0022 : 0), turn)),
    );
    this.form.sheet({ color: [color, color, color, blend(color, 0x10131c, 0.45)], bind: armBind(side, this.body), rings: rows });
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

  shell(gapAt: (height: number) => number[], heights: readonly number[], lift = 0, color = this.cloth.color): void {
    const outline = (height: number, ease: number) => {
      const open = gapAt(height)[0]!;
      return turns(37, open, Math.PI * 2 - open).map((turn) => this.body.torso(height, ease, turn));
    };
    const outer = heights.map((height) => outline(height, this.cut.ease(height) + lift));
    const inner = [...heights].reverse().filter((_, i) => i % 3 === 0 || i === heights.length - 1).map((height) => outline(height, this.cut.ease(height) + lift - FOLD));
    this.form.sheet({ ...this.cloth, color, bind: torsoBind, rings: [...outer, ...inner, outer[0]!], isOpen: true });
  }

  facing(side: Side, gapAt: (height: number) => number[], heights: readonly number[], widthAt: (height: number) => number, over = 0, color = this.shade(0.09)): void {
    const { body, cut } = this;
    const rows = heights.map((height) => {
      const turn = side * gapAt(height)[0]!;
      const spread = side * (widthAt(height) / Math.max(0.12, body.torso(height, 0, Math.PI / 2)[0]));
      const lift = cut.ease(height) + 0.0055 + over;
      return [body.torso(height, lift - 0.007, turn), body.torso(height, lift + 0.001, turn - side * 0.012), body.torso(height, lift + 0.003, turn + spread * 0.5), body.torso(height, lift, turn + spread), body.torso(height, lift - 0.007, turn + spread * 1.02)];
    });
    this.form.sheet({ color, bind: torsoBind, rings: rows, isOpen: true });
  }

  foldedCollar(radius: number, opening: number, flap: number): void {
    const outline = steps(0, 1, 9).map((t) => {
      const tip = Math.max(0, 1 - t * 3.4);
      return { t, drop: mix(0.036, 0.03, t) * flap + tip * 0.024 * flap, spread: mix(0.016, 0.02, t) * flap };
    });
    for (const side of SIDES) {
      const rows = [0, 0.35, 1, 1.02, 0.4].map((share, i) =>
        outline.map(({ t, drop, spread }): Vec => {
          const turn = side * mix(opening, Math.PI, t);
          const r = radius + spread * smooth(0, 1, share) * 1.25 - (i > 2 ? 0.005 : 0) + (i === 1 ? 0.004 : 0);
          return [Math.sin(turn) * r, 1.353 - 0.01 * Math.cos(turn) - drop * share, Math.cos(turn) * r * 0.96 - 0.006 + 0.008 * share * Math.max(0, Math.cos(turn))];
        }),
      );
      this.form.sheet({ ...this.trim(), color: this.shade(0.02), rings: rows, isOpen: true });
    }
  }

  strap(x: number, front: number, back: number, width: number, lift: number, paint: Paint): void {
    const { body, cut } = this;
    const crest = 1.2;
    const at = (turn: number, height: number) => body.torso(height, cut.ease(height), turn);
    const reach = Math.abs(x);
    const over = steps(0, 1, 9).map((t) => {
      const start = Math.asin((reach / at(Math.PI / 2, crest)[0]) ** (1 / 0.84));
      const turn = mix(start, Math.PI - start, t);
      let [low, high] = [crest, 1.345];
      for (let i = 0; i < 16; i += 1) {
        const middle = (low + high) / 2;
        if (at(turn, middle)[0] > reach) low = middle;
        else high = middle;
      }
      const [left, right, below, above] = [at(turn - 0.02, low), at(turn + 0.02, low), at(turn, low - 0.006), at(turn, low + 0.006)];
      const out = unit(cross([right[0] - left[0], right[1] - left[1], right[2] - left[2]], [above[0] - below[0], above[1] - below[1], above[2] - below[2]]));
      const [px, py, pz] = at(turn, low);
      return { point: [Math.sign(x) * px, py, pz] as Vec, out: [Math.sign(x) * out[0], out[1], out[2]] as Vec };
    });
    const side = (from: number, to: number, isBack: boolean) => steps(from, to, Math.max(1, Math.round(Math.abs(to - from) / 0.03))).map((height) => placeOn(body, cut.ease, x, height, isBack));
    const hits = [...side(front, crest, false).slice(0, -1), ...over, ...side(crest, back, true).slice(1)];
    this.form.tube(hits.map(({ point, out }) => along(point, out, lift * 0.35)), hits.map(() => width), 6, paint, lift / width, hits.map(({ out }) => out));
  }

  spotOn(x: number, height: number): { readonly point: Vec; readonly out: Vec } {
    return placeOn(this.body, this.cut.ease, x, height, false);
  }

  button(x: number, height: number, size: number, color: number, lift = 0.004): void {
    const { point, out } = placeOn(this.body, this.cut.ease, x, height, false);
    this.form.tube([along(point, out, lift - 0.004), along(point, out, lift + 0.0015)], [size, size * 0.92], 10, { color, fabric: "gloss", bind: torsoBind }, 1, [[0, 1, 0], [0, 1, 0]]);
  }
}

export interface Skirt {
  readonly hem: number;
  readonly flare: number;
  readonly waist: number;
  readonly opens: number;
  readonly ease: number;
  readonly pleats: number;
  readonly reach?: number;
}

type Fall = Pick<Skirt, "waist" | "flare">;

const UNDER_A_RAINCOAT: Fall = { waist: 0.67, flare: 0.04 };

export function fallOfSkirt({ outer }: Look, fall: Fall): Fall {
  return outer === "raincoat" ? UNDER_A_RAINCOAT : fall;
}

const BETWEEN_THE_KNEES = 0.08;

export function skirtBind(point: Vec): Bind {
  const [x, height, depth] = point;
  if (height > 0.835) return torsoBind(point);
  const hold = smooth(0.835, 0.7, height);
  const around = Math.atan2(depth, Math.abs(x));
  if (hold < 1) return ["body", depth > 0 ? "skirtFront" : "skirtBack", hold * smooth(0, 0.5, Math.abs(around))];
  if (depth > 0 && Math.abs(x) < BETWEEN_THE_KNEES) return ["leftSkirt", "rightSkirt", smooth(-BETWEEN_THE_KNEES, BETWEEN_THE_KNEES, x)];
  return ["skirtBack", x < 0 ? "leftSkirt" : "rightSkirt", smooth(-0.95, 0.75, around)];
}

export function makeSkirt(form: Form, body: Body, cloth: Paint, { hem, flare, waist, opens, ease, pleats, reach }: Skirt): (turn: number, height: number, slack: number) => Vec {
  const columns = reach === undefined ? turns(48) : turns(21, -reach, reach);
  const at = (turn: number, height: number, slack: number): Vec => {
    const down = smooth(opens, hem, height) * 0.45 + 0.55 * Math.max(0, (opens - height) / (opens - hem));
    const base = body.torso(height > opens ? height : mix(opens, 0.86, smooth(opens, opens - 0.06, height)), ease + slack, turn, mix(0.84, 0.95, down));
    const wave = 0.016 * down * down * Math.cos(turn * pleats);
    const spread = 1 + (flare * down + wave) / 0.17;
    return [base[0] * spread, height, base[2] * (1 + (flare * 1.15 * down + wave) / 0.12)];
  };
  const heights = steps(waist, hem, waist > opens ? 14 : 7);
  const rows = heights.map((height) => columns.map((turn) => at(turn, height, 0)));
  const lining = [...heights].reverse().filter((height, i) => i % 2 === 0 && (reach !== undefined || height < 0.8)).map((height, i) => columns.map((turn) => at(turn, height + (i === 0 ? 0.001 : 0), -FOLD)));
  form.sheet({ ...cloth, bind: skirtBind, rings: [...rows, ...lining], isOpen: reach !== undefined });
  return at;
}
