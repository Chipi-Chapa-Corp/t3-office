import { Carver } from "../../world/carver.ts";
import { blend, CHROME_CODE, type Vec } from "../../world/sculptor.ts";
import { any, BRASS, IRON, OAK, WALNUT } from "../../world/shopJoinery.ts";
import { GLOSSY, scattered } from "../kitchen/ingredients.ts";
import { BENCH } from "./sizes.ts";

const TAU = Math.PI * 2;
const FERN = 0x2f5a4c;
const MILK = 0xf6ead2;
const RED = 0xb5382a;
const TIN = 0xc3c9cc;

const prepBench = (): Carver => {
  const a = new Carver(1671, 0.4);
  const { width, depth, top } = BENCH;
  a.box([width, depth, 0.05], [0, 0, top - 0.025], 0xf1ece3, 0.014, GLOSSY);
  for (const [x, y, reach, lean] of [[-0.5, 0.02, 0.42, 0.5], [0.15, -0.06, 0.5, 0.35], [0.55, 0.1, 0.3, -0.4]] as const) a.tube([[x - reach / 2, y - lean * 0.2, top - 0.001], [x, y + 0.03, top - 0.001], [x + reach / 2, y + lean * 0.24, top - 0.001]], 0.0024, 0xc9c0b2, 3);
  for (const x of [-width / 2 + 0.05, width / 2 - 0.05]) for (const y of [-depth / 2 + 0.05, depth / 2 - 0.05]) {
    a.box([0.06, 0.06, top - 0.09], [x, y, (top - 0.09) / 2 + 0.04], FERN, 0.01, GLOSSY);
    a.box([0.05, 0.05, 0.045], [x, y, 0.0225], BRASS, 0.006, { code: CHROME_CODE });
  }
  a.box([width - 0.14, depth - 0.1, 0.12], [0, 0, top - 0.11], FERN, 0.006, GLOSSY);
  for (const x of [-0.5, 0, 0.5]) {
    a.box([0.455, 0.012, 0.09], [x, -depth / 2 + 0.047, top - 0.112], blend(FERN, 0x6fa08c, 0.35), 0.006, GLOSSY);
    a.tube([[x - 0.05, -depth / 2 + 0.042, top - 0.105], [x - 0.04, -depth / 2 + 0.018, top - 0.118], [x + 0.04, -depth / 2 + 0.018, top - 0.118], [x + 0.05, -depth / 2 + 0.042, top - 0.105]], 0.0055, BRASS, 6, { code: CHROME_CODE });
  }
  for (let i = 0; i < 5; i += 1) a.box([width - 0.1, 0.092, 0.024], [0, -0.2 + i * 0.1, 0.18], blend(OAK, 0x9a6b3f, a.random() * 0.45), 0.005);
  return a;
};

const doughTray = (): Carver => {
  const a = new Carver(1672, 0.2);
  const [w, d, h] = [0.56, 0.4, 0.085];
  a.box([w, d, 0.012], [0, 0, 0.006], 0xd9cdb4);
  for (const s of [-1, 1]) {
    a.box([0.014, d, h], [(s * w) / 2, 0, h / 2], 0xe8dec8, 0.004);
    a.box([w, 0.014, h], [0, (s * d) / 2, h / 2], 0xe8dec8, 0.004);
  }
  for (let i = 0; i < 6; i += 1) a.ball(0.072, [-0.17 + (i % 3) * 0.17, -0.09 + Math.floor(i / 3) * 0.18, 0.045], blend(0xf8edd4, 0xf0dfbd, a.random()), 2, { stretch: [1, 1, 0.6], rough: 0.04 });
  return a;
};

const tomatoCan = (): Carver => {
  const a = new Carver(1673, 0.1);
  const [r, h] = [0.077, 0.17];
  a.lathe([[r, 0], [r + 0.003, 0.004], [r, 0.012], [r, h - 0.012], [r + 0.003, h - 0.004], [r - 0.004, h], [r - 0.008, h - 0.006], [0, h - 0.006]], [0, 0, 0], TIN, 18, { code: CHROME_CODE, isOpen: true });
  a.lathe([[r + 0.0012, 0.018], [r + 0.0012, h - 0.018]], [0, 0, 0], 0xffffff, 18, { paint: true, isOpen: true, smooth: 60 });
  a.lathe([[r + 0.002, 0.1], [r + 0.002, 0.122]], [0, 0, 0], MILK, 18, { isOpen: true, smooth: 60 });
  a.ball(0.034, [0, -r + 0.006, 0.062], 0xe2492b, 2, { ...GLOSSY, stretch: [1.05, 0.35, 0.92] });
  for (let i = 0; i < 5; i += 1) a.box([0.022, 0.003, 0.006], [Math.cos((i / 5) * TAU) * 0.012, -r - 0.004, 0.094 + Math.sin((i / 5) * TAU) * 0.006], 0x4d8040, 0, { turn: [0, -(i / 5) * TAU, 0] });
  return a;
};

