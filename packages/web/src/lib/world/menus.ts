import { Carver } from "./carver.ts";
import { widthOfText } from "./lettering.ts";
import { framed } from "./pieces/fittings.ts";
import { jar } from "./pieces/vessels.ts";
import { blend, type Vec } from "./sculptor.ts";
import { along, any, CREAM, OAK, PAINTED, SIDES, SPINES, TAU, WALNUT, WHITE } from "./shopJoinery.ts";

const [SLATE, DUST, CHALK, YELLOW, ROSE, MINT] = [0x262d2c, 0x39423f, 0xf4ecda, 0xf0c95a, 0xe99a8a, 0x9cc9b0];
const BOARD = { wide: 1.16, high: 1.1, middle: 1.72, face: 0.0635 } as const;
const [LEFT, RIGHT] = [-0.46, 0.46];

type Sketch = (a: Carver) => void;

interface Menu {
  readonly title: string;
  readonly rows: readonly (readonly [dish: string, price: string])[];
  readonly sketch: Sketch;
}

const chalked = (a: Carver, path: readonly (readonly [x: number, z: number])[], color: number, half = 0.0032): void => a.ribbon(path.map(([x, z]): Vec => [x, 0, z]), half, color);
const curve = (count: number, at: (share: number) => readonly [number, number]): (readonly [number, number])[] => Array.from({ length: count + 1 }, (_, i) => at(i / count));

const wheat: Sketch = (a) => {
  chalked(a, curve(8, (t) => [-0.2 + t * 0.4, -0.02 + Math.sin(t * Math.PI) * 0.03]), YELLOW);
  for (let i = 0; i < 7; i += 1) for (const side of SIDES) {
    const share = 0.45 + i * 0.075;
    const [x, z] = [-0.2 + share * 0.4, -0.02 + Math.sin(share * Math.PI) * 0.03];
    chalked(a, [[x, z], [x + 0.016, z + side * 0.017], [x + 0.036, z + side * 0.013], [x + 0.022, z + side * 0.004]], YELLOW, 0.0026);
  }
};

const steamingCup: Sketch = (a) => {
  chalked(a, [[-0.08, 0.03], [-0.07, -0.03], [-0.04, -0.055], [0.04, -0.055], [0.07, -0.03], [0.08, 0.03], [-0.08, 0.03]], CHALK);
  chalked(a, curve(8, (t) => [0.075 + Math.sin(t * Math.PI) * 0.04, 0.015 - t * 0.045]), CHALK);
  chalked(a, [[-0.12, -0.066], [0.12, -0.066]], CHALK);
  for (const x of [-0.035, 0, 0.035]) chalked(a, curve(7, (t) => [x + Math.sin(t * TAU) * 0.009, 0.045 + t * 0.05]), MINT, 0.0024);
};

const cone: Sketch = (a) => {
  chalked(a, [[-0.05, 0], [0, -0.085], [0.05, 0]], YELLOW);
  for (const shift of [0.025, 0.05]) for (const side of SIDES) chalked(a, [[side * (0.05 - shift), 0], [side * (0.025 - shift), -0.0425]], YELLOW, 0.0018);
  chalked(a, curve(12, (t) => [Math.cos(t * Math.PI) * 0.056, Math.sin(t * Math.PI) * 0.052]), ROSE);
  chalked(a, curve(10, (t) => [Math.cos(t * Math.PI) * 0.042, 0.047 + Math.sin(t * Math.PI) * 0.042]), MINT);
};

const slice: Sketch = (a) => {
  chalked(a, [[-0.085, 0.045], [0.085, 0.045], [0, -0.085], [-0.085, 0.045]], YELLOW);
  chalked(a, curve(8, (t) => [-0.09 + t * 0.18, 0.056 + Math.sin(t * Math.PI) * 0.012]), CHALK, 0.006);
  for (const [x, z] of [[-0.028, 0.015], [0.03, 0.008], [0, -0.035]] as const) chalked(a, curve(8, (t) => [x + Math.cos(t * TAU) * 0.013, z + Math.sin(t * TAU) * 0.013]), ROSE);
};

const starting = (a: Carver, text: string, size: number, x: number, z: number, color: number): void => a.print(text, size, [x + (widthOfText(text) * size) / 2, 0, z], color, [0, 0, 0], size * 0.055);
const ending = (a: Carver, text: string, size: number, x: number, z: number, color: number): void => a.print(text, size, [x - (widthOfText(text) * size) / 2, 0, z], color, [0, 0, 0], size * 0.055);

