import { Carver } from "../../world/carver.ts";
import { blend, CHROME_CODE, type Vec } from "../../world/sculptor.ts";
import { BRASS, IRON, LIT, OAK, plank, SIDES, STEEL, UP, WALNUT } from "../../world/shopJoinery.ts";
import { GLOSSY, scattered } from "../kitchen/ingredients.ts";
import { PASS, PIANO, RACK } from "./sizes.ts";

const SHINY = { code: CHROME_CODE } as const;
const FERN = 0x2f5a4c;
const MILK = 0xf6ead2;
const RED = 0xa83a2e;
const IVORY = 0xf7f0df;

const pass = (): Carver => {
  const a = new Carver(1721, 0.3);
  const { width, depth, top, beam } = PASS;
  a.box([width, depth - 0.1, 0.09], [0, 0, 0.045], 0x23302c, 0.006);
  a.box([width, depth - 0.06, top - 0.13], [0, 0, (top - 0.13) / 2 + 0.09], FERN, 0.008, GLOSSY);
  for (const x of [-0.46, 0, 0.46]) {
    a.box([0.4, 0.016, 0.7], [x, -depth / 2 + 0.028, 0.53], blend(FERN, 0x6fa08c, 0.22), 0.008, GLOSSY);
    a.box([0.3, 0.014, 0.58], [x, -depth / 2 + 0.018, 0.53], blend(FERN, 0x6fa08c, 0.4), 0.012, GLOSSY);
  }
  plank(a, [width, depth, 0.045], [0, 0, top - 0.0225], OAK);
  for (const x of SIDES) a.box([0.07, 0.07, beam - top], [x * (width / 2 - 0.035), 0, (beam + top) / 2], WALNUT, 0.008, GLOSSY);
  a.box([width, 0.1, 0.12], [0, 0, beam], WALNUT, 0.01, GLOSSY);
  for (const x of [-0.32, 0.32]) {
    a.tube([[x, 0, beam - 0.05], [x, 0, 1.62]], 0.005, IRON, 5);
    a.lathe([[0.012, 1.63], [0.03, 1.62], [0.075, 1.53], [0.08, 1.515]], [x, 0, 0], 0xb5552f, 20, { ...SHINY, isOpen: true });
    a.lathe([[0.074, 1.518], [0.026, 1.6]], [x, 0, 0], 0xffb45e, 20, { ...LIT, isOpen: true });
  }
  a.tube([[-width / 2 + 0.08, -0.07, beam - 0.12], [width / 2 - 0.08, -0.07, beam - 0.12]], 0.005, BRASS, 6, SHINY);
  for (const [i, x] of [-0.52, -0.13, 0.12, 0.5].entries()) {
    a.quad(0.075, 0.11, [x, -0.077, beam - 0.18], i % 2 ? 0xfff6dc : 0xf3e2b4, { turn: [0.06 * i - 0.08, 0.05 * (i - 1.5), 0] });
    for (let line = 0; line < 3; line += 1) a.quad(0.045 - line * 0.01, 0.004, [x - 0.004, -0.0835, beam - 0.16 - line * 0.02], 0x4a4a5a);
  }
  a.lathe([[0.036, 0], [0.034, 0.008], [0.012, 0.012]], [0.56, -0.1, top], WALNUT, 18, { ...GLOSSY, isOpen: true });
  a.lathe([[0.03, 0.012], [0.028, 0.026], [0.014, 0.038], [0, 0.04]], [0.56, -0.1, top], BRASS, 18, { ...SHINY, isOpen: true });
  a.ball(0.005, [0.56, -0.1, top + 0.043], BRASS, 1, SHINY);
  return a;
};

