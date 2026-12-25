import { Carver } from "../../world/carver.ts";
import { blend, LAMP_CODES, type Vec } from "../../world/sculptor.ts";
import { CLASSES, DESK, TABLE } from "./rotunda.ts";
import { book, BRASS, PAPER, spine, WOOD } from "./wing/wingModels.ts";

const PAIR = [-1, 1] as const;
const TAU = Math.PI * 2;
const UPRIGHT = Math.PI / 2;
const INK = 0x2b2622;
const LEATHER = 0x7c3b32;
const CLOTH = 0x2c5b47;
const SHADE = 0x1f7a52;
const MILK = 0xfff0cf;
const RUBBED = 0xe2bf74;
const SEAM = 0x2a1a12;

const row = (count: number, long: number) => Array.from({ length: count }, (_, i) => ((i + 0.5) / count - 0.5) * long);

function screw(a: Carver, [x, y, z]: Vec, lean: number): void {
  a.ball(0.006, [x, y, z], RUBBED, 1, { stretch: [1, 0.5, 1], smooth: 80 });
  a.quad(0.009, 0.0016, [x, y - 0.0032, z], SEAM, { turn: [0, lean, 0] });
}

function handle(a: Carver, [x, y, z]: Vec): void {
  for (const side of PAIR) a.cylinder(0.011, 0.006, [x + side * 0.036, y, z], BRASS, 0.002, 12, { turn: [UPRIGHT, 0, 0] });
  a.tube([[x - 0.036, y - 0.012, z], [x - 0.034, y - 0.02, z - 0.02], [x, y - 0.022, z - 0.027], [x + 0.034, y - 0.02, z - 0.02], [x + 0.036, y - 0.012, z]], 0.0036, RUBBED, 7);
}

function table(): Carver {
  const a = new Carver(1514, 0.5);
  const { length, width, top } = TABLE;
  const [boards, inset] = [5, 0.09];
  for (const [i, x] of row(boards, width - 0.05).entries()) a.box([(width - 0.05) / boards - 0.0015, length - 0.05, 0.034], [x, 0, top - 0.019], blend(WOOD.oak, i % 2 ? WOOD.honey : WOOD.walnut, 0.12 + a.random() * 0.2));
  for (const s of PAIR) {
    a.box([0.05, length + 0.02, 0.044], [s * (width / 2 - 0.02), 0, top - 0.022], WOOD.walnut, 0.012);
    a.box([width - 0.08, 0.05, 0.044], [0, s * (length / 2 - 0.02), top - 0.022], WOOD.walnut, 0.012);
    a.box([width - 0.17, 0.03, 0.022], [0, s * (length / 2 - 0.105), top - 0.056], WOOD.dark);
    a.box([0.03, length - 0.17, 0.022], [s * (width / 2 - 0.105), 0, top - 0.056], WOOD.dark);
    a.quad(0.005, length - inset * 2 - 0.05, [s * (width / 2 - inset - 0.025), 0, top + 0.0032], RUBBED, { turn: [-UPRIGHT, 0, 0] });
    a.quad(width - inset * 2 - 0.05, 0.005, [0, s * (length / 2 - inset - 0.025), top + 0.0032], RUBBED, { turn: [-UPRIGHT, 0, 0] });
  }
  a.box([width - inset * 2, length - inset * 2, 0.005], [0, 0, top + 0.0005], CLOTH, 0.002);
  for (const s of PAIR) {
    a.box([0.022, length - 0.24, 0.1], [s * (width / 2 - 0.11), 0, top - 0.1], WOOD.walnut);
    a.box([width - 0.24, 0.022, 0.1], [0, s * (length / 2 - 0.11), top - 0.1], WOOD.walnut);
    a.at([s * (width / 2 - 0.098), 0, top - 0.1], [0, 0, s * UPRIGHT], () => {
      a.box([0.43, 0.006, 0.082], [0, 0.0005, 0], SEAM);
      a.box([0.42, 0.012, 0.074], [0, -0.002, 0], WOOD.oak, 0.005);
      handle(a, [0, -0.008, 0.012]);
    });
  }
  for (const x of PAIR) {
    for (const y of PAIR) {
      const at: Vec = [x * (width / 2 - 0.11), y * (length / 2 - 0.11), 0];
      a.box([0.078, 0.078, 0.15], [at[0], at[1], top - 0.12], WOOD.walnut, 0.006);
      a.lathe([[0.012, 0.03], [0.022, 0.045], [0.02, 0.09], [0.027, 0.105], [0.021, 0.12], [0.027, 0.2], [0.036, 0.34], [0.036, 0.42], [0.024, 0.47], [0.034, 0.49], [0.022, 0.52], [0.036, 0.55], [0.036, 0.57]], at, WOOD.walnut, 10, { smooth: 38 });
      a.cylinder(0.021, 0.03, [at[0], at[1], 0.03], BRASS, 0, 12);
      a.cylinder(0.019, 0.016, [at[0] - 0.008, at[1], 0.019], BRASS, 0, 12, { turn: [0, UPRIGHT, 0] });
    }
  }
  return a;
}

