import type { Carver } from "../carver.ts";
import { PAINT } from "../paints.ts";
import { blend, type Vec } from "../sculptor.ts";
import { SIDES, STEEL, TAU, UP } from "../shopJoinery.ts";
import { arc, curved, GLOSSY, PAPER, POLISHED, wrap } from "./fittings.ts";

const { red, lemon, navy, ink, amber, cream, white, warm } = PAINT;
const FRONT = UP * 3;
const UNTURNED: Vec = [0, 0, 0];
const LENS_HEIGHTS = [2.99, 2.71, 2.43] as const;
const COLLECTIONS = ["8.30", "12.00", "17.30"] as const;

function bolts(a: Carver, count: number, radius: number, z: number, size: number, color: number): void {
  for (let k = 0; k < count; k += 1) {
    const angle = ((k + 0.5) / count) * TAU;
    const at: Vec = [Math.cos(angle) * radius, Math.sin(angle) * radius, z];
    a.cylinder(size, size * 0.9, at, color, size * 0.15, 6, { ...GLOSSY, turn: [0, 0, angle] });
    a.cylinder(size * 0.5, size * 1.35, at, blend(color, STEEL, 0.6), size * 0.1, 7);
  }
}

function chain(a: Carver, path: readonly Vec[], link: number): void {
  const spots = curved(path, 6);
  spots.slice(1).forEach((to, i) => {
    const from = spots[i]!;
    const [dx, dy, dz] = [to[0] - from[0], to[1] - from[1], to[2] - from[2]];
    a.at([(from[0] + to[0]) / 2, (from[1] + to[1]) / 2, (from[2] + to[2]) / 2], [0, -Math.atan2(dz, Math.hypot(dx, dy)), Math.atan2(dy, dx)], () => a.ring(link, link * 0.24, [0, 0, 0], STEEL, 7, 5, [i % 2 ? UP : 0, 0, 0]));
  });
}

function nozzle(a: Carver, turn: number, radius: number, reach: number): void {
  a.at([0, 0, 0.385], [0, 0, turn], () => {
    a.lathe([[radius * 1.28, 0.1], [radius * 1.28, 0.128], [radius, 0.134], [radius, reach - 0.045]], [0, 0, 0], red, 16, { ...GLOSSY, turn: [UP, 0, 0], isOpen: true, smooth: 40 });
    a.lathe([[radius * 1.02, reach - 0.052], [radius * 1.24, reach - 0.048], [radius * 1.24, reach - 0.012], [radius * 1.05, reach - 0.002], [radius * 0.5, reach + 0.004], [0, reach + 0.005]], [0, 0, 0], lemon, 16, { ...GLOSSY, turn: [UP, 0, 0], smooth: 40 });
    for (let k = 0; k < 12; k += 1) a.box([radius * 0.16, 0.034, radius * 0.1], [Math.cos((k / 12) * TAU) * radius * 1.25, -reach + 0.03, Math.sin((k / 12) * TAU) * radius * 1.25], lemon, 0, { ...GLOSSY, turn: [0, -(k / 12) * TAU, 0] });
    a.cylinder(radius * 0.34, 0.022, [0, -reach, 0], lemon, 0.003, 5, { ...GLOSSY, turn: [UP, 0, 0] });
  });
}

