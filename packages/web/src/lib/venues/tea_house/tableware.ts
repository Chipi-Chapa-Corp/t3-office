import { Carver } from "../../world/carver.ts";
import type { Vec } from "../../world/sculptor.ts";
import { BRASS, IRON, LIT, PAINTED, SIDES, UP, WALNUT, WHITE } from "../../world/shopJoinery.ts";
import type { Recipes } from "../venue.ts";

type Profile = readonly (readonly [radius: number, height: number])[];

const ROUND = 28;
const SMOOTH = { smooth: 60 } as const;
const [CLAY, RAW_CLAY, GLAZE, ASH_GLAZE, IRON_GLAZE] = [0x8a6a50, 0xa8845f, 0x54707a, 0x86a0a0, 0x6a4a35] as const;
const [TEA, STALK, CANE, BRONZE, EMBER, ASHES] = [0x8fa04c, 0xc9bf86, 0xb08d55, 0x6b5a3e, 0xe8622c, 0xb9b2a6] as const;
const [PAPER, INK, SEAL, SHADOW] = [0xf3ead2, 0x2a2624, 0xb8322a, 0x3a2f28] as const;

function arch(span: number, foot: number, height: number): Vec[] {
  return Array.from({ length: 13 }, (_, i): Vec => [-Math.cos((i / 12) * Math.PI) * span, 0, foot + Math.sin((i / 12) * Math.PI) * height]);
}

function spout(a: Carver, from: Vec, lean: number, profile: Profile, color: number): void {
  a.at(from, [0, lean, 0], () => a.lathe(profile, [0, 0, 0], color, 16, { ...SMOOTH, isOpen: true }));
}

function lugs(a: Carver, apart: number, height: number, radius: number, thickness: number, color: number): void {
  for (const side of SIDES) a.ring(radius, thickness, [side * apart, 0, height], color, 12, 6, [UP, 0, 0]);
}

function onTheTin(a: Carver, angle: number, height: number, size: Vec, color: number, lift = 0): void {
  a.at([0, 0, 0], [0, 0, angle], () => a.box(size, [0, -0.0611 - lift, height], color));
}