const dinnerPlate = (): Carver => {
  const a = new Carver(1722, 0.03);
  a.good("plate", () => {
    a.lathe([[0.06, 0], [0.064, 0.003], [0.1, 0.012], [0.125, 0.018], [0.126, 0.0205], [0.098, 0.0155], [0.07, 0.007], [0, 0.007]], [0, 0, 0], IVORY, 34, { ...GLOSSY, isOpen: true });
    a.ring(0.114, 0.0018, [0, 0, 0.0185], RED, 34, 4);
  });
  return a;
};

const festoon = (): Carver => {
  const a = new Carver(1723, 0);
  const sag = (x: number) => -0.26 * (1 - (x / 1) ** 2);
  a.tube(Array.from({ length: 17 }, (_, i): Vec => [i / 8 - 1, 0, sag(i / 8 - 1)]), 0.0045, 0x23302c, 5);
  for (let i = 0; i < 6; i += 1) {
    const x = (i + 0.5) / 3 - 1;
    a.lathe([[0.012, 0], [0.014, -0.012], [0.013, -0.036]], [x, 0, sag(x)], 0x23302c, 10, { isOpen: true });
    a.ball(0.026, [x, 0, sag(x) - 0.058], i % 3 === 1 ? 0xffc873 : 0xffe2ae, 2, { ...LIT, stretch: [1, 1, 1.2] });
  }
  return a;
};

const garlicString = (): Carver => {
  const a = new Carver(1724, 0.05);
  a.tube([[0, 0, 0], [0.004, 0, -0.1]], 0.006, 0xd9bb84, 5);
  for (let i = 0; i < 15; i += 1) {
    const [turn, up] = [i * 2.2, -0.13 - i * 0.034];
    const at: Vec = [Math.cos(turn) * 0.036, Math.sin(turn) * 0.036, up];
    a.lathe([[0.004, -0.03], [0.018, -0.026], [0.031, -0.006], [0.026, 0.014], [0.009, 0.027], [0.005, 0.046]], at, blend(0xf6efe2, 0xe6d3da, a.random()), 10, { smooth: 70, isOpen: true });
    if (i % 3 === 0) a.leaf(0.09, 0.012, at, [-0.9, 0, turn - UP], 0xc9b98a, 0xa5996a, 0);
  }
  for (let i = 0; i < 5; i += 1) a.tube([[0, 0, -0.62], [Math.cos(i * 1.3) * 0.02, Math.sin(i * 1.3) * 0.02, -0.7 - i * 0.012]], 0.0028, 0xc9b98a, 4);
  return a;
};

const pepperString = (): Carver => {
  const a = new Carver(1725, 0);
  a.tube([[0, 0, 0], [0, 0, -0.56]], 0.004, 0xd9bb84, 4);
  for (let i = 0; i < 30; i += 1) {
    const [turn, up] = [i * 2.4, -0.07 - i * 0.0165];
    const [c, s] = [Math.cos(turn), Math.sin(turn)];
    a.tube([[c * 0.006, s * 0.006, up], [c * 0.032, s * 0.032, up - 0.012], [c * 0.046, s * 0.046, up - 0.05], [c * 0.04, s * 0.04, up - 0.078]], 0.0095 - (i % 3) * 0.0012, blend(0xb01f1a, 0xd8412a, a.random()), 6, GLOSSY);
    a.ball(0.007, [c * 0.01, s * 0.01, up + 0.003], 0x5d7a34, 1);
  }
  return a;
};

const wineRack = (): Carver => {
  const a = new Carver(1726, 0.2);
  const { width, height, depth, columns, rows } = RACK;
  a.box([width, 0.014, height], [0, depth / 2 - 0.007, height / 2], blend(WALNUT, 0x2a1a12, 0.45));
  for (const x of SIDES) a.box([0.03, depth, height], [x * (width / 2 - 0.015), 0, height / 2], WALNUT, 0.006, GLOSSY);
  for (const [z, over] of [[0.015, 0], [height - 0.015, 0.04]] as const) a.box([width + over, depth + over / 2, 0.03], [0, 0, z], WALNUT, 0.007, GLOSSY);
  const [across, up] = [(width - 0.06) / columns, (height - 0.06) / rows];
  for (let i = 1; i < columns; i += 1) a.box([0.012, depth - 0.03, height - 0.05], [-width / 2 + 0.03 + i * across, 0, height / 2], OAK, 0.002);
  for (let i = 1; i < rows; i += 1) a.box([width - 0.05, depth - 0.04, 0.012], [0, 0.004, 0.03 + i * up], OAK, 0.002);
  return a;
};

