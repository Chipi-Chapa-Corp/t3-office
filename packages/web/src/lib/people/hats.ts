import type { Look } from "@t3-office/protocol";
import { type Vec, blend, mix, unit } from "../world/sculptor.ts";
import { NECK_BASE, steps, turns } from "./anatomy.ts";
import { type Form, type Ring, type Sheet, collapse, rigid, smooth } from "./form.ts";

export type Hat = Exclude<Look["hat"], "none"> | "service";

interface Crown {
  readonly wide: number;
  readonly long: number;
  readonly tall: number;
  readonly roundness: number;
  readonly level: number;
  readonly tilt: number;
  readonly shelter: number;
}

const MIDDLE = NECK_BASE + 0.135;
const STRAW = 0xe3c580;
export const GOLD = 0xd8a640;
const INSIDE = 0.95;
const HIDDEN_FROM = 0.02;

const CROWNS: Readonly<Record<Hat, Crown>> = {
  beanie: { wide: 0.133, long: 0.13, tall: 0.15, roundness: 1, level: 0.158, tilt: 0.3, shelter: 0.03 },
  cap: { wide: 0.13, long: 0.129, tall: 0.133, roundness: 0.88, level: 0.17, tilt: 0.15, shelter: 0.03 },
  bucket: { wide: 0.128, long: 0.127, tall: 0.128, roundness: 0.5, level: 0.186, tilt: 0.1, shelter: 0.07 },
  straw: { wide: 0.129, long: 0.128, tall: 0.136, roundness: 0.6, level: 0.186, tilt: 0.08, shelter: 0.05 },
  service: { wide: 0.122, long: 0.124, tall: 0.125, roundness: 0.5, level: 0.18, tilt: 0.12, shelter: 0.04 },
};

function heightOver({ level, tilt }: Crown, [, height, depth]: Vec): number {
  return height - NECK_BASE - level - tilt * depth;
}

function crownPoint({ wide, long, tall, roundness }: Crown, turn: number, rise: number, lift: number): Vec {
  const flat = Math.cos(rise) ** roundness;
  const up = Math.sign(rise) * Math.abs(Math.sin(rise)) ** roundness;
  return [Math.sin(turn) * (wide + lift) * flat, MIDDLE + up * (tall + lift), Math.cos(turn) * (long + lift) * flat];
}

function edgeOf(crown: Crown, turn: number): number {
  let [low, high] = [-0.7, 1.2];
  for (let i = 0; i < 16; i += 1) {
    const middle = (low + high) / 2;
    if (heightOver(crown, crownPoint(crown, turn, middle, 0)) < 0) low = middle;
    else high = middle;
  }
  return low;
}

export function pressUnder(hat: Hat): (point: Vec) => Vec {
  const crown = CROWNS[hat];
  const { wide, long, tall, roundness, shelter } = crown;
  return (point) => {
    const share = smooth(-shelter, 0, heightOver(crown, point));
    if (share === 0) return point;
    const [x, y, z] = point;
    const rise = Math.max(0, y - MIDDLE);
    const reach = (Math.hypot(x / wide, z / long) ** (2 / roundness) + (rise / tall) ** (2 / roundness)) ** (roundness / 2);
    const scale = mix(1, Math.min(1, INSIDE / reach), share);
    return [x * scale, y - rise * (1 - scale), z * scale];
  };
}

export function isUnder(hat: Hat): (point: Vec) => boolean {
  return (point) => heightOver(CROWNS[hat], point) > HIDDEN_FROM;
}

class Hatter {
  readonly crown: Crown;
  readonly felt: Omit<Sheet, "rings"> & { readonly color: number };

  constructor(
    readonly form: Form,
    hat: Hat,
    color: number,
  ) {
    this.crown = CROWNS[hat];
    this.felt = { color, fabric: "cloth", bind: rigid("head") };
  }

  shade(share: number): number {
    return blend(this.felt.color, 0x10131c, share);
  }

  ring(columns: readonly number[], share: number, lift: number): Vec[] {
    return columns.map((turn) => crownPoint(this.crown, turn, mix(edgeOf(this.crown, turn), Math.PI / 2, share), lift));
  }

  dome(color = this.felt.color, fabric = this.felt.fabric!): void {
    const columns = turns(26);
    const rings = [this.ring(columns, 0.12, -0.006), ...[0, 0.16, 0.34, 0.52, 0.7, 0.85, 0.95].map((share) => this.ring(columns, share, 0))];
    this.form.sheet({ ...this.felt, color, fabric, rings: [...rings, collapse(rings.at(-1)!)] });
  }

  band(high: number, lift: number, color: number): void {
    const columns = turns(32);
    this.form.sheet({ ...this.felt, color, rings: ([[0, 0], [0, lift], [high, lift], [high, 0]] as const).map(([share, out]) => this.ring(columns, share, out)) });
  }

