import type { Carver } from "../carver.ts";
import { blend, mix, type Vec } from "../sculptor.ts";
import { rolled, smoothed } from "./breads.ts";

const TAU = Math.PI * 2;
const [PASTRY, PASTRY_DARK, CUSTARD, CHOCOLATE, SUGAR, LEAF] = [0xd9a052, 0x96562a, 0xf6d98a, 0x4a2a1e, 0xfbf3e4, 0x5b8f48];
const SPRINKLES = [0xe8635a, 0xf0c04c, 0x5aa3b8, 0x7fb56a, 0xfbf3e4] as const;
const around = (count: number, place: (angle: number, i: number) => void): void => {
  for (let i = 0; i < count; i += 1) place((i / count) * TAU, i);
};

export function croissant(a: Carver, at: Vec, turn: number, size = 1): void {
  const segments = 7;
  const steps = segments * 2 + 1;
  a.at(at, [0, 0, turn], () => a.good("croissant", () => {
    const path = Array.from({ length: steps + 1 }, (_, i): Vec => {
      const angle = mix(-0.32, Math.PI + 0.32, i / steps);
      return [Math.cos(angle) * 0.056 * size, (Math.sin(angle) * 0.052 - 0.02) * size, 0.019 * size];
    });
    rolled(a, path, {
      radius: (share) => {
        const step = Math.round(share * steps);
        const belly = Math.sin(Math.min(1, Math.max(0, share * 0.94 + 0.03)) * Math.PI) ** 0.75;
        return size * (0.006 + 0.03 * belly) * (step % 2 === (share < 0.5 ? 0 : 1) ? 1.1 : 0.9);
      },
      color: (share, height) => {
        const isGroove = Math.floor(share * steps) % 2 === 1;
        return blend(isGroove ? 0xe9bd74 : PASTRY_DARK, isGroove ? PASTRY : 0xcf8f42, height * (isGroove ? 0.8 : 1.1));
      },
      sides: 10,
    });
  }));
}

export function doughnut(a: Carver, at: Vec, icing: number, isSprinkled: boolean): void {
  const [radius, thick, sides] = [0.034, 0.021, 17];
  const torus = (angle: number, around: number, fat: number): Vec => [Math.cos(angle) * (radius + Math.cos(around) * fat), Math.sin(angle) * (radius + Math.cos(around) * fat), thick * 0.82 + Math.sin(around) * fat * 0.86];
  const spin = a.random() * TAU;
  a.at(at, [0, 0, spin], () => a.good("doughnut", () => {
    const rings = 8;
    a.sheet(Array.from({ length: rings + 1 }, (_, k) => Array.from({ length: sides + 1 }, (__, i) => torus((i / sides) * TAU, (k / rings) * TAU, thick))), null, (row) => ({ color: row % (rings - 1) ? 0xc98440 : 0xf0cf94 }), 80);
    const edges = [0, 0.2, 0.5, 0.8, 1] as const;
    a.sheet(edges.map((share) => Array.from({ length: sides + 1 }, (_, i) => {
      const angle = (i / sides) * TAU;
      const [outer, inner] = [0.32 - 0.22 * Math.sin(angle * 5) - 0.12 * Math.sin(angle * 3 + 1), Math.PI - 0.35];
      return torus(angle, mix(outer, inner, share), thick + (share === 0 || share === 1 ? 0.0005 : 0.003));
    })), null, () => ({ color: icing }), 80);
    a.closeUp(() => {
      if (isSprinkled) for (let i = 0; i < 13; i += 1) {
        const [angle, up] = [i * 2.39996, 0.9 + ((i * 5) % 9) * 0.14];
        a.ball(0.0021, torus(angle, up, thick + 0.0042), SPRINKLES[i % 5]!, 1, { stretch: [2.1, 1, 1], turn: [0, 0, i * 1.7] });
      }
      else for (let i = 0; i < 3; i += 1) a.tube(Array.from({ length: 7 }, (_, k) => torus((i / 3) * TAU + k * 0.16 - 0.4, 0.5 + k * 0.33, thick + 0.0045)), 0.0017, SUGAR, 5);
    });
  }));
}

