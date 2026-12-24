import { Carver } from "./carver.ts";
import { along, any, BLOOMS, BRASS, counter, COUNTER_TOP, CREAM, CRUST, disc, hanging, IRON, LEAVES, LIT, OAK, PAINTED, plinths, REDS, register, shelves, SIDES, SPINES, STEEL, stool, TAU, TOYS, turned, UP, WALNUT, WHITE } from "./shopJoinery.ts";
import { bunch, daisy, ranunculus } from "./florist/flowers.ts";
import { frond, pot } from "./florist/houseplants.ts";
import { deskBell, guestBook, keyWall } from "./hotelDesk.ts";
import { blend, type Vec } from "./sculptor.ts";
import { beachBall, bear, brushTree, letterBlock, rocket, tinRobot } from "./toys.ts";
import { pillow, readingLamp, seating, suitcase } from "./upholstery.ts";

const FURS = [0xa8764a, 0xd9b48a, 0x7a5a44] as const;

function book(a: Carver, [thick, deep, high]: Vec, at: Vec, turn: Vec, seedling: number): void {
  const cloth = any(a, SPINES);
  const [board, gilt] = [Math.min(0.0035, thick * 0.12), seedling % 3 ? BRASS : CREAM];
  a.at(at, turn, () => a.good("book", () => {
    for (const s of SIDES) a.box([board, deep, high], [s * (thick - board) * 0.5, 0, high / 2], cloth, 0.001);
    a.box([thick - board * 2, deep - 0.012, high - 0.012], [0, 0.002, high / 2], CREAM);
    a.at([0, -deep / 2 + 0.002, 0], [0, 0, 0], () => a.lathe([[thick / 2, 0], [thick / 2, high]], [0, 0, 0], cloth, 10, { stretch: [1, 0.42, 1], smooth: 80, isOpen: true }));
    for (const share of seedling % 2 ? [0.12, 0.88] : [0.1, 0.72, 0.9]) a.box([thick * 0.94, 0.004, 0.0035], [0, -deep / 2 - thick * 0.19, high * share], gilt);
    if (seedling % 4 !== 1) a.box([thick * 0.62, 0.004, high * 0.2], [0, -deep / 2 - thick * 0.2, high * 0.58], seedling % 4 === 2 ? 0x2b2320 : gilt);
  }));
}

function books(a: Carver, x0: number, x1: number, y: number, z: number, height: number): void {
  let x = x0;
  for (let i = 0; x < x1 - 0.06; i += 1) {
    const thick = 0.026 + a.random() * 0.032;
    const high = height * (0.7 + a.random() * 0.3);
    const deep = 0.17 + a.random() * 0.045;
    if (a.random() < 0.07 && x < x1 - 0.24) {
      for (let k = 0; k < 3; k += 1) book(a, [0.03, 0.16, 0.2 - k * 0.012], [x + 0.2, y - 0.01, z + 0.0155 + k * 0.031], [0, -UP, 0], i + k);
      x += 0.215;
      continue;
    }
    const isLeaning = a.random() < 0.08 && x < x1 - 0.14;
    book(a, [thick, deep, high], [x + thick / 2 + (isLeaning ? 0.002 : 0), y + (0.215 - deep) * 0.18, z], [0, isLeaning ? 0.17 : 0, 0], i);
    x += thick + 0.0015 + (isLeaning ? high * 0.18 : 0);
  }
}

function pile(a: Carver, size: Vec, at: Vec, mess: number): void {
  const color = any(a, SPINES);
  const turn: Vec = [0, 0, (a.random() - 0.5) * mess];
  a.good("book", () => a.box(size, at, color, 0, { turn }), turn);
}

function jar(a: Carver, x: number, y: number, z: number, h: number, color: number, lid = BRASS): void {
  a.good("jar", () => {
    turned(a, [[0.065, 0], [0.065, h - 0.015], [0.053, h]], [x, y, z], color, 8);
    disc(a, 0.055, 0.03, [x, y, z + h], lid, 8);
  });
}

function bottle(a: Carver, x: number, y: number, z: number, h: number, color: number): void {
  a.good("bottle", () => turned(a, [[0.042, 0], [0.042, h * 0.6], [0.016, h * 0.78], [0.016, h], [0, h]], [x, y, z], color, 7));
}

function sprig(a: Carver, x: number, y: number, z: number, size: number, bloom: readonly number[]): void {
  a.ball(size, [x, y, z + size * 0.6], any(a, LEAVES), 1, { rough: 0.25, sway: 0.15 });
  for (let i = 0; i < 7; i += 1) {
    const [turn, up] = [i * 2.4, 0.35 + a.random() * 0.6];
    const flat = Math.sqrt(1 - up * up) * size * 1.1;
    a.ball(size * 0.36, [x + Math.cos(turn) * flat, y + Math.sin(turn) * flat, z + size * (0.6 + up * 1.05)], any(a, bloom), 1, { sway: 0.2 });
  }
}

function cup(a: Carver, x: number, y: number, z: number, color = CREAM): void {
  a.good("cup", () => {
    disc(a, 0.07, 0.01, [x, y, z], color, 8);
    turned(a, [[0.025, 0], [0.045, 0.06], [0, 0.06]], [x, y, z + 0.01], color, 8);
  });
}

function table(a: Carver, radius: number, h: number, top: number, leg = IRON): void {
  a.cylinder(radius, 0.04, [0, 0, h - 0.04], top, 0.012, 16);
  a.cylinder(0.035, h - 0.06, [0, 0, 0.02], leg, 0, 7);
  a.lathe([[radius * 0.62, 0], [radius * 0.55, 0.03], [0.05, 0.06]], [0, 0, 0], leg, 12);
}

function chair(a: Carver, x: number, y: number, turn: number, color: number): void {
  a.at([x, y, 0], [0, 0, turn], () => {
    a.box([0.38, 0.38, 0.045], [0, 0, 0.45], color, 0.015);
    for (const [lx, ly] of [[-0.16, -0.16], [0.16, -0.16], [-0.16, 0.16], [0.16, 0.16]] as const) a.box([0.035, 0.035, 0.44], [lx, ly, 0.22], WALNUT);
    for (const lx of [-0.16, 0, 0.16]) a.box([0.03, 0.03, 0.4], [lx, 0.17, 0.66], WALNUT);
    a.box([0.38, 0.04, 0.09], [0, 0.17, 0.87], color, 0.015);
  });
}

function chalk(a: Carver, w: number, h: number, z: number): void {
  a.box([w, 0.04, h], [0, 0.1, z], OAK, 0.01);
  a.box([w - 0.1, 0.02, h - 0.1], [0, 0.075, z], 0x272d2c);
  a.box([w * 0.5, 0.01, 0.06], [0, 0.06, z + h / 2 - 0.16], 0xf0c04c);
  for (let row = 0; row < Math.floor((h - 0.36) / 0.13); row += 1) {
    const y = z + h / 2 - 0.32 - row * 0.13;
    a.box([w * (0.28 + a.random() * 0.2), 0.01, 0.028], [-w * 0.2, 0.06, y], CREAM);
    a.box([0.09, 0.01, 0.028], [w * 0.34, 0.06, y], 0xe88a4a);
  }
}

function record(a: Carver, x: number, y: number, z: number, r: number, label: number, turn: Vec): void {
  a.at([x, y, z], turn, () => {
    a.good("record", () => {
      a.cylinder(r, 0.012, [0, 0, 0], 0x17181c, 0, 18);
      a.cylinder(r * 0.36, 0.016, [0, 0, 0], label, 0, 12);
    });
  });
}

