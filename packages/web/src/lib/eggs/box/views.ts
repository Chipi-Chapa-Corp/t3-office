import type { Carver } from "../../world/carver.ts";
import type { Vec } from "../../world/sculptor.ts";
import { disc, LIT, SIDES, TAU, UP } from "../../world/shopJoinery.ts";
import type { PORTS } from "./ports.ts";

const [LINE, FAINT, HOT, WARM] = [0x7fe6d4, 0x2f7a78, 0xfff0c0, 0xffa050] as const;
const THIN = 0.0075;

const line = (a: Carver, path: readonly (readonly [number, number])[], color: number = LINE, thickness = THIN): void => a.tube(path.map(([x, z]): Vec => [x, 0, z]), thickness, color, 5, LIT);
const loop = (a: Carver, x: number, z: number, radius: number, color: number = LINE, thickness = THIN): void => a.ring(radius, thickness, [x, 0, z], color, 24, 5, [UP, 0, 0]);
const dot = (a: Carver, x: number, z: number, radius: number, color: number = HOT): void => a.at([x, 0, z], [UP, 0, 0], () => disc(a, radius, 0.004, [0, 0, 0], color, 14, 0, LIT));

function titled(a: Carver, name: string): void {
  a.write(name, 0.075, [0, 0, -0.36], HOT, [0, 0, 0], 0.0062, LIT);
  line(a, [[-0.7, -0.25], [0.7, -0.25]], FAINT, 0.005);
}

type Asset = (typeof PORTS)[number]["asset"];