const SHADE_ENDS = [[-0.212, 0.04], [-0.21, 0.55], [-0.198, 0.86], [-0.17, 1], [0.17, 1], [0.198, 0.86], [0.21, 0.55], [0.212, 0.04]] as const;

function shadeShell(a: Carver, reach: number, isOutside: boolean): void {
  const steps = 12;
  const rows = SHADE_ENDS.map(([y, share]) =>
    Array.from({ length: steps + 1 }, (_, i): Vec => {
      const angle = (i / steps - 0.5) * Math.PI * 1.08;
      return [Math.sin(angle) * reach * share, y * (isOutside ? 1 : 0.985), 0.37 + Math.cos(angle) * reach * 0.86 * share];
    }),
  );
  a.sheet(rows, [0, 0, isOutside ? 0.37 : 40], (_, column) => (isOutside ? { color: blend(0x2f9a6b, SHADE, Math.abs(column - steps / 2 + 0.5) / 3) } : { color: MILK, code: LAMP_CODES.brake }), 70);
}

function lamp(): Carver {
  const a = new Carver(1515, 0.15);
  a.box([0.15, 0.21, 0.014], [0, 0, 0.007], BRASS, 0.005);
  a.box([0.128, 0.188, 0.008], [0, 0, 0.017], RUBBED, 0.004);
  a.lathe([[0.055, 0.02], [0.05, 0.028], [0.026, 0.036], [0.013, 0.055], [0.009, 0.075], [0.009, 0.13], [0.017, 0.142], [0.019, 0.153], [0.017, 0.164], [0.009, 0.176], [0.007, 0.31], [0.014, 0.322], [0.014, 0.334], [0, 0.34]], [0, 0, 0], BRASS, 20, { smooth: 45 });
  a.tube([[0, -0.228, 0.385], [0, -0.23, 0.345], [0, -0.215, 0.328], [0, 0.215, 0.328], [0, 0.23, 0.345], [0, 0.228, 0.385]], 0.0055, BRASS, 8);
  for (const s of PAIR) {
    a.cylinder(0.012, 0.022, [0, s * 0.228 + 0.011, 0.385], RUBBED, 0.003, 12, { turn: [UPRIGHT, 0, 0] });
    for (const y of row(2, 0.24)) a.cylinder(0.0045, 0.05, [0, y * s, 0.33], BRASS, 0, 8);
  }
  shadeShell(a, 0.088, true);
  shadeShell(a, 0.083, false);
  for (const s of PAIR) a.tube([[s * 0.0875, -0.168, 0.36], [s * 0.0875, 0.168, 0.36]], 0.0032, RUBBED, 6);
  a.tube([[0, -0.14, 0.385], [0, 0.14, 0.385]], 0.014, 0xffe3ad, 10, { code: LAMP_CODES.brake });
  for (let i = 0; i < 9; i += 1) a.ball(0.0032, [0.045, 0.06, 0.35 - i * 0.0092], RUBBED, 1);
  a.lathe([[0.003, 0], [0.0075, 0.006], [0.006, 0.018], [0.002, 0.024]], [0.045, 0.06, 0.25], BRASS, 10, { smooth: 60 });
  a.tube([[0, 0.1, 0.006], [0.02, 0.3, 0.007], [-0.015, 0.55, 0.007], [0, 0.835, 0.007], [0, 0.875, -0.006], [0, 0.872, -0.09]], 0.0036, 0x5b4632, 6);
  return a;
}