export function cinnamonRoll(a: Carver, at: Vec, turn: number): void {
  a.at(at, [0, 0, turn], () => a.good("bun", () => {
    const coil = Array.from({ length: 30 }, (_, i): Vec => {
      const angle = i * 0.56;
      const out = 0.008 + (i / 29) * 0.043;
      return [Math.cos(angle) * out, Math.sin(angle) * out, 0.022 + (1 - i / 29) * 0.007];
    });
    a.lathe([[0.046, 0], [0.05, 0.004], [0.05, 0.02]], [0, 0, 0], PASTRY_DARK, 16, { smooth: 60 });
    rolled(a, coil, { radius: (share) => (share > 0.97 ? 0.004 : 0.0092), color: (_, height) => blend(0x7a3f20, PASTRY, height * 1.35), sides: 7, flat: 1 });
    const glaze = Array.from({ length: 9 }, (_, i): Vec => [(i % 2 ? 1 : -1) * 0.036 * Math.sin(((i + 1) / 10) * Math.PI), (i / 8 - 0.5) * 0.08, 0.0375]);
    rolled(a, smoothed(glaze, 22), { radius: () => 0.0034, color: () => SUGAR, sides: 5 });
  }));
}

export function eclair(a: Carver, at: Vec, turn: number, icing: number): void {
  a.at(at, [0, 0, turn], () => a.good("eclair", () => {
    const path = Array.from({ length: 11 }, (_, i): Vec => [0, (i / 10 - 0.5) * 0.128, 0.019]);
    const plump = (share: number) => 0.0235 * Math.sqrt(Math.max(0.05, 1 - Math.abs(share * 2 - 1) ** 4));
    rolled(a, path, { radius: plump, color: (_, height) => blend(PASTRY_DARK, PASTRY, 0.35 + height), sides: 10 });
    const top = path.slice(1, 10).map(([, y, z], i): Vec[] => [-1, -0.6, 0, 0.6, 1].map((side) => {
      const angle = side * (0.92 + 0.12 * Math.sin(i * 2.1 + side)) * (i === 0 || i === 8 ? 0.55 : 1);
      const r = plump((i + 1) / 10) + (Math.abs(side) === 1 ? 0.0002 : 0.0026);
      return [Math.sin(angle) * r, y, z + Math.cos(angle) * r];
    }));
    a.sheet(top, [0, 0, -0.1], () => ({ color: icing }), 80);
    const line = Array.from({ length: 11 }, (_, i): Vec => [(i % 2 ? 1 : -1) * 0.0085, (i / 10 - 0.5) * 0.086, 0.045]);
    a.tube(line, 0.0014, icing === CHOCOLATE ? CUSTARD : CHOCOLATE, 5);
  }));
}

export function strawberry(a: Carver, at: Vec, turn: Vec, size: number): void {
  a.at(at, turn, () => {
    a.lathe([[0, -0.9], [0.32, -0.62], [0.58, -0.16], [0.62, 0.16], [0.44, 0.42], [0, 0.46]].map(([r, z]) => [r! * size, z! * size] as const), [0, 0, 0], 0xcf2f35, 8, { smooth: 80, foot: 0xe2513f });
    a.closeUp(() => {
      for (let i = 0; i < 4; i += 1) a.ball(size * 0.055, [Math.cos(i * 2.4) * size * (0.36 + i * 0.065), Math.sin(i * 2.4) * size * (0.36 + i * 0.065), size * (-0.6 + i * 0.225)], 0xf3cf6d, 1);
    });
  });
}

export function berry(a: Carver, at: Vec, size: number): void {
  a.ball(size, at, 0x3a4673, 1, { foot: 0x232b4d });
  a.lathe([[size * 0.42, 0], [0, size * 0.1]], [at[0], at[1], at[2] + size * 0.94], 0x27305a, 6, { isOpen: true });
}

const sprigOfMint = (a: Carver, at: Vec, size: number): void => {
  a.closeUp(() => {
    for (const turn of [0.4, 2.3, 4.4]) a.leaf(size, size * 0.6, at, [0.5, 0, turn], blend(LEAF, 0xffffff, 0.18), LEAF, 0);
  });
};