export const VIEWS: Readonly<Record<Asset, (a: Carver) => void>> = {
  telescope: (a) => {
    titled(a, "A TOWER");
    line(a, [[-0.2, -0.25], [-0.2, 0.12], [0, 0.4], [0.2, 0.12], [0.2, -0.25]]);
    line(a, [[-0.2, 0.12], [0.2, 0.12]]);
    loop(a, 0, 0, 0.07);
    line(a, [[0, 0], [0, 0.045]], HOT);
    line(a, [[0, 0], [0.03, -0.01]], HOT);
    line(a, [[0.26, -0.1], [0.44, 0.02]], HOT, 0.014);
    line(a, [[0.34, -0.05], [0.3, -0.25]]);
    for (const [x, z] of [[-0.5, 0.3], [-0.35, 0.16], [0.5, 0.33], [0.62, 0.18]] as const) dot(a, x, z, 0.012);
  },
  bandstand: (a) => {
    titled(a, "A CONCERT");
    line(a, [[-0.42, 0.14], [0, 0.36], [0.42, 0.14], [-0.42, 0.14]]);
    for (const x of [-0.34, -0.12, 0.12, 0.34]) line(a, [[x, 0.14], [x, -0.17]]);
    line(a, [[-0.44, -0.17], [0.44, -0.17], [0.44, -0.25]]);
    for (const [x, z] of [[-0.02, -0.08], [0.2, 0.02], [-0.24, 0]] as const) {
      dot(a, x, z, 0.026, WARM);
      line(a, [[x + 0.022, z], [x + 0.022, z + 0.11], [x + 0.06, z + 0.085]], WARM);
    }
  },
  fountain: (a) => {
    titled(a, "THE MARKET");
    line(a, [[-0.36, -0.12], [-0.28, -0.24], [0.28, -0.24], [0.36, -0.12], [-0.36, -0.12]]);
    line(a, [[0, -0.12], [0, 0.12]]);
    for (const side of SIDES) for (const wide of [0.12, 0.24]) line(a, Array.from({ length: 8 }, (_, i): readonly [number, number] => [side * wide * (i / 7), 0.12 + Math.sin((i / 7) * 2.7) * 0.2 - (i / 7) * 0.26]), HOT);
  },
  dark_souls_bonfire: (a) => {
    titled(a, "AN AGE OF FIRE");
    line(a, [[0.04, -0.2], [-0.02, 0.36]], HOT, 0.012);
    line(a, [[-0.09, 0.2], [0.07, 0.22]], HOT, 0.01);
    for (const [wide, tall] of [[0.24, 0.34], [0.13, 0.2]] as const) line(a, [[-wide, -0.22], [-wide * 0.8, tall * 0.3], [-wide * 0.35, 0], [0, tall], [wide * 0.4, 0.02], [wide * 0.85, tall * 0.4], [wide, -0.22]], WARM);
    line(a, [[-0.38, -0.22], [0.38, -0.22]]);
  },
  rubber_duck: (a) => {
    titled(a, "THE SEASIDE");
    loop(a, 0.12, 0.17, 0.085, WARM);
    line(a, [[0.2, 0.17], [0.27, 0.14], [0.2, 0.12]], WARM);
    line(a, [[0.04, 0.12], [-0.1, 0.05], [-0.24, 0.1], [-0.2, -0.05], [-0.08, -0.11], [0.12, -0.11], [0.22, -0.02], [0.18, 0.1]], WARM);
    dot(a, 0.14, 0.19, 0.012);
    for (const [z, shift] of [[-0.13, 0], [-0.2, 0.08]] as const) line(a, Array.from({ length: 25 }, (_, i): readonly [number, number] => [-0.6 + i * 0.05, z + Math.sin(i * 0.9 + shift * 20) * 0.02]));
  },
  headstone: (a) => {
    titled(a, "A FUNERAL");
    line(a, [[-0.17, -0.25], [-0.17, 0.12], ...Array.from({ length: 9 }, (_, i): readonly [number, number] => [-Math.cos((i / 8) * Math.PI) * 0.17, 0.12 + Math.sin((i / 8) * Math.PI) * 0.17]), [0.17, -0.25]]);
    a.write("YOU", 0.09, [0, 0, 0.08], HOT, [0, 0, 0], 0.007, LIT);
    for (const x of [-0.46, 0.42]) line(a, [[x, -0.25], [x, 0.02], [x - 0.09, 0.14]], FAINT);
    loop(a, 0.52, 0.28, 0.06, HOT);
  },
  crane: (a) => {
    titled(a, "THE FUTURE");
    for (const side of SIDES) line(a, [[-0.2 + side * 0.035, -0.25], [-0.2 + side * 0.035, 0.32]]);
    for (let i = 0; i < 6; i += 1) line(a, [[-0.235, -0.25 + i * 0.095], [-0.165, -0.155 + i * 0.095]], FAINT);
    line(a, [[-0.42, 0.28], [0.44, 0.28]]);
    line(a, [[-0.2, 0.4], [0.4, 0.28]], FAINT);
    line(a, [[0.3, 0.28], [0.3, 0.05]]);
    line(a, [[0.2, 0.05], [0.4, 0.05], [0.4, -0.07], [0.2, -0.07], [0.2, 0.05]], WARM);
  },
};

export function home(a: Carver): void {
  titled(a, "HOME. FOR NOW");
  line(a, [[-0.12, -0.25], [-0.12, 0.22], [0.12, 0.22], [0.12, -0.25]]);
  line(a, [[0, -0.22], [0, 0.14]], FAINT);
  line(a, [[-0.14, 0.17], [0.14, 0.17]]);
  line(a, [[-0.09, 0.22], [-0.07, 0.27], [0.07, 0.27], [0.09, 0.22]]);
  dot(a, 0, 0.32, 0.024);
  for (const side of SIDES) line(a, [[side * 0.03, 0.1], [side * 0.09, 0.1], [side * 0.09, 0.02], [side * 0.03, 0.02], [side * 0.03, 0.1]], HOT);
}

export function vortex(a: Carver): void {
  for (let arm = 0; arm < 5; arm += 1) line(a, Array.from({ length: 22 }, (_, i): readonly [number, number] => {
    const [turn, away] = [(arm / 5) * TAU + i * 0.19, 0.03 + i * 0.0185];
    return [Math.cos(turn) * away, Math.sin(turn) * away];
  }), arm % 2 ? LINE : WARM);
  dot(a, 0, 0, 0.035);
}