const TURNED_LEG = [[0.012, 0], [0.015, 0.05], [0.013, 0.09], [0.02, 0.1], [0.02, 0.108], [0.014, 0.12], [0.022, 0.24], [0.022, 0.28], [0.015, 0.33], [0.021, 0.34], [0.021, 0.35], [0.015, 0.365], [0.014, 0.43]] as const;

function chair(): Carver {
  const a = new Carver(1516, 0.4);
  const outline = [[-0.21, -0.2], [0.21, -0.2], [0.225, -0.14], [0.195, 0.2], [-0.195, 0.2], [-0.225, -0.14]] as const;
  a.plate(outline, 0.036, [0, 0, 0.42], WOOD.oak, 0.01);
  a.plate(outline.map(([x, y]) => [x * 0.9, y * 0.9] as const), 0.038, [0, 0, 0.45], LEATHER, 0.02, { smooth: 60 });
  a.tube(outline.map(([x, y]): Vec => [x * 0.905, y * 0.905, 0.462]), 0.0055, blend(LEATHER, INK, 0.35), 6, { isClosed: true });
  for (const x of row(9, 0.38)) a.ball(0.0055, [x, -0.187, 0.461], RUBBED, 1);
  for (const [x, y] of [[-0.09, -0.05], [0.09, -0.05], [0, 0.08]] as const) a.cylinder(0.008, 0.002, [x, y, 0.487], blend(LEATHER, INK, 0.4), 0, 8);
  for (const s of PAIR) {
    a.at([s * 0.2, -0.185, 0], [-0.05, s * -0.05, 0], () => a.lathe(TURNED_LEG, [0, 0, 0], WOOD.walnut, 12, { smooth: 38 }));
    a.tube([[s * 0.2, 0.235, 0], [s * 0.186, 0.185, 0.43], [s * 0.18, 0.19, 0.55], [s * 0.176, 0.235, 0.78], [s * 0.174, 0.272, 0.95]], 0.0165, WOOD.walnut, 9);
    a.ball(0.018, [s * 0.174, 0.274, 0.958], WOOD.walnut, 2, { smooth: 80 });
    a.tube([[s * 0.196, -0.172, 0.17], [s * 0.198, 0.21, 0.15]], 0.0095, WOOD.oak, 8);
  }
  a.tube([[-0.197, 0.02, 0.16], [0.197, 0.02, 0.16]], 0.0095, WOOD.oak, 8);
  const bent = (up: number, low: number, tall: number) => {
    const curve = (x: number) => 0.262 - (0.95 - up) * 0.17 + 0.028 * (1 - (x / 0.175) ** 2);
    const spots = Array.from({ length: 9 }, (_, i) => (i / 8 - 0.5) * 0.35);
    const crest = (x: number) => tall + low * (1 - (x / 0.175) ** 2);
    const face = (back: number, isTop: boolean): Vec[] => spots.map((x) => [x, curve(x) + back, up + (isTop ? crest(x) : 0)]);
    a.sheet([face(-0.009, false), face(-0.009, true), face(0.009, true), face(0.009, false), face(-0.009, false)], [0, curve(0) - 0.01, up + tall / 2], () => ({ color: WOOD.oak }), 40);
  };
  bent(0.86, 0.03, 0.062);
  bent(0.57, 0, 0.034);
  for (const x of row(5, 0.27)) {
    const swell = 0.028 * (1 - (x / 0.175) ** 2);
    a.at([x, 0, 0], [0, 0, 0], () => a.sheet([[-0.013, 0], [0.013, 0], [0.013, 0.007], [-0.013, 0.007], [-0.013, 0]].map(([across, back]): Vec[] => [[across!, 0.197 + swell + back!, 0.6], [across! * 1.25, 0.212 + swell + back!, 0.74], [across!, 0.247 + swell + back!, 0.87]]), [0, 0.225 + swell, 0.74], () => ({ color: WOOD.honey }), 40));
  }
  a.cylinder(0.021, 0.003, [0, 0.269, 0.905], RUBBED, 0.001, 18, { turn: [UPRIGHT - 0.17, 0, 0] });
  return a;
}

