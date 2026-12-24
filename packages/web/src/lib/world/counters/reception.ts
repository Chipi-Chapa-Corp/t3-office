import { Carver } from "../carver.ts";
import { drawBell, guestBook } from "../hotelDesk.ts";
import { blend, type Vec } from "../sculptor.ts";
import { counter, COUNTER_TOP as TOP } from "../pieces/counters.ts";
import { BRASS, CREAM, IRON, LIT, SIDES, STEEL, TAU, UP, WALNUT } from "../shopJoinery.ts";

const [BAKELITE, SHINE, GREEN_GLASS, FELT, BAND, NEWSPRINT] = [0x23211f, 0x3a3734, 0x2f7a5a, 0x7a6248, 0x3a2c26, 0xeae4d6];

const PHONE = { x: 0.4, y: 0.08 } as const;

function telephone(a: Carver): void {
  a.at([PHONE.x, PHONE.y, TOP], [0, 0, -0.12], () => {
    for (const x of SIDES) for (const y of SIDES) a.cylinder(0.011, 0.007, [x * 0.075, y * 0.07, 0], 0x15120f, 0.001, 10);
    a.box([0.2, 0.19, 0.022], [0, 0, 0.018], BAKELITE, 0.009);
    a.box([0.17, 0.165, 0.075], [0, 0.004, 0.0655], BAKELITE, 0.016, { taper: 0.62 });
    for (const side of SIDES) {
      a.box([0.018, 0.05, 0.022], [side * 0.052, 0.02, 0.108], BAKELITE, 0.006);
      for (const y of [-0.004, 0.044]) a.lathe([[0.0085, 0], [0.007, 0.012], [0.0045, 0.019], [0, 0.021]], [side * 0.052, y, 0.113], SHINE, 9, { smooth: 60 });
    }
    a.at([0, -0.064, 0.063], [0.88, 0, 0], () => {
      a.lathe([[0.054, -0.01], [0.054, 0.004], [0.05, 0.007], [0, 0.007]], [0, 0, 0], CREAM, 26, { smooth: 40 });
      a.lathe([[0.05, 0.006], [0.05, 0.011], [0.047, 0.0125], [0.02, 0.0125], [0.0185, 0.015], [0, 0.0152]], [0, 0, 0], BRASS, 26, { smooth: 45 });
      for (let i = 0; i < 10; i += 1) a.cylinder(0.0063, 0.0016, [Math.cos(0.5 + i * 0.52) * 0.0345, Math.sin(0.5 + i * 0.52) * 0.0345, 0.0116], 0x2a221a, 0, 10);
      a.box([0.004, 0.016, 0.003], [0.041, -0.03, 0.014], STEEL, 0.001, { turn: [0, 0, 0.9] });
    });
  });
  const loops = 15;
  a.tube(Array.from({ length: loops * 9 }, (_, i): Vec => {
    const [share, turn] = [i / (loops * 9), (i / 9) * TAU];
    const [x, y] = [PHONE.x - 0.1 - share * 0.13 + Math.sin(share * 5) * 0.02, PHONE.y + 0.06 + Math.sin(share * Math.PI * 1.2) * 0.09];
    return [x + Math.sin(turn) * 0.004, y + Math.cos(turn) * 0.0085, TOP + 0.0115 + Math.sin(turn) * 0.0085];
  }), 0.0026, SHINE, 4);
}

function receiver(): Carver {
  const a = new Carver(817, 0);
  a.tube(Array.from({ length: 11 }, (_, i): Vec => [(i / 10 - 0.5) * 0.175, 0, 0.03 - ((i / 10 - 0.5) * 2) ** 2 * 0.013]), 0.0125, BAKELITE, 10);
  for (const side of SIDES) a.at([side * 0.09, 0, 0.018], [0, side * 0.22, 0], () => {
    a.lathe([[0.012, 0.008], [0.022, 0], [0.029, -0.012], [0.03, -0.022], [0.025, -0.027], [0, -0.024]].toReversed().map(([r, z]) => [r!, z!] as const), [0, 0, 0], BAKELITE, 18, { smooth: 50 });
    for (let i = 0; i < 7; i += 1) a.cylinder(0.0022, 0.001, [i ? Math.cos(i * 1.047) * 0.011 : 0, i ? Math.sin(i * 1.047) * 0.011 : 0, -0.0262], 0x8b8378, 0, 6);
  });
  a.tube([[0.098, 0, 0.022], [0.122, 0, 0.018], [0.134, 0.004, -0.002]], 0.0034, SHINE, 6);
  return a;
}