export function hydrant(a: Carver): void {
  a.lathe([[0.196, 0], [0.198, 0.004], [0.198, 0.022], [0.194, 0.027], [0.152, 0.029], [0.146, 0.05], [0.13, 0.07], [0.121, 0.1], [0.119, 0.285], [0.125, 0.29], [0.127, 0.3], [0.125, 0.31], [0.119, 0.315], [0.117, 0.462], [0.128, 0.478]], [0, 0, 0], red, 24, { ...GLOSSY, isOpen: true, smooth: 40 });
  a.lathe([[0.128, 0.476], [0.168, 0.478], [0.171, 0.482], [0.171, 0.499], [0.166, 0.502], [0.166, 0.505], [0.171, 0.508], [0.171, 0.525], [0.167, 0.529], [0.139, 0.531]], [0, 0, 0], red, 24, { ...GLOSSY, isOpen: true, smooth: 40 });
  a.lathe([[0.141, 0.529], [0.138, 0.555], [0.126, 0.59], [0.103, 0.625], [0.07, 0.65], [0.045, 0.661], [0.045, 0.673], [0.04, 0.677], [0, 0.677]], [0, 0, 0], red, 24, { ...GLOSSY, smooth: 40 });
  for (let k = 0; k < 8; k += 1) a.tube([[0.137, 0, 0.56], [0.1265, 0, 0.592], [0.104, 0, 0.627], [0.072, 0, 0.6515], [0.05, 0, 0.66]].map(([r, , z]): Vec => [Math.cos((k / 8) * TAU) * r!, Math.sin((k / 8) * TAU) * r!, z!]), 0.0045, red, 6, GLOSSY);
  a.cylinder(0.0265, 0.05, [0, 0, 0.675], blend(red, STEEL, 0.75), 0.004, 5, POLISHED);
  bolts(a, 8, 0.174, 0.027, 0.0125, blend(red, ink, 0.25));
  bolts(a, 8, 0.153, 0.529, 0.01, blend(red, ink, 0.12));
  nozzle(a, 0, 0.066, 0.178);
  for (const s of SIDES) {
    nozzle(a, s * UP, 0.05, 0.176);
    a.ball(0.011, [s * 0.106, -0.062, 0.452], red, 1, GLOSSY);
    chain(a, [[s * 0.112, -0.068, 0.45], [s * 0.13, -0.09, 0.41], [s * 0.158, -0.086, 0.388], [s * 0.166, -0.062, 0.396]], 0.0085);
  }
  a.print("1926", 0.036, [0, -0.1225, 0.215], lemon, UNTURNED, 0.003);
  wrap(a, arc(0.1285, FRONT - 0.5, FRONT + 0.5, 8), 0.255, 0.259, lemon);
  wrap(a, arc(0.1215, FRONT - 0.5, FRONT + 0.5, 8), 0.176, 0.18, lemon);
}

const BOX = { half: 0.215, low: 0.255, high: 0.992 } as const;

export function mailboxSlab(a: Carver, inset: number, wide: number, x: number, color: number, bevel: number, steps: number): void {
  const { half, low, high } = BOX;
  const round = half - inset;
  const outline = [[-round, low + inset], [round, low + inset], ...arc(round, 0, UP * 2, steps).map(([y, z]) => [y, high - half + z] as const)] as const;
  a.plate(outline, wide, [x - wide / 2, 0, 0], color, bevel, { ...GLOSSY, turn: [UP, 0, UP], smooth: 40 });
}