function bookStand(): Carver {
  const a = new Carver(1517, 0.1);
  a.at([0, 0, 0.1], [0.5, 0, 0], () => {
    a.box([0.54, 0.37, 0.012], [0, 0, 0], WOOD.walnut, 0.005);
    a.box([0.51, 0.34, 0.006], [0, 0.004, 0.007], LEATHER, 0.002);
    a.box([0.54, 0.026, 0.026], [0, -0.183, 0.012], WOOD.oak, 0.007);
    for (const s of PAIR) {
      a.tube([[s * 0.15, -0.196, 0.022], [s * 0.15, -0.196, 0.04], [s * 0.15, -0.165, 0.045]], 0.003, RUBBED, 6);
      a.ball(0.006, [s * 0.15, -0.163, 0.045], BRASS, 1);
    }
  });
  for (const s of PAIR) {
    a.box([0.018, 0.27, 0.014], [s * 0.19, 0.005, 0.007], WOOD.dark, 0.004);
    a.tube([[s * 0.19, 0.12, 0.012], [s * 0.19, 0.105, 0.147]], 0.007, WOOD.dark, 7);
    a.cylinder(0.009, 0.024, [s * 0.19 - 0.012, 0.12, 0.014], BRASS, 0.002, 10, { turn: [0, UPRIGHT, 0] });
  }
  a.tube([[-0.19, 0.11, 0.09], [0.19, 0.11, 0.09]], 0.005, WOOD.oak, 7);
  return a;
}

function onCounter(a: Carver, angle: number, draw: () => void): void {
  const { radius, top } = DESK;
  a.at([Math.cos(angle) * (radius - 0.17), Math.sin(angle) * (radius - 0.17), top], [0, 0, angle + UPRIGHT], draw);
}

function returnedBooks(a: Carver): void {
  let up = 0;
  for (const [color, thick, turn] of [[0x8c3f34, 0.034, 0.1], [0x35596a, 0.05, -0.16], [0x9a7a3c, 0.026, 0.3]] as const) {
    a.at([0, 0, up + thick / 2], [0, 0, turn], () => {
      a.box([0.2, 0.142, thick - 0.008], [0.003, 0, 0], PAPER);
      for (const s of PAIR) a.box([0.215, 0.152, 0.004], [0, 0, (s * (thick - 0.004)) / 2], color, 0.001);
      a.box([0.006, 0.152, thick], [-0.107, 0, 0], color, 0.002);
      for (const y of [-0.05, 0.05]) a.box([0.001, 0.004, thick], [-0.1108, y, 0], RUBBED);
    });
    up += thick;
  }
  a.box([0.03, 0.12, 0.001], [0.04, -0.055, up + 0.0008], PAPER, 0, { turn: [0, 0, 0.3] });
}

function stamp(a: Carver): void {
  a.box([0.13, 0.085, 0.014], [0.09, 0, 0.007], INK, 0.004);
  a.box([0.112, 0.068, 0.004], [0.09, 0, 0.0145], 0x3a2a55, 0.001);
  a.box([0.06, 0.03, 0.012], [-0.03, 0, 0.006], 0x7f3a2c, 0.002);
  a.box([0.064, 0.034, 0.012], [-0.03, 0, 0.018], WOOD.honey, 0.004);
  a.lathe([[0.012, 0.024], [0.009, 0.036], [0.008, 0.052], [0.016, 0.066], [0.018, 0.08], [0.011, 0.092], [0, 0.094]], [-0.03, 0, 0], WOOD.walnut, 14, { smooth: 60 });
}