function bankersLamp(a: Carver, at: Vec): void {
  a.at(at, [0, 0, 0.1], () => a.good("lamp", () => {
    a.lathe([[0.078, 0], [0.08, 0.006], [0.07, 0.014], [0.026, 0.024], [0.011, 0.034], [0.0085, 0.1], [0.0125, 0.108], [0.008, 0.116], [0.008, 0.24]], [0, 0.02, 0], BRASS, 24, { smooth: 45 });
    a.tube([[0, 0.02, 0.238], [0, 0.008, 0.268], [0, -0.012, 0.274]], 0.007, BRASS, 8);
    const [long, round] = [0.12, 12];
    const arch = (radius: number, x: number): Vec[] => Array.from({ length: round + 1 }, (_, i): Vec => [x, -0.012 - Math.cos((i / round) * Math.PI) * radius, 0.212 + Math.sin((i / round) * Math.PI) * radius * 0.92]);
    a.sheet([arch(0.03, -long), arch(0.06, -long + 0.012), arch(0.066, 0), arch(0.06, long - 0.012), arch(0.03, long)], [0, -0.012, 0.2], () => ({ color: GREEN_GLASS }), 80);
    a.box([long * 1.86, 0.105, 0.004], [0, -0.012, 0.213], 0xffe9b0, 0, LIT);
    for (const side of SIDES) a.ball(0.0075, [side * (long + 0.002), -0.012, 0.228], BRASS, 1);
    a.tube([[0.05, 0.012, 0.212], [0.05, 0.012, 0.13]], 0.0016, BRASS, 4);
    a.ball(0.005, [0.05, 0.012, 0.127], BRASS, 1);
  }));
}

function hatOnTheNews(a: Carver, at: Vec): void {
  a.at(at, [0, 0, 0.22], () => {
    a.good("paper", () => {
      a.box([0.25, 0.32, 0.012], [0, 0, 0.006], NEWSPRINT, 0.004);
      a.write("DAILY T3", 0.03, [0, 0.12, 0.0122], IRON, [-UP, 0, 0], 0.0014);
      for (let i = 0; i < 9; i += 1) for (const side of SIDES) a.box([0.095, 0.004, 0.0012], [side * 0.056, 0.075 - i * 0.022, 0.0122], 0xa8a196);
    });
    a.at([0.02, -0.02, 0.012], [0, 0, 0.5], () => a.good("hat", () => {
      a.lathe([[0.07, 0.006], [0.125, 0.001], [0.142, 0.007], [0.144, 0.012], [0.128, 0.008], [0.088, 0.011], [0.084, 0.05], [0.078, 0.088], [0.056, 0.104], [0.02, 0.09], [0, 0.088]], [0, 0, 0], FELT, 28, { stretch: [0.92, 1.12, 1], smooth: 60 });
      a.lathe([[0.0885, 0.012], [0.0865, 0.036]], [0, 0, 0], BAND, 28, { stretch: [0.92, 1.12, 1], isOpen: true, smooth: 60 });
      a.box([0.008, 0.036, 0.022], [0.081, 0.01, 0.024], BAND, 0.003);
    }));
  });
}

function missingNumber(a: Carver, at: Vec): void {
  a.at(at, [0, 0, -0.35], () => {
    a.box([0.052, 0.021, 0.004], [0, 0, 0.002], BRASS, 0.0014);
    a.write("13", 0.0165, [0, 0, 0.0042], BAND, [-UP, 0, 0], 0.0013);
    for (const [x, y] of [[0.045, 0.02], [0.058, -0.004]] as const) a.cylinder(0.0036, 0.0045, [x, y, 0], STEEL, 0.001, 8);
    a.at([0.02, -0.045, 0.008], [0, 0, 0.35], () => a.good("tool", () => {
      a.tube([[-0.055, 0, 0], [0.004, 0, 0]], 0.0075, blend(WALNUT, 0xc8473c, 0.5), 8);
      a.tube([[0.004, 0, 0], [0.056, 0, -0.004]], 0.0022, STEEL, 6);
    }));
  });
}

function bell(): Carver {
  const a = new Carver(818, 0);
  drawBell(a);
  return a;
}

export const RECEPTION_PARTS = { "reception_desk#receiver": receiver, "reception_desk#bell": bell } as const;

export function receptionDesk(): Carver {
  const a = new Carver(335, 0.25);
  counter(a, 1.7, WALNUT);
  guestBook(a, [-0.34, -0.04, TOP], 0.1);
  telephone(a);
  bankersLamp(a, [0.72, 0.1, TOP]);
  hatOnTheNews(a, [-0.7, -0.02, TOP]);
  missingNumber(a, [0.17, -0.2, TOP]);
  return a;
}