const wallShelf = (): Carver => {
  const a = new Carver(1674, 0.3);
  a.box([1.6, 0.24, 0.035], [0, 0, 0], WALNUT, 0.008, GLOSSY);
  for (const x of [-0.62, 0.62]) a.tube([[x, 0.11, -0.2], [x, 0.02, -0.16], [x, -0.09, -0.02]], 0.011, IRON, 5);
  return a;
};

const salamiString = (): Carver => {
  const a = new Carver(1675, 0);
  a.tube([[0, 0, 0], [0, 0, -0.13]], 0.005, 0xe6d9bd, 4);
  a.lathe([[0, -0.51], [0.034, -0.49], [0.046, -0.42], [0.045, -0.21], [0.03, -0.15], [0, -0.13]], [0, 0, 0], 0x9c3a28, 12, { smooth: 60, foot: 0x7c2a20 });
  for (let i = 0; i < 6; i += 1) a.ring(0.0465, 0.003, [0, 0, -0.19 - i * 0.05], 0xe6d9bd, 12, 3, [0.18, 0, i]);
  return a;
};

const pizzaBox = (): Carver => {
  const a = new Carver(1676, 0.1);
  a.box([0.36, 0.36, 0.036], [0, 0, 0.018], 0xe2c79c, 0.003);
  a.box([0.362, 0.03, 0.02], [0, -0.17, 0.027], 0xd4b582, 0.002);
  a.lathe([[0.13, 0], [0.13, 0.0006], [0.115, 0.0008]], [0, 0, 0.036], RED, 26, { isOpen: true });
  a.plate([[0, -0.08], [0.062, 0.06], [-0.062, 0.06]], 0.0009, [0, 0, 0.036], RED);
  for (const [x, y] of [[0, 0.035], [0.018, 0.005], [-0.012, -0.012]] as const) a.lathe([[0.011, 0], [0, 0.0006]], [x, y, 0.0369], MILK, 8, { isOpen: true });
  return a;
};

const flourSack = (): Carver => {
  const a = new Carver(1677, 0.3);
  const rows = [[0, 0.8], [0.03, 1], [0.2, 1.06], [0.4, 1], [0.52, 0.86], [0.58, 0.5]] as const;
  a.sheet(rows.map(([z, grown]) => Array.from({ length: 21 }, (_, i): Vec => {
    const angle = (i / 20) * TAU;
    const square = 1 / Math.max(Math.abs(Math.cos(angle)), Math.abs(Math.sin(angle))) ** 0.6;
    return [Math.cos(angle) * 0.2 * grown * square, Math.sin(angle) * 0.13 * (z > 0.5 ? 0.35 : grown) * square, z + 0.008 * Math.sin(angle * 5 + z * 20)];
  })), [0, 0, 0.3], () => ({ color: blend(0xf3e9d3, 0xe4d5b6, a.random() * 0.7) }), 60);
  a.box([0.3, 0.02, 0.045], [0, 0, 0.595], 0xe9dcc0, 0.008);
  a.box([0.2, 0.004, 0.2], [0, -0.141, 0.28], FERN, 0.001);
  for (const side of [-1, 1]) for (let i = 0; i < 4; i += 1) a.ball(0.013, [side * (0.012 + 0.006 * (i % 2)), -0.146, 0.23 + i * 0.034], 0xe8c566, 1, { stretch: [0.7, 0.3, 1.5], turn: [0, side * 0.5, 0] });
  return a;
};