export function mailbox(a: Carver): void {
  const { half, high } = BOX;
  const slab = (inset: number, wide: number, x: number, color: number, bevel: number) => mailboxSlab(a, inset, wide, x, color, bevel, 14);
  slab(0.006, 0.464, 0, navy, 0);
  for (const s of SIDES) {
    slab(0, 0.016, s * 0.236, navy, 0.004);
    slab(0.03, 0.006, s * 0.2445, blend(navy, white, 0.06), 0.002);
    for (const [y, z] of [[-0.19, 0.3], [0.19, 0.3], [-0.19, 0.52], [0.19, 0.52], [-0.19, 0.74], [0.19, 0.74], [-0.135, 0.925], [0.135, 0.925], [0, 0.972]] as const) a.ball(0.007, [s * 0.245, y, z], blend(navy, white, 0.12), 1, { ...GLOSSY, stretch: [0.6, 1, 1] });
    a.at([s * 0.248, 0, 0.66], [0, 0, s * UP], () => {
      a.print("POST", 0.082, [0, -0.0015, 0.06], cream, UNTURNED, 0.0065);
      a.quad(0.2, 0.006, [0, -0.0015, 0.002], cream);
      a.quad(0.13, 0.086, [0, -0.0015, -0.066], amber);
      for (const [from, to] of [[[-0.065, -0.023], [0, -0.075]], [[0.065, -0.023], [0, -0.075]]] as const) a.tube([[from[0], -0.002, from[1]], [to[0], -0.002, to[1]]], 0.0022, navy, 4);
    });
  }
  const drum = arc(half - 0.0015, UP * 2 + 0.05, UP * 1.2, 8).map(([y, z]) => [y, high - half + z] as const);
  const flap = (lift: number) => drum.map(([y, z]): Vec => [0, y * (1 + lift / half), (z - high + half) * (1 + lift / half) + high - half]);
  for (const [lift, wide, color] of [[0.0005, 0.41, ink], [0.0055, 0.396, blend(navy, white, 0.05)]] as const) {
    const [left, right] = [-wide / 2, wide / 2].map((x) => flap(lift).map(([, y, z]): Vec => [x, y, z]));
    a.sheet([left!, right!], [0, 0, high - half], () => ({ color, code: GLOSSY.code }), 60);
  }
  a.tube([[-0.21, -0.212, 0.768], [0.21, -0.212, 0.768]], 0.009, blend(navy, STEEL, 0.3), 9, GLOSSY);
  const grip = curved([[-0.09, -0.189, 0.905], [-0.086, -0.212, 0.922], [-0.05, -0.222, 0.93], [0.05, -0.222, 0.93], [0.086, -0.212, 0.922], [0.09, -0.189, 0.905]], 3);
  a.tube(grip, 0.0085, STEEL, 8, POLISHED);
  a.box([0.41, 0.012, 0.43], [0, -0.2135, 0.52], ink, 0.002);
  a.box([0.4, 0.014, 0.42], [0, -0.2165, 0.52], navy, 0.005, GLOSSY);
  for (const z of [0.38, 0.66]) a.cylinder(0.0085, 0.05, [-0.204, -0.222, z - 0.025], blend(navy, STEEL, 0.25), 0.002, 9, GLOSSY);
  a.box([0.226, 0.006, 0.156], [0, -0.225, 0.61], amber, 0.0025, GLOSSY);
  a.quad(0.206, 0.136, [0, -0.2295, 0.61], PAPER);
  a.print("COLLECTION", 0.02, [0, -0.2305, 0.658], navy, UNTURNED, 0.0017);
  COLLECTIONS.forEach((time, i) => {
    a.quad(0.18, 0.0015, [0, -0.2305, 0.642 - i * 0.026], 0xb7ab93);
    a.print(time, 0.016, [0.045, -0.2305, 0.628 - i * 0.026], ink, UNTURNED, 0.0014);
    a.quad(0.055, 0.004, [-0.055, -0.2305, 0.628 - i * 0.026], i === 1 ? red : 0x8f8676);
  });
  a.cylinder(0.019, 0.007, [0.135, -0.2225, 0.45], STEEL, 0.002, 16, { ...POLISHED, turn: [UP, 0, 0] });
  a.cylinder(0.0075, 0.0085, [0.135, -0.2225, 0.45], ink, 0, 9, { turn: [UP, 0, 0] });
  a.box([0.004, 0.002, 0.012], [0.135, -0.2315, 0.443], ink);
  a.box([0.09, 0.016, 0.012], [-0.03, -0.2265, 0.41], STEEL, 0.005, POLISHED);
  for (const x of SIDES) for (const y of SIDES) {
    a.box([0.05, 0.05, 0.25], [x * 0.2, y * 0.17, 0.142], ink, 0.006, { taper: 1.25 });
    a.box([0.09, 0.09, 0.014], [x * 0.206, y * 0.174, 0.007], ink, 0.004);
    a.cylinder(0.009, 0.011, [x * 0.232, y * 0.2, 0.014], STEEL, 0.0015, 6);
  }
}

function visor(a: Carver, z: number): void {
  const hood = (radius: number, reach: number) => arc(radius, -0.35, UP * 2 + 0.35, 14).map(([x, up]): Vec => [x, -0.226 - reach * (0.45 + 0.55 * Math.max(0, up / radius)), z + up]);
  const back = arc(0.118, -0.35, UP * 2 + 0.35, 14).map(([x, up]): Vec => [x, -0.226, z + up]);
  a.sheet([back, hood(0.118, 0.17)], [0, -0.3, z], () => ({ color: ink }), 80);
  a.sheet([back.map(([x, y, up]): Vec => [x * 1.04, y, z + (up - z) * 1.04]), hood(0.1228, 0.17), hood(0.118, 0.17)], [0, -0.3, z], () => ({ color: ink, code: GLOSSY.code }), 50);
  a.ring(0.111, 0.009, [0, -0.229, z], blend(ink, white, 0.12), 24, 6, [UP, 0, 0]);
}

