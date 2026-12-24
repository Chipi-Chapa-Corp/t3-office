import { Carver } from "./carver.ts";
import { PAINT } from "./paints.ts";
import { blend, type Vec } from "./sculptor.ts";
import { CARS, carveCar, carveTram, wheel } from "./vehicles.ts";

const { cream, navy, ink, amber, orange, oak, walnut, sky, teal, red, lemon, stone, slate, glass, glassFoot, brick, leaf, lime, pink, lilac, sand, white, warm } = PAINT;
const UP = Math.PI / 2;
const TAU = Math.PI * 2;
const SIDES = [-1, 1] as const;
const GLOWING = { glow: true };

function awning(a: Carver, w: number, z: number, color: number, out: number, drop: number): void {
  const n = Math.max(4, Math.round(w / 0.42));
  const step = w / n;
  for (let i = 0; i < n; i += 1) {
    const x = -w / 2 + (i + 0.5) * step;
    const paint = i % 2 ? white : color;
    a.box([step, Math.hypot(out, drop), 0.04], [x, -out / 2, z - drop / 2], paint, 0, { turn: [Math.atan2(drop, out), 0, 0] });
    a.box([step, 0.03, 0.15], [x, -out, z - drop - 0.07], paint);
  }
}

function lamp(): Carver {
  const a = new Carver(41);
  a.cylinder(0.17, 0.35, [0, 0, 0], ink, 0.03, 8);
  a.cylinder(0.06, 3, [0, 0, 0.3], navy, 0, 8);
  a.ring(0.12, 0.03, [0, 0, 2.6], amber, 10, 5);
  for (const s of SIDES) {
    a.tube([[0, 0, 2.9], [s * 0.3, 0, 3.15], [s * 0.55, 0, 3.05]], 0.035, navy, 5);
    a.lathe([[0.05, 0.34], [0.2, 0.26], [0.22, 0.2]], [s * 0.55, 0, 2.76], navy, 8, { smooth: 30 });
    a.ball(0.17, [s * 0.55, 0, 2.86], warm, 1, GLOWING);
  }
  a.ball(0.09, [0, 0, 3.36], amber, 1);
  return a;
}

function bench(): Carver {
  const a = new Carver(42);
  for (let k = 0; k < 3; k += 1) {
    a.box([1.7, 0.14, 0.05], [0, -0.2 + k * 0.17, 0.45], oak, 0.012);
    a.box([1.7, 0.05, 0.13], [0, 0.26 + k * 0.03, 0.62 + k * 0.17], oak, 0.012);
  }
  for (const s of SIDES) {
    a.box([0.07, 0.55, 0.45], [s * 0.7, 0, 0.22], navy, 0.02);
    a.box([0.07, 0.07, 0.66], [s * 0.7, 0.3, 0.7], navy, 0, { turn: [-0.17, 0, 0] });
  }
  return a;
}

function hydrant(): Carver {
  const a = new Carver(43);
  a.lathe([[0.2, 0], [0.2, 0.06], [0.14, 0.08], [0.14, 0.5], [0.18, 0.54], [0.14, 0.62], [0.05, 0.72], [0, 0.73]], [0, 0, 0], red, 10, { smooth: 40 });
  for (const s of SIDES) a.cylinder(0.07, 0.12, [s * 0.12, 0, 0.38], lemon, 0, 8, { turn: [0, s * UP, 0] });
  return a;
}

function mailbox(): Carver {
  const a = new Carver(44);
  a.box([0.5, 0.45, 0.75], [0, 0, 0.62], navy, 0.1);
  a.box([0.36, 0.05, 0.06], [0, -0.22, 0.8], ink);
  a.box([0.3, 0.02, 0.2], [0, -0.23, 0.58], amber);
  for (const x of [-0.18, 0.18]) for (const y of [-0.15, 0.15]) a.box([0.07, 0.07, 0.28], [x, y, 0.14], ink);
  return a;
}