const wineBottle = (): Carver => {
  const a = new Carver(1727, 0);
  a.good("bottle", () => {
    a.lathe([[0.02, 0.012], [0.034, 0], [0.0375, 0.004], [0.0375, 0.18], [0.031, 0.21], [0.0155, 0.235], [0.0145, 0.285], [0.0165, 0.287], [0.0165, 0.296]], [0, 0, 0], 0x1f3a2a, 22, { ...GLOSSY, isOpen: true });
    a.lathe([[0.0152, 0.24], [0.0172, 0.246], [0.0172, 0.299], [0, 0.3]], [0, 0, 0], 0xffffff, 16, { ...GLOSSY, paint: true, isOpen: true });
    a.lathe([[0.0381, 0.05], [0.0381, 0.13]], [0, 0, 0], MILK, 22, { isOpen: true, smooth: 80 });
    a.lathe([[0.0385, 0.106], [0.0385, 0.12]], [0, 0, 0], 0xffffff, 22, { paint: true, isOpen: true, smooth: 80 });
    a.lathe([[0.012, 0], [0, 0.001]], [0, -0.0384, 0.08], BRASS, 12, { turn: [UP, 0, 0], isOpen: true });
  });
  return a;
};

const dresser = (): Carver => {
  const a = new Carver(1728, 0.25);
  a.box([0.5, 0.38, 0.05], [0, 0.01, 0.025], 0x3a261a, 0.006);
  a.box([0.5, 0.4, 0.8], [0, 0, 0.45], WALNUT, 0.01, GLOSSY);
  a.box([0.56, 0.45, 0.035], [0, 0, 0.8675], 0xece5d8, 0.012, GLOSSY);
  for (const [z, high] of [[0.74, 0.14], [0.57, 0.15], [0.28, 0.38]] as const) {
    a.box([0.44, 0.016, high], [0, -0.2, z], blend(WALNUT, OAK, 0.3), 0.007, GLOSSY);
    a.tube([[-0.05, -0.206, z + high * 0.12], [-0.04, -0.232, z + high * 0.05], [0.04, -0.232, z + high * 0.05], [0.05, -0.206, z + high * 0.12]], 0.0055, BRASS, 7, SHINY);
  }
  a.box([0.24, 0.17, 0.05], [-0.13, -0.09, 0.91], OAK, 0.006, GLOSSY);
  for (let slot = 0; slot < 3; slot += 1) for (let i = 0; i < 4; i += 1) {
    const x = -0.205 + slot * 0.075;
    a.tube([[x + (i - 1.5) * 0.009, -0.02, 0.94], [x + (i - 1.5) * 0.009, -0.17, 0.945 + i * 0.003]], 0.0035, STEEL, 5, SHINY);
    a.ball(0.011, [x + (i - 1.5) * 0.009, -0.165, 0.947 + i * 0.003], STEEL, 1, { ...SHINY, stretch: [0.7, 1.5, 0.35] });
  }
  for (let i = 0; i < 7; i += 1) a.box([0.13, 0.13, 0.009], [0.15, -0.1, 0.89 + i * 0.0095], i % 2 ? RED : MILK, 0.003, { turn: [0, 0, (((i * 3) % 5) - 2) * 0.03] });
  for (const [x, wine] of [[0.02, 0x7a1f2a], [0.16, 0xe9d9a0]] as const) {
    a.lathe([[0.03, 0], [0.05, 0.01], [0.055, 0.05], [0.03, 0.105]], [x, 0.11, 0.885], wine, 20, { ...GLOSSY, isOpen: true });
    a.lathe([[0.03, 0.105], [0.018, 0.14], [0.019, 0.17], [0.032, 0.195], [0.028, 0.195], [0.015, 0.165]], [x, 0.11, 0.885], 0xcfe0dd, 20, { ...GLOSSY, isOpen: true });
  }
  a.box([0.1, 0.012, 0.15], [-0.17, 0.12, 0.965], 0x2c3231, 0.004, { turn: [-0.2, 0, 0] });
  a.write("PRONTO", 0.022, [-0.17, 0.108, 0.98], MILK, [-0.2, 0, 0], 0.0016);
  return a;
};

