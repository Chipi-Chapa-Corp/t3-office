import type { Look } from "@t3-office/protocol";
import { type Vec, blend, mix } from "../world/sculptor.ts";
import { NECK_BASE, steps, turns } from "./anatomy.ts";
import { type Form, type Ring, type Sheet, collapse, rigid, smooth } from "./form.ts";

export type Hat = Exclude<Look["hat"], "none">;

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
const INSIDE = 0.95;
const HIDDEN_FROM = 0.02;

const CROWNS: Readonly<Record<Hat, Crown>> = {
  beanie: { wide: 0.133, long: 0.13, tall: 0.15, roundness: 1, level: 0.158, tilt: 0.3, shelter: 0.03 },
  cap: { wide: 0.13, long: 0.129, tall: 0.133, roundness: 0.88, level: 0.17, tilt: 0.15, shelter: 0.03 },
  bucket: { wide: 0.128, long: 0.127, tall: 0.128, roundness: 0.5, level: 0.186, tilt: 0.1, shelter: 0.07 },
  straw: { wide: 0.129, long: 0.128, tall: 0.136, roundness: 0.6, level: 0.186, tilt: 0.08, shelter: 0.05 },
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
  straw(hatter) {
    hatter.dome(STRAW, "knit");
    hatter.band(0.26, 0.0035, hatter.felt.color);
    hatter.brim([0, 0.03, 0.065, 0.1], (out, turn) => out * (0.1 + 0.12 * Math.cos(turn * 2)), STRAW, "knit");
  },
};

export function makeHat(form: Form, hat: Hat, color: number): void {
  MAKERS[hat](new Hatter(form, hat, color));
}