function trafficLight(): Carver {
  const a = new Carver(46);
  a.cylinder(0.07, 2.7, [0, 0, 0], navy, 0, 7);
  a.box([0.34, 0.26, 0.95], [0, -0.1, 2.7], ink, 0.05);
  for (const [k, color] of [0xff5a4a, 0xffc04a, 0x5ce08a].entries()) a.cylinder(0.1, 0.05, [0, -0.22, 2.99 - k * 0.28], color, 0, 10, { turn: [UP, 0, 0], glow: k === 2 });
  return a;
}

function stall(seed: number, color: number, goods: readonly number[]): Carver {
  const a = new Carver(seed, 0.9);
  const w = 2.6;
  a.box([w, 1.1, 0.8], [0, 0, 0.4], oak, 0.02);
  for (let i = 0; i < 7; i += 1) a.box([0.05, 1.12, 0.74], [-w / 2 + 0.17 + i * 0.375, 0, 0.4], walnut);
  for (const s of SIDES) for (const [y, h] of [[-0.52, 2], [0.55, 2.3]] as const) a.box([0.08, 0.08, h], [s * (w / 2 - 0.06), y, 1.1], walnut);
  a.at([0, 0.75, 0], [0, 0, 0], () => awning(a, w + 0.3, 2.5, color, 1.75, 0.5));
  for (let i = 0; i < 6; i += 1) {
    for (const k of [0, 1]) {
      const [x, y] = [-1 + i * 0.4, -0.25 + k * 0.45];
      a.box([0.36, 0.4, 0.12], [x, y, 0.86 + k * 0.08], walnut);
      for (let j = 0; j < 4; j += 1) a.ball(0.085, [x - 0.08 + (j % 2) * 0.16, y - 0.08 + Math.floor(j / 2) * 0.16, 0.95 + k * 0.08], goods[(i + k) % goods.length]!, 1);
    }
  }
  a.caster.box([w, 1.6, 0.2], [0, 0, 2.2], 0);
  a.caster.box([w, 1, 0.9], [0, 0, 0.45], 0);
  return a;
}

function foodTruck(): Carver {
  const a = new Carver(49, 0.9);
  a.box([4.2, 1.9, 1.7], [0.2, 0, 1.35], teal, 0.14);
  a.box([4.22, 1.92, 0.3], [0.2, 0, 0.7], cream);
  a.box([1.1, 1.8, 0.85], [-2.2, 0, 0.9], teal, 0.16);
  a.box([0.8, 1.7, 0.7], [-2.05, 0, 1.6], glass, 0.1, { foot: glassFoot });
  a.quad(2.2, 0.8, [0.5, -0.96, 1.5], 0xffe3ae, GLOWING);
  a.box([2.5, 0.42, 0.08], [0.5, -1.12, 1.05], oak);
  a.at([0.5, -0.95, 0], [0, 0, 0], () => awning(a, 2.6, 2.3, orange, 1, 0.3));
  a.box([1.9, 0.1, 0.6], [0.4, -0.9, 2.55], red, 0.03);
  a.write("TACOS", 0.32, [0.4, -0.97, 2.55], cream, [0, 0, 0], 0.028);
  for (const x of [-1.6, 1.5]) for (const y of [-0.9, 0.9]) wheel(a, x, y, 0.38);
  a.ring(0.5, 0.13, [1.4, 0.3, 2.2], lemon, 14, 6, [UP, 0, 0.5], Math.PI);
  a.caster.box([4.6, 1.9, 2], [0, 0, 1.2], 0);
  return a;
}