const piano = (): Carver => {
  const a = new Carver(1729, 0.35);
  const { width, depth, keys, keyDeep, height, pitch } = PIANO;
  const wood = 0x5b2f1e;
  a.box([width, 0.34, height - 0.04], [0, depth / 2 - 0.17, height / 2], wood, 0.012, GLOSSY);
  a.box([width + 0.06, 0.4, 0.035], [0, depth / 2 - 0.19, height - 0.0175], wood, 0.012, GLOSSY);
  a.box([width, depth - 0.02, 0.1], [0, 0, keys - 0.09], wood, 0.012, GLOSSY);
  for (const side of SIDES) {
    a.box([0.08, 0.3, 0.13], [side * (width / 2 - 0.04), -depth / 2 + 0.17, keys + 0.005], wood, 0.02, GLOSSY);
    a.lathe([[0.03, 0], [0.036, 0.02], [0.024, 0.06], [0.034, 0.3], [0.026, 0.42], [0.04, keys - 0.14]], [side * (width / 2 - 0.05), -depth / 2 + 0.07, 0], wood, 14, { ...GLOSSY, isOpen: true });
    a.box([0.09, 0.42, 0.05], [side * (width / 2 - 0.05), -0.05, 0.025], wood, 0.01, GLOSSY);
    a.tube([[side * 0.5, depth / 2 - 0.345, 1.02], [side * 0.5, depth / 2 - 0.41, 1.0], [side * 0.5, depth / 2 - 0.43, 1.04]], 0.006, BRASS, 7, SHINY);
    a.lathe([[0.022, 0], [0.028, 0.008], [0.012, 0.012]], [side * 0.5, depth / 2 - 0.43, 1.04], BRASS, 14, { ...SHINY, isOpen: true });
    a.lathe([[0.01, 0.01], [0.01, 0.075], [0, 0.078]], [side * 0.5, depth / 2 - 0.43, 1.04], IVORY, 10);
    a.lathe([[0.002, 0.078], [0.0065, 0.09], [0, 0.112]], [side * 0.5, depth / 2 - 0.43, 1.04], 0xffb43c, 8, { ...LIT, isOpen: true });
  }
  a.box([width - 0.22, 0.012, 0.3], [0, depth / 2 - 0.344, 0.95], blend(wood, OAK, 0.18), 0.008, GLOSSY);
  a.box([width - 0.2, 0.014, 0.4], [0, depth / 2 - 0.343, 0.35], blend(wood, OAK, 0.18), 0.01, GLOSSY);
  const front = depth / 2 - 0.34;
  for (const side of SIDES) for (let i = 0; i < 3; i += 1) a.ring(0.03 + i * 0.022, 0.004, [side * 0.27, front - 0.012, 0.95], BRASS, 20, 4, [UP, 0, 0], Math.PI);
  a.print("LUCIA", 0.036, [0, front - 0.0125, 0.835], BRASS, [0, 0, 0], 0.003);
  a.box([0.5, 0.025, 0.016], [0, front - 0.03, 0.872], wood, 0.004, GLOSSY);
  for (const x of SIDES) {
    a.quad(0.15, 0.2, [x * 0.077, front - 0.028, 0.985], IVORY, { turn: [-0.12, 0, 0] });
    for (let line = 0; line < 15; line += 1) a.quad(0.12, 0.0014, [x * 0.077, front - 0.041 + (0.06 + line * 0.01) * 0.12, 0.915 + line * 0.009 + Math.floor(line / 5) * 0.012], 0x3a3a3a, { turn: [-0.12, 0, 0] });
    for (let note = 0; note < 11; note += 1) a.ball(0.0042, [x * 0.077 - 0.05 + note * 0.01, front - 0.03, 0.92 + ((note * 7) % 12) * 0.0125], 0x1b1b1b, 1, { stretch: [1.2, 0.4, 0.9] });
  }
  const count = Math.floor((width - 0.18) / pitch);
  a.box([width - 0.17, 0.02, 0.03], [0, front - keyDeep - 0.004, keys - 0.035], wood, 0.004, GLOSSY);
  a.box([width - 0.17, 0.004, 0.012], [0, front - 0.006, keys + 0.006], RED);
  for (let i = 0; i < count; i += 1) {
    const x = (i - (count - 1) / 2) * pitch;
    if (Math.abs(x) > pitch * 4) a.box([pitch - 0.0025, keyDeep, 0.02], [x, front - keyDeep / 2, keys - 0.01], IVORY, 0.002, GLOSSY);
    if (![2, 6].includes((i + 3) % 7) && i < count - 1) a.box([pitch * 0.52, keyDeep * 0.62, 0.017], [x + pitch / 2, front - keyDeep * 0.31, keys + 0.0075], 0x17181a, 0.003, GLOSSY);
  }
  for (const x of [-0.05, 0.05]) a.tube([[x, front, 0.09], [x, front - 0.07, 0.07], [x, front - 0.13, 0.055]], 0.012, BRASS, 8, SHINY);
  a.lathe([[0.05, 0], [0.034, 0.012], [0.05, 0.05], [0.062, 0.1], [0.034, 0.15], [0.04, 0.165]], [-0.5, depth / 2 - 0.17, height], 0x35507a, 18, { ...GLOSSY, isOpen: true });
  for (let i = 0; i < 7; i += 1) {
    const [turn, lean] = [i * 2.4, 0.03 + (i % 3) * 0.025];
    const tip: Vec = [-0.5 + Math.cos(turn) * lean * 2, depth / 2 - 0.17 + Math.sin(turn) * lean, height + 0.27 + (i % 4) * 0.02];
    a.tube([[-0.5, depth / 2 - 0.17, height + 0.13], tip], 0.003, 0x4d7a3a, 4);
    for (let petal = 0; petal < 8; petal += 1) a.ball(0.011, [tip[0] + Math.cos(petal * 0.785) * 0.016, tip[1] + Math.sin(petal * 0.785) * 0.016, tip[2]], IVORY, 1, { stretch: [1.3, 1, 0.4], turn: [0, 0, petal * 0.785] });
    a.ball(0.009, [tip[0], tip[1], tip[2] + 0.003], 0xf0b93c, 1);
  }
  return a;
};

