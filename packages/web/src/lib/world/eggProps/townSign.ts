import { Carver } from "../carver.ts";
import { blend } from "../sculptor.ts";
import { SIDES, UP } from "../shopJoinery.ts";
import { inscribe } from "./joinery.ts";

const [TIMBER, BARE, BOARD, FRAME] = [0x5a4230, 0x8a6b4a, 0x6a4529, 0x4a3020] as const;
const [PINE, FAR_PINE, SNOW, PAINT] = [0x2f6b45, 0x24543a, 0xeef3ee, 0xf2efdc] as const;
const LEAF = { color: 0x8fe0a4 };

type Outline = readonly (readonly [number, number])[];

function peak(a: Carver, x: number, y: number, high: number, wide: number, color: number): void {
  const slopes: Outline = [[-wide, 0], [wide, 0], [wide * 0.52, high * 0.5], [wide * 0.3, high * 0.64], [wide * 0.05, high], [-wide * 0.1, high * 0.94], [-wide * 0.34, high * 0.6], [-wide * 0.6, high * 0.42]];
  const cap: Outline = [[wide * 0.3, high * 0.64], [wide * 0.05, high], [-wide * 0.1, high * 0.94], [-wide * 0.34, high * 0.6], [-wide * 0.2, high * 0.66], [-wide * 0.09, high * 0.55], [wide * 0.04, high * 0.68], [wide * 0.17, high * 0.56]];
  a.plate(slopes, 0.05, [x, y, 2.1], color, 0, { turn: [UP, 0, 0] });
  a.plate(cap, 0.008, [x, y - 0.05, 2.1], SNOW, 0, { turn: [UP, 0, 0] });
}

export function twinPeaksSign(): Carver {
  const a = new Carver(897, 0);
  for (const side of SIDES) {
    a.at([side * 0.82, 0.02, 0], [0, side * 0.012, side * 0.3], () => {
      a.lathe([[0.088, -0.06], [0.082, 0.3], [0.076, 1.3], [0.072, 2.18]], [0, 0, 0], TIMBER, 8, { smooth: 60, isOpen: true, foot: 0x3d3a2a });
      a.lathe([[0.072, 2.18], [0.05, 2.215], [0.0001, 2.225]], [0, 0, 0], BARE, 8, { isOpen: true });
    });
    a.ball(0.12, [side * 0.86, 0.06, 0.01], 0x73766f, 1, { stretch: [1.2, 1, 0.6], rough: 0.12 });
  }
  for (let i = 0; i < 4; i += 1) a.box([1.62, 0.05, 0.236], [(a.random() - 0.5) * 0.012, -0.07, 1.26 + i * 0.24], blend(BOARD, i % 2 ? 0xffffff : 0, 0.05 + a.random() * 0.04));
  a.box([1.6, 0.01, 0.95], [0, -0.07, 1.62], FRAME);
  for (const z of [1.105, 2.095]) a.box([1.74, 0.075, 0.06], [0, -0.075, z], FRAME, 0.012);
  a.mirrored(() => {
    a.box([0.06, 0.075, 0.94], [0.84, -0.075, 1.6], FRAME, 0.012);
    for (const z of [1.3, 1.9]) a.quad(0.022, 0.022, [0.84, -0.115, z], 0x9aa1a9);
  });
  peak(a, 0.3, -0.05, 0.44, 0.52, FAR_PINE);
  peak(a, -0.24, -0.075, 0.54, 0.56, PINE);
  a.at([0, -0.098, 0], [0, 0, 0], () => {
    inscribe(a, "WELCOME TO", 0.088, [0, 0, 1.945], { color: PAINT }, 0.015);
    inscribe(a, "TWIN PEAKS", 0.198, [0, 0, 1.705], LEAF, 0.036);
    a.quad(1.34, 0.012, [0, 0, 1.545], PAINT);
    inscribe(a, "POPULATION", 0.082, [0, 0, 1.445], { color: PAINT }, 0.014);
    inscribe(a, "51", 0.15, [-0.16, 0, 1.27], { color: PAINT }, 0.026);
    a.quad(0.022, 0.05, [-0.032, 0, 1.185], PAINT, { turn: [0, 0.35, 0] });
    inscribe(a, "201", 0.15, [0.18, 0, 1.27], { color: PAINT }, 0.026);
  });
  return a;
}