function signalDoor(a: Carver, z: number): void {
  a.box([0.27, 0.075, 0.25], [0, -0.006, z], blend(ink, white, 0.05), 0.012, GLOSSY);
  for (const [x, up] of [[-0.138, 0.075], [-0.138, -0.075]] as const) a.cylinder(0.0085, 0.05, [x, 0.022, z + up - 0.025], blend(ink, STEEL, 0.4), 0.002, 10, GLOSSY);
  for (const up of SIDES) {
    a.cylinder(0.0105, 0.012, [0.112, 0.031, z + up * 0.088], STEEL, 0.002, 12, { ...POLISHED, turn: [-UP, 0, 0] });
    a.box([0.034, 0.008, 0.009], [0.112, 0.045, z + up * 0.088], STEEL, 0.003, { ...POLISHED, turn: [0, up * 0.6, 0] });
  }
  a.tube(curved([[0.07, 0.03, z - 0.09], [0.082, 0.07, z - 0.13], [0.066, 0.05, z - 0.18], [0.045, 0.03, z - 0.2]], 4), 0.0075, 0x17191d, 7, GLOSSY);
}

export function trafficLight(a: Carver): void {
  a.lathe([[0.135, 0], [0.135, 0.018], [0.09, 0.026], [0.086, 0.06], [0.084, 0.52], [0.071, 0.56], [0.066, 0.6], [0.058, 3.28], [0.05, 3.3], [0.02, 3.315], [0, 3.317]], [0, 0, 0], navy, 16, { ...GLOSSY, smooth: 40 });
  bolts(a, 4, 0.112, 0.018, 0.012, STEEL);
  a.box([0.075, 0.012, 0.24], [0, -0.0815, 0.29], blend(navy, white, 0.08), 0.004, GLOSSY);
  a.cylinder(0.008, 0.004, [0, -0.086, 0.38], STEEL, 0.001, 3, { turn: [UP, 0, 0] });
  a.box([0.1, 0.085, 0.17], [0, -0.105, 1.06], amber, 0.014, GLOSSY);
  a.cylinder(0.031, 0.008, [0, -0.146, 1.035], ink, 0.002, 20, { turn: [UP, 0, 0] });
  a.cylinder(0.023, 0.016, [0, -0.146, 1.035], STEEL, 0.005, 20, { ...POLISHED, turn: [UP, 0, 0] });
  a.print("WAIT", 0.022, [0, -0.149, 1.105], ink, UNTURNED, 0.002);
  for (const z of [1.0, 1.12, 2.36, 3.06]) wrap(a, arc(0.0675, 0, TAU, 16), z - 0.012, z + 0.012, STEEL, POLISHED);
  a.box([0.5, 0.012, 1.09], [0, -0.05, 2.71], ink, 0.004);
  for (const s of SIDES) {
    a.box([0.022, 0.003, 1.05], [s * 0.232, -0.0575, 2.71], white);
    a.box([0.442, 0.003, 0.022], [0, -0.0575, 2.71 + s * 0.514], white);
    a.box([0.05, 0.07, 0.03], [0, -0.05, 2.71 + s * 0.35], STEEL, 0.005);
  }
  for (const z of LENS_HEIGHTS) {
    a.box([0.3, 0.17, 0.272], [0, -0.14, z], ink, 0.014, GLOSSY);
    visor(a, z);
    a.box([0.012, 0.03, 0.05], [0.154, -0.15, z], blend(ink, white, 0.15), 0.003);
    signalDoor(a, z);
  }
  a.at([0, 0.036, 2.44], [0, 0.5, UP * 2], () => {
    a.box([0.1, 0.002, 0.066], [0.075, 0, 0.02], lemon, 0);
    a.print("HELLO", 0.022, [0.075, -0.0025, 0.02], ink, UNTURNED, 0.0016);
  });
  a.at([0, 0, 0], [0, 0, -0.5], () => {
    wrap(a, arc(0.0665, FRONT - 1.1, FRONT + 1.1, 10), 1.42, 1.61, PAPER);
    a.print("LOST CAT", 0.021, [0, -0.069, 1.585], ink, UNTURNED, 0.0016);
    a.lathe([[0.026, 0], [0.026, 0.001]], [0, -0.0675, 1.515], ink, 16, { turn: [UP, 0, 0] });
    for (const s of SIDES) {
      a.box([0.013, 0.0015, 0.013], [s * 0.017, -0.0685, 1.54], ink, 0, { turn: [0, UP / 2, 0] });
      a.quad(0.006, 0.008, [s * 0.01, -0.0695, 1.519], lemon);
    }
    a.quad(0.08, 0.004, [0, -0.0675, 1.457], 0x8f8676);
    a.quad(0.056, 0.004, [0, -0.0675, 1.444], 0x8f8676);
  });
  a.tube(curved([[0.05, -0.02, 2.2], [0.085, -0.03, 2.13], [0.07, -0.08, 2.2], [0.04, -0.12, 2.3]], 5), 0.008, 0x17191d, 7);
}