function bell(a: Carver): void {
  a.lathe([[0.05, 0], [0.05, 0.006], [0.044, 0.01]], [0, 0, 0], WOOD.dark, 22);
  a.lathe([[0.042, 0.013], [0.041, 0.024], [0.032, 0.04], [0.016, 0.05], [0.006, 0.052]], [0, 0, 0], RUBBED, 24, { smooth: 70 });
  a.cylinder(0.005, 0.014, [0, 0, 0.05], BRASS, 0.002, 10);
}

function cardDrawer(a: Carver): void {
  a.box([0.17, 0.3, 0.008], [0, 0, 0.004], WOOD.walnut, 0.002);
  for (const s of PAIR) a.box([0.008, 0.3, 0.075], [s * 0.081, 0, 0.04], WOOD.walnut, 0.002);
  a.box([0.17, 0.012, 0.11], [0, -0.15, 0.055], WOOD.oak, 0.004);
  a.box([0.17, 0.008, 0.075], [0, 0.146, 0.04], WOOD.walnut, 0.002);
  a.box([0.06, 0.002, 0.026], [0, -0.157, 0.078], PAPER);
  a.box([0.068, 0.003, 0.034], [0, -0.156, 0.078], BRASS, 0.001);
  a.lathe([[0.006, 0], [0.005, 0.008], [0.011, 0.016], [0.008, 0.024], [0, 0.025]], [0, -0.156, 0.035], RUBBED, 12, { smooth: 60, turn: [UPRIGHT, 0, 0] });
  for (let i = 0; i < 18; i += 1) {
    const isGuide = i % 7 === 3;
    a.quad(0.15, 0.082 + (isGuide ? 0.008 : a.random() * 0.003), [0, -0.135 + i * 0.0135, 0.05], isGuide ? 0xc98a6a : blend(PAPER, 0xd9c79c, a.random() * 0.6), { turn: [0.12, 0, 0] });
  }
}

function desk(): Carver {
  const a = new Carver(1510, 0.5);
  const { radius, top } = DESK;
  a.lathe([[radius - 0.34, 0], [radius - 0.09, 0], [radius - 0.09, top - 0.06], [radius - 0.34, top - 0.06]], [0, 0, 0], WOOD.dark, 24, { isOpen: true });
  a.lathe([[radius - 0.08, 0], [radius - 0.02, 0], [radius - 0.02, 0.09], [radius - 0.035, 0.11], [radius - 0.05, 0.12], [radius - 0.08, 0.125]], [0, 0, 0], WOOD.walnut, 24, { isOpen: true, smooth: 40 });
  a.lathe([[radius - 0.4, top - 0.03], [radius - 0.39, top - 0.05], [radius - 0.06, top - 0.09], [radius - 0.03, top - 0.05], [radius + 0.03, top - 0.042], [radius + 0.045, top - 0.026], [radius + 0.045, top - 0.01], [radius + 0.034, top], [radius - 0.39, top], [radius - 0.4, top - 0.01], [radius - 0.4, top - 0.03]], [0, 0, 0], WOOD.oak, 40, { isOpen: true, smooth: 34 });
  a.lathe([[radius - 0.355, top + 0.001], [radius - 0.02, top + 0.001]], [0, 0, 0], CLOTH, 40, { isOpen: true });
  for (const reach of [radius - 0.34, radius - 0.035]) a.lathe([[reach - 0.0025, top + 0.002], [reach + 0.0025, top + 0.002]], [0, 0, 0], RUBBED, 40, { isOpen: true });
  a.ring(radius + 0.06, 0.013, [0, 0, 0.17], BRASS, 40, 6);
  const panels = 12;
  for (let i = 0; i < panels; i += 1) {
    const angle = ((i + 0.5) / panels) * TAU;
    a.at([Math.cos(angle) * (radius - 0.09), Math.sin(angle) * (radius - 0.09), 0], [0, 0, angle + UPRIGHT], () => {
      const wide = 2 * (radius - 0.09) * Math.tan(Math.PI / panels);
      a.box([wide, 0.02, 0.8], [0, 0, 0.51], WOOD.walnut);
      a.box([0.11, 0.034, 0.79], [wide / 2, -0.012, 0.51], WOOD.oak, 0.008);
      for (const up of [0.18, 0.84]) a.box([wide - 0.1, 0.034, 0.08], [0, -0.008, up], WOOD.oak);
      a.box([wide - 0.17, 0.022, 0.53], [0, -0.012, 0.51], blend(WOOD.walnut, WOOD.oak, 0.35), 0.02);
      if (i % 3 === 0) a.cylinder(0.007, 0.05, [wide / 2, -0.055, 0.17], BRASS, 0, 8, { turn: [UPRIGHT, 0, 0] });
    });
  }
  onCounter(a, -2.45, () => returnedBooks(a));
  onCounter(a, -0.72, () => stamp(a));
  onCounter(a, -1.02, () => bell(a));
  onCounter(a, 0.2, () => cardDrawer(a));
  return a;
}