export const TABLEWARE = {
  tea_cup: () => {
    const a = new Carver(705, 0.05);
    a.good("cup", () => {
      a.lathe([[0, 0.0035], [0.0175, 0.0035], [0.019, 0.0006], [0.0205, 0], [0.0235, 0], [0.025, 0.0012], [0.0252, 0.0055], [0.0245, 0.0085], [0, 0.0085]], [0, 0, 0], RAW_CLAY, ROUND, SMOOTH);
      a.lathe(
        [[0.0246, 0.0072], [0.0268, 0.0078], [0.0285, 0.0095], [0.0335, 0.0155], [0.0372, 0.024], [0.0393, 0.037], [0.0403, 0.055], [0.0409, 0.0685], [0.0408, 0.0703], [0.0399, 0.0712], [0.0389, 0.0702], [0.0379, 0.055], [0.0367, 0.037], [0.0338, 0.024], [0.027, 0.0168], [0.014, 0.0138], [0, 0.0134]],
        [0, 0, 0], WHITE, ROUND, { ...SMOOTH, ...PAINTED, isOpen: true },
      );
      a.lathe([[0.0411, 0.0682], [0.0412, 0.0704], [0.04, 0.0716], [0.0386, 0.0704], [0.0385, 0.0688]], [0, 0, 0], IRON_GLAZE, ROUND, { ...SMOOTH, isOpen: true });
      for (const [low, high] of [[0.0262, 0.0275], [0.0295, 0.0301]] as const) a.lathe([[0.0382, low], [0.0385, high]], [0, 0, 0], IRON_GLAZE, ROUND, { isOpen: true });
      a.ball(0.0032, [0.0278, 0.004, 0.0088], WHITE, 2, { ...PAINTED, stretch: [0.7, 1, 1.5] });
      a.cylinder(0.0379, 0.0014, [0, 0, 0.0525], TEA, 0, ROUND);
      a.box([0.0011, 0.0011, 0.009], [0.012, -0.008, 0.0555], STALK, 0, { turn: [0.2, 0.15, 0] });
    });
    return a;
  },
  teapot: () => {
    const a = new Carver(704, 0.1);
    a.good("teapot", () => {
      a.lathe([[0, 0.004], [0.045, 0.004], [0.047, 0], [0.053, 0], [0.055, 0.0025], [0.0545, 0.012], [0, 0.012]], [0, 0, 0], CLAY, ROUND, SMOOTH);
      a.lathe([[0.054, 0.0095], [0.06, 0.0115], [0.078, 0.024], [0.0905, 0.042], [0.0955, 0.06], [0.0925, 0.079], [0.081, 0.095], [0.064, 0.1045], [0.052, 0.1075], [0.0495, 0.1068], [0.049, 0.103], [0, 0.103]], [0, 0, 0], GLAZE, ROUND, { ...SMOOTH, isOpen: true });
      a.lathe([[0.0937, 0.078], [0.0822, 0.0955], [0.0648, 0.1053], [0.052, 0.1083], [0.0492, 0.107]], [0, 0, 0], ASH_GLAZE, ROUND, { ...SMOOTH, isOpen: true });
      for (const [angle, length] of [[0.9, 0.013], [2.2, 0.019], [2.7, 0.009], [4.1, 0.016], [5.2, 0.011]] as const) a.ball(0.0055, [Math.cos(angle) * 0.0925, Math.sin(angle) * 0.0925, 0.078 - length / 3], ASH_GLAZE, 1, { stretch: [0.6, 0.6, length / 0.0055] });
      a.lathe([[0, 0.105], [0.0455, 0.105], [0.0472, 0.1072], [0.0462, 0.1105], [0.036, 0.1165], [0.018, 0.1205], [0.0098, 0.1216], [0.0078, 0.1245], [0.0108, 0.1295], [0.0114, 0.1335], [0.008, 0.1372], [0, 0.1382]], [0, 0, 0], GLAZE, ROUND, SMOOTH);
      a.cylinder(0.0022, 0.0012, [0.026, 0.012, 0.1185], SHADOW, 0, 8);
      spout(a, [0.076, 0, 0.05], 0.86, [[0.026, 0], [0.0205, 0.016], [0.0155, 0.038], [0.0125, 0.062], [0.0118, 0.08], [0.0105, 0.0822], [0.0088, 0.0812], [0.0084, 0.064], [0, 0.062]], GLAZE);
      lugs(a, 0.074, 0.105, 0.0085, 0.0034, GLAZE);
      const handle = arch(0.074, 0.107, 0.095);
      a.tube(handle, 0.0048, WALNUT, 8);
      a.tube(handle.slice(3, 10), 0.0072, CANE, 8);
    });
    return a;
  },
  tea_tin: () => {
    const a = new Carver(706, 0.1);
    a.good("tin", () => {
      a.cylinder(0.0622, 0.006, [0, 0, 0], BRASS, 0.002, ROUND);
      a.cylinder(0.0605, 0.12, [0, 0, 0.004], WHITE, 0.001, ROUND, PAINTED);
      a.cylinder(0.0585, 0.006, [0, 0, 0.1235], SHADOW, 0, ROUND);
      a.lathe([[0.06, 0.1282], [0.0634, 0.1284], [0.0646, 0.1302], [0.0638, 0.1322], [0.0622, 0.1334], [0.0622, 0.1655], [0.061, 0.1686], [0.058, 0.1698], [0.0525, 0.1698], [0.0505, 0.1682], [0, 0.1688]], [0, 0, 0], BRASS, ROUND, { ...SMOOTH, isOpen: true });
      a.at([0, 0, 0], [0, 0, 2.7], () => a.box([0.012, 0.0014, 0.117], [0, -0.0604, 0.0645], WHITE, 0, PAINTED));
      for (let i = -3; i <= 3; i += 1) onTheTin(a, i * 0.15, 0.066, [0.0094, 0.0012, 0.07], PAPER);
      for (const [x, z, width, height] of [[0, 0.092, 0.013, 0.0018], [0, 0.0865, 0.0018, 0.012], [-0.004, 0.083, 0.006, 0.0016], [0, 0.0725, 0.011, 0.0017], [-0.0045, 0.0665, 0.0017, 0.011], [0.0045, 0.0665, 0.0017, 0.011], [0, 0.0615, 0.0105, 0.0016]] as const) onTheTin(a, x / 0.061, z, [width, 0.0006, height], INK, 0.0008);
      onTheTin(a, 0.27, 0.042, [0.0085, 0.0006, 0.0085], SEAL, 0.0008);
      onTheTin(a, 1.7, 0.127, [0.013, 0.0008, 0.034], PAPER, 0.0018);
    });
    return a;
  },
  iron_kettle: () => {
    const a = new Carver(709, 0.2);
    a.lathe([[0, 0.012], [0.1, 0.012], [0.104, 0], [0.116, 0], [0.12, 0.006], [0.142, 0.03], [0.15, 0.062], [0.151, 0.086], [0.147, 0.0915], [0.139, 0.0905], [0.136, 0.078], [0, 0.076]], [0, 0, 0], CLAY, ROUND, SMOOTH);
    a.cylinder(0.135, 0.004, [0, 0, 0.076], ASHES, 0, ROUND);
    for (let i = 0; i < 9; i += 1) a.ball(0.02 + a.random() * 0.007, [Math.cos(i * 2.4) * 0.026 * Math.sqrt(i), Math.sin(i * 2.4) * 0.026 * Math.sqrt(i), 0.084], i % 3 ? EMBER : SHADOW, 1, i % 3 ? LIT : {});
    for (const turn of [0.5, 2.6, 4.7]) a.box([0.012, 0.012, 0.026], [Math.cos(turn) * 0.088, Math.sin(turn) * 0.088, 0.091], IRON, 0.002);
    a.good("kettle", () => {
      a.lathe([[0, 0.104], [0.085, 0.104], [0.1, 0.112], [0.128, 0.145], [0.1395, 0.175], [0.1405, 0.192], [0.134, 0.222], [0.115, 0.248], [0.085, 0.264], [0.065, 0.269], [0.063, 0.2735], [0.058, 0.2735], [0.057, 0.2685], [0, 0.2685]], [0, 0, 0], IRON, ROUND, SMOOTH);
      a.lathe([[0.139, 0.1795], [0.1428, 0.1825], [0.139, 0.1855]], [0, 0, 0], IRON, ROUND, { isOpen: true });
      for (const [row, height, radius] of [[0, 0.2, 0.1388], [1, 0.213, 0.136]] as const) for (let i = 0; i < 24; i += 1) a.ball(0.0046, [Math.cos(((i + row / 2) / 24) * Math.PI * 2) * radius, Math.sin(((i + row / 2) / 24) * Math.PI * 2) * radius, height], IRON, 1);
      a.lathe([[0, 0.27], [0.0545, 0.27], [0.0552, 0.2745], [0.05, 0.279], [0.025, 0.284], [0.009, 0.286], [0.0065, 0.29], [0.011, 0.296], [0.0125, 0.302], [0.009, 0.307], [0, 0.3085]], [0, 0, 0], BRONZE, ROUND, SMOOTH);
      spout(a, [0.116, 0, 0.192], 0.85, [[0.034, 0], [0.027, 0.02], [0.0195, 0.044], [0.0158, 0.07], [0.0148, 0.084], [0.0128, 0.0865], [0.0108, 0.0855], [0.0104, 0.066], [0, 0.064]], IRON);
      lugs(a, 0.107, 0.262, 0.0125, 0.0046, IRON);
      a.tube(arch(0.107, 0.266, 0.112), 0.0064, IRON, 8);
    });
    return a;
  },
} satisfies Recipes;
