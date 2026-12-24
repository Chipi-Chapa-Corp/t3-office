import type { Look } from "@t3-office/protocol";
import { type Vec, blend, mix } from "../world/sculptor.ts";
import { type Body, HIP_HEIGHT, SIDES, type Side, ankleBind, steps, turns } from "./anatomy.ts";
import { type Form, type Ring, type Sheet, collapse, profile, trace } from "./form.ts";

const HEEL = 0.0855;
const TOE = -0.1655;
const RUBBER = 0x3a4254;
export const SOCK = 0xf4f1ea;

const UPPER = profile([
  [-0.155, 0.016, 0.041],
  [-0.147, 0.031, 0.048],
  [-0.132, 0.04, 0.053],
  [-0.11, 0.0445, 0.057],
  [-0.082, 0.044, 0.064],
  [-0.054, 0.0415, 0.074],
  [-0.026, 0.0395, 0.084],
  [0.002, 0.039, 0.091],
  [0.03, 0.039, 0.095],
  [0.057, 0.037, 0.096],
  [0.074, 0.03, 0.086],
  [0.079, 0.018, 0.065],
]);

function signed(value: number, power: number): number {
  return Math.sign(value) * Math.abs(value) ** power;
}

function place(side: Side, x: number, back: number, height: number): Vec {
  return [side * 0.0952 + x - side * 0.01 * Math.max(0, -back / 0.17) ** 2, height, 0.0068 - back];
}

function halfWidth(back: number): number {
  const reach = Math.min(1, Math.abs(back + 0.04) / 0.126) ** (1 / 0.86);
  return (0.0425 + 0.0085 * Math.exp(-(((back + 0.095) / 0.06) ** 2))) * (1 - reach * reach) ** 0.4;
}

function arch(side: Side, back: number, grow: number, low: number): Ring {
  const [wide, top] = UPPER(back) as [number, number];
  const half = Math.min(wide, halfWidth(back) - 0.003) + grow;
  const crest = low < 1 ? 0.025 + (top - 0.025) * low : top;
  return steps(0, Math.PI, 12).map((turn) => place(side, signed(Math.cos(turn), 0.72) * half, back, 0.025 + signed(Math.sin(turn), 0.85) * (crest - 0.025 + grow)));
}

function footprint(side: Side, height: number, grow: number, spring: number): Ring {
  return turns(24).map((turn) => {
    const [ahead, across] = [Math.cos(turn), Math.sin(turn)];
    const back = -0.04 - signed(ahead, 0.86) * 0.126;
    const lift = spring * Math.max(0, (-back - 0.105) / 0.061) ** 2 + spring * 0.4 * Math.max(0, (back - 0.055) / 0.031) ** 2;
    const x = Math.abs(across) > 1e-6 ? Math.sign(across) * halfWidth(Math.min(HEEL, Math.max(TOE, back))) : 0;
    return place(side, x + across * grow, back - ahead * grow, height + lift);
  });
}

const SOLE = [[0, -0.007, 0.011], [0.0015, -0.002, 0.011], [0.007, -0.0015, 0.01], [0.0075, 0.001, 0.01], [0.018, 0.003, 0.007], [0.033, 0.002, 0.004], [0.039, -0.002, 0.003], [0.041, -0.01, 0.003]] as const;

export const FOOTPRINT: readonly { readonly z: number; readonly y: number }[] = SOLE.flatMap(([height, grow, spring]) =>
  footprint(1, height, grow, spring).map(([, y, z]) => ({ y: y - 0.085, z: z + 0.0067 })),
);

type Paint = Omit<Sheet, "rings">;

class Cobbler {
  readonly leather: Paint & { readonly color: number };

  constructor(
    readonly form: Form,
    readonly side: Side,
    readonly body: Body,
    color: number = body.look.shoesColor,
  ) {
    this.leather = { color, fabric: "cloth", bind: ankleBind(side) };
  }

  sole(top: number, bottom: number): void {
    const rings = SOLE.map(([height, grow, spring]) => footprint(this.side, height, grow, spring));
    this.form.sheet({ ...this.leather, rings: [collapse(rings[0]!), ...rings, collapse(rings.at(-1)!)], color: [bottom, bottom, bottom, bottom, top, top, top, top, top] });
  }

  upper(low = 1, dark = blend(this.leather.color, 0x10131c, 0.22), toe = dark, grow = 0): void {
    const backs = steps(-0.155, 0.079, 16);
    const rings = backs.map((back) => arch(this.side, back, grow, low));
    const { color } = this.leather;
    this.form.sheet({
      ...this.leather,
      rings: [collapse(rings[0]!), ...rings, collapse(rings.at(-1)!)],
      color: backs.map((_, i) => (i < 3 ? toe : i > 13 ? dark : color)).concat(dark),
      isOpen: false,
    });
  }

  rim(height: number, width: number, length: number, thick: number, color: number): void {
    const loop = turns(17, 0, Math.PI * 2 * (17 / 16)).map((turn): Vec => place(this.side, Math.sin(turn) * width, 0.018 + Math.cos(turn) * length, height + 0.006 * Math.cos(turn)));
    this.form.tube([...loop], loop.map(() => thick), 6, { ...this.leather, color });
  }