function lectern(): Carver {
  const a = new Carver(1511, 0.2);
  a.box([0.6, 0.3, 0.018], [0, 0.03, 0.009], WOOD.dark, 0.007);
  a.at([0, 0, 0.168], [0.6, 0, 0], () => {
    a.box([0.74, 0.53, 0.018], [0, 0, 0], WOOD.walnut, 0.007);
    a.box([0.7, 0.49, 0.006], [0, 0.004, 0.01], LEATHER, 0.002);
    for (const s of PAIR) {
      a.quad(0.004, 0.45, [s * 0.335, 0.004, 0.0138], RUBBED, { turn: [-UPRIGHT, 0, 0] });
      a.quad(0.67, 0.004, [0, 0.004 + s * 0.227, 0.0138], RUBBED, { turn: [-UPRIGHT, 0, 0] });
    }
    a.box([0.74, 0.03, 0.044], [0, -0.262, 0.013], WOOD.oak, 0.01);
    a.box([0.3, 0.003, 0.02], [0, -0.2785, 0.014], RUBBED, 0.001);
  });
  for (const s of PAIR) {
    a.lathe([[0.02, 0], [0.016, 0.02], [0.012, 0.09], [0.02, 0.11], [0.014, 0.13], [0.012, 0.26]], [s * 0.26, 0.15, 0.015], BRASS, 14, { smooth: 45 });
    a.cylinder(0.011, 0.055, [s * 0.26, -0.095, 0.015], BRASS, 0.002, 12);
  }
  a.tube([[0.06, -0.2, 0.09], [0.066, -0.235, 0.04], [0.06, -0.25, 0.004], [0.075, -0.3, 0.004]], 0.0045, 0xb13f3a, 5);
  return a;
}

function pencils(): Carver {
  const a = new Carver(1512, 0.08);
  a.lathe([[0.036, 0], [0.04, 0.004], [0.041, 0.094], [0.044, 0.1], [0.041, 0.103], [0.037, 0.098], [0.036, 0.012], [0, 0.01]], [0, 0, 0], 0x3d6f8c, 24, { smooth: 45, isOpen: true });
  for (const up of [0.02, 0.084]) a.lathe([[0.0414, up], [0.0416, up + 0.004]], [0, 0, 0], PAPER, 24, { isOpen: true });
  a.tube([[0.038, 0, 0.082], [0.062, 0, 0.078], [0.068, 0, 0.052], [0.058, 0, 0.03], [0.038, 0, 0.024]], 0.0052, 0x3d6f8c, 8);
  for (const [x, y, leanX, leanY, long, color] of [[-0.016, 0.012, 0.1, -0.2, 0.17, 0xe0a93a], [0.018, 0.008, 0.06, 0.24, 0.15, 0xb9483a], [0.002, -0.02, -0.17, 0.05, 0.178, 0x3f6d9a], [-0.012, -0.012, -0.1, -0.12, 0.125, 0x4f7a4a]] as const) {
    a.at([x, y, 0.012], [leanX, leanY, 0], () => {
      a.lathe([[0.0042, 0], [0.0042, long]], [0, 0, 0], color, 6, { smooth: 10 });
      a.lathe([[0.0042, long], [0.0015, long + 0.013]], [0, 0, 0], 0xe6c391, 10, { smooth: 60 });
      a.lathe([[0.0015, long + 0.013], [0, long + 0.018]], [0, 0, 0], INK, 8);
    });
  }
  return a;
}