const pianoKey = (): Carver => {
  const a = new Carver(1730, 0);
  a.box([PIANO.pitch - 0.0025, PIANO.keyDeep, 0.02], [0, -PIANO.keyDeep / 2, -0.01], IVORY, 0.002, GLOSSY);
  return a;
};

const pianoStool = (): Carver => {
  const a = new Carver(1731, 0.25);
  for (let i = 0; i < 4; i += 1) {
    const [x, y] = [Math.cos(i * UP + UP / 2), Math.sin(i * UP + UP / 2)];
    a.tube([[x * 0.21, y * 0.21, 0], [x * 0.15, y * 0.15, 0.06], [x * 0.11, y * 0.11, 0.22], [x * 0.05, y * 0.05, 0.28]], 0.017, 0x5b2f1e, 8, GLOSSY);
  }
  a.lathe([[0.05, 0.2], [0.055, 0.28], [0.022, 0.3], [0.022, 0.4], [0.12, 0.415], [0.17, 0.42], [0.172, 0.435]], [0, 0, 0], 0x5b2f1e, 24, { ...GLOSSY, isOpen: true });
  a.lathe([[0.168, 0.433], [0.176, 0.448], [0.16, 0.466], [0.03, 0.462], [0, 0.455]], [0, 0, 0], RED, 26, { smooth: 70, isOpen: true });
  return a;
};