export const menuBoard = (seed: number, { title, rows, sketch }: Menu) => (): Carver => {
  const a = new Carver(seed, 0);
  const { wide, high, middle, face } = BOARD;
  a.box([wide - 0.08, 0.02, high - 0.08], [0, 0.075, middle], SLATE);
  for (const side of SIDES) {
    a.box([0.055, 0.045, high], [side * (wide / 2 - 0.0275), 0.09, middle], OAK, 0.008);
    a.box([wide - 0.11, 0.043, 0.055], [0, 0.09, middle + side * (high / 2 - 0.0275)], blend(OAK, WALNUT, 0.1), 0.008);
  }
  a.at([0, face, middle], [0, 0, 0], () => {
    for (const [x, z, long] of [[-0.2, 0.3, 0.5], [0.18, -0.22, 0.62], [-0.05, -0.38, 0.4]] as const) chalked(a, [[x - long / 2, z], [x, z + 0.012], [x + long / 2, z - 0.006]], DUST, 0.028);
  });
  a.at([0, face - 0.0012, middle], [0, 0, 0], () => {
    a.print(title, 0.088, [0, 0, 0.415], YELLOW, [0, 0, 0], 0.0056);
    const half = (widthOfText(title) * 0.088) / 2 + 0.03;
    chalked(a, curve(12, (t) => [(t * 2 - 1) * half, 0.35 + Math.sin(t * TAU * 1.5) * 0.006]), ROSE);
    rows.forEach(([dish, price], i) => {
      const z = 0.262 - i * 0.092;
      starting(a, dish, 0.05, LEFT, z, CHALK);
      ending(a, price, 0.05, RIGHT, z, i % 2 ? MINT : ROSE);
      const [from, to] = [LEFT + widthOfText(dish) * 0.05 + 0.03, RIGHT - widthOfText(price) * 0.05 - 0.03];
      const dots = Math.floor((to - from) / 0.032);
      for (let k = 0; k < dots; k += 1) a.quad(0.006, 0.006, [from + (k + 0.5) * ((to - from) / dots), 0, z - 0.02], DUST);
    });
    a.at([0, 0, -0.36], [0, 0, 0], () => sketch(a));
  });
  a.box([0.62, 0.05, 0.012], [0.2, 0.055, middle - high / 2 + 0.004], OAK, 0.003);
  for (const [i, [x, color]] of ([[0.02, CHALK], [0.09, ROSE], [0.135, YELLOW]] as const).entries()) a.tube([[x, 0.047, middle - high / 2 + 0.0155], [x + 0.045 - i * 0.012, 0.052 + i * 0.003, middle - high / 2 + 0.0155]], 0.0055, color, 7);
  a.box([0.09, 0.034, 0.03], [0.4, 0.052, middle - high / 2 + 0.025], blend(CREAM, 0x9a8f7a, 0.4), 0.006, { turn: [0, 0, 0.12] });
  a.box([1.18, 0.28, 0.86], [0, 0.03, 0.45], WHITE, 0.006, PAINTED);
  for (const side of SIDES) framed(a, 0.575, 0.78, [side * 0.295, -0.108, 0.47], WHITE, [0, 0, 0], PAINTED);
  for (const side of SIDES) a.ball(0.013, [side * 0.05, -0.146, 0.52], 0xc9a053, 2);
  a.box([1.26, 0.36, 0.045], [0, 0.01, 0.92], OAK, 0.01);
  along(4, 1, (x) => jar(a, x, 0, 0.9425, 0.14, any(a, SPINES)));
  return a;
};

export const MENUS = {
  menu_board: menuBoard(310, { title: "PIZZA", sketch: slice, rows: [["MARGHERITA", "8.5"], ["FUNGHI", "9.5"], ["DIAVOLA", "10.5"], ["FORMAGGI", "11"], ["PINEAPPLE", "ASK"]] }),
  menu_bread: menuBoard(311, { title: "FRESH TODAY", sketch: wheat, rows: [["CROISSANT", "2.4"], ["PRETZEL", "2.2"], ["TART", "3.6"], ["CINNAMON ROLL", "2.8"], ["GINGER MAN", "RAN OFF"]] }),
  menu_coffee: menuBoard(312, { title: "COFFEE", sketch: steamingCup, rows: [["ESPRESSO", "2.2"], ["FLAT WHITE", "3.4"], ["CAPPUCCINO", "3.6"], ["COCOA", "3.2"], ["DECAF", "WHY"]] }),
  menu_gelato: menuBoard(313, { title: "GELATO", sketch: cone, rows: [["PISTACHIO", "2.5"], ["LEMON", "2.5"], ["STRAWBERRY", "2.5"], ["CHOCOLATE", "2.5"], ["SNOW", "FREE"]] }),
} satisfies Record<string, () => Carver>;