function inkwell(): Carver {
  const a = new Carver(1513, 0.08);
  a.box([0.13, 0.09, 0.01], [0.006, 0, 0.005], WOOD.dark, 0.004);
  a.box([0.066, 0.066, 0.042], [0, 0, 0.032], 0x2b4668, 0.012, { glass: true });
  a.box([0.05, 0.05, 0.02], [0, 0, 0.024], 0x101a2c, 0.006);
  a.lathe([[0.024, 0.052], [0.02, 0.06], [0.022, 0.068], [0.02, 0.071], [0.013, 0.071], [0.013, 0.058]], [0, 0, 0], RUBBED, 20, { smooth: 45, isOpen: true });
  a.cylinder(0.012, 0.002, [0, 0, 0.06], 0x101a2c, 0, 14);
  const spine: readonly Vec[] = [[0.004, 0, 0.055], [0.03, 0.012, 0.13], [0.066, 0.026, 0.21], [0.112, 0.04, 0.28]];
  a.tube(spine, 0.0022, 0xe9dcc0, 6);
  for (const side of PAIR) {
    const edge = [[0.05, 0.02, 0.18, 0.002], [0.058, 0.023, 0.2, 0.017], [0.074, 0.029, 0.226, 0.021], [0.094, 0.036, 0.256, 0.017], [0.118, 0.042, 0.29, 0.002]] as const;
    const vane = (wide: number): Vec[] => edge.map(([x, y, z, reach]) => [x + side * reach * wide * 0.45, y - side * reach * wide * 0.8, z - reach * wide * 0.5]);
    for (const seen of [-40, 40]) a.sheet([vane(0), vane(0.55), vane(1)], [seen, seen * 2, 0], (_, column) => ({ color: blend(0xf6efdd, 0x9fb0b8, (column % 2) * 0.35 + 0.1) }), 70);
  }
  return a;
}

function ladder(): Carver {
  const a = new Carver(1509, 0.4);
  const [foot, head] = [-0.42, 0.02];
  const lean = Math.atan2(head - foot, 2.54);
  for (const x of PAIR) {
    a.at([x * 0.21, (foot + head) / 2, 1.33], [-lean, 0, 0], () => {
      a.box([0.03, 0.07, 2.58], [0, 0, 0], WOOD.honey, 0.009);
      a.box([0.034, 0.074, 0.05], [0, 0, -1.25], BRASS, 0.004);
    });
    a.tube([[x * 0.21, head - 0.02, 2.36], [x * 0.21, head + 0.02, 2.52], [x * 0.21, head + 0.045, 2.55], [x * 0.21, head + 0.05, 2.49]], 0.009, BRASS, 8);
    a.box([0.036, 0.05, 0.09], [x * 0.21, head - 0.02, 2.36], RUBBED, 0.006, { turn: [-lean, 0, 0] });
    a.lathe([[0.012, 0], [0.05, 0], [0.055, 0.006], [0.055, 0.02], [0.05, 0.026], [0.012, 0.026]], [x * 0.21 - 0.013, foot, 0.055], INK, 16, { turn: [0, UPRIGHT, 0], smooth: 40 });
    a.cylinder(0.02, 0.034, [x * 0.21 - 0.017, foot, 0.055], RUBBED, 0.004, 14, { turn: [0, UPRIGHT, 0] });
  }
  for (let i = 1; i <= 8; i += 1) {
    const [y, up] = [foot + ((head - foot) * i) / 8.6, 0.06 + i * 0.295];
    a.box([0.4, 0.1, 0.024], [0, y, up], blend(WOOD.oak, WOOD.honey, a.random() * 0.4), 0.007);
    a.quad(0.2, 0.06, [0.01, y - 0.004, up + 0.0125], blend(WOOD.honey, 0xe3bd84, 0.5), { turn: [-UPRIGHT, 0, 0] });
    for (const s of PAIR) a.ball(0.007, [s * 0.225, y, up], RUBBED, 1, { stretch: [0.4, 1, 1], smooth: 80 });
  }
  return a;
}

