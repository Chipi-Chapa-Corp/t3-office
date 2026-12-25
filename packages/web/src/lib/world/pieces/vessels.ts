import type { Carver, Finish } from "../carver.ts";
import { blend, type Vec } from "../sculptor.ts";
import { any, BRASS, CREAM, disc, TAU, turned, UP, WHITE } from "../shopJoinery.ts";
import { arc, GLOSSY, INK, PAPER, POLISHED, wrap } from "./fittings.ts";

const DRINKS = ["CIDER", "PLUM", "RYE", "ELDER", "TONIC", "QUINCE", "GINGER", "MALT"] as const;
const PRESERVES = ["PEAR", "FIG", "BEET", "HONEY", "PLUM", "OLIVE", "LEMON", "CURRY"] as const;
const STAMPS = [0x9c3f38, 0x2f5d58, 0x35507a, 0xc08a34] as const;
const CORK = 0xc49a66;
const FRONT = UP * 3;

function pasted(a: Carver, word: string, radius: number, low: number, high: number, reach: number): void {
  const tall = high - low;
  const stamp = any(a, STAMPS);
  const arcOf = (lift: number) => arc(radius + lift, FRONT - reach, FRONT + reach, 5);
  wrap(a, arcOf(0.0015), low, high, PAPER);
  wrap(a, arcOf(0.0025), high - tall * 0.2, high - tall * 0.06, stamp);
  wrap(a, arcOf(0.0025), low + tall * 0.08, low + tall * 0.14, stamp);
  a.print(word, Math.min(tall * 0.3, (radius * 1.25) / (word.length * 0.8)), [0, -radius - 0.0035, low + tall * 0.47], INK, [0, 0, 0], 0.0014);
}

export function bottle(a: Carver, x: number, y: number, z: number, h: number, color: number): void {
  const fine = () => {
    const [r, neck] = [0.042, 0.0145];
    const [shoulder, throat] = [h * 0.56, h * 0.76];
    const full = shoulder + (throat - shoulder) * (0.2 + a.random() * 0.4);
    const widthAt = (level: number) => neck + ((r - neck) * (1 + Math.cos(Math.min(1, (level - shoulder) / (throat - shoulder)) * Math.PI))) / 2;
    const slope = (from: number, to: number) => [0, 0.35, 0.7, 1].map((t): readonly [number, number] => [widthAt(from + (to - from) * t), from + (to - from) * t]);
    turned(a, [[r * 0.9, 0], [r, 0.007], ...slope(shoulder, full)], [0, 0, 0], color, 14, GLOSSY);
    turned(a, [...slope(full, throat), [neck, h * 0.93]], [0, 0, 0], blend(color, WHITE, 0.3), 14, GLOSSY);
    turned(a, [[neck, h * 0.912], [neck + 0.0035, h * 0.925], [neck + 0.0025, h * 0.958], [neck * 0.7, h * 0.96]], [0, 0, 0], blend(color, WHITE, 0.15), 12, GLOSSY);
    if (a.random() < 0.6) turned(a, [[neck * 0.78, h * 0.95], [neck * 0.8, h * 0.998], [0, h]], [0, 0, 0], CORK, 10, { smooth: 40 });
    else turned(a, [[neck + 0.0045, h * 0.84], [neck + 0.005, h * 0.965], [neck * 0.8, h * 0.985], [0, h * 0.987]], [0, 0, 0], any(a, STAMPS), 12, { smooth: 40 });
    pasted(a, any(a, DRINKS), r, h * 0.14, h * 0.46, 1.25);
  };
  a.good("bottle", () => a.closeUp(() => a.at([x, y, z], [0, 0, (a.random() - 0.5) * 0.7], fine), () => turned(a, [[0.042, 0], [0.042, h * 0.6], [0.016, h * 0.78], [0.016, h], [0, h]], [x, y, z], color, 7)));
}

function screwed(a: Carver, h: number, lid: number): void {
  const finish: Finish = { ...(lid === BRASS ? POLISHED : GLOSSY), smooth: 35 };
  turned(a, [[0.057, h - 0.001], [0.0585, h + 0.002], [0.0585, h + 0.005], [0.056, h + 0.007], [0.0575, h + 0.009], [0.0575, h + 0.022], [0.053, h + 0.0265], [0.046, h + 0.0265], [0.044, h + 0.025], [0, h + 0.025]], [0, 0, 0], lid, 16, finish);
}