function sleeve(a: Carver, x: number, y: number, z: number, size: number, lean: number): void {
  const [ground, ink, spot] = [any(a, SPINES), any(a, BLOOMS), any(a, SPINES)];
  a.at([x, y, z], [lean, 0, 0], () => {
    a.good("record", () => {
      a.box([size, 0.014, size], [0, 0, 0], ground);
      const kind = a.random();
      if (kind < 0.34) a.cylinder(size * 0.3, 0.02, [0, 0, 0], ink, 0, 12, { turn: [UP, 0, 0] });
      else if (kind < 0.67) for (const k of [-1, 0, 1]) a.box([size * 0.18, 0.02, size * (0.72 - Math.abs(k) * 0.2)], [k * size * 0.26, -0.004, 0], k ? ink : spot);
      else {
        a.box([size * 0.86, 0.02, size * 0.34], [0, -0.004, -size * 0.2], ink);
        a.cylinder(size * 0.16, 0.024, [size * 0.12, 0, size * 0.18], spot, 0, 10, { turn: [UP, 0, 0] });
      }
    });
  });
}

function tyre(a: Carver, at: Vec): void {
  a.ring(0.32, 0.022, at, IRON, 20, 5, [UP, 0, 0]);
  a.ring(0.285, 0.01, at, STEEL, 16, 4, [UP, 0, 0]);
}

export function spokes(a: Carver, at: Vec): void {
  for (let k = 0; k < 8; k += 1) a.box([0.006, 0.006, 0.56], at, STEEL, 0, { turn: [0, (k * Math.PI) / 8, 0] });
}

const REAR: Vec = [-0.52, 0, 0.34];
export const FORE: Vec = [0.52, 0, 0.34];

export function bicycle(a: Carver, color: number, spoked: readonly Vec[] = [REAR, FORE]): void {
  for (const at of [REAR, FORE]) tyre(a, at);
  for (const at of spoked) spokes(a, at);
  const [seat, crank, head]: Vec[] = [[-0.2, 0, 0.8], [-0.06, 0, 0.32], [0.36, 0, 0.78]];
  for (const [from, to] of [[seat!, crank!], [seat!, head!], [crank!, head!], [crank!, REAR], [seat!, REAR], [head!, FORE]] as const) a.tube([from, to], 0.02, color, 6);
  a.box([0.24, 0.1, 0.05], [-0.22, 0, 0.88], WALNUT, 0.02);
  a.tube([[0.36, 0, 0.78], [0.33, 0, 0.94]], 0.014, STEEL, 5);
  a.tube([[0.2, -0.24, 0.94], [0.34, -0.2, 0.96], [0.36, 0, 0.94], [0.34, 0.2, 0.96], [0.2, 0.24, 0.94]], 0.014, STEEL, 5);
  a.cylinder(0.075, 0.02, [-0.06, 0.01, 0.32], STEEL, 0, 12, { turn: [UP, 0, 0] });
  a.box([0.24, 0.2, 0.17], [0.52, 0, 0.82], OAK, 0.02);
}

function arcade(a: Carver, x: number, color: number, screen: number): void {
  a.at([x, 0, 0], [0, 0, 0], () => {
    a.box([0.56, 0.4, 0.9], [0, 0, 0.45], color, 0.015);
    a.box([0.56, 0.34, 0.84], [0, 0.03, 1.3], color, 0.015);
    a.box([0.56, 0.22, 0.08], [0, -0.2, 0.93], IRON, 0.01, { turn: [0.25, 0, 0] });
    a.box([0.44, 0.02, 0.4], [0, -0.15, 1.28], 0x10131c);
    a.box([0.38, 0.02, 0.33], [0, -0.158, 1.28], screen, 0, LIT);
    for (let i = 0; i < 5; i += 1) a.box([0.045, 0.012, 0.045], [-0.13 + i * 0.065, -0.172, 1.18 + (i % 3) * 0.08], any(a, TOYS), 0, LIT);
    a.box([0.5, 0.05, 0.15], [0, -0.16, 1.63], blend(screen, WHITE, 0.4), 0.01, LIT);
    a.tube([[-0.13, -0.22, 0.96], [-0.13, -0.24, 1.05]], 0.008, STEEL, 5);
    a.ball(0.026, [-0.13, -0.24, 1.06], 0xd4544a, 1);
    for (const k of [0, 1, 2]) a.cylinder(0.02, 0.02, [0.04 + k * 0.06, -0.23, 0.965], any(a, TOYS), 0, 7);
  });
}

const windowBox = (bloom: readonly number[], seed: number) => () => {
  const a = new Carver(seed, 0.3);
  a.box([1.05, 0.2, 0.19], [0, -0.02, 0.095], WALNUT, 0.015);
  along(6, 0.96, (x) => sprig(a, x, -0.04 + (a.random() - 0.5) * 0.05, 0.16, 0.11, bloom));
  for (let i = 0; i < 9; i += 1) a.leaf(0.24, 0.07, [-0.48 + i * 0.12, -0.1, 0.2], [-0.9, 0, (a.random() - 0.5) * 0.8 + Math.PI], LEAVES[1], LEAVES[2], 0.2);
  return a;
};

const distantWindowBox = (bloom: readonly number[], seed: number) => () => {
  const a = new Carver(seed, 0.3);
  a.box([1.05, 0.2, 0.19], [0, -0.02, 0.095], WALNUT);
  along(4, 0.8, (x) => a.ball(0.13, [x, -0.05, 0.21], LEAVES[1], 1, { stretch: [1.1, 0.8, 0.7], sway: 0.15 }));
  along(6, 0.9, (x) => a.ball(0.075, [x, -0.06 + (a.random() - 0.5) * 0.08, 0.33], any(a, bloom), 1));
  return a;
};