function plate(text: string): () => Carver {
  return () => {
    const a = new Carver(1520, 0.05);
    a.box([0.5, 0.018, 0.2], [0, 0, 0], BRASS, 0.007);
    for (const s of PAIR) {
      a.quad(0.464, 0.004, [0, -0.0115, s * 0.08], INK);
      a.quad(0.004, 0.164, [s * 0.23, -0.0115, 0], INK);
    }
    a.write(text, 0.105, [0, -0.0125, 0], INK, [0, 0, 0], 0.0065);
    for (const [i, x] of PAIR.entries()) screw(a, [x * 0.205, -0.0105, 0], 0.5 + i);
    return a;
  };
}

function shelvedBook(a: Carver, thick: number, tall: number, at: Vec, color: number): void {
  book(a, thick, 0.2, tall, at, color, false);
  for (const share of [0.36, 0.4]) spine(a, thick, 0.004, [at[0], at[1] - 0.1, at[2] + tall * share], RUBBED, false, 0.0015);
}

function returnsTrolley(): Carver {
  const a = new Carver(1521, 0.35);
  for (const [x, y] of [[-0.36, -0.17], [0.36, -0.17], [-0.36, 0.17], [0.36, 0.17]] as const) {
    a.box([0.034, 0.034, 0.86], [x, y, 0.53], WOOD.oak, 0.007);
    a.ball(0.02, [x, y, 0.965], WOOD.walnut, 1, { smooth: 80 });
    a.cylinder(0.008, 0.04, [x, y, 0.075], BRASS, 0, 8);
    a.lathe([[0.01, 0], [0.034, 0], [0.038, 0.005], [0.038, 0.014], [0.034, 0.019], [0.01, 0.019]], [x - 0.0095, y + 0.012, 0.038], INK, 12, { turn: [0, UPRIGHT, 0], smooth: 40 });
    a.box([0.03, 0.026, 0.02], [x, y + 0.008, 0.08], BRASS, 0.004);
  }
  for (const up of [0.16, 0.52, 0.86]) {
    a.box([0.72, 0.33, 0.02], [0, 0, up], WOOD.oak, 0.005);
    a.box([0.72, 0.014, 0.05], [0, 0.17, up + 0.03], WOOD.walnut);
  }
  const colors = [0x8c3f34, 0x35596a, 0x4f6b41, 0x7a5a36, 0x5d4668, 0x9a7a3c, 0x2f4a44] as const;
  for (const up of [0.17, 0.53]) {
    for (let x = -0.32, i = 0; x < (up < 0.3 ? 0.3 : 0.12); i += 1) {
      const [thick, tall] = [0.034 + a.random() * 0.036, 0.2 + a.random() * 0.08];
      shelvedBook(a, thick - 0.002, tall, [x + thick / 2, 0.02, up + tall / 2], colors[(i * 3 + (up < 0.3 ? 0 : 2)) % colors.length]!);
      x += thick;
    }
  }
  a.at([0.2, 0, 0.53], [0, 0, 0], () => returnedBooks(a));
  a.at([-0.12, 0, 0.87], [0, 0, 0.5], () => returnedBooks(a));
  return a;
}

const PLATES = Object.fromEntries(CLASSES.filter((name) => name !== null).map((name) => [`lib_plate_${name}`, plate(name)]));

export const FURNITURE_MODELS = {
  lib_table: table,
  lib_lamp: lamp,
  lib_chair: chair,
  lib_stand: bookStand,
  lib_desk: desk,
  lib_lectern: lectern,
  lib_pencils: pencils,
  lib_inkwell: inkwell,
  lib_ladder: ladder,
  lib_trolley: returnsTrolley,
  ...PLATES,
};
