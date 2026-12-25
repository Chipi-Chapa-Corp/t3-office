import { Carver } from "../carver.ts";
import type { Skin } from "../mesh.ts";
import { blend, GLOW_CODE } from "../sculptor.ts";
import { BRASS, IRON, LIT, SIDES, UP } from "../shopJoinery.ts";
import { inscribe, type Opening, panelled } from "./joinery.ts";

const [BLUE, WORN, DEEP, POST] = [0x1f4f96, 0x16386c, 0x173f7c, 0x1b4687] as const;
const PANE: Skin = { color: 0xf4f0dc, code: GLOW_CODE };
const LETTER: Skin = { color: 0xffffff, code: GLOW_CODE };
const NAVY: Skin = { color: 0x1c3468 };
const HALF = 0.56;
const SILL = 0.13;
const HEAD = 2.2;
const LEAF = 0.23;
const ROWS = [0.29, 0.77, 1.25, 1.78] as const;

const PANELS: readonly Opening[] = SIDES.flatMap((side) => ROWS.map((z): Opening => ({ x: side * LEAF, z, w: 0.35, h: 0.41 })));

const aged = (up: number): Skin => ({ color: up < 0.12 ? blend(WORN, BLUE, 0.45) : BLUE });

function doors(a: Carver): void {
  a.at([0, -0.505, SILL], [0, 0, 0], () => {
    panelled(a, 0.98, HEAD - SILL, PANELS, 0.035, aged, (i) => (i % ROWS.length === 3 ? PANE : { color: DEEP }));
    a.quad(0.012, HEAD - SILL - 0.03, [0, -0.003, (HEAD - SILL) / 2], 0x0f2850);
    for (const side of SIDES) {
      for (const x of SIDES) a.quad(0.016, 0.37, [side * LEAF + x * 0.054, 0.02, ROWS[3]], BLUE);
      a.quad(0.31, 0.018, [side * LEAF, 0.018, ROWS[3]], BLUE);
    }
  });
}

function signBox(a: Carver, isFull: boolean): void {
  a.box([1.02, 0.09, 0.2], [0, -HALF - 0.005, HEAD + 0.09], POST, 0.012);
  a.quad(0.96, 0.145, [0, -HALF - 0.054, HEAD + 0.09], 0x0d1118);
  a.at([0, -HALF - 0.058, HEAD + 0.09], [0, 0, 0], () => {
    if (!isFull) {
      inscribe(a, "POLICE BOX", 0.098, [0, 0, 0], LETTER, 0.017);
      return;
    }
    inscribe(a, "POLICE", 0.092, [-0.225, 0, 0], LETTER, 0.016);
    inscribe(a, "PUBLIC", 0.034, [0.1, 0, 0.028], LETTER, 0.007);
    inscribe(a, "CALL", 0.034, [0.1, 0, -0.028], LETTER, 0.007);
    inscribe(a, "BOX", 0.092, [0.315, 0, 0], LETTER, 0.016);
  });
}

function frontDoor(a: Carver): void {
  a.at([-LEAF, -0.505 + 0.026, SILL + ROWS[2]], [0, 0, 0], () => {
    a.box([0.27, 0.014, 0.33], [0, 0, 0], 0xe9e8e0, 0.004);
    inscribe(a, "PULL", 0.036, [0, -0.009, 0.116], NAVY, 0.007);
    for (const [i, wide] of [0.14, 0.2, 0.17, 0.2, 0.13].entries()) a.quad(wide, 0.012, [0, -0.009, 0.056 - i * 0.04], NAVY.color);
  });
  a.at([LEAF, -0.505 + 0.028, SILL + ROWS[2]], [0, 0, 0], () => {
    a.lathe([[0.115, 0], [0.112, 0.011], [0.0001, 0.012]], [0, 0, 0], NAVY.color, 14, { turn: [UP, 0, 0], isOpen: true });
    a.lathe([[0.1, 0.0145], [0.0001, 0.015]], [0, 0, 0], 0xf4f4ef, 14, { turn: [UP, 0, 0], isOpen: true });
    for (const turn of [0, UP]) a.quad(0.15, 0.034, [0, -0.0185, 0], NAVY.color, { turn: [0, turn, 0] });
  });
  a.tube([[0.075, -0.51, SILL + 1.06], [0.075, -0.55, SILL + 1.075], [0.075, -0.55, SILL + 1.2], [0.075, -0.51, SILL + 1.215]], 0.011, BRASS, 5);
  a.lathe([[0.02, 0], [0.018, 0.012], [0.0001, 0.012]], [0.03, -0.505, SILL + 1.34], BRASS, 8, { isOpen: true, turn: [UP, 0, 0] });
}

function roof(a: Carver): void {
  a.box([1.2, 1.2, 0.07], [0, 0, HEAD + 0.225], BLUE, 0.016);
  a.box([1.06, 1.06, 0.1], [0, 0, HEAD + 0.305], POST, 0.016);
  a.box([0.96, 0.96, 0.12], [0, 0, HEAD + 0.41], BLUE, 0, { taper: 0.36 });
  a.lathe([[0.11, 0], [0.105, 0.035], [0.05, 0.062]], [0, 0, HEAD + 0.455], POST, 10, { isOpen: true, smooth: 60 });
  a.lathe([[0.062, 0], [0.062, 0.15]], [0, 0, HEAD + 0.51], 0xe8f4ff, 8, { ...LIT, isOpen: true });
  for (const x of SIDES) for (const y of SIDES) a.at([0, 0, HEAD + 0.587], [0, 0, x * y * (UP / 2) + (y > 0 ? Math.PI : 0)], () => a.quad(0.014, 0.15, [0, -0.067, 0], IRON));
  a.lathe([[0.092, 0], [0.092, 0.018], [0.05, 0.05], [0.0001, 0.06]], [0, 0, HEAD + 0.66], POST, 10, { smooth: 60 });
}

export function tardis(): Carver {
  const a = new Carver(882, 0.3);
  a.box([1.36, 1.36, SILL], [0, 0, SILL / 2], WORN, 0.022);
  a.box([0.99, 0.99, 0.02], [0, 0, HEAD + 0.02], DEEP);
  for (const x of SIDES) for (const y of SIDES) {
    a.box([0.13, 0.13, HEAD + 0.19 - SILL], [x * 0.55, y * 0.55, (HEAD + 0.19 + SILL) / 2], POST, 0.016, { foot: WORN });
  }
  for (let side = 0; side < 4; side += 1) {
    a.at([0, 0, 0], [0, 0, side * UP], () => {
      doors(a);
      signBox(a, side === 0);
      if (side === 0) frontDoor(a);
    });
  }
  roof(a);
  return a;
}