  brim(outs: readonly number[], fall: (out: number, turn: number) => number, color: number, fabric = this.felt.fabric!): void {
    const columns = turns(30);
    const edge = this.ring(columns, 0.02, -0.003);
    const at = (out: number, thick: number): Ring =>
      columns.map((turn, i) => [edge[i]![0] + Math.sin(turn) * out, edge[i]![1] - fall(out, turn) - thick, edge[i]![2] + Math.cos(turn) * out]);
    this.form.sheet({ ...this.felt, color, fabric, rings: [...outs.map((out) => at(out, 0)), ...outs.toReversed().map((out) => at(out, 0.005))] });
  }
}

const MAKERS: Readonly<Record<Hat, (hatter: Hatter) => void>> = {
  beanie(hatter) {
    const { form, felt } = hatter;
    hatter.dome(felt.color, "knit");
    const columns = turns(48);
    const fold = ([[0, 0], [-0.02, 0.009], [0.02, 0.0125], [0.19, 0.0125], [0.22, 0.002]] as const).map(([share, lift]) =>
      hatter.ring(columns, share, lift).map((point, i): Vec => (i % 2 ? point : [point[0] * 0.982, point[1], point[2] * 0.982])),
    );
    form.sheet({ ...felt, color: hatter.shade(0.07), rings: fold });
    form.ball([0, MIDDLE + 0.168, 0], [0.036, 0.033, 0.036], 7, 12, { ...felt, color: blend(felt.color, 0xf5efe2, 0.55), fabric: "knit" }, ([x, y, z]) => 1 + 0.09 * Math.sin(Math.atan2(x, z) * 5 + y * 9));
  },
  cap(hatter) {
    const { form, felt } = hatter;
    hatter.dome();
    hatter.band(0.05, 0.0018, hatter.shade(0.12));
    const seams = steps(0.06, 0.95, 6);
    for (const turn of turns(6, Math.PI / 6, Math.PI / 6 + (Math.PI * 5) / 3)) {
      const path = seams.map((share) => hatter.ring([turn], share, 0.0004)[0]!);
      form.tube(path, path.map(() => 0.0018), 3, { ...felt, color: hatter.shade(0.2) });
    }
    form.ball([0, MIDDLE + 0.133, 0], [0.011, 0.006, 0.011], 4, 10, { ...felt, color: hatter.shade(0.12) });
    const columns = turns(15, -1.05, 1.05);
    const root = hatter.ring(columns, 0.01, -0.002);
    const visor = (out: number, thick: number): Ring =>
      columns.map((turn, i) => {
        const [x, y, z] = root[i]!;
        const reach = out * Math.cos((turn / 1.05) * (Math.PI / 2)) ** 0.55;
        return [x * (1 + reach * 0.9), y - thick - reach * 0.16 - reach * x * x * 24, z + reach];
      });
    const outs = [0, 0.03, 0.062, 0.088];
    form.sheet({ ...felt, color: hatter.shade(0.12), rings: [...outs.map((out) => visor(out, 0)), ...outs.toReversed().map((out) => visor(out, 0.0055)), visor(0, 0)], isOpen: true });
  },
  bucket(hatter) {
    hatter.dome();
    hatter.band(0.05, 0.002, hatter.shade(0.14));
    hatter.brim([0, 0.014, 0.032, 0.05], (out) => out * 0.85, hatter.shade(0.05));
  },
  service({ form, felt, crown }) {
    const [gold, piping] = [{ ...felt, color: GOLD, fabric: "gloss" }, { ...felt, color: 0xa8323a }] as const;
    const at = (turn: number, grow: number, up: number): Vec => {
      const [side, ahead] = [Math.sin(turn), Math.cos(turn)];
      const front = smooth(0.042, 0.085, up) * (0.013 + 0.017 * ahead);
      const depth = ahead * (crown.long + grow);
      return [side * (crown.wide + grow), NECK_BASE + crown.level + crown.tilt * depth + up + front, depth];
    };
    const loop = turns(44);
    const ring = (grow: number, up: number) => loop.map((turn) => at(turn, grow, up));
    const cord = (grow: number, up: number, radius: number, paint: Omit<Sheet, "rings">) => form.tube([...loop, 0, loop[1]!].map((turn) => at(turn, grow, up)), Array.from({ length: loop.length + 2 }, () => radius), 6, paint);
    form.sheet({ ...felt, color: blend(felt.color, 0x05070c, 0.62), rings: [ring(-0.008, 0.004), ring(0.002, -0.001), ring(0.0045, 0.0015), ring(0.0055, 0.022), ring(0.0045, 0.043)] });
    const cloth = [[0.003, 0.041], [0.011, 0.046], [0.024, 0.056], [0.035, 0.067], [0.0405, 0.0765], [0.0385, 0.083], [0.031, 0.0865], [0.014, 0.0885], [-0.02, 0.088], [-0.07, 0.0865]] as const;
    const soft = cloth.map(([grow, up], row) => loop.map((turn) => at(turn, grow + 0.0012 * Math.sin(turn * 7 + row) * smooth(0.043, 0.06, up), up)));
    form.sheet({ ...felt, rings: [...soft, collapse(soft.at(-1)!)] });
    cord(0.0055, 0.0435, 0.0021, piping);
    cord(0.0405, 0.0785, 0.0024, piping);
    for (const turn of turns(4, Math.PI / 4, (Math.PI * 7) / 4)) {
      const seam = cloth.slice(1, 6).map(([grow, up]) => at(turn, grow + 0.0006, up));
      form.tube(seam, seam.map(() => 0.0014), 4, { ...felt, color: blend(felt.color, 0x05070c, 0.35) });
    }
    const columns = turns(21, -1.12, 1.12);
    const peak = (out: number, thick: number): Ring =>
      columns.map((turn) => {
        const [x, y, z] = at(turn, 0.003, 0.004);
        const reach = out * Math.cos((turn / 1.12) * (Math.PI / 2)) ** 0.6;
        return [x * (1 + reach * 0.7), y - thick - reach * 0.4 - reach * reach * 2.2 - reach * x * x * 26, z + reach];
      });
    const outs = [0, 0.016, 0.034, 0.05, 0.06];
    form.sheet({ ...felt, color: 0x14171f, fabric: "gloss", rings: [...outs.map((out) => peak(out, 0)), ...outs.toReversed().map((out) => peak(out, 0.0045)), peak(0, 0)], isOpen: true });
    const edge = peak(0.0605, 0.002);
    form.tube(edge, edge.map(() => 0.0027), 6, { ...felt, color: 0x0c0e14, fabric: "gloss" });
    for (const strand of [0, 1]) {
      const path = turns(58, -1.2, 1.2).map((turn, i) => {
        const wind = i * 0.62 + strand * Math.PI;
        return at(turn, 0.0092 + 0.0021 * Math.cos(wind), 0.0125 + 0.0021 * Math.sin(wind));
      });
      form.tube(path, path.map(() => 0.0023), 5, gold);
    }
    for (const side of [-1, 1]) form.ball(at(side * 1.22, 0.0095, 0.0125), [0.0058, 0.0058, 0.0058], 5, 10, gold);
    const middle = at(0, 0.0205, 0.0535);
    const [out, right] = [unit([0, 0.62, 1]), [1, 0, 0] as Vec];
    const above: Vec = [0, out[2], -out[1]];
    const pinned = (x: number, y: number, lift: number): Vec => [middle[0] + right[0] * x + out[0] * lift, middle[1] + above[1] * y + out[1] * lift, middle[2] + above[2] * y + out[2] * lift];
    const oval = (scale: number, lift: number) => turns(22).map((turn) => pinned(Math.sin(turn) * 0.0165 * scale, Math.cos(turn) * 0.0195 * scale, lift));
    const plate = [oval(1, -0.012), oval(1, 0.003), oval(0.92, 0.0042), oval(0.74, 0.0044), oval(0.7, 0.0032)];
    form.sheet({ ...gold, rings: plate });
    form.sheet({ ...gold, color: 0x24407a, rings: [oval(0.72, 0.0034), oval(0.4, 0.0042), collapse(oval(0.4, 0.0042))] });
    const bow = turns(13).map((turn) => pinned(Math.sin(turn) * 0.0036, 0.0055 + Math.cos(turn) * 0.0036, 0.0052));
    form.tube(bow, bow.map(() => 0.0011), 5, gold);
    form.tube([pinned(0, 0.002, 0.0052), pinned(0, -0.0095, 0.0052)], [0.0012, 0.0012], 5, gold);
    for (const y of [-0.0055, -0.009]) form.tube([pinned(0, y, 0.0052), pinned(0.0042, y, 0.0052)], [0.001, 0.001], 4, gold);
    for (const side of [-1, 1]) for (const turn of steps(0.7, 2.5, 6)) form.ball(pinned(side * Math.sin(turn) * 0.0185, -Math.cos(turn) * 0.0215, 0.002), [0.0032, 0.0032, 0.0026], 4, 6, gold);
  },
  straw(hatter) {
    hatter.dome(STRAW, "knit");
    hatter.band(0.26, 0.0035, hatter.felt.color);
    hatter.brim([0, 0.03, 0.065, 0.1], (out, turn) => out * (0.1 + 0.12 * Math.cos(turn * 2)), STRAW, "knit");
  },
};

export function makeHat(form: Form, hat: Hat, color: number): void {
  MAKERS[hat](new Hatter(form, hat, color));
}
