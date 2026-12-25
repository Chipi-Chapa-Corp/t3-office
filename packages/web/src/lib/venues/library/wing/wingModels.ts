import { Carver } from "../../../world/carver.ts";
import { blend, LAMP_CODES, PAINT_CODE, type Vec } from "../../../world/sculptor.ts";
import { APOTHEM, CEILING, DOOR, FRIEZE, REACH, SHELF, SHELF_AT, SIDE, SIGN, WALL } from "./plan.ts";

export const WOOD = { oak: 0x8a5a34, walnut: 0x5a3823, dark: 0x38241a, honey: 0xb9803f } as const;
export const BRASS = 0xc79a4b;
export const PAPER = 0xf4e9cf;
const INK = 0x2b2622;
const GREEN = 0x2f7a55;
const WHITE = 0xffffff;
const PAIR = [-1, 1] as const;
const TOP = SHELF.foot + SHELF.rows * SHELF.pitch;

export function hexagon(apothem: number): [number, number][] {
  const reach = apothem / Math.cos(Math.PI / 6);
  return Array.from({ length: 6 }, (_, i) => [Math.cos((i * Math.PI) / 3) * reach, Math.sin((i * Math.PI) / 3) * reach]);
}

function side(): Carver {
  const a = new Carver(1401, 0.5);
  const wide = (SIDE - DOOR.width) / 2 + 0.12;
  for (const s of PAIR) {
    a.box([wide, 0.05, TOP], [s * (DOOR.width / 2 + wide / 2), 0.025, TOP / 2], WOOD.dark);
    a.box([0.1, SHELF.depth + WALL + 0.05, DOOR.height + 0.05], [s * (DOOR.width / 2 + 0.05), (WALL - SHELF.depth - 0.05) / 2, (DOOR.height + 0.05) / 2], WOOD.oak, 0.012);
    a.box([0.04, 0.03, DOOR.height], [s * (DOOR.width / 2 + 0.05), -SHELF.depth - 0.06, DOOR.height / 2], BRASS, 0.008);
    a.box([0.05, SHELF.depth, TOP], [s * (SHELF_AT + SHELF.width / 2 + 0.02), -SHELF.depth / 2, TOP / 2], WOOD.oak, 0.008);
    a.box([SHELF.width, SHELF.depth + 0.03, SHELF.foot], [s * SHELF_AT, -SHELF.depth / 2 - 0.015, SHELF.foot / 2], WOOD.walnut, 0.01);
    for (let row = 1; row <= SHELF.rows; row += 1) {
      a.box([SHELF.width, SHELF.depth, 0.028], [s * SHELF_AT, -SHELF.depth / 2, SHELF.foot + row * SHELF.pitch - 0.014], WOOD.oak);
      a.box([SHELF.width, 0.012, 0.036], [s * SHELF_AT, -SHELF.depth - 0.004, SHELF.foot + row * SHELF.pitch - 0.014], WOOD.honey);
    }
  }
  a.box([DOOR.width + 0.2, SHELF.depth + WALL + 0.05, 0.06], [0, (WALL - SHELF.depth - 0.05) / 2, DOOR.height + 0.03], WOOD.oak, 0.012);
  a.box([SIGN.width + 0.14, SHELF.depth + 0.04, SIGN.height + 0.08], [0, -SHELF.depth / 2 - 0.02, SIGN.up], WOOD.walnut, 0.02);
  a.box([SIGN.width + 0.03, 0.014, SIGN.height + 0.03], [0, -SHELF.depth - 0.044, SIGN.up], BRASS, 0.006);
  a.box([SIGN.width, 0.014, SIGN.height], [0, -SHELF.depth - 0.049, SIGN.up], INK);
  a.box([FRIEZE.width + 0.3, SHELF.depth, FRIEZE.height], [0, -SHELF.depth / 2, FRIEZE.up], PAPER);
  for (const s of PAIR) a.box([FRIEZE.width + 0.34, SHELF.depth + 0.05, 0.05], [0, -SHELF.depth / 2 - 0.025, FRIEZE.up + s * (FRIEZE.height / 2 + 0.02)], WOOD.honey, 0.012);
  a.box([DOOR.width, 0.16, 0.012], [0, WALL - 0.08, 0.006], BRASS);
  return a;
}

function column(): Carver {
  const a = new Carver(1402, 0.4);
  a.lathe([[0.2, 0], [0.2, 0.14], [0.17, 0.18], [0.135, 0.24], [0.125, 1.3], [0.115, 2.55], [0.15, 2.6], [0.19, 2.68], [0.19, 3.08]], [0, 0, 0], WOOD.oak, 14, { smooth: 50, foot: WOOD.walnut });
  for (const up of [0.24, 2.56]) a.ring(0.132, 0.014, [0, 0, up], BRASS, 16, 5);
  return a;
}