export function bollard(a: Carver): void {
  const steel = 0x3a414d;
  a.lathe([[0.158, 0], [0.158, 0.008], [0.15, 0.014], [0.121, 0.017], [0.121, 0.052], [0.1165, 0.058], [0.1165, 0.6], [0.112, 0.606], [0.112, 0.634]], [0, 0, 0], steel, 24, { ...GLOSSY, isOpen: true, smooth: 40 });
  a.lathe([[0.1165, 0.632], [0.1175, 0.636], [0.1175, 0.77], [0.1165, 0.774]], [0, 0, 0], cream, 24, { isOpen: true });
  a.lathe([[0.112, 0.77], [0.112, 0.798], [0.12, 0.804], [0.1225, 0.812], [0.1225, 0.846], [0.119, 0.856], [0.1, 0.888], [0.068, 0.912], [0.03, 0.926], [0, 0.93]], [0, 0, 0], steel, 24, { ...GLOSSY, isOpen: true, smooth: 40 });
  for (let k = 0; k < 9; k += 1) {
    const middle = (k / 9) * TAU;
    a.sheet([0.655, 0.748].map((z, row) => [-0.13, 0, 0.13].map((off): Vec => [Math.cos(middle + off + row * 0.25) * 0.1195, Math.sin(middle + off + row * 0.25) * 0.1195, z])), [0, 0, 0.7], () => ({ color: red }), 80);
  }
  bolts(a, 4, 0.138, 0.013, 0.009, STEEL);
  a.cylinder(0.011, 0.004, [0, -0.1155, 0.5], STEEL, 0.001, 12, { ...POLISHED, turn: [UP, 0, 0] });
}

const HEAD = 0.55;
const GLOBE = [[0, 2.685], [0.05, 2.69], [0.1, 2.714], [0.14, 2.758], [0.163, 2.82], [0.162, 2.875], [0.148, 2.93], [0.132, 2.965]] as const;

function lampHead(a: Carver): void {
  a.at([HEAD, 0, 0], [0, 0, 0], () => {
    a.lathe([[0.012, 3.14], [0.021, 3.125], [0.024, 3.1], [0.05, 3.09], [0.1, 3.066], [0.16, 3.03], [0.2, 2.99], [0.222, 2.956], [0.227, 2.946], [0.219, 2.942]], [0, 0, 0], navy, 24, { ...GLOSSY, isOpen: true, smooth: 50 });
    a.lathe([[0.219, 2.942], [0.19, 2.985], [0.13, 3.03], [0.05, 3.06]], [0, 0, 0], cream, 24, { isOpen: true, smooth: 60 });
    a.lathe(GLOBE, [0, 0, 0], warm, 22, { glow: true, isOpen: true, smooth: 80 });
    a.ring(0.152, 0.008, [0, 0, 2.942], amber, 22, 6);
    for (let k = 0; k < 4; k += 1) a.tube(GLOBE.slice(1).map(([r, z]): Vec => [Math.cos((k + 0.5) * UP) * (r + 0.004), Math.sin((k + 0.5) * UP) * (r + 0.004), z]), 0.0042, navy, 5, GLOSSY);
    a.lathe([[0, 2.65], [0.012, 2.655], [0.017, 2.668], [0.012, 2.68], [0.042, 2.686], [0.052, 2.695]], [0, 0, 0], amber, 12, { ...GLOSSY, isOpen: true, smooth: 50 });
  });
}

