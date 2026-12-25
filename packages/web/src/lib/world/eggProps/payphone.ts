import { Carver } from "../carver.ts";
import type { Skin } from "../mesh.ts";
import { CHROME_CODE, GLOW_CODE, type Vec } from "../sculptor.ts";
import { SIDES, UP, WHITE } from "../shopJoinery.ts";
import { inscribe } from "./joinery.ts";

const CHROME: Skin = { color: 0xc6ccd3, code: CHROME_CODE };
const LIGHT: Skin = { color: 0xe8f1ff, code: GLOW_CODE };
const [HOOD, SHELL, BLACK, GREY, BLUE, HANDSET] = [0x8d959f, 0xa9b0b9, 0x1d2026, 0x5f6771, 0x1d57a8, 0x14161a] as const;
const BACK = 0.17;
const FRONT = -0.25;
const HALF = 0.36;
const SET = { x: 0.015, front: 0.0, low: 1.13, high: 1.73 } as const;

function stand(a: Carver): void {
  a.box([0.4, 0.34, 0.035], [0, 0.1, 0.0175], GREY, 0.01);
  for (const x of SIDES) for (const y of SIDES) a.quad(0.026, 0.026, [x * 0.165, 0.1 + y * 0.135, 0.038], CHROME.color, { turn: [-UP, 0, 0], code: CHROME.code });
  a.box([0.15, 0.11, 0.96], [0, 0.11, 0.51], SHELL, 0.018, { foot: 0x7b7a72 });
  a.box([HALF * 2 - 0.02, 0.36, 0.035], [0, -0.01, 1.0], HOOD, 0.012);
}

function booth(a: Carver): void {
  a.box([HALF * 2 - 0.02, 0.03, 0.98], [0, BACK, 1.49], HOOD, 0.006);
  a.mirrored(() => {
    a.plate([[BACK + 0.02, 0.96], [BACK + 0.02, 2.0], [FRONT, 2.0], [FRONT + 0.02, 1.62], [FRONT + 0.11, 1.12], [FRONT + 0.17, 0.98]], 0.026, [HALF - 0.013, 0, 0], HOOD, 0, { turn: [UP, 0, UP] });
    a.quad(0.24, 0.42, [HALF + 0.0155, -0.02, 1.62], BLUE, { turn: [0, 0, UP] });
    a.at([HALF + 0.0185, -0.02, 1.62], [0, 0, UP], () => receiver(a));
  });
  a.box([HALF * 2 + 0.05, BACK - FRONT + 0.05, 0.03], [0, (BACK + FRONT) / 2, 1.975], GREY, 0.008);
  a.box([HALF * 2 + 0.03, BACK - FRONT + 0.03, 0.13], [0, (BACK + FRONT) / 2, 2.05], BLUE, 0.012);
  a.box([HALF * 2 + 0.07, BACK - FRONT + 0.07, 0.03], [0, (BACK + FRONT) / 2, 2.125], GREY, 0.012);
  inscribe(a, "PHONE", 0.088, [0, FRONT - 0.0195, 2.05], LIGHT, 0.018);
  a.quad(0.5, 0.05, [0, -0.06, 1.957], LIGHT.color, { turn: [UP, 0, 0], code: LIGHT.code });
}

function receiver(a: Carver): void {
  const arc = Array.from({ length: 9 }, (_, i): Vec => {
    const angle = Math.PI * (0.72 + (i / 8) * 0.56);
    return [Math.cos(angle) * 0.12 + 0.07, 0, Math.sin(angle) * 0.13];
  });
  a.sheet([arc.map(([x, y, z]): Vec => [x - 0.014, y, z]), arc.map(([x, y, z]): Vec => [x + 0.014, y, z])], [0, 1, 0], () => ({ color: WHITE }));
  for (const side of SIDES) a.quad(0.062, 0.05, [0.012, 0, side * 0.105], WHITE, { turn: [0, side * 0.4, 0] });
}