function floor(): Carver {
  const a = new Carver(1403, 0.2);
  const rings = 7;
  const outer = APOTHEM + WALL;
  for (let ring = 0; ring < rings; ring += 1) {
    const [near, far] = [0.55 + ((outer - 0.55) * ring) / rings, 0.55 + ((outer - 0.55) * (ring + 1)) / rings];
    const [inside, outside] = [hexagon(near), hexagon(far)];
    for (let i = 0; i < 6; i += 1) {
      const j = (i + 1) % 6;
      const tone = blend(ring % 2 ? WOOD.oak : WOOD.honey, WOOD.walnut, a.random() * 0.45);
      a.plate([inside[i]!, outside[i]!, outside[j]!, inside[j]!], 0.02, [0, 0, -0.02], tone);
    }
  }
  a.plate(hexagon(0.55), 0.02, [0, 0, -0.02], WOOD.dark);
  a.ring(0.6, 0.012, [0, 0, 0], BRASS, 6, 4);
  return a;
}

function crown(): Carver {
  const a = new Carver(1404, 0.8);
  const [rim, eye] = [REACH + 0.16, 0.95];
  a.lathe([[rim, 0.2], [eye, 0.62], [eye, 0.66], [rim, 0.26]], [0, 0, 0], WOOD.walnut, 6, { isOpen: true });
  for (const [x, y] of hexagon(1)) {
    const turn = Math.atan2(y, x);
    a.at([0, 0, 0], [0, 0, turn], () => a.tube([[REACH - 0.02, 0, 0.16], [(REACH + eye) / 2, 0, 0.36], [eye, 0, 0.58]], 0.07, WOOD.honey, 6));
  }
  a.ring(REACH - 0.08, 0.08, [0, 0, 0.1], WOOD.oak, 6, 6);
  a.ring(eye, 0.075, [0, 0, 0.6], BRASS, 24, 6);
  a.lathe([[eye, 0.62], [eye * 0.92, 1.1], [eye * 0.6, 1.5], [0, 1.68]], [0, 0, 0], 0x1b2740, 12, { isOpen: true });
  return a;
}

function upperWall(): Carver {
  const a = new Carver(1405, 0.6);
  const [from, to] = [FRIEZE.up + FRIEZE.height / 2 + 0.04, CEILING.tall + 0.3];
  const rows = Math.floor((to - from) / 0.5);
  a.box([SIDE, 0.05, to - from], [0, -0.1, (from + to) / 2], WOOD.dark);
  for (let row = 0; row < rows; row += 1) {
    const up = from + row * 0.5;
    a.box([SIDE - 0.2, 0.24, 0.03], [0, -0.2, up], WOOD.oak);
    for (let x = -SIDE / 2 + 0.22; x < SIDE / 2 - 0.2; ) {
      const [thick, tall] = [0.18 + a.random() * 0.28, 0.24 + a.random() * 0.12];
      if (a.random() > 0.16) book(a, thick - 0.008, 0.15, tall, [x + thick / 2, -0.2, up + 0.015 + tall / 2], shade(a), true);
      x += thick;
    }
  }
  return a;
}

export function spine(a: Carver, thick: number, high: number, [x, y, z]: Vec, color: number, isPainted: boolean, proud = 0): void {
  const bulge = Math.min(thick * 0.3, 0.013);
  const edge = (end: number) => Array.from({ length: 5 }, (_, i): Vec => [x + (i / 4 - 0.5) * thick, y - proud - bulge * (1 - (i / 2 - 1) ** 2), z + end * high]);
  a.sheet([edge(-0.5), edge(0.5)], [x, y + 1, z], () => (isPainted ? { color, code: PAINT_CODE } : { color }), 80);
}

export function book(a: Carver, thick: number, deep: number, tall: number, [x, y, z]: Vec, color: number, isPainted: boolean): void {
  const finish = { paint: isPainted };
  spine(a, thick, tall, [x, y - deep / 2, z], color, isPainted);
  a.quad(thick, deep, [x, y, z + tall / 2 - 0.004], PAPER, { turn: [-Math.PI / 2, 0, 0] });
  for (const s of PAIR) a.quad(deep, tall, [x + (s * thick) / 2, y, z], color, { ...finish, turn: [0, 0, (s * Math.PI) / 2] });
}

function shade(a: Carver): number {
  return blend(WHITE, a.random() > 0.5 ? 0x8d7a66 : 0x6f7f92, a.random() ** 2 * 0.9);
}