function tied(a: Carver, h: number, cloth: number): void {
  const frill = (radius: number, wave: number, z: number): Vec[] => Array.from({ length: 25 }, (_, i): Vec => [Math.cos((i / 24) * TAU) * (radius + wave * Math.cos((i / 24) * TAU * 6)), Math.sin((i / 24) * TAU) * (radius + wave * Math.cos((i / 24) * TAU * 6)), z]);
  a.sheet([frill(0.069, 0.004, h - 0.014), frill(0.0575, 0.001, h + 0.004), frill(0.055, 0, h + 0.026), frill(0.0005, 0, h + 0.03)], [0, 0, h], (row, column) => ({ color: column % 4 < 2 === row % 2 < 1 ? cloth : PAPER }), 60);
  a.ring(0.0585, 0.002, [0, 0, h + 0.004], CORK, 16, 5);
}

export function jar(a: Carver, x: number, y: number, z: number, h: number, color: number, lid = BRASS): void {
  const fine = () => {
    const [r, throat] = [0.065, 0.054];
    const full = h * (0.7 + a.random() * 0.14);
    const glass = blend(color, WHITE, 0.55);
    turned(a, [[r * 0.92, 0], [r, 0.01], [r, full]], [0, 0, 0], color, 16, GLOSSY);
    turned(a, [[r, full], [r, h - 0.03], [r * 0.95, h - 0.017], [throat, h - 0.007], [throat, h]], [0, 0, 0], glass, 16, GLOSSY);
    if (a.random() < 0.3) tied(a, h, any(a, STAMPS));
    else screwed(a, h, lid);
    pasted(a, any(a, PRESERVES), r, h * 0.16, Math.min(h * 0.62, h * 0.16 + 0.085), 0.95);
  };
  a.good("jar", () => a.closeUp(() => a.at([x, y, z], [0, 0, (a.random() - 0.5) * 0.6], fine), () => {
    turned(a, [[0.065, 0], [0.065, h - 0.015], [0.053, h]], [x, y, z], color, 8);
    disc(a, 0.055, 0.03, [x, y, z + h], lid, 8);
  }));
}

export function cup(a: Carver, x: number, y: number, z: number, color = CREAM): void {
  const fine = () => {
    a.lathe([[0.022, 0.002], [0.026, 0], [0.058, 0.006], [0.07, 0.011], [0.069, 0.013], [0.03, 0.007], [0, 0.0065]], [0, 0, 0], color, 16, { ...GLOSSY, smooth: 60 });
    a.lathe([[0.02, 0.007], [0.022, 0.012], [0.034, 0.024], [0.042, 0.045], [0.045, 0.067], [0.0435, 0.069], [0.041, 0.066], [0.039, 0.058]], [0, 0, 0], color, 16, { ...GLOSSY, isOpen: true, smooth: 60 });
    a.lathe([[0.039, 0.058], [0.034, 0.0585], [0, 0.0585]], [0, 0, 0], 0x5b3420, 16, { ...GLOSSY, isOpen: true });
    a.lathe([[0.019, 0.0595], [0, 0.0597]], [0.004, 0.003, 0], 0xd9b48a, 10, { isOpen: true, stretch: [1, 1.3, 1] });
    a.tube([[0.041, 0, 0.058], [0.056, 0, 0.056], [0.061, 0, 0.044], [0.053, 0, 0.032], [0.037, 0, 0.029]], 0.0035, color, 6, GLOSSY);
    a.at([0.01, -0.054, 0.0135], [0, 0, 0.25], () => {
      a.box([0.05, 0.004, 0.0016], [0.012, 0, 0], 0xd5dade, 0, POLISHED);
      a.ball(0.009, [-0.018, 0, 0.0005], 0xd5dade, 1, { ...POLISHED, stretch: [1.3, 0.8, 0.3] });
    });
  };
  a.good("cup", () => a.closeUp(() => a.at([x, y, z], [0, 0, a.random() * TAU], fine), () => {
    disc(a, 0.07, 0.01, [x, y, z], color, 8);
    turned(a, [[0.025, 0], [0.045, 0.06], [0, 0.06]], [x, y, z + 0.01], color, 8);
  }));
}