function fountain(): Carver {
  const a = new Carver(50, 1);
  a.lathe([[2.6, 0], [2.6, 0.5], [2.45, 0.6], [2.25, 0.6], [2.2, 0.2], [0, 0.2]], [0, 0, 0], cream, 28, { smooth: 40 });
  a.cylinder(2.25, 0.02, [0, 0, 0.42], 0x6cc7e8, 0, 28);
  a.lathe([[0.5, 0], [0.3, 0.5], [0.25, 1], [1.2, 1.25], [1.25, 1.4], [1.1, 1.4], [0.3, 1.3], [0.22, 1.9], [0.6, 2.1], [0.62, 2.2], [0, 2.15]], [0, 0, 0.2], cream, 18, { smooth: 40 });
  a.cylinder(1.1, 0.02, [0, 0, 1.56], 0x8ad8f0, 0, 18);
  a.ball(0.34, [0, 0, 2.7], 0xf6c64b, 2, { stretch: [1, 1.15, 0.9] });
  a.ball(0.22, [0, -0.24, 3], 0xf6c64b, 2);
  a.ball(0.09, [0, -0.46, 2.98], orange, 1, { stretch: [1.2, 1, 0.5] });
  for (let i = 0; i < 10; i += 1) {
    const t = (i / 10) * TAU;
    const jet = [[1.15, 1.62], [1.4, 1.7], [1.65, 1.4], [1.8, 0.85], [1.85, 0.44]] as const;
    a.tube(jet.map(([r, z]): Vec => [Math.cos(t) * r, Math.sin(t) * r, z]), 0.05, 0xd4f2fb, 4, { sway: 0.12 });
  }
  return a;
}

function bandstand(): Carver {
  const a = new Carver(51, 1.2);
  a.cylinder(2.6, 0.45, [0, 0, 0], cream, 0.03, 8);
  a.cylinder(2.45, 0.04, [0, 0, 0.45], oak, 0, 8);
  for (let i = 0; i < 8; i += 1) {
    const at = (k: number) => [Math.cos((k / 8) * TAU) * 2.35, Math.sin((k / 8) * TAU) * 2.35] as const;
    const [x, y] = at(i);
    const [nextX, nextY] = at(i + 1);
    a.cylinder(0.08, 2.3, [x, y, 0.45], navy, 0, 6);
    if (i !== 6) a.box([1.75, 0.06, 0.06], [(x + nextX) / 2, (y + nextY) / 2, 1.1], navy, 0, { turn: [0, 0, Math.atan2(nextY - y, nextX - x)] });
    a.ball(0.1, [x * 0.96, y * 0.96, 2.6], warm, 1, GLOWING);
  }
  a.lathe([[3, 0], [1.6, 0.8], [0.4, 1.5], [0, 1.9]], [0, 0, 2.7], orange, 8, { smooth: 20, foot: brick });
  a.caster.lathe([[3, 0], [0, 1.9]], [0, 0, 2.7], 0, 8);
  a.ball(0.2, [0, 0, 4.7], lemon, 1);
  return a;
}

function hoop(): Carver {
  const a = new Carver(52);
  a.cylinder(0.1, 3.2, [0, 0.6, 0], navy, 0.02, 8);
  a.box([0.1, 0.7, 0.1], [0, 0.3, 3], navy);
  a.box([1.8, 0.07, 1.15], [0, 0, 3.1], white, 0.03);
  a.box([0.62, 0.08, 0.46], [0, -0.01, 2.95], orange);
  a.box([0.5, 0.09, 0.34], [0, -0.01, 2.95], white);
  a.ring(0.26, 0.025, [0, -0.34, 2.7], orange, 14, 5);
  for (let i = 0; i < 10; i += 1) {
    const t = (i / 10) * TAU;
    for (const lean of [-0.3, 0.3]) a.tube([[Math.cos(t) * 0.26, -0.34 + Math.sin(t) * 0.26, 2.7], [Math.cos(t + lean) * 0.15, -0.34 + Math.sin(t + lean) * 0.15, 2.3]], 0.01, white, 3, { sway: 0.2 });
  }
  return a;
}

function swingSet(): Carver {
  const a = new Carver(53);
  for (const x of [-1.5, 1.5]) for (const s of SIDES) a.tube([[x, s * 0.75, 0], [x, 0, 2.4]], 0.06, orange, 6);
  a.tube([[-1.6, 0, 2.4], [1.6, 0, 2.4]], 0.07, navy, 6);
  for (const x of [-0.7, 0.7]) {
    for (const s of SIDES) a.tube([[x + s * 0.22, 0, 2.4], [x + s * 0.22, 0.1, 0.6]], 0.015, ink, 3);
    a.box([0.56, 0.24, 0.05], [x, 0.1, 0.58], x < 0 ? red : teal, 0.01);
  }
  return a;
}