  laces(color: number, spots: readonly number[]): void {
    for (const back of spots) {
      const ring = arch(this.side, back, 0.0022, 1);
      this.form.tube(ring.slice(4, 9), [0.0036, 0.0036, 0.0036, 0.0036, 0.0036], 5, { ...this.leather, color });
    }
  }

  tongue(color: number): void {
    const path = [[-0.058, 0.076], [-0.038, 0.089], [-0.026, 0.107], [-0.022, 0.117]] as const;
    this.form.tube(path.map(([back, height]) => place(this.side, 0, back, height)), [0.02, 0.0215, 0.021, 0.017], 8, { ...this.leather, color }, 0.24, path.map((): Vec => [0, 0.8, 0.6]));
  }
}

const MAKERS: Readonly<Record<Look["shoes"], (cobbler: Cobbler) => void>> = {
  sneakers(cobbler) {
    const { leather, side, form } = cobbler;
    const pale = 0xf6f3ec;
    const accent = blend(leather.color, 0x10131c, 0.24);
    cobbler.sole(pale, RUBBER);
    cobbler.upper(1, accent);
    cobbler.rim(0.093, 0.0375, 0.044, 0.0088, accent);
    cobbler.tongue(accent);
    cobbler.laces(pale, [-0.036, -0.052, -0.068, -0.084]);
    const bow = place(side, 0, -0.041, 0.0835);
    for (const turn of SIDES) {
      const loop = ([[0, 0, 0], [0.014, 0.007, 0.004], [0.027, 0.002, 0.008], [0.031, -0.007, 0.012]] as const).map(([x, y, z]): Vec => [bow[0] + turn * x, bow[1] + y, bow[2] + z]);
      form.tube(loop, [0.0028, 0.004, 0.004, 0.0022], 6, { ...leather, color: pale });
      const slash = steps(0, 1, 4).map((t): Vec => {
        const ring = arch(side, mix(0.012, -0.03, t), 0.0012, 1);
        const at = trace(ring)(mix(0.08, 0.34, t));
        return turn > 0 ? at : [2 * place(side, 0, mix(0.012, -0.03, t), 0)[0] - at[0], at[1], at[2]];
      });
      form.tube(slash, [0.0052, 0.0052, 0.0052, 0.0052, 0.0052], 6, { ...leather, color: pale }, 0.35, slash.map((): Vec => [turn, 0.35, 0]));
    }
  },
  boots(cobbler) {
    const { leather, side, form, body } = cobbler;
    const dark = blend(leather.color, 0x10131c, 0.3);
    const calf = (height: number, ease: number, turn: number) => body.leg(side, HIP_HEIGHT - height, ease, turn);
    cobbler.sole(blend(leather.color, 0x2a1a10, 0.7), 0x22252c);
    cobbler.upper(1.06, dark, leather.color);
    const ankle = turns(20).map((turn) => place(side, Math.sin(turn) * 0.037, 0.014 - Math.cos(turn) * 0.045, 0.075));
    const shaft = ([[0.1, 0.0075], [0.125, 0.0085], [0.15, 0.009], [0.172, 0.0095], [0.176, 0.0065], [0.15, 0.0045]] as const).map(([height, ease]) => turns(20).map((turn) => calf(height, ease, turn)));
    form.sheet({ ...leather, rings: [ankle, ...shaft] });
    cobbler.laces(0xe4d3b4, [-0.034, -0.05, -0.066]);
    for (const height of [0.108, 0.126, 0.144]) {
      form.tube(steps(-0.9, 0.9, 5).map((turn) => calf(height, 0.0105, turn)), [0.0034, 0.0034, 0.0034, 0.0034, 0.0034, 0.0034], 6, { ...leather, color: 0xe4d3b4 });
    }
  },
  loafers(cobbler) {
    const { leather, side, form } = cobbler;
    const dark = blend(leather.color, 0x10131c, 0.35);
    cobbler.sole(dark, 0x22252c);
    cobbler.upper(0.86, leather.color);
    const saddle = arch(side, -0.052, 0.0035, 0.86);
    form.tube(saddle.slice(1, 12), saddle.slice(1, 12).map(() => 0.0105), 8, { ...leather, color: dark }, 0.3, saddle.slice(1, 12).map((point): Vec => [point[0] - side * 0.0952, point[1] - 0.02, 0.01]));
    cobbler.rim(0.0815, 0.0365, 0.043, 0.0052, dark);
  },
};

export function makeShoes(form: Form, body: Body, sides = SIDES): void {
  for (const side of sides) MAKERS[body.look.shoes](new Cobbler(form, side, body));
}

export function makeSocks(form: Form, body: Body): void {
  for (const side of SIDES) {
    const cobbler = new Cobbler(form, side, body, SOCK);
    cobbler.upper(1, SOCK, SOCK, -0.007);
    const cuff = ([[0.07, -0.004], [0.1, 0.001], [0.15, 0.002], [0.176, 0.002], [0.17, -0.004]] as const).map(([height, ease]) => turns(16).map((turn) => body.leg(side, HIP_HEIGHT - height, ease, turn)));
    form.sheet({ ...cobbler.leather, rings: cuff });
  }
}