export const SHOP_PROPS = {
  shelf_books: shelves(302, (a, z) => books(a, -0.58, 0.58, 0.02, z, 0.32), 5),
  shelf_bottles: shelves(303, (a, z, row) => along(9, 1.14, (x) => (row % 2 ? bottle(a, x, 0, z, 0.26 + a.random() * 0.1, any(a, [0x3f6b4a, 0x8c5a2c, 0x9fc0c4, 0x7a2f32])) : jar(a, x, 0, z, 0.16 + a.random() * 0.08, any(a, [0xdfe8e4, 0xb8d4cc, 0xe0c890, 0xd49a8a]), CREAM))), 5, CREAM),
  shelf_jars: shelves(304, (a, z, row) => along(7, 1.14, (x) => jar(a, x, 0, z, 0.2 + ((row + 1) % 2) * 0.08, any(a, [0xb5552f, 0xd9a13c, 0x7a8f3c, 0xa8323a, 0x8a5a34, 0xe0cfa4]))), 4),
  paper_blind: () => {
    const a = new Carver(305, 0);
    a.box([1, 0.01, 1], [0, 0, -0.5], 0xf3e3bd, 0, LIT);
    for (let i = 1; i < 12; i += 1) a.box([1, 0.016, 0.006], [0, 0, -i / 12], 0xc7a878);
    a.box([1.01, 0.03, 0.03], [0, 0, -0.985], WALNUT);
    return a;
  },
  shelf_toys: shelves(306, (a, z, row) => along(4, 1.1, (x, i) => {
    const color = any(a, TOYS);
    const turn = (a.random() - 0.5) * 0.5;
    const kind = (row + i) % 4;
    if (kind === 0) bear(a, [x, 0.03, z], turn, 0.17, any(a, FURS), color);
    else if (kind === 1) beachBall(a, [x, 0, z + 0.108], 0.108, [color, CREAM, TOYS[(i + row * 2) % 6]!, CREAM]);
    else if (kind === 2) for (const [k, [dx, up]] of ([[-0.056, 0], [0.056, 0], [0.004, 0.102]] as const).entries()) letterBlock(a, [x + dx, 0, z + up], turn * (k + 1) * 0.6, 0.1, TOYS[(i + k * 2 + row) % 6]!, "ABCDEFGHKLMOPRST".slice((row * 3 + k * 2) % 12));
    else tinRobot(a, [x, 0, z], turn, 0.34, color);
  }), 4, 0xe6dfcc),
  shelf_curios: shelves(307, (a, z, row) => along(4, 1.1, (x, i) => {
    const kind = (row * 3 + i) % 5;
    if (kind === 0) a.good("vase", () => a.lathe([[0.04, 0], [0.095, 0.1], [0.05, 0.22], [0.07, 0.3]], [x, 0, z], any(a, [0x3f6b8c, 0xc9d4d2, 0x8c3f38]), 10, { smooth: 60 }));
    else if (kind === 1) books(a, x - 0.12, x + 0.12, 0, z, 0.26);
    else if (kind === 2) a.good("table_clock", () => {
      a.box([0.2, 0.12, 0.2], [x, 0, z + 0.1], WALNUT, 0.02);
      a.cylinder(0.075, 0.01, [x, -0.06, z + 0.11], CREAM, 0, 12, { turn: [UP, 0, 0] });
    });
    else if (kind === 3) for (const s of SIDES) a.good("candlestick", () => {
      a.cylinder(0.02, 0.2, [x + s * 0.06, 0, z], BRASS, 0, 6);
      a.cylinder(0.014, 0.1, [x + s * 0.06, 0, z + 0.2], CREAM, 0, 6);
    });
    else a.good("picture", () => a.box([0.2, 0.03, 0.27], [x, 0.05, z + 0.135], BRASS, 0.01));
  }), 4),
  menu_board: () => {
    const a = new Carver(310, 0);
    chalk(a, 1.16, 1.1, 1.72);
    a.box([1.2, 0.3, 0.9], [0, 0.02, 0.45], WHITE, 0.01, PAINTED);
    a.box([1.26, 0.36, 0.045], [0, 0.01, 0.92], OAK, 0.01);
    along(4, 1, (x) => jar(a, x, 0, 0.94, 0.14, any(a, SPINES)));
    return a;
  },
  till_counter: () => {
    const a = new Carver(314, 0.3);
    counter(a, 1.7);
    register(a, 0.45);
    guestBook(a, [-0.48, -0.06, COUNTER_TOP], 0.12);
    deskBell(a, [0.1, -0.17, COUNTER_TOP]);
    a.at([-0.1, 0.12, COUNTER_TOP], [0, 0, 0], () => a.good("posy", () => {
      a.lathe([[0.036, 0], [0.052, 0.01], [0.06, 0.05], [0.044, 0.1], [0.028, 0.122], [0.033, 0.142], [0.027, 0.14]], [0, 0, 0], 0x6f8c94, 20, { smooth: 70, foot: 0x3f565e });
      bunch(a, { blooms: [ranunculus(0xe8705a, 4), daisy(WHITE), ranunculus(0xf0c65a, 4), daisy(WHITE), ranunculus(0xf6ecd8, 4)], from: [0, 0, 0.12], spread: 0.075, height: 0.16, dome: 0.05, lean: 0.7, foot: 0.012 });
    }));
    return a;
  },
  espresso_counter: () => {
    const a = new Carver(315, 0.35);
    counter(a, 1.9);
    a.box([0.72, 0.36, 0.34], [-0.4, 0.06, 1.2], STEEL, 0.03);
    a.box([0.76, 0.4, 0.06], [-0.4, 0.06, 1.41], 0x9c3f38, 0.015);
    for (const x of [-0.58, -0.4, -0.22]) {
      a.cylinder(0.035, 0.08, [x, -0.15, 1.17], IRON, 0, 8);
      a.box([0.025, 0.14, 0.02], [x, -0.24, 1.2], WALNUT);
    }
    along(7, 0.66, (x) => cup(a, x - 0.4, 0.05, 1.44));
    a.lathe([[0.09, 0], [0.09, 0.2], [0.05, 0.24], [0.11, 0.42]], [0.18, 0.08, 0.99], IRON, 10);
    a.cylinder(0.16, 0.02, [0.62, 0, 1.1], CREAM, 0, 14);
    a.cylinder(0.03, 0.11, [0.62, 0, 0.99], CREAM, 0, 8);
    for (const [x, y, z, turn] of [[-0.075, -0.045, 0, 0.3], [0.07, -0.05, 0, 2.2], [0.005, 0.075, 0, 4.1], [0, -0.005, 0.045, 1.2]] as const) croissant(a, [0.62 + x, y, 1.12 + z], turn);
    return a;
  },
  kitchen_line: () => {
    const a = new Carver(316, 0.35);
    a.box([1.9, 0.6, 0.86], [0, 0, 0.43], STEEL, 0.015);
    for (const [x, color] of [[-0.6, STEEL], [0, 0x8c4a34], [0.6, STEEL]] as const) {
      a.good("pot", () => {
        a.cylinder(0.2, 0.26, [x, 0, 0.86], color, 0.015, 14);
        a.cylinder(0.17, 0.02, [x, 0, 1.1], 0xd9a35a, 0, 14);
      });
      for (let i = 0; i < 4; i += 1) a.ball(0.07, [x + (a.random() - 0.5) * 0.14, (a.random() - 0.5) * 0.14, 1.24 + i * 0.13], 0xf4efe4, 1);
    }
    a.box([1.9, 0.5, 0.3], [0, 0.05, 2.1], STEEL, 0.02, { taper: 0.8 });
    return a;
  },
  turntable_counter: () => {
    const a = new Carver(317, 0.35);
    counter(a, 1.8);
    for (const x of [-0.42, 0.42]) {
      a.box([0.5, 0.4, 0.09], [x, 0, 1.035], x < 0 ? WALNUT : IRON, 0.015);
      record(a, x - 0.05, 0, 1.085, 0.16, any(a, BLOOMS), [0, 0, 0]);
      a.tube([[x + 0.18, 0.12, 1.12], [x + 0.14, -0.06, 1.12], [x + 0.06, -0.1, 1.11]], 0.008, STEEL, 4);
    }
    a.good("headphones", () => a.ring(0.09, 0.015, [0, 0.05, 1.05], IRON, 12, 5, [UP, 0, 0], Math.PI));
    return a;
  },
  gelato_case: () => {
    const a = new Carver(322, 0.3);
    a.box([1.5, 0.66, 0.72], [0, 0, 0.36], WHITE, 0.03, PAINTED);
    a.box([1.52, 0.68, 0.06], [0, 0, 0.6], CREAM);
    a.box([1.5, 0.66, 0.05], [0, 0, 0.74], STEEL, 0.01);
    for (let i = 0; i < 5; i += 1) {
      for (const y of [-0.15, 0.15]) {
        const color = any(a, [0xf4b8c4, 0x9ed4b4, 0xf6e6b8, 0x7a4a34, 0xf0a04c, 0xb898d8, 0xe85a6a, 0xa8c85a]);
        const x = -0.58 + i * 0.29;
        a.box([0.26, 0.27, 0.05], [x, y, 0.76], color, 0.01);
        a.ball(0.11, [x, y, 0.8], color, 1, { stretch: [1, 1.05, 0.75], rough: 0.12 });
      }
    }
    for (const s of SIDES) a.box([0.03, 0.04, 0.5], [s * 0.72, 0.3, 1], STEEL);
    a.box([1.5, 0.3, 0.03], [0, 0.18, 1.26], STEEL);
    for (let i = 0; i < 3; i += 1) {
      a.good("ice_cream", () => {
        a.lathe([[0.005, 0], [0.05, 0.15]], [-0.45 + i * 0.2, 0.18, 1.28], CRUST[0], 8);
        a.ball(0.06, [-0.45 + i * 0.2, 0.18, 1.46], BLOOMS[(i * 2) % 6]!, 1);
      });
    }
    return a;
  },
  pizza_counter: () => {
    const a = new Carver(323, 0.3);
    counter(a, 1.9, 0xd9d3c6);
    for (const x of [-0.6, 0, 0.6]) {
      disc(a, 0.24, 0.02, [x, 0, 0.995], OAK, 16);
      a.good("pizza", () => {
        disc(a, 0.21, 0.025, [x, 0, 1.012], CRUST[0], 16, 0.01);
        disc(a, 0.18, 0.01, [x, 0, 1.035], 0xd9542f, 16);
      for (let i = 0; i < 7; i += 1) disc(a, 0.032, 0.012, [x + Math.cos(i * 2.4) * 0.05 * Math.sqrt(i + 0.5), Math.sin(i * 2.4) * 0.05 * Math.sqrt(i + 0.5), 1.042], i % 3 ? 0xf4ead0 : 0x4d8040, 7);
      });
    }
    return a;
  },
  window_books: () => {
    const a = new Carver(332, 0.35);
    plinths(a, [0.58, 0.76, 0.58], WALNUT);
    along(5, 1.36, (x, i) => {
      const z = Math.abs(x) < 0.24 ? 0.78 : 0.6;
      a.at([x, -0.12, z + 0.15], [-0.22, 0, 0], () => {
        const color = SPINES[(i * 2 + 1) % 9]!;
        a.good("book", () => {
          a.box([0.2, 0.035, 0.28], [0, 0, 0], color);
          a.box([0.13, 0.04, 0.03], [0, -0.002, 0.07], CREAM);
          a.box([0.1, 0.04, 0.09], [0, -0.002, -0.05], blend(color, WHITE, 0.4));
        });
      });
    });
    for (const [x, base] of [[-0.5, 0.6], [0, 0.78], [0.5, 0.6]] as const) for (let k = 0; k < 7; k += 1) pile(a, [0.24 - a.random() * 0.03, 0.18, 0.045], [x + (a.random() - 0.5) * 0.03, 0.15, base + 0.022 + k * 0.045], 0.3);
    return a;
  },
  window_records: () => {
    const a = new Carver(333, 0.35);
    plinths(a, [0.56, 0.72, 0.56], OAK);
    for (const [x, z] of [[-0.48, 0.75], [0.48, 0.75]] as const) sleeve(a, x, 0.08, z, 0.33, -0.18);
    for (const [x, z] of [[-0.3, 0.76], [0.66, 0.76]] as const) record(a, x, 0.14, z, 0.15, any(a, BLOOMS), [UP - 0.18, 0, 0]);
    a.box([0.36, 0.34, 0.1], [0, 0, 0.79], WALNUT, 0.015);
    a.cylinder(0.155, 0.012, [0, 0, 0.84], IRON, 0.003, 20);
    a.tube([[0, 0.13, 0.84], [0, 0.14, 0.98], [0, 0.1, 1.04]], 0.024, BRASS, 8);
    a.tube([[0, 0.13, 0.95], [0.12, 0.08, 0.93], [0.1, -0.02, 0.875]], 0.009, STEEL, 5);
    a.lathe([[0.024, 0], [0.05, 0.12], [0.2, 0.32], [0.23, 0.34]], [0, 0.11, 1.02], BRASS, 16, { turn: [0.75, 0, 0], smooth: 60 });
    return a;
  },
  window_toys: () => {
    const a = new Carver(335, 0.3);
    plinths(a, [0.56, 0.72, 0.56], 0xf0c04c);
    bear(a, [0, 0.04, 0.737], 0.08, 0.36, FURS[0], 0xc8473c);
    for (const [k, [x, y, z, turn]] of ([[-0.61, 0.02, 0.578, 0.2], [-0.44, -0.03, 0.578, -0.25], [-0.53, 0.01, 0.728, 0.5]] as const).entries()) letterBlock(a, [x, y, z], turn, 0.148, TOYS[k]!, ["TOYS", "OPEN", "YES"][k]!);
    rocket(a, [0.5, 0, 0.577], 0.58);
    return a;
  },
  window_train: () => {
    const a = new Carver(336, 0.3);
    plinths(a, [0.6], 0x7aa35a);
    for (const rail of [0.325, 0.435]) a.ring(rail, 0.0055, [0, 0, 0.643], 0xa9b1b6, 40, 5);
    for (let i = 0; i < 40; i += 1) a.box([0.15, 0.019, 0.016], [Math.cos((i / 40) * TAU) * 0.38, Math.sin((i / 40) * TAU) * 0.38, 0.63], WALNUT, 0, { turn: [0, 0, (i / 40) * TAU] });
    for (const [x, y, high, green] of [[-0.12, 0.08, 0.3, 0x2f6a45], [0.1, 0.12, 0.24, 0x3d7a4e], [0.04, -0.13, 0.19, 0x4c8a57]] as const) brushTree(a, [x, y, 0.617], high, green);
    for (const x of SIDES) bear(a, [x * 0.62, 0.12, 0.617], -x * 0.35, 0.22, FURS[x < 0 ? 1 : 2], x < 0 ? 0x3f86b8 : 0xf0c04c);
    return a;
  },
  window_bike: () => {
    const a = new Carver(340, 0.3);
    a.box([1.4, 0.5, 0.2], [0, 0, 0.1], OAK, 0.015);
    return a;
  },
  window_curios: () => {
    const a = new Carver(341, 0.3);
    plinths(a, [0.58, 0.74, 0.58], WALNUT);
    a.at([-0.48, 0, 0.597], [0, 0, 0], () => a.good("vase", () => {
      const glaze = 0x3f6b8c;
      a.lathe([[0.07, 0], [0.078, 0.012], [0.072, 0.024], [0.13, 0.1], [0.152, 0.18], [0.135, 0.26], [0.075, 0.325], [0.056, 0.36], [0.06, 0.41], [0.092, 0.44], [0.094, 0.447], [0.084, 0.446], [0.05, 0.408]], [0, 0, 0], glaze, 30, { smooth: 65, foot: 0x223d58 });
      for (const [out, z] of [[0.0775, 0.012], [0.153, 0.18], [0.058, 0.352], [0.0945, 0.443]] as const) a.ring(out, 0.003, [0, 0, z], 0xd9b46a, 30, 4);
      for (let i = 0; i < 5; i += 1) a.at([0, 0, 0.18], [0, 0, i * 1.2566], () => {
        for (let k = 0; k < 6; k += 1) a.ball(0.0135, [Math.cos(k * 1.047) * 0.017, -0.147, Math.sin(k * 1.047) * 0.017], 0xeef0ea, 1, { stretch: [1, 0.5, 1] });
        a.ball(0.0095, [0, -0.152, 0], 0xe0b04a, 1, { stretch: [1, 0.6, 1] });
      });
    }));
    a.at([0.02, 0, 0.757], [0, 0, -0.2], () => a.good("gramophone", () => {
      a.box([0.32, 0.3, 0.03], [0, 0, 0.015], blend(WALNUT, 0x1a0f0a, 0.35), 0.008);
      a.box([0.29, 0.27, 0.12], [0, 0, 0.09], WALNUT, 0.008);
      a.box([0.31, 0.29, 0.02], [0, 0, 0.16], blend(WALNUT, WHITE, 0.08), 0.007);
      a.box([0.2, 0.006, 0.06], [0, -0.136, 0.09], blend(WALNUT, WHITE, 0.12), 0.003);
      a.cylinder(0.105, 0.006, [0, -0.02, 0.171], 0x7a2f32, 0.002, 28);
      a.cylinder(0.098, 0.004, [0, -0.02, 0.177], 0x17181c, 0, 28);
      for (const r of [0.085, 0.07, 0.056]) a.ring(r, 0.0012, [0, -0.02, 0.181], 0x3a3c44, 28, 3);
      a.cylinder(0.03, 0.002, [0, -0.02, 0.181], 0xd2a85a, 0, 18);
      a.tube([[0.146, 0, 0.09], [0.185, 0, 0.09], [0.185, 0, 0.045], [0.215, 0, 0.045]], 0.0055, STEEL, 7);
      a.ball(0.011, [0.218, 0, 0.045], WALNUT, 1);
      a.tube([[0.09, 0.11, 0.17], [0.09, 0.115, 0.23], [0.06, 0.09, 0.262], [0.03, 0.02, 0.24], [0.028, -0.01, 0.2]], 0.0085, BRASS, 8);
      a.at([0.09, 0.115, 0.225], [0.62, 0, 0.25], () => {
        const [petals, rows] = [16, 6];
        const horn = Array.from({ length: rows + 1 }, (_, row) => Array.from({ length: petals * 2 + 1 }, (__, i): Vec => {
          const [t, turn] = [row / rows, (i / (petals * 2)) * TAU];
          const out = 0.014 + 0.2 * t ** 2.3 + (i % 2 ? 0.0065 : 0) * t * 1.6;
          return [Math.cos(turn) * out, Math.sin(turn) * out, 0.34 * t ** 0.82 - (i % 2 ? 0 : 0.008 * t)];
        }));
        a.sheet(horn, [0, 0, 0.5], (row, column) => ({ color: blend(BRASS, column % 4 < 2 ? 0xf0d596 : 0x8a642c, row > 3 ? 0.26 : 0.12) }), 35);
      });
    }));
    a.at([0.48, 0, 0.597], [0, 0, 0], () => a.good("lamp", () => {
      a.lathe([[0.078, 0], [0.08, 0.008], [0.07, 0.018], [0.03, 0.028], [0.013, 0.045], [0.011, 0.12], [0.02, 0.135], [0.011, 0.15], [0.0105, 0.32], [0.022, 0.332], [0.022, 0.345]], [0, 0, 0], BRASS, 22, { smooth: 45 });
      a.at([0, 0, 0.36], [0, 0, 0], () => {
        a.lathe([[0.076, 0.12], [0.1, 0.1], [0.128, 0.05], [0.134, 0.012], [0.13, 0]], [0, 0, 0], 0x4f9a66, 28, { smooth: 70, stretch: [1.28, 0.78, 1], isOpen: true, glow: true, foot: 0x8fd6a0 });
        a.lathe([[0.076, 0.12], [0.05, 0.126], [0.014, 0.128], [0.008, 0.142], [0, 0.146]], [0, 0, 0], BRASS, 28, { stretch: [1.28, 0.78, 1], smooth: 50 });
      });
      a.tube([[0.03, 0, 0.36], [0.034, 0, 0.27]], 0.0018, 0xe0bd72, 4);
      a.ball(0.0055, [0.034, 0, 0.265], 0xe0bd72, 1);
    }));
    return a;
  },
  table_books: () => {
    const a = new Carver(342, 0.35);
    a.box([1, 0.66, 0.06], [0, 0, 0.72], WHITE, 0.015, PAINTED);
    for (const x of SIDES) for (const y of SIDES) a.box([0.06, 0.06, 0.7], [x * 0.43, y * 0.26, 0.35], WHITE, 0, PAINTED);
    for (const x of [-0.34, 0, 0.34]) for (const y of [-0.15, 0.15]) for (let k = 0; k < 2 + Math.floor(a.random() * 5); k += 1) pile(a, [0.24, 0.2, 0.04], [x, y, 0.77 + k * 0.04], 0.35);
    return a;
  },
  armchair: () => {
    const a = new Carver(343, 0.35);
    seating(a, { width: 0.78, depth: 0.72, seats: 1, seatTop: 0.51, backTop: 0.98, cloth: 0x8c4a3f });
    readingLamp(a, 0.62, 0.1);
    return a;
  },
  menu_strips: () => {
    const a = new Carver(344, 0);
    a.box([1.3, 0.05, 0.9], [0, 0.15, 0.45], WALNUT);
    along(7, 1.2, (x, i) => {
      a.box([0.13, 0.02, 0.62], [x, 0.13, 1.7], i % 3 === 1 ? 0xb83c30 : 0xf0e4c8);
      for (let k = 0; k < 4; k += 1) a.box([0.06, 0.01, 0.05], [x, 0.115, 1.9 - k * 0.12], i % 3 === 1 ? 0xf0e4c8 : IRON);
    });
    return a;
  },
  ramen_bar: () => {
    const a = new Carver(345, 0.35);
    a.box([1.5, 0.28, 0.9], [0, 0.22, 0.45], WHITE, 0.01, PAINTED);
    a.box([1.54, 0.5, 0.06], [0, 0.12, 0.93], OAK, 0.012);
    for (const x of [-0.48, 0, 0.48]) {
      stool(a, x, -0.34, 0xb83c30);
      a.good("ramen", () => {
        a.lathe([[0.05, 0], [0.13, 0.09]], [x, 0.02, 0.96], x ? 0x2f3340 : 0xb83c30, 12);
        a.cylinder(0.115, 0.01, [x, 0.02, 1.035], 0xd9a35a, 0, 12);
        a.ball(0.035, [x - 0.04, 0, 1.05], 0xf4efe4, 1);
        a.cylinder(0.035, 0.015, [x + 0.04, 0.03, 1.045], 0xe89ab4, 0, 8);
        for (const k of [-0.01, 0.015]) a.box([0.008, 0.26, 0.008], [x + 0.08 + k, 0, 1.06], WALNUT, 0, { turn: [0.12, 0, 0.3] });
      });
    }
    return a;
  },
  pizza_table: () => {
    const a = new Carver(347, 0.35);
    table(a, 0.36, 0.74, OAK);
    for (let x = -3; x <= 3; x += 1) for (let y = -3; y <= 3; y += 1) if (Math.hypot(x, y) < 3.4) a.quad(0.098, 0.098, [x * 0.1, y * 0.1, 0.745], (x + y) % 2 ? 0xf4ead8 : 0xb83c30, { turn: [-UP, 0, 0] });
    a.good("pizza", () => {
      disc(a, 0.16, 0.025, [0, 0, 0.745], CRUST[0], 14);
      disc(a, 0.135, 0.01, [0, 0, 0.77], 0xe88a3a, 14);
    });
    bottle(a, 0.2, 0.16, 0.75, 0.26, 0x3f6b4a);
    chair(a, -0.54, 0, UP, WALNUT);
    chair(a, 0.54, 0, -UP, WALNUT);
    return a;
  },
  sleeve_wall: () => {
    const a = new Carver(349, 0);
    a.box([1.3, 0.04, 2.05], [0, 0.16, 1.1], WALNUT);
    for (let row = 0; row < 5; row += 1) {
      a.box([1.26, 0.09, 0.025], [0, 0.1, 0.24 + row * 0.39], OAK);
      along(3, 1.22, (x, i) => (row === 2 && i === 1 ? record(a, x, 0.1, 0.44 + row * 0.39, 0.16, any(a, BLOOMS), [UP, 0, 0]) : sleeve(a, x, 0.1, 0.43 + row * 0.39, 0.33, -0.08)));
    }
    return a;
  },
  record_bin: () => {
    const LEANING: Vec = [-0.24, 0, 0];
    const a = new Carver(350, 0.3);
    a.box([1.1, 0.7, 0.1], [0, 0, 0.55], WHITE, 0.012, PAINTED);
    for (const s of SIDES) a.box([0.04, 0.7, 0.36], [s * 0.53, 0, 0.72], WHITE, 0, PAINTED);
    for (const s of SIDES) a.box([1.1, 0.04, 0.3], [0, s * 0.33, 0.7], WHITE, 0, PAINTED);
    for (const x of SIDES) for (const y of SIDES) a.box([0.05, 0.05, 0.52], [x * 0.48, y * 0.28, 0.26], WALNUT);
    for (const x of [-0.34, 0, 0.34]) for (let k = 0; k < 9; k += 1) a.good("record", () => a.box([0.31, 0.014, 0.31], [x, -0.25 + k * 0.06, 0.77], any(a, [...SPINES, ...BLOOMS]), 0, { turn: LEANING }), LEANING);
    return a;
  },
  pizza_oven: () => {
    const a = new Carver(352, 0.4);
    a.box([1.26, 0.36, 0.8], [0, 0, 0.4], 0x9c4a34, 0.015);
    a.ball(0.62, [0, 0.12, 0.92], 0xe6dccb, 3, { stretch: [1, 0.55, 1] });
    a.box([0.62, 0.08, 0.42], [0, -0.2, 1.03], 0x9c4a34, 0.02);
    a.box([0.48, 0.09, 0.32], [0, -0.205, 1], 0x1a1310, 0.02);
    for (let i = 0; i < 7; i += 1) a.lathe([[0.05, 0], [0.03, 0.09], [0, 0.17 + a.random() * 0.08]], [-0.18 + i * 0.06, -0.26, 0.86], any(a, [0xffa23c, 0xffd060, 0xff7a2c]), 6, LIT);
    a.cylinder(0.12, 1, [0, 0.1, 1.5], 0x9c4a34, 0, 10);
    a.box([1.3, 0.5, 0.05], [0, -0.04, 0.82], 0xd9d3c6, 0.01);
    for (let i = 0; i < 9; i += 1) a.good("log", () => a.cylinder(0.05, 0.3, [-0.44 + (i % 5) * 0.22, 0.14, 0.12 + Math.floor(i / 5) * 0.12], WALNUT, 0, 7, { turn: [UP, 0, 0] }));
    return a;
  },
  key_wall: () => {
    const a = new Carver(353, 0.25);
    keyWall(a);
    return a;
  },
  sofa_set: () => {
    const a = new Carver(354, 0.35);
    seating(a, { width: 1.42, depth: 0.7, seats: 2, seatTop: 0.48, backTop: 0.9, cloth: 0x8c3f45 });
    for (const s of SIDES) a.good("cushion", () => pillow(a, [0.27, 0.1, 0.27], [s * 0.4, 0.06, 0.6], [-0.3, 0.12 * s, 0], s < 0 ? 0xd2a85a : 0x54707a, blend(s < 0 ? 0xd2a85a : 0x54707a, WHITE, 0.35)), [-0.3, 0.12 * s, 0]);
    suitcase(a, [0.42, 0.2, 0.3], [0, -0.5, 0], UP + 0.05, 0x8a5a34);
    suitcase(a, [0.34, 0.17, 0.21], [0, -0.49, 0.301], UP - 0.08, 0x54707a);
    return a;
  },
  palm_pot: () => {
    const a = new Carver(355, 0.35);
    pot(a, 0.21, 0.4, 0x54707a, 28);
    for (const [i, [x, y, high]] of ([[0, 0, 1.12], [-0.07, 0.05, 0.86], [0.08, 0.03, 0.68]] as const).entries()) {
      const path = [0, 0.25, 0.5, 0.75, 1].map((t): Vec => [x + 0.05 * Math.sin(t * 2 + i), y + 0.03 * Math.sin(t * 3), 0.34 + (high - 0.34) * t]);
      a.tube(path, 0.019 - i * 0.003, 0x8a6a44, 9);
      for (let k = 1; k < 12 - i * 3; k += 1) a.ring(0.0195 - i * 0.003, 0.0032, [x + 0.05 * Math.sin((k / 12) * 2 + i), y + 0.03 * Math.sin((k / 12) * 3), 0.36 + (high - 0.36) * (k / (12 - i * 3))], 0x6b4f33, 9, 4);
      for (let k = 0; k < 9 - i; k += 1) frond(a, 0.6 - i * 0.1, path[4]!, [1.2, 0.85, 0.5][k % 3]!, k * 2.4 + i);
    }
    return a;
  },
  mirror_station: () => {
    const a = new Carver(357, 0.2);
    a.box([1.1, 0.05, 1.16], [0, 0.14, 1.52], WALNUT, 0.02);
    a.box([0.98, 0.03, 1.04], [0, 0.11, 1.52], 0xb9cdd4);
    a.box([0.16, 0.034, 1.02], [-0.2, 0.108, 1.52], 0xdce8ea);
    for (let i = 0; i < 6; i += 1) for (const s of SIDES) a.ball(0.035, [s * 0.52, 0.08, 1.06 + i * 0.185], 0xfff0cc, 1, LIT);
    a.box([1.24, 0.34, 0.05], [0, 0, 0.86], CREAM, 0.012);
    a.box([1.1, 0.28, 0.3], [0, 0.03, 0.68], WHITE, 0.015, PAINTED);
    along(6, 1, (x) => bottle(a, x, 0.04, 0.885, 0.15 + a.random() * 0.1, any(a, [0x3f86b8, 0x5aa36a, 0xe88a4a, 0xf4efe4])));
    return a;
  },
  barber_chair: () => {
    const a = new Carver(358, 0.4);
    const leather = 0x8c3434;
    a.cylinder(0.28, 0.05, [0, 0, 0], STEEL, 0.012, 16);
    a.cylinder(0.07, 0.4, [0, 0, 0.05], STEEL, 0, 10);
    a.box([0.56, 0.54, 0.14], [0, 0, 0.52], leather, 0.045);
    a.box([0.52, 0.12, 0.66], [0, 0.28, 0.9], leather, 0.05, { turn: [-0.16, 0, 0] });
    a.box([0.28, 0.1, 0.16], [0, 0.36, 1.32], leather, 0.04, { turn: [-0.16, 0, 0] });
    for (const s of SIDES) {
      a.box([0.08, 0.44, 0.05], [s * 0.32, -0.02, 0.76], leather, 0.02);
      a.box([0.03, 0.05, 0.22], [s * 0.32, -0.14, 0.64], STEEL);
    }
    a.box([0.4, 0.22, 0.04], [0, -0.44, 0.2], STEEL, 0.012, { turn: [0.3, 0, 0] });
    return a;
  },
  teddy: () => {
    const a = new Carver(359, 0.3);
    bear(a, [0, 0, 0], 0, 0.62, 0xb98a5a, 0xc8473c);
    return a;
  },
  rocking_horse: () => {
    const a = new Carver(360, 0.3);
    for (const y of SIDES) a.tube([[-0.48, y * 0.16, 0.16], [-0.24, y * 0.16, 0.05], [0, y * 0.16, 0.02], [0.24, y * 0.16, 0.05], [0.48, y * 0.16, 0.16]], 0.025, 0xd4544a, 6);
    for (const x of SIDES) for (const y of SIDES) a.tube([[x * 0.28, y * 0.16, 0.06], [x * 0.2, y * 0.09, 0.45]], 0.034, 0xe8d8b8, 6);
    a.ball(0.2, [0, 0, 0.52], 0xe8d8b8, 2, { stretch: [1.6, 0.8, 0.85] });
    a.tube([[0.22, 0, 0.58], [0.34, 0, 0.8], [0.36, 0, 0.9]], 0.085, 0xe8d8b8, 8);
    a.ball(0.1, [0.44, 0, 0.92], 0xe8d8b8, 1, { stretch: [1.6, 0.8, 0.85] });
    for (let i = 0; i < 5; i += 1) a.ball(0.055, [0.19 + i * 0.03, 0, 0.7 + i * 0.075], 0x8a4a34, 1);
    a.tube([[-0.3, 0, 0.58], [-0.42, 0, 0.5], [-0.44, 0, 0.34]], 0.04, 0x8a4a34, 6);
    a.box([0.24, 0.28, 0.05], [0, 0, 0.69], 0x3f86b8, 0.02);
    return a;
  },
  wheel_wall: () => {
    const a = new Carver(364, 0);
    a.box([1.3, 0.04, 2.1], [0, 0.16, 1.05], 0xc9b48c);
    for (const x of [-0.32, 0.32]) a.cylinder(0.012, 0.08, [x, 0.14, 1.72], IRON, 0, 7, { turn: [UP, 0, 0] });
    along(7, 1.1, (x, i) => {
      a.good("tool", () => {
        a.box([0.026, 0.02, 0.2 + (i % 3) * 0.05], [x, 0.12, 1.18], i % 2 ? STEEL : 0xb83c38);
        a.box([0.06, 0.022, 0.045], [x, 0.12, 1.3], STEEL);
      });
    });
    a.box([1.3, 0.38, 0.06], [0, 0, 0.86], OAK, 0.012);
    for (const s of SIDES) a.box([0.07, 0.34, 0.84], [s * 0.58, 0, 0.42], WALNUT);
    for (const [k, z] of [0.12, 0.4].entries()) a.good("box", () => a.box([0.9, 0.3, 0.24], [0, 0.02, z + 0.06], k ? 0x3f7f8c : 0xb83c38, 0.015));
    a.good("oil_can", () => a.lathe([[0.05, 0], [0.05, 0.14], [0.015, 0.2]], [0.36, 0, 0.89], 0x3f86b8, 9));
    return a;
  },
  arcade_row: () => {
    const a = new Carver(365, 0.25);
    arcade(a, -0.34, 0x6a4fb0, 0x54d8d0);
    arcade(a, 0.34, 0xc2486a, 0xf0c04c);
    return a;
  },
  grand_clock: () => {
    const a = new Carver(367, 0.3);
    a.box([0.5, 0.32, 0.42], [0, 0, 0.21], WALNUT, 0.02);
    a.box([0.36, 0.26, 1], [0, 0, 0.92], WALNUT, 0.015);
    a.box([0.24, 0.02, 0.78], [0, -0.135, 0.92], 0x2a1c14);
    a.box([0.5, 0.32, 0.5], [0, 0, 1.67], WALNUT, 0.02);
    a.cylinder(0.19, 0.02, [0, -0.16, 1.67], CREAM, 0, 18, { turn: [UP, 0, 0] });
    for (let i = 0; i < 12; i += 1) a.box([0.01, 0.008, i % 3 ? 0.02 : 0.036], [Math.sin((i / 12) * TAU) * 0.158, -0.181, 1.67 + Math.cos((i / 12) * TAU) * 0.158], IRON, 0, { turn: [0, (i / 12) * TAU, 0] });
    a.lathe([[0.3, 0], [0.1, 0.16], [0, 0.2]], [0, 0, 1.92], WALNUT, 4, { turn: [0, 0, Math.PI / 4] });
    return a;
  },
  globe_stand: () => {
    const a = new Carver(368, 0.3);
    for (let k = 0; k < 3; k += 1) a.tube([[Math.cos(k * 2.1) * 0.24, Math.sin(k * 2.1) * 0.24, 0], [0, 0, 0.5]], 0.022, WALNUT, 6);
    a.ring(0.31, 0.02, [0, 0, 0.8], BRASS, 20, 5, [UP, 0.4, 0]);
    a.ball(0.27, [0, 0, 0.8], 0x4a7f94, 3);
    for (let i = 0; i < 9; i += 1) {
      const [turn, up] = [i * 2.4, -0.6 + i * 0.15];
      const flat = Math.sqrt(1 - up * up) * 0.225;
      a.ball(0.09, [Math.cos(turn) * flat, Math.sin(turn) * flat, 0.8 + up * 0.225], 0xb8a05a, 1, { rough: 0.3 });
    }
    return a;
  },
  wall_trim: () => {
    const a = new Carver(903, 0);
    const paint = 0xf1e8d6;
    a.box([1, 0.02, 0.13], [0, -0.01, 0.065], paint, 0.004);
    a.box([1, 0.013, 0.02], [0, -0.0065, 0.139], paint, 0.004);
    a.box([1, 0.004, 0.012], [0, -0.022, 0.006], 0x3a2f28);
    a.box([1, 0.024, 0.022], [0, -0.012, 2.2], paint, 0.006);
    a.box([1, 0.014, 0.03], [0, -0.007, 2.176], paint, 0.004);
    return a;
  },
  lamp_dome: hanging(0.6, (a) => {
    a.lathe([[0.012, 0.045], [0.026, 0.035], [0.03, 0.005], [0.036, 0], [0.036, -0.03], [0.05, -0.036]], [0, 0, 0], BRASS, 20, { smooth: 40, isOpen: true });
    a.lathe([[0.046, -0.032], [0.075, -0.044], [0.15, -0.1], [0.205, -0.175], [0.225, -0.225], [0.235, -0.232], [0.236, -0.241], [0.226, -0.243]], [0, 0, 0], WHITE, 36, { smooth: 55, isOpen: true, paint: true });
    a.lathe([[0.226, -0.243], [0.217, -0.226], [0.196, -0.176], [0.142, -0.106], [0.07, -0.052], [0.03, -0.046]], [0, 0, 0], 0xf4ecd9, 36, { smooth: 70, isOpen: true });
    a.lathe([[0.02, -0.046], [0.021, -0.085], [0.016, -0.09]], [0, 0, 0], BRASS, 14, { smooth: 40 });
    a.lathe([[0.015, -0.088], [0.024, -0.11], [0.041, -0.145], [0.043, -0.165], [0.033, -0.19], [0.014, -0.203], [0, -0.205]], [0, 0, 0], 0xffe3ac, 18, { smooth: 80, glow: true });
  }),
  lamp_globe: hanging(0.46, (a) => {
    a.lathe([[0.01, 0.06], [0.02, 0.052], [0.022, 0.02], [0.058, 0.004], [0.066, -0.006], [0.066, -0.034], [0.06, -0.04]], [0, 0, 0], BRASS, 28, { smooth: 40 });
    for (let i = 0; i < 3; i += 1) a.ball(0.007, [Math.cos(i * 2.094) * 0.069, Math.sin(i * 2.094) * 0.069, -0.022], 0xe0bd72, 1);
    a.lathe([[0.055, -0.036], [0.056, -0.056], [0.085, -0.068], [0.134, -0.095], [0.163, -0.134], [0.168, -0.165], [0.15, -0.2], [0.112, -0.226], [0.075, -0.243], [0.058, -0.262], [0.03, -0.274], [0, -0.277]], [0, 0, 0], 0xf7dcae, 32, { smooth: 80, glow: true, foot: 0xfff4de });
    a.ring(0.1685, 0.0022, [0, 0, -0.158], 0xe9c88f, 32, 4);
    a.ring(0.076, 0.0022, [0, 0, -0.2435], 0xe9c88f, 24, 4);
  }),
  lamp_neon: hanging(0.24, (a) => {
    a.box([0.9, 0.04, 0.03], [0, -0.05, 0], 0xf07ab8, 0, LIT);
    a.box([0.9, 0.04, 0.03], [0, 0.05, 0], 0x54d8d0, 0, LIT);
  }),
  lantern_red: hanging(0.34, (a) => {
    a.lathe([[0.08, 0], [0.17, 0.08], [0.19, 0.2], [0.17, 0.32], [0.08, 0.4]], [0, 0, -0.4], 0xe0442f, 12, { smooth: 60, glow: true });
    for (const z of [-0.42, -0.02]) a.cylinder(0.085, 0.03, [0, 0, z], IRON, 0, 10);
    a.box([0.02, 0.02, 0.14], [0, 0, -0.49], BRASS);
  }),
  chandelier: hanging(0.36, (a) => {
    a.lathe([[0.006, 0.03], [0.018, 0.02], [0.012, 0], [0.034, -0.03], [0.05, -0.065], [0.03, -0.1], [0.016, -0.115], [0.044, -0.15], [0.06, -0.19], [0.044, -0.225], [0.018, -0.245], [0.024, -0.26], [0.012, -0.278], [0, -0.282]], [0, 0, 0], BRASS, 24, { smooth: 60 });
    a.ball(0.026, [0, 0, -0.306], 0xeaf3f6, 1, { stretch: [1, 1, 1.35] });
    for (let k = 0; k < 6; k += 1) {
      const [x, y] = [Math.cos((k / 6) * TAU), Math.sin((k / 6) * TAU)];
      a.tube([[0.04, -0.19], [0.1, -0.225], [0.18, -0.235], [0.255, -0.2], [0.29, -0.14], [0.295, -0.09]].map(([out, up]): Vec => [x * out!, y * out!, up!]), 0.0075, BRASS, 7);
      a.tube([[0.18, -0.235], [0.205, -0.2], [0.185, -0.175], [0.165, -0.19]].map(([out, up]): Vec => [x * out!, y * out!, up!]), 0.0045, BRASS, 5);
      a.at([x * 0.295, y * 0.295, -0.09], [0, 0, 0], () => {
        a.lathe([[0.01, -0.006], [0.04, 0.006], [0.046, 0.014], [0.042, 0.015], [0.016, 0.004]], [0, 0, 0], 0xe0bd72, 18, { smooth: 50 });
        a.lathe([[0.0135, 0.004], [0.0135, 0.075], [0.011, 0.079]], [0, 0, 0], 0xf6eedb, 12, { smooth: 40 });
        a.lathe([[0.006, 0.078], [0.0135, 0.09], [0.0165, 0.104], [0.011, 0.124], [0.0035, 0.142], [0, 0.146]], [0, 0, 0], 0xffdc9a, 12, { smooth: 80, glow: true, foot: 0xfff3d4 });
        for (let i = 0; i < 4; i += 1) a.ball(0.0085, [Math.cos(i * UP) * 0.042, Math.sin(i * UP) * 0.042, -0.006], 0xe4f0f4, 1, { stretch: [0.7, 0.7, 1.7] });
      });
      const next = ((k + 1) / 6) * TAU;
      for (let i = 1; i < 8; i += 1) {
        const t = i / 8;
        a.ball(0.0062, [(x * (1 - t) + Math.cos(next) * t) * 0.29, (y * (1 - t) + Math.sin(next) * t) * 0.29, -0.085 - Math.sin(t * Math.PI) * 0.075], 0xe4f0f4, 1);
      }
    }
  }),
  plane_mobile: hanging(0.5, (a) => {
    a.ball(0.09, [0, 0, -0.08], 0xd4544a, 1, { stretch: [0.7, 2.6, 0.75] });
    for (const z of [-0.12, 0.05]) a.box([0.66, 0.14, 0.015], [0, -0.06, z], 0xf0c04c, 0.004);
    a.box([0.26, 0.09, 0.012], [0, 0.2, -0.07], 0xf0c04c);
    a.box([0.012, 0.1, 0.11], [0, 0.2, -0.01], 0xf0c04c);
    a.box([0.26, 0.012, 0.03], [0, -0.25, -0.08], WALNUT, 0, { turn: [0, 0.6, 0] });
  }),
} satisfies Readonly<Record<string, () => Carver>>;