function slide(): Carver {
  const a = new Carver(54);
  for (const x of [-0.5, 0.5]) for (const y of [0.2, 1.2]) a.box([0.1, 0.1, 2.9], [x, y, 1.45], navy);
  a.box([1.1, 1.1, 0.1], [0, 0.7, 1.5], oak);
  a.lathe([[1, 0], [0, 0.9]], [0, 0.7, 2.8], red, 4, { turn: [0, 0, Math.PI / 4], smooth: 20 });
  a.box([0.7, 2.6, 0.07], [0, -0.95, 0.85], lemon, 0, { turn: [0.55, 0, 0] });
  for (const s of SIDES) a.box([0.07, 2.6, 0.22], [s * 0.36, -0.95, 0.93], amber, 0, { turn: [0.55, 0, 0] });
  for (let k = 0; k < 5; k += 1) a.box([0.7, 0.06, 0.06], [0, 1.3, 0.3 + k * 0.28], orange);
  return a;
}

function bikeRack(): Carver {
  const a = new Carver(55);
  const frame: readonly (readonly [Vec, Vec])[] = [
    [[0, -0.52, 0], [0, -0.36, 0.5]],
    [[0, 0.52, 0], [0, 0.12, 0.02]],
    [[0, 0.12, 0.02], [0, -0.38, 0.4]],
    [[0, 0.12, 0.02], [0, 0.26, 0.5]],
    [[0, 0.24, 0.42], [0, -0.38, 0.42]],
    [[0, 0.52, 0], [0, 0.24, 0.42]],
  ];
  for (const [i, color] of [red, teal, amber].entries()) {
    const x = -0.9 + i * 0.9;
    a.tube([[x, -0.36, 0], [x, -0.36, 0.5], [x, -0.24, 0.66], [x, 0.24, 0.66], [x, 0.36, 0.5], [x, 0.36, 0]], 0.03, slate, 5);
    a.at([x + 0.2, 0, 0.36], [0, 0.12, 0], () => {
      for (const y of [-0.52, 0.52]) {
        a.ring(0.34, 0.03, [0, y, 0], ink, 16, 4, [0, UP, 0]);
        for (let k = 0; k < 4; k += 1) a.tube([[0, y + Math.cos(k * 0.785) * 0.33, Math.sin(k * 0.785) * 0.33], [0, y - Math.cos(k * 0.785) * 0.33, -Math.sin(k * 0.785) * 0.33]], 0.006, slate, 3);
      }
      for (const [from, to] of frame) a.tube([from, to], 0.028, color, 4);
      a.box([0.1, 0.26, 0.06], [0, 0.27, 0.53], ink, 0.02);
      a.box([0.44, 0.04, 0.04], [0, -0.36, 0.56], ink);
    });
  }
  return a;
}

function officeSign(): Carver {
  const a = new Carver(56, 0.8);
  a.box([3.4, 0.5, 0.35], [0, 0, 0.17], stone, 0.05);
  for (const x of [-1.3, 1.3]) a.box([0.16, 0.16, 1.1], [x, 0, 0.8], navy);
  a.box([3.5, 0.2, 1.05], [0, 0, 1.55], navy, 0.08);
  a.box([3.28, 0.22, 0.83], [0, 0, 1.55], cream, 0.04);
  for (const s of SIDES) a.write("T3 OFFICE", 0.42, [0, s * 0.12, 1.55], navy, [0, 0, s < 0 ? 0 : Math.PI], 0.034);
  for (let i = 0; i < 9; i += 1) a.ball(0.17, [-1.5 + i * 0.37, -0.32, 0.12], [leaf, lime, pink, 0x2b8561][i % 4]!, 1, { rough: 0.3 });
  a.box([3.5, 0.06, 0.06], [0, 0, 2.15], warm, 0, GLOWING);
  return a;
}