function telephone(a: Carver): void {
  const middle = (SET.low + SET.high) / 2;
  a.box([0.33, BACK - 0.02 - SET.front, SET.high - SET.low], [SET.x, (BACK - 0.02 + SET.front) / 2, middle], BLACK, 0.012);
  a.at([SET.x, SET.front, 0], [0, 0, 0], () => {
    a.box([0.2, 0.016, 0.2], [0.05, -0.006, 1.415], CHROME.color, 0, { code: CHROME.code });
    for (let row = 0; row < 4; row += 1) for (let column = 0; column < 3; column += 1) {
      a.quad(0.038, 0.029, [0.05 + (column - 1) * 0.054, -0.019, 1.48 - row * 0.043], row === 3 && column !== 1 ? GREY : 0xeceff1);
    }
    a.box([0.3, 0.014, 0.115], [0, -0.005, 1.645], 0xdfe3e8);
    a.quad(0.16, 0.075, [-0.05, -0.0135, 1.645], BLUE);
    inscribe(a, "COINS", 0.026, [-0.05, -0.0165, 1.655], { color: WHITE }, 0.005);
    a.quad(0.11, 0.008, [-0.05, -0.0165, 1.626], WHITE);
    a.box([0.036, 0.018, 0.058], [0.09, -0.014, 1.645], CHROME.color, 0, { code: CHROME.code });
    a.quad(0.005, 0.036, [0.09, -0.0245, 1.645], BLACK);
    a.lathe([[0.011, 0], [0.011, 0.018], [0.0001, 0.019]], [0.13, -0.01, 1.645], CHROME.color, 7, { isOpen: true, turn: [UP, 0, 0], code: CHROME.code });
    a.box([0.076, 0.016, 0.066], [0.098, -0.006, 1.205], CHROME.color, 0.006, { code: CHROME.code });
    a.quad(0.05, 0.04, [0.098, -0.0155, 1.203], BLACK);
    a.box([0.125, 0.006, 0.075], [-0.045, -0.003, 1.21], 0xf0ead6);
    for (const [i, wide] of [0.1, 0.085, 0.095, 0.06].entries()) a.quad(wide, 0.005, [-0.045, -0.0075, 1.235 - i * 0.016], i ? 0x666c75 : 0xb3262c);
  });
}

function handset(a: Carver): void {
  const [x, y] = [SET.x - 0.112, SET.front];
  a.box([0.05, 0.05, 0.026], [x, y - 0.02, 1.505], CHROME.color, 0, { code: CHROME.code });
  for (const side of SIDES) a.box([0.012, 0.05, 0.03], [x + side * 0.03, y - 0.045, 1.52], CHROME.color, 0, { code: CHROME.code });
  a.at([x, y - 0.052, 1.42], [0, 0, 0], () => {
    a.tube([[0, -0.012, 0.1], [0, -0.03, 0.06], [0, -0.034, 0], [0, -0.03, -0.06], [0, -0.012, -0.1]], 0.0165, HANDSET, 7);
    for (const side of SIDES) a.lathe([[0.022, -0.024], [0.033, -0.012], [0.032, 0.018], [0.02, 0.026], [0.0001, 0.026]], [0, -0.004, side * 0.112], HANDSET, 9, { turn: [-UP, 0, 0], smooth: 100, isOpen: true });
  });
  const cord = Array.from({ length: 10 }, (_, i): Vec => {
    const t = i / 9;
    return [x + t * 0.16, y - 0.06 + t * 0.045 - Math.sin(t * Math.PI) * 0.05, 1.3 - Math.sin(t * Math.PI * 0.86) * 0.22 + t * 0.02];
  });
  a.tube(cord, 0.0075, CHROME.color, 4, { code: CHROME.code });
  a.lathe([[0.014, 0], [0.012, 0.016], [0.0001, 0.018]], cord.at(-1)!, CHROME.color, 7, { isOpen: true, turn: [UP, 0, 0], code: CHROME.code });
}

function directory(a: Carver): void {
  a.at([0.14, -0.06, 0.9], [0.05, 0, 0], () => {
    a.box([0.2, 0.05, 0.16], [0, 0, 0], 0xe9bf3a);
    a.box([0.19, 0.036, 0.166], [0, 0, 0], 0xf0ebdc);
    a.box([0.208, 0.058, 0.02], [0, 0, 0.076], BLACK);
  });
  a.tube([[0.14, -0.06, 0.97], [0.14, -0.06, 1.0]], 0.008, GREY, 5);
}

export function payphone(): Carver {
  const a = new Carver(905, 0);
  stand(a);
  booth(a);
  telephone(a);
  handset(a);
  directory(a);
  return a;
}