export function tart(a: Carver, at: Vec, filling: "strawberries" | "berries" | "lemon"): void {
  a.at(at, [0, 0, a.random() * TAU], () => a.good("tart", () => {
    const flutes = 26;
    const shell = [[0.036, 0], [0.049, 0.024], [0.0465, 0.0245], [0.043, 0.015]] as const;
    a.sheet(shell.map(([r, z], row) => Array.from({ length: flutes + 1 }, (_, i): Vec => [Math.cos((i / flutes) * TAU) * (r + (row < 3 && i % 2 ? 0.0024 : 0)), Math.sin((i / flutes) * TAU) * (r + (row < 3 && i % 2 ? 0.0024 : 0)), z])), null, (row, column) => ({ color: row ? 0xe6b56a : column % 2 ? PASTRY : 0xc4853c }), 80);
    const cream = filling === "lemon" ? 0xf4cf4e : CUSTARD;
    a.lathe([[0.0455, 0.015], [0.044, 0.021], [0, 0.023]], [0, 0, 0], cream, 18, { isOpen: true, smooth: 70 });
    if (filling === "strawberries") {
      around(5, (angle) => strawberry(a, [Math.cos(angle) * 0.026, Math.sin(angle) * 0.026, 0.027], [1.15, 0, angle - Math.PI / 2], 0.019));
      sprigOfMint(a, [0, 0, 0.032], 0.02);
    } else if (filling === "berries") {
      around(7, (angle) => berry(a, [Math.cos(angle) * 0.031, Math.sin(angle) * 0.031, 0.028], 0.0093));
      around(3, (angle) => berry(a, [Math.cos(angle + 0.5) * 0.0125, Math.sin(angle + 0.5) * 0.0125, 0.032], 0.0093));
      sprigOfMint(a, [0, 0, 0.041], 0.018);
    } else around(8, (angle) => rosette(a, [Math.cos(angle) * 0.031, Math.sin(angle) * 0.031, 0.022], 0.0105, SUGAR, 0xd8a866));
  }));
}

export function rosette(a: Carver, at: Vec, size: number, color: number, tip = blend(color, 0xffffff, 0.35)): void {
  a.lathe([[size * 0.86, 0], [size, size * 0.28], [size * 0.7, size * 0.5], [size * 0.76, size * 0.74], [size * 0.42, size * 1.05], [0, size * 1.8]], at, tip, 7, { smooth: 80, foot: color, isOpen: true });
}

export function cherry(a: Carver, at: Vec, size: number): void {
  a.ball(size, at, 0xb01e2c, 1, { foot: 0x7a1422, stretch: [1, 1, 0.92] });
  a.tube([[at[0], at[1], at[2] + size * 0.8], [at[0] + size * 0.3, at[1], at[2] + size * 2], [at[0] + size, at[1], at[2] + size * 3.1]], size * 0.1, 0x6a7a34, 5);
}

export function gingerbread(a: Carver, at: Vec, turn: Vec, high: number, isBitten = false): void {
  const s = high / 2;
  const half = [[0, -0.14], [0.16, -0.52], [0.26, -0.92], [0.42, -1], [0.55, -0.88], [0.44, -0.5], [0.33, -0.1], [0.33, 0.12], [0.6, 0.02], [0.8, 0.12], [0.8, 0.3], [0.62, 0.38], [0.24, 0.42], [0.2, 0.46], [0.34, 0.6], [0.36, 0.78], [0.24, 0.95], [0, 1]] as const;
  const whole = [...half, ...half.slice(1, -1).toReversed().map(([x, z]) => [-x, z] as const)];
  const outline = isBitten ? whole.map(([x, z]) => (z < -0.4 && x < 0 ? [x * 0.7 - 0.08, -0.46 + Math.abs(Math.sin(x * 14)) * 0.1] as const : [x, z] as const)) : whole;
  a.at(at, turn, () => a.good("gingerbread", () => {
    const thick = 0.011;
    const ring = (y: number, share: number): Vec[] => [...outline, outline[0]!].map(([x, z]) => [x * s * share, y, z * s * share]);
    a.sheet([ring(0, 0.9), ring(0.002, 1), ring(thick - 0.002, 1), ring(thick, 0.95)], [0, thick / 2, 0], (row) => ({ color: row === 1 ? 0x8f4f26 : 0xa8642f }), 50);
    const rim = [...outline, outline[0]!];
    const spine = rim.map(([, z]): Vec => [0, 0, Math.min(0.94, Math.max(-0.14, z)) * s]);
    a.sheet([rim.map(([x, z]): Vec => [x * s * 0.9, 0, z * s * 0.9]), spine], [0, 1, 0], () => ({ color: 0xb06a34 }), 80);
    for (const side of [-1, 1]) {
      a.ball(0.034 * high, [side * 0.12 * s, -0.001, 0.72 * s], SUGAR, 1, { stretch: [0.6, 0.35, 0.7] });
      a.tube([[side * 0.74 * s, -0.002, 0.08 * s], [side * 0.68 * s, -0.002, 0.2 * s], [side * 0.72 * s, -0.002, 0.34 * s]], 0.0014, SUGAR, 5);
      if (!isBitten || side > 0) a.tube([[side * 0.28 * s, -0.002, -0.8 * s], [side * 0.38 * s, -0.002, -0.74 * s], [side * 0.48 * s, -0.002, -0.76 * s]], 0.0014, SUGAR, 5);
    }
    a.tube([[-0.13 * s, -0.002, 0.6 * s], [-0.05 * s, -0.002, 0.54 * s], [0.05 * s, -0.002, 0.54 * s], [0.13 * s, -0.002, 0.6 * s]], 0.0013, SUGAR, 5);
    for (const z of [0.28, 0.08]) a.ball(0.03 * high, [0, -0.001, z * s], 0xc8473c, 1, { stretch: [1, 0.45, 1] });
  }));
}