function crane(): Carver {
  const a = new Carver(57, 1);
  for (let z = 0; z < 9; z += 1) {
    for (const x of [-0.4, 0.4]) for (const y of [-0.4, 0.4]) a.box([0.09, 0.09, 1], [x, y, 0.5 + z], amber);
    for (let k = 0; k < 4; k += 1) {
      a.at([0, 0, z + 0.5], [0, 0, k * UP], () => a.box([1.25, 0.05, 0.05], [0, -0.4, 0], amber, 0, { turn: [0, z % 2 ? 0.9 : -0.9, 0] }));
    }
  }
  a.box([1.2, 1.2, 0.3], [0, 0, 0.15], stone);
  a.box([1.1, 1.1, 0.24], [0, 0, 9.1], ink);
  a.box([0.8, 0.9, 1], [0.65, 0, 9.6], cream, 0.05);
  a.quad(0.7, 0.6, [0.65, -0.46, 9.7], glass, { glass: true });
  for (let i = 0; i < 9; i += 1) {
    const x = -1.02 - i * 0.85;
    const lean = i % 2 ? 0.62 : -0.62;
    for (const y of [-0.3, 0.3]) a.box([0.86, 0.07, 0.07], [x, y, 10], amber);
    a.box([0.86, 0.07, 0.07], [x, 0, 10.6], amber);
    for (const s of SIDES) a.box([1.05, 0.05, 0.05], [x, s * 0.15, 10.3], amber, 0, { turn: [0, s * lean, 0] });
  }
  a.box([3, 0.6, 0.2], [2, 0, 10.1], amber);
  a.box([1, 0.9, 1.1], [3.1, 0, 9.7], slate, 0.04);
  a.box([0.12, 0.12, 1.9], [0, 0, 11], amber);
  a.tube([[0, 0, 11.9], [-5.5, 0, 10.65]], 0.025, ink, 3);
  a.tube([[0, 0, 11.9], [3.2, 0, 10.2]], 0.025, ink, 3);
  a.ball(0.12, [0, 0, 12], 0xff6b57, 1, GLOWING);
  a.at([-5.4, 0, 0], [0, 0, 0], () => {
    a.tube([[0, 0, 10], [0, 0, 6.3]], 0.02, ink, 3);
    for (const s of SIDES) a.tube([[0, 0, 6.3], [s * 0.9, 0, 5.3]], 0.018, ink, 3);
    a.box([2.2, 0.16, 1.7], [0, 0, 4.45], cream, 0.02);
    a.box([2.3, 0.2, 0.12], [0, 0, 5.3], navy);
    a.box([2.3, 0.2, 0.12], [0, 0, 3.6], amber);
    a.quad(1.2, 0.9, [0, -0.1, 4.5], glass, { glass: true });
  });
  a.caster.box([0.7, 0.7, 9], [0, 0, 4.5], 0);
  a.caster.box([9, 0.5, 0.4], [-4, 0, 10.2], 0);
  a.caster.box([2.2, 0.2, 1.7], [-5.4, 0, 4.45], 0);
  return a;
}

function siteFrame(): Carver {
  const a = new Carver(58, 0.9);
  const w = 3.2;
  for (let i = 0; i < 5; i += 1) a.box([0.11, 0.11, 2.3], [-w / 2 + (i * w) / 4, 0, 1.15], oak);
  for (const z of [0.06, 1.2, 2.3]) a.box([w + 0.1, 0.13, 0.11], [0, 0, z], oak);
  a.box([1.6, 0.08, 1.1], [-0.8, 0.02, 0.62], cream);
  a.box([0.8, 0.08, 1], [1.2, 0.02, 1.75], sky);
  return a;
}

function scaffold(): Carver {
  const a = new Carver(59, 0.9);
  for (const x of [-1.2, 1.2]) for (const y of [-0.5, 0.5]) a.box([0.06, 0.06, 3.1], [x, y, 1.55], slate);
  for (const z of [1.2, 2.4]) {
    a.box([2.6, 1.1, 0.07], [0, 0, z], oak);
    for (const y of [-0.5, 0.5]) a.box([2.5, 0.05, 0.05], [0, y, z + 0.55], orange);
  }
  a.box([2.8, 0.04, 0.05], [0, 0.5, 0.6], slate, 0, { turn: [0, 0.45, 0] });
  a.cylinder(0.16, 0.24, [0.6, 0, 1.24], amber, 0, 9);
  a.box([0.5, 0.3, 0.22], [-0.6, 0.1, 2.55], red, 0.03);
  return a;
}

