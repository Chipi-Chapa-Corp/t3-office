import { Carver } from "../../../world/carver.ts";
import { blend, type Vec } from "../../../world/sculptor.ts";

const UPRIGHT = Math.PI / 2;
const GILT = 0xb98d3e;
const GROOVE = 0x5a3f1e;
const CARD = 0xeee3c9;
const INK = 0x1f1b1a;
const NIGHT = { high: 0x26354c, low: 0x8497a4, sea: 0x3d5563, foam: 0xc9d6d4, moon: 0xf6edcd } as const;
const FACING = { turn: [UPRIGHT, 0, 0] } as const;
const MOULDING = [[0, 0.002], [0.006, 0.014], [0.014, 0.012], [0.03, 0.032], [0.046, 0.034], [0.056, 0.022], [0.06, 0]] as const;
const PROFILE = [[-0.02, -0.15], [0.09, -0.15], [0.07, -0.09], [0.035, -0.06], [0.03, -0.035], [0.05, -0.03], [0.058, -0.012], [0.053, 0.002], [0.066, 0.018], [0.052, 0.045], [0.05, 0.085], [0.02, 0.115], [-0.03, 0.12], [-0.055, 0.1], [-0.085, 0.1], [-0.09, 0.06], [-0.06, 0.03], [-0.04, -0.02], [-0.045, -0.06], [-0.1, -0.09], [-0.12, -0.15]] as const;

function frame(a: Carver, wide: number, high: number): void {
  const rows = MOULDING.map(([beyond, proud]): Vec[] => {
    const [x, up] = [wide / 2 + beyond, high / 2 + beyond];
    return [[-x, -proud, -up], [x, -proud, -up], [x, -proud, up], [-x, -proud, up], [-x, -proud, -up]];
  });
  a.sheet(rows, [0, 5, 0], (row) => ({ color: row === 1 ? GROOVE : GILT }));
}

function wreck(): Carver {
  const a = new Carver(1715, 0.05);
  const [wide, high] = [0.74, 0.4];
  frame(a, wide, high);
  a.quad(wide, high, [0, -0.002, 0], NIGHT.high, { foot: NIGHT.low });
  a.cylinder(0.032, 0.002, [0.14, -0.003, 0.1], NIGHT.moon, 0, 24, FACING);
  for (const [x, up, long] of [[0.17, 0.112, 0.17], [0.1, 0.086, 0.13], [0.2, 0.07, 0.1], [-0.2, 0.13, 0.2]] as const) a.box([long, 0.002, 0.007], [x, -0.007, up], blend(NIGHT.high, NIGHT.low, 0.5), 0.0009);
  a.quad(wide, 0.17, [0, -0.005, -0.115], blend(NIGHT.sea, NIGHT.low, 0.3), { foot: NIGHT.sea });
  for (let i = 0; i < 15; i += 1) a.box([0.03 + a.random() * 0.06, 0.002, 0.003], [(a.random() - 0.5) * 0.62, -0.007, -0.05 - a.random() * 0.13], blend(NIGHT.sea, NIGHT.foam, 0.3 + a.random() * 0.6));
  a.at([-0.09, -0.009, -0.055], [0, 0.26, 0], () => {
    a.plate([[-0.1, 0], [-0.075, -0.035], [0.06, -0.035], [0.105, 0.012], [0.03, 0]], 0.003, [0, 0, 0], INK, 0, FACING);
    a.tube([[-0.02, 0, 0], [-0.015, 0, 0.13]], 0.0028, INK, 5);
    a.tube([[-0.05, 0, 0.085], [0.03, 0, 0.1]], 0.002, INK, 5);
    a.tube([[0.045, 0, 0], [0.055, 0, 0.06]], 0.0024, INK, 5);
  });
  a.plate([[-0.37, -0.2], [0.02, -0.2], [-0.04, -0.17], [-0.13, -0.16], [-0.2, -0.125], [-0.29, -0.115], [-0.37, -0.08]], 0.003, [0, -0.008, 0], 0x2a2a2c, 0, FACING);
  a.box([0.12, 0.004, 0.022], [0, -0.034, -high / 2 - 0.031], CARD, 0.001);
  return a;
}

function silhouette(seed: number, facing: number): () => Carver {
  return () => {
    const a = new Carver(seed, 0.05);
    a.lathe([[0.1, 0.002], [0.106, 0.014], [0.116, 0.024], [0.128, 0.022], [0.136, 0.008], [0.138, 0]], [0, 0, 0], INK, 36, { ...FACING, stretch: [1, 1.25, 1], smooth: 50, isOpen: true });
    a.lathe([[0, 0.003], [0.104, 0.003]], [0, 0, 0], CARD, 36, { ...FACING, stretch: [1, 1.25, 1] });
    a.plate(PROFILE.map(([x, up]) => [x * 0.62 * facing, up * 0.72 + 0.005] as const), 0.0015, [0, -0.0045, 0], INK, 0, FACING);
    a.ring(0.014, 0.003, [0, -0.01, 0.192], GILT, 14, 6, [UPRIGHT, 0, 0]);
    return a;
  };
}

export const PICTURES = { seat_wreck: wreck, seat_shade: silhouette(1716, 1), seat_shadow: silhouette(1717, -1) };