export interface Baked {
  readonly radius: number;
  readonly high: number;
  readonly sponge: number;
  readonly cream: number;
  readonly icing: number;
  readonly drip: number | null;
  readonly isCut: boolean;
}

export function layers(a: Carver, at: Vec, { radius, high, sponge, cream, icing, drip, isCut }: Baked): void {
  const [sides, from, to] = [28, isCut ? -1.05 : 0, isCut ? -1.05 + TAU - 0.72 : TAU];
  const angles = Array.from({ length: sides + 1 }, (_, i) => mix(from, to, i / sides));
  const ring = (r: number, z: number): Vec[] => angles.map((angle) => [Math.cos(angle) * r, Math.sin(angle) * r, z]);
  a.at(at, [0, 0, 0], () => {
    const wall = [[radius - 0.002, 0], [radius, 0.004], [radius, high - 0.006], [radius - 0.006, high], [0.0002, high]] as const;
    a.sheet(wall.map(([r, z]) => ring(r, z)), [0, 0, high / 2], () => ({ color: icing }), 60);
    if (isCut) for (const [side, angle] of [[1, from], [-1, to]] as const) {
      const bands = [0.004, 0.27, 0.35, 0.62, 0.7, 0.96].map((share) => share * high);
      const face = bands.map((z): Vec[] => [0.0002, radius - 0.007, radius].map((r) => [Math.cos(angle) * r, Math.sin(angle) * r, z]));
      a.sheet(face, [Math.cos(angle + side) * 0.05, Math.sin(angle + side) * 0.05, high / 2], (row, column) => ({ color: column || row % 2 ? cream : sponge }), 30);
    }
    if (drip !== null) {
      const drops = angles.map((_, i) => high * (0.1 + 0.42 * (i % 4 === 0 ? a.random() * 0.6 + 0.4 : i % 2 ? 0.12 : 0)));
      const skirt = angles.map((angle, i): Vec => [Math.cos(angle) * (radius + 0.0024), Math.sin(angle) * (radius + 0.0024), high - drops[i]!]);
      a.sheet([skirt, ring(radius + 0.0036, high - 0.006), ring(radius - 0.004, high + 0.003), ring(0.0002, high + 0.003)], [0, 0, high / 2], () => ({ color: drip }), 65);
    }
  });
}

export function cakeStand(a: Carver, radius: number, foot: number, color: number): void {
  a.lathe([[0.066, 0], [0.05, 0.012], [0.02, 0.026], [0.013, foot * 0.5], [0.05, foot - 0.006], [radius, foot + 0.003], [radius + 0.001, foot + 0.012], [radius - 0.006, foot + 0.009], [0, foot + 0.009]], [0, 0, 0], color, 26, { smooth: 60 });
  around(16, (angle) => a.ball(0.0072, [Math.cos(angle) * (radius + 0.001), Math.sin(angle) * (radius + 0.001), foot + 0.0055], color, 1));
}