function siteSupplies(): Carver {
  const a = new Carver(60, 0.8);
  for (let z = 0; z < 3; z += 1) for (let i = 0; i < 4 - z; i += 1) a.box([2.2, 0.22, 0.12], [0, -0.4 + i * 0.26, 0.08 + z * 0.14], z === 1 ? sand : oak);
  for (let z = 0; z < 4; z += 1) {
    for (let i = 0; i < 3; i += 1) for (const k of [0, 1]) a.box([0.32, 0.2, 0.13], [1.56 + i * 0.34, -0.12 + k * 0.24, 0.07 + z * 0.14], blend(brick, orange, ((i + z + k) % 3) / 4));
  }
  for (let i = 0; i < 3; i += 1) a.box([0.62, 0.4, 0.17], [-1.9 + (i % 2) * 0.1, 0.1, 0.09 + i * 0.17], cream, 0.06);
  a.lathe([[0.3, 0], [0.3, 0.04], [0.16, 0.05], [0.05, 0.62], [0, 0.62]], [0.4, -1, 0], orange, 10, { smooth: 30 });
  a.cylinder(0.125, 0.1, [0.4, -1, 0.24], white, 0, 10);
  return a;
}

function blueprintTable(): Carver {
  const a = new Carver(61, 0.8);
  const paper = 0x2f63b0;
  for (const s of SIDES) for (const y of [-0.35, 0.35]) a.tube([[s * 0.75, y, 0], [s * 0.55, 0, 0.8]], 0.035, walnut, 5);
  a.box([1.8, 1, 0.06], [0, 0, 0.83], oak, 0.01);
  a.box([1.35, 0.78, 0.012], [-0.08, 0, 0.87], paper);
  for (const [x, y, w, d] of [[-0.3, 0, 0.5, 0.02], [-0.3, 0.2, 0.5, 0.02], [0.15, 0.1, 0.02, 0.42], [-0.55, 0.05, 0.02, 0.4], [0.35, -0.1, 0.4, 0.02]] as const) a.box([w, d, 0.006], [x, y, 0.879], white);
  a.cylinder(0.05, 0.9, [-0.45, 0.42, 0.92], paper, 0, 8, { turn: [0, UP, 0] });
  a.lathe([[0.24, 0], [0.2, 0.02], [0.19, 0.12], [0.1, 0.2], [0, 0.21]], [0.66, -0.22, 0.86], amber, 12, { smooth: 50 });
  a.cylinder(0.06, 0.12, [0.7, 0.25, 0.86], white, 0, 8);
  return a;
}

function barrier(): Carver {
  const a = new Carver(62);
  for (const z of [0.5, 0.85]) for (let i = 0; i < 6; i += 1) a.box([0.32, 0.06, 0.2], [-0.8 + i * 0.32, 0, z], i % 2 ? orange : white);
  for (const s of SIDES) {
    a.box([0.07, 0.07, 1], [s * 0.75, 0.05, 0.5], slate);
    a.box([0.09, 0.6, 0.07], [s * 0.75, 0.05, 0.04], slate);
  }
  a.ball(0.11, [-0.75, 0.05, 1.1], 0xffb03a, 1, GLOWING);
  return a;
}