export function streetLamp(a: Carver): void {
  a.lathe([[0.195, 0], [0.195, 0.022], [0.184, 0.031], [0.172, 0.035], [0.168, 0.05], [0.156, 0.06], [0.15, 0.076], [0.15, 0.3], [0.162, 0.311], [0.166, 0.326], [0.16, 0.342], [0.13, 0.356], [0.1, 0.38], [0.084, 0.42], [0.078, 0.46], [0.087, 0.474], [0.087, 0.492], [0.074, 0.505], [0.064, 0.53]], [0, 0, 0], ink, 24, { ...GLOSSY, isOpen: true, smooth: 40 });
  bolts(a, 4, 0.18, 0.03, 0.011, STEEL);
  a.box([0.11, 0.022, 0.18], [0, -0.146, 0.19], blend(ink, white, 0.07), 0.005, GLOSSY);
  a.cylinder(0.009, 0.004, [0.034, -0.157, 0.19], STEEL, 0.001, 3, { turn: [UP, 0, 0] });
  a.lathe([[0.063, 0.52], [0.06, 0.62], [0.05, 2.5], [0.05, 2.545]], [0, 0, 0], navy, 18, { ...GLOSSY, isOpen: true });
  for (let k = 0; k < 10; k += 1) {
    const [x, y] = [Math.cos((k / 10) * TAU), Math.sin((k / 10) * TAU)];
    a.tube([[x * 0.0605, y * 0.0605, 0.64], [x * 0.0522, y * 0.0522, 2.3]], 0.0058, navy, 4, GLOSSY);
  }
  a.lathe([[0.05, 2.53], [0.07, 2.545], [0.075, 2.565], [0.066, 2.585], [0.079, 2.6], [0.079, 2.62], [0.052, 2.642]], [0, 0, 0], amber, 20, { ...GLOSSY, isOpen: true, smooth: 50 });
  a.lathe([[0.046, 2.63], [0.046, 2.86], [0.064, 2.874], [0.068, 2.9], [0.06, 2.926], [0.04, 2.945], [0.034, 3.2], [0.05, 3.22], [0.05, 3.242], [0.028, 3.262], [0.022, 3.285]], [0, 0, 0], navy, 18, { ...GLOSSY, isOpen: true, smooth: 45 });
  a.lathe([[0.02, 3.275], [0.056, 3.295], [0.08, 3.325], [0.086, 3.36], [0.076, 3.4], [0.046, 3.43], [0.018, 3.44], [0.012, 3.46], [0, 3.475]], [0, 0, 0], amber, 20, { ...GLOSSY, smooth: 60 });
  a.tube([[-0.2, 0, 2.42], [0.2, 0, 2.42]], 0.0105, navy, 8, GLOSSY);
  a.mirrored(() => {
    a.ball(0.018, [0.205, 0, 2.42], navy, 1, GLOSSY);
    a.tube(curved([[0.02, 0, 2.9], [0.14, 0, 3.03], [0.29, 0, 3.145], [0.44, 0, 3.185], [0.53, 0, 3.16], [HEAD, 0, 3.12]], 4), 0.022, navy, 9, GLOSSY);
    const scroll = Array.from({ length: 19 }, (_, i): Vec => {
      const [angle, reach] = [UP * 2.6 + i * 0.44, 0.105 * (1 - i / 24)];
      return [0.19 + Math.cos(angle) * reach, 0, 2.93 + Math.sin(angle) * reach];
    });
    a.tube([[0.045, 0, 2.7], [0.06, 0, 2.8], ...scroll], 0.0105, navy, 7, GLOSSY);
    lampHead(a);
  });
  a.box([0.082, 0.006, 0.05], [0, -0.0585, 1.72], cream, 0.0025, GLOSSY);
  a.print("214", 0.03, [0, -0.0625, 1.72], ink, UNTURNED, 0.0025);
}