const tomatoCrate = (): Carver => {
  const a = new Carver(1678, 0.3);
  for (const z of [0.045, 0.14]) {
    for (const y of [-0.17, 0.17]) a.box([0.54, 0.014, 0.075], [0, y, z], blend(OAK, 0xe2c08e, a.random()), 0.004);
    for (const x of [-0.27, 0.27]) a.box([0.014, 0.34, 0.075], [x, 0, z], blend(OAK, 0xe2c08e, a.random()), 0.004);
  }
  a.box([0.53, 0.33, 0.012], [0, 0, 0.012], OAK);
  for (const x of [-0.25, 0.25]) for (const y of [-0.15, 0.15]) a.box([0.026, 0.026, 0.185], [x, y, 0.0925], OAK, 0.003);
  a.box([0.17, 0.004, 0.06], [0, -0.178, 0.14], MILK, 0.001);
  for (const x of [-0.045, 0, 0.045]) a.lathe([[0.017, 0], [0, 0.002]], [x, -0.18, 0.138], 0xd63a22, 10, { turn: [Math.PI / 2, 0, 0], isOpen: true });
  return a;
};

const tomato = (): Carver => {
  const a = new Carver(1685, 0.06);
  a.lathe([[0.012, 0], [0.034, 0.008], [0.042, 0.03], [0.036, 0.053], [0.016, 0.062], [0, 0.057]], [0, 0, 0], 0xffffff, 14, { ...GLOSSY, paint: true });
  for (let i = 0; i < 5; i += 1) {
    const angle = (i / 5) * TAU;
    a.tube([[0, 0, 0.06], [Math.cos(angle) * 0.013, Math.sin(angle) * 0.013, 0.066], [Math.cos(angle) * 0.025, Math.sin(angle) * 0.025, 0.061]], 0.0032, 0x4d8040, 3);
  }
  a.tube([[0, 0, 0.058], [0.003, 0.002, 0.076]], 0.003, 0x3f6a34, 4);
  return a;
};

const DISHES = ["MARGHERITA", "SALAME", "FUNGHI", "OLIVE", "VERDURE"] as const;
const menuBoard = (): Carver => {
  const a = new Carver(1680, 0);
  a.box([1.3, 0.04, 0.92], [0, 0, 0], WALNUT, 0.01, GLOSSY);
  a.box([1.2, 0.012, 0.82], [0, -0.018, 0], 0x23352f);
  a.write("PIZZA", 0.15, [0, -0.03, 0.27], 0xf3c25a, [0, 0, 0], 0.009);
  for (const [i, dish] of DISHES.entries()) a.write(dish, 0.062, [0, -0.028, 0.125 - i * 0.096], 0xf6ead2, [0, 0, 0], 0.0034);
  a.box([0.5, 0.05, 0.014], [0.3, -0.04, -0.452], WALNUT, 0.004, GLOSSY);
  for (const [x, color] of [[0.22, 0xf6ead2], [0.31, 0xf3c25a]] as const) a.cylinder(0.006, 0.06, [x, -0.05, -0.438], color, 0.001, 8, { turn: [0, Math.PI / 2, 0.2] });
  return a;
};

const tally = (): Carver => {
  const a = new Carver(1683, 0);
  a.box([0.01, 0.004, 0.062], [0, 0, 0], 0xf6ead2);
  return a;
};

const peelRack = (): Carver => {
  const a = new Carver(1681, 0);
  a.box([0.7, 0.03, 0.07], [0, 0, 0], WALNUT, 0.008, GLOSSY);
  for (const x of [-0.24, 0, 0.24]) a.tube([[x, -0.01, 0], [x, -0.055, 0], [x, -0.065, 0.02]], 0.007, BRASS, 5, { code: CHROME_CODE });
  return a;
};

const cheeseWheel = (): Carver => {
  const a = new Carver(1682, 0.15);
  a.lathe([[0.18, 0], [0.19, 0.02], [0.19, 0.1], [0.18, 0.12], [0, 0.12]], [0, 0, 0], 0xe0a83e, 26, { ...GLOSSY, isOpen: true });
  a.plate([[0, 0], [0.19, -0.02], [0.18, -0.09], [0.12, -0.15]], 0.003, [0, 0, 0.12], 0xf6dc94);
  scattered(a, 14, 0.15, (x, y) => a.lathe([[0.004, 0], [0, 0.002]], [x, y, 0.121], 0xc98c2a, 5, { isOpen: true }));
  return a;
};

export const STORES = {
  prep_bench: prepBench,
  dough_tray: doughTray,
  tomato_can: tomatoCan,
  wall_shelf: wallShelf,
  salami_string: salamiString,
  pizza_box: pizzaBox,
  flour_sack: flourSack,
  tomato_crate: tomatoCrate,
  tomato,
  menu_board: menuBoard,
  tally,
  peel_rack: peelRack,
  cheese_wheel: cheeseWheel,
} as const;