function windmill(): Carver {
  const a = new Carver(63, 1.4);
  a.lathe([[2.3, 0], [1.45, 6], [1.5, 6.2], [1.3, 6.3], [0, 7.8]], [0, 0, 0], cream, 8, { smooth: 20, foot: sand });
  a.lathe([[1.75, 0], [1.3, 0.9], [0, 1.9]], [0, 0, 6.1], navy, 8, { smooth: 20 });
  a.caster.lathe([[2.3, 0], [1.45, 6], [0, 8]], [0, 0, 0], 0, 6);
  a.box([1.2, 0.3, 1.9], [0, -2.12, 0.95], cream);
  a.box([1, 0.3, 1.8], [0, -2.17, 0.9], orange);
  for (const z of [3, 4.8]) {
    const y = -2.2 + z * 0.13;
    a.box([0.76, 0.2, 0.96], [0, y, z], walnut);
    a.quad(0.6, 0.8, [0, y - 0.11, z], glass, { glass: true });
    a.box([0.04, 0.24, 0.8], [0, y, z], walnut);
    a.box([0.6, 0.24, 0.04], [0, y, z + 0.1], walnut);
  }
  a.at([0, -1.9, 6.6], [0, 0.5, 0], () => {
    a.cylinder(0.2, 0.6, [0, 0.4, 0], walnut, 0, 8, { turn: [UP, 0, 0] });
    for (let k = 0; k < 4; k += 1) {
      a.at([0, 0, 0], [0, k * UP, 0], () => {
        a.box([0.12, 0.1, 4.4], [0, -0.1, 2.2], walnut);
        a.box([0.95, 0.04, 3.3], [0.5, -0.1, 2.6], white);
        for (let j = 0; j < 6; j += 1) a.box([1, 0.06, 0.06], [0.5, -0.12, 1.1 + j * 0.6], oak);
      });
    }
  });
  return a;
}

function balloon(): Carver {
  const a = new Carver(64, 0);
  const profile = [[0.45, -1.6], [1, -0.9], [1.75, 0.2], [1.95, 1.1], [1.7, 2.1], [0.95, 2.9], [0.05, 3.2]] as const;
  const gores = 12;
  for (let i = 0; i < gores; i += 1) {
    const color = i % 2 ? cream : i % 4 ? navy : orange;
    const [from, to] = [(i / gores) * TAU, ((i + 1) / gores) * TAU];
    a.skin(profile.map(([r, z]): Vec => [Math.cos(from) * r, Math.sin(from) * r, z]), profile.map(([r, z]): Vec => [Math.cos(to) * r, Math.sin(to) * r, z]), [0, 0, 0.9], color);
  }
  a.box([0.7, 0.7, 0.55], [0, 0, -2.7], oak, 0.05);
  for (const x of [-0.3, 0.3]) for (const y of [-0.3, 0.3]) a.tube([[x, y, -2.45], [x * 1.3, y * 1.3, -1.55]], 0.015, ink, 3);
  return a;
}

function fence(): Carver {
  const a = new Carver(65);
  for (let i = 0; i < 3; i += 1) a.box([0.11, 0.11, 0.95], [-1 + i, 0, 0.47], white, 0.02);
  for (const z of [0.4, 0.72]) a.box([3, 0.06, 0.12], [0, 0, z], white);
  return a;
}

function hay(): Carver {
  const a = new Carver(66);
  a.cylinder(0.6, 1, [0, 0.5, 0.6], 0xe9c468, 0.05, 14, { turn: [UP, 0, 0] });
  a.ring(0.35, 0.03, [0, -0.51, 0.6], walnut, 14, 4, [UP, 0, 0]);
  return a;
}

export const CITY_PROPS: Record<string, () => Carver> = {
  ...Object.fromEntries(CARS.map((name) => [name, () => carveCar(name)])),
  tram: carveTram,
  lamp,
  bench,
  hydrant,
  mailbox,
  traffic_light: trafficLight,
  stall_fruit: () => stall(47, orange, [red, lemon, 0x8cc859, orange]),
  stall_craft: () => stall(48, teal, [lilac, cream, pink, sky]),
  stall_flowers: () => stall(67, pink, [pink, lemon, lilac, white]),
  stall_bread: () => stall(68, amber, [oak, sand, walnut, oak]),
  food_truck: foodTruck,
  fountain,
  bandstand,
  hoop,
  swing_set: swingSet,
  slide,
  bike_rack: bikeRack,
  office_sign: officeSign,
  crane,
  site_frame: siteFrame,
  scaffold,
  site_supplies: siteSupplies,
  blueprint_table: blueprintTable,
  barrier,
  windmill,
  balloon,
  fence,
  hay,
};
