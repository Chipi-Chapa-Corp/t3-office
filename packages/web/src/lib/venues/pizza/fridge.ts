import { Carver } from "../../world/carver.ts";
import { CHROME_CODE, PAINT_CODE } from "../../world/sculptor.ts";
import { BRASS, IRON, LIT } from "../../world/shopJoinery.ts";
import { enlarged, GLOSSY } from "../kitchen/ingredients.ts";
import { FRIDGE } from "./sizes.ts";

const RED = 0xb5382a;
const MILK = 0xf6ead2;
const TIN = 0xc3c9cc;

export const sodaBottle = (): Carver => {
  const a = enlarged(1684, 0.06);
  a.lathe([[0.03, 0], [0.035, 0.006], [0.036, 0.1], [0.033, 0.135], [0.0145, 0.185], [0.0135, 0.222], [0.016, 0.224], [0.016, 0.23]], [0, 0, 0], 0xffffff, 16, { code: PAINT_CODE, smooth: 60, isOpen: true });
  a.lathe([[0.0368, 0.036], [0.0368, 0.088]], [0, 0, 0], MILK, 16, { smooth: 60, isOpen: true });
  a.lathe([[0.0372, 0.056], [0.0372, 0.064]], [0, 0, 0], RED, 16, { smooth: 60, isOpen: true });
  a.lathe([[0.0195, 0.224], [0.0165, 0.236], [0, 0.238]], [0, 0, 0], BRASS, 12, { code: CHROME_CODE, isOpen: true });
  return a;
};

export const sodaFridge = (): Carver => {
  const a = new Carver(1679, 0.35);
  const { width, depth, height, shelves, step } = FRIDGE;
  const front = -depth / 2;
  a.box([width, 0.04, height - 0.03], [0, depth / 2 - 0.02, height / 2 + 0.015], 0xe8e2d4);
  for (const side of [-1, 1]) {
    a.box([0.05, depth, height - 0.03], [side * (width / 2 - 0.025), 0, height / 2 + 0.015], RED, 0.014, GLOSSY);
    a.box([0.045, 0.03, 1.34], [side * (width / 2 - 0.05), front - 0.018, 0.9], 0x8c2a20, 0.008, GLOSSY);
    a.box([0.012, 0.012, 1.26], [side * (width / 2 - 0.078), front - 0.008, 0.9], IRON);
    for (const y of [-0.2, 0.2]) a.cylinder(0.022, 0.03, [side * (width / 2 - 0.07), y, 0], IRON, 0.004, 10);
  }
  for (const z of [0.245, 1.555]) a.box([width - 0.05, 0.03, 0.05], [0, front - 0.018, z], 0x8c2a20, 0.008, GLOSSY);
  for (const z of [0.42, 1.38]) a.cylinder(0.013, 0.07, [width / 2 - 0.022, front - 0.03, z], TIN, 0.003, 10, { code: CHROME_CODE });
  a.tube([[-width / 2 + 0.05, front - 0.03, 0.72], [-width / 2 + 0.05, front - 0.075, 0.75], [-width / 2 + 0.05, front - 0.075, 1.09], [-width / 2 + 0.05, front - 0.03, 1.12]], 0.011, TIN, 8, { code: CHROME_CODE });
  a.box([width, depth, 0.19], [0, 0, 0.125], RED, 0.014, GLOSSY);
  a.box([width - 0.16, 0.006, 0.11], [0, front - 0.001, 0.12], 0x3a1a16, 0.002);
  for (let i = 0; i < 4; i += 1) a.box([width - 0.18, 0.012, 0.007], [0, front - 0.005, 0.08 + i * 0.026], TIN, 0, { turn: [0.5, 0, 0], code: CHROME_CODE });
  a.box([width, depth, 0.26], [0, 0, height - 0.13], RED, 0.02, GLOSSY);
  a.box([width - 0.1, 0.014, 0.17], [0, front - 0.004, height - 0.13], BRASS, 0.004, { code: CHROME_CODE });
  a.box([width - 0.12, 0.014, 0.15], [0, front - 0.007, height - 0.13], MILK, 0.004, LIT);
  a.write("SODA", 0.09, [0, front - 0.017, height - 0.13], RED, [0, 0, 0], 0.008);
  for (let line = 0; line < shelves; line += 1) {
    const z = FRIDGE.floor + line * step;
    for (let i = 0; i < 3; i += 1) a.box([width - 0.1, 0.008, 0.006], [0, front + 0.08 + i * 0.1, z], TIN, 0, { code: CHROME_CODE });
    a.box([width - 0.1, 0.012, 0.032], [0, front + 0.04, z + 0.004], MILK, 0.002);
    for (const x of [-0.2, 0, 0.2]) a.box([0.05, 0.004, 0.022], [x, front + 0.032, z + 0.004], line % 2 ? BRASS : RED, 0.001);
  }
  return a;
};