export const FACADE_PROPS = {
  cafe_table: () => {
    const a = new Carver(346, 0.35);
    table(a, 0.33, 0.74, 0xd9d3c6);
    chair(a, -0.52, 0, UP, 0xb98a5a);
    chair(a, 0.52, 0, -UP, 0xb98a5a);
    cup(a, -0.14, 0.02, 0.74);
    cup(a, 0.13, -0.06, 0.74, 0x6f8c94);
    a.good("posy", () => {
      a.lathe([[0.03, 0], [0.045, 0.08], [0.025, 0.13]], [0.02, 0.14, 0.74], 0x6f8c94, 9, { smooth: 60 });
      sprig(a, 0.02, 0.14, 0.84, 0.06, BLOOMS);
    });
    return a;
  },
  window_box_red: windowBox(REDS, 380),
  window_box_mixed: windowBox(BLOOMS, 381),
  "window_box_red#far": distantWindowBox(REDS, 380),
  "window_box_mixed#far": distantWindowBox(BLOOMS, 381),
  wall_lantern: () => {
    const a = new Carver(382, 0);
    a.box([0.1, 0.03, 0.24], [0, -0.015, 0], IRON, 0.008);
    a.tube([[0, -0.02, 0.06], [0, -0.12, 0.16], [0, -0.2, 0.13]], 0.012, IRON, 5);
    a.lathe([[0.05, 0], [0.075, 0.2]], [0, -0.2, -0.12], 0xffdf9e, 6, LIT);
    a.lathe([[0.1, 0], [0.02, 0.09]], [0, -0.2, 0.08], IRON, 6);
    a.cylinder(0.055, 0.02, [0, -0.2, -0.14], IRON, 0, 6);
    return a;
  },
} satisfies Readonly<Record<string, () => Carver>>;