const SEPIA = { paper: 0xe8d5ae, sky: 0xd9c297, ground: 0xa88a62, dark: 0x4a3524, mid: 0x7a5c40, skin: 0xd9b48a, white: 0xf4e8cc } as const;

function person(a: Carver, x: number, foot: number, tall: number, suit: number, hat: "cap" | "bun" | "none"): void {
  const flat: Vec = [UP, 0, 0];
  const [head, shoulder] = [tall * 0.125, tall * 0.2];
  a.plate([[-shoulder * 0.8, 0], [shoulder * 0.8, 0], [shoulder, tall * 0.62], [shoulder * 0.5, tall * 0.74], [-shoulder * 0.5, tall * 0.74], [-shoulder, tall * 0.62]], 0.0025, [x, -0.004, foot], suit, 0.001, { turn: flat });
  a.lathe([[head * 0.86, 0], [head * 0.7, 0.003], [0, 0.0045]], [x, -0.0045, foot + tall * 0.86], SEPIA.skin, 14, { turn: flat, stretch: [1, 1.15, 1], isOpen: true });
  if (hat === "cap") a.plate([[-head * 1.15, 0], [head * 1.25, 0], [head * 0.8, head * 0.75], [-head * 0.8, head * 0.75]], 0.003, [x, -0.007, foot + tall * 0.92], SEPIA.dark, 0.001, { turn: flat });
  if (hat === "bun") a.ball(head * 0.62, [x, -0.004, foot + tall * 1.0], SEPIA.dark, 1, { stretch: [1.4, 0.3, 0.8] });
  a.plate([[-shoulder * 0.3, tall * 0.4], [shoulder * 0.3, tall * 0.4], [shoulder * 0.16, tall * 0.72], [-shoulder * 0.16, tall * 0.72]], 0.001, [x, -0.0068, foot], SEPIA.white, 0, { turn: flat });
}

function pictureFrame(a: Carver, wide: number, tall: number, wood: number): void {
  for (const side of SIDES) {
    a.box([0.03, 0.026, tall + 0.03], [side * (wide / 2), 0, 0], wood, 0.007, GLOSSY);
    a.box([wide + 0.03, 0.026, 0.03], [0, 0, side * (tall / 2)], wood, 0.007, GLOSSY);
  }
  a.box([wide, 0.008, tall], [0, 0.007, 0], 0xf3e9d3);
  a.quad(wide - 0.09, tall - 0.09, [0, 0.002, 0], SEPIA.sky);
  a.quad(wide - 0.09, (tall - 0.09) * 0.34, [0, 0.001, -(tall - 0.09) * 0.33], SEPIA.ground);
}

const familyAtTheOven = (): Carver => {
  const a = new Carver(1732, 0.03);
  pictureFrame(a, 0.56, 0.42, BRASS);
  a.lathe([[0.085, 0], [0.08, 0.003], [0, 0.004]], [0.13, 0.0005, -0.02], SEPIA.mid, 24, { turn: [UP, 0, 0], isOpen: true });
  a.lathe([[0.042, 0], [0, 0.001]], [0.13, -0.004, -0.05], SEPIA.dark, 16, { turn: [UP, 0, 0], isOpen: true });
  a.box([0.19, 0.003, 0.07], [0.13, 0, -0.1], SEPIA.mid);
  person(a, -0.15, -0.14, 0.2, SEPIA.dark, "cap");
  person(a, -0.05, -0.14, 0.185, SEPIA.white, "bun");
  person(a, 0.022, -0.145, 0.115, SEPIA.mid, "none");
  person(a, -0.1, -0.15, 0.085, SEPIA.white, "none");
  return a;
};