function shelfOfBooks(seed: number): () => Carver {
  return () => {
    const a = new Carver(seed, 0.12);
    for (let row = 0; row < SHELF.rows; row += 1) {
      const up = SHELF.foot + row * SHELF.pitch + (row === 0 ? 0.001 : 0);
      let x = -SHELF.width / 2 + 0.012;
      const end = SHELF.width / 2 - 0.012 - (a.random() > 0.6 ? 0.16 : 0);
      while (x < end - 0.02) {
        const thick = Math.min(0.028 + a.random() * 0.042, end - x);
        const tall = 0.2 + a.random() * 0.1;
        const deep = 0.16 + a.random() * 0.06;
        const at: Vec = [x + thick / 2, -SHELF.depth + 0.035 + deep / 2, up + tall / 2];
        book(a, thick - 0.002, deep, tall, at, shade(a), true);
        if (a.random() > 0.55) spine(a, thick - 0.002, 0.012, [at[0], at[1] - deep / 2, up + tall * 0.78], BRASS, false, 0.0015);
        x += thick;
      }
    }
    return a;
  };
}

function page(): Carver {
  const a = new Carver(1408, 0);
  a.box([DOOR.width, 0.008, 1], [0, 0, -0.5], PAPER, 0, { code: LAMP_CODES.parked });
  return a;
}

function roller(): Carver {
  const a = new Carver(1409, 0.05);
  a.cylinder(0.045, DOOR.width - 0.02, [-DOOR.width / 2 + 0.01, 0, 0], PAPER, 0.006, 12, { turn: [0, Math.PI / 2, 0] });
  for (const s of PAIR) a.ball(0.05, [s * (DOOR.width / 2 - 0.02), 0, 0], BRASS, 1);
  return a;
}

function desk(): Carver {
  const a = new Carver(1410, 0.4);
  a.lathe([[0.3, 0], [0.3, 0.06], [0.1, 0.13], [0.085, 0.55], [0.2, 0.7]], [0, 0, 0], WOOD.walnut, 12, { smooth: 40 });
  a.plate(hexagon(0.5), 0.05, [0, 0, 0.7], WOOD.oak, 0.014);
  a.plate(hexagon(0.42), 0.006, [0, 0, 0.75], GREEN);
  a.at([0.2, 0.18, 0.756], [0, 0, 0], () => {
    a.lathe([[0.062, 0], [0.058, 0.02], [0.034, 0.06], [0.012, 0.075]], [0, 0, 0], BRASS, 16, { smooth: 60 });
    a.lathe([[0.012, 0.07], [0.016, 0.1], [0.022, 0.15], [0.008, 0.17], [0, 0.172]], [0, 0, 0], WOOD.dark, 10, { smooth: 60 });
  });
  a.at([-0.14, -0.06, 0.756], [0, 0, 0.3], () => {
    for (const s of PAIR) a.box([0.13, 0.19, 0.012], [s * 0.066, 0, 0.012], PAPER, 0, { turn: [0, s * 0.12, 0] });
    a.box([0.28, 0.2, 0.006], [0, 0, 0.003], 0x7c3b32);
  });
  return a;
}

function lamp(): Carver {
  const a = new Carver(1411, 0.2);
  a.lathe([[0.3, -0.13], [0.27, -0.03], [0.17, 0.05], [0.05, 0.09]], [0, 0, 0], GREEN, 20, { smooth: 60 });
  a.ring(0.3, 0.01, [0, 0, -0.13], BRASS, 20, 5);
  a.ball(0.07, [0, 0, -0.07], 0xffe0a6, 3, { code: LAMP_CODES.brake });
  a.lathe([[0.05, 0.08], [0.03, 0.14], [0.012, 0.16]], [0, 0, 0], BRASS, 10);
  a.tube([[0, 0, 0.15], [0, 0, 7]], 0.009, BRASS, 5);
  return a;
}

function chain(): Carver {
  const a = new Carver(1412, 0);
  for (let i = 0; i < 16; i += 1) a.ball(0.009, [0, 0, -i * 0.026], BRASS, 1);
  a.lathe([[0.004, -0.4], [0.017, -0.43], [0.02, -0.455], [0, -0.48]], [0, 0, 0], PAPER, 10, { smooth: 60 });
  return a;
}

export const WING_MODELS = {
  wing_side: side,
  wing_column: column,
  wing_floor: floor,
  wing_crown: crown,
  wing_upper: upperWall,
  wing_books: shelfOfBooks(1406),
  wing_more_books: shelfOfBooks(1407),
  wing_page: page,
  wing_roller: roller,
  wing_desk: desk,
  wing_lamp: lamp,
  wing_chain: chain,
} as const;