const wedding = (): Carver => {
  const a = new Carver(1733, 0.03);
  pictureFrame(a, 0.36, 0.46, 0x3a261a);
  person(a, -0.045, -0.165, 0.28, SEPIA.dark, "none");
  a.plate([[-0.085, 0], [0.085, 0], [0.034, 0.13], [-0.034, 0.13]], 0.002, [0.055, -0.0035, -0.17], SEPIA.white, 0.001, { turn: [UP, 0, 0] });
  person(a, 0.05, -0.16, 0.255, SEPIA.white, "bun");
  scattered(a, 12, 0.022, (x, y) => a.ball(0.007, [0.03 + x, -0.009, -0.045 + y], blend(SEPIA.white, SEPIA.skin, a.random()), 1));
  return a;
};

const boat = (): Carver => {
  const a = new Carver(1734, 0.03);
  pictureFrame(a, 0.5, 0.36, WALNUT);
  a.plate([[-0.13, 0.04], [-0.09, 0], [0.1, 0], [0.15, 0.05]], 0.003, [0.01, -0.001, -0.09], SEPIA.dark, 0.001, { turn: [UP, 0, 0] });
  a.box([0.004, 0.003, 0.17], [0.02, -0.002, 0.02], SEPIA.mid);
  a.plate([[0, 0], [0.09, 0.01], [0, 0.14]], 0.002, [0.026, -0.001, -0.03], SEPIA.white, 0, { turn: [UP, 0, 0] });
  person(a, -0.05, -0.055, 0.09, SEPIA.white, "cap");
  for (let i = 0; i < 7; i += 1) a.quad(0.03 + (i % 3) * 0.015, 0.0025, [-0.16 + i * 0.053, -0.001, -0.108 - (i % 3) * 0.009], SEPIA.white);
  return a;
};

const runner = (): Carver => {
  const a = new Carver(1735, 0);
  const [wide, long] = [1.05, 2];
  const [columns, rows] = [14, 26];
  const wear = (x: number, y: number) => Math.max(0, 1 - Math.abs(x + 0.06 * Math.sin(y * 3.1)) / 0.3) ** 0.8;
  a.sheet(Array.from({ length: rows + 1 }, (_, row) => Array.from({ length: columns + 1 }, (__, i): Vec => [(i / columns - 0.5) * wide, (row / rows - 0.5) * long, 0.007 - 0.002 * wear((i / columns - 0.5) * wide, (row / rows - 0.5) * long)])), [0, 0, -1], (row, column) => {
    const edge = Math.min(column, columns - 1 - column);
    const [x, y] = [((column + 0.5) / columns - 0.5) * wide, ((row + 0.5) / rows - 0.5) * long];
    const woven = edge === 0 ? 0x5a2019 : edge === 1 ? 0xd9b26a : (Math.abs(((row + column) % 8) - 4) + Math.abs(((row - column + 32) % 8) - 4)) % 4 === 0 ? 0xc98a4a : 0x8c2f27;
    return { color: blend(woven, 0xb89a7c, wear(x, y) * (0.55 + 0.3 * a.random())) };
  });
  return a;
};

export const SALA = {
  pass, dinner_plate: dinnerPlate, festoon, garlic_string: garlicString, pepper_string: pepperString, wine_rack: wineRack, wine_bottle: wineBottle, dresser,
  piano, piano_key: pianoKey, piano_stool: pianoStool, family_oven: familyAtTheOven, wedding, boat, runner,
} as const;
