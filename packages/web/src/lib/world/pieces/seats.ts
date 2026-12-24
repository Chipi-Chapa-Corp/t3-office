import { PINCH, type Carver } from "../carver.ts";
import { blend, type Vec } from "../sculptor.ts";
import { IRON, SIDES, STEEL, UP, WALNUT, WHITE } from "../shopJoinery.ts";
import { STOOL_RING } from "../seatPoses.ts";
import { curved, GLOSSY, PAPER, POLISHED, screw } from "./fittings.ts";

const UNTURNED: Vec = [0, 0, 0];
const LEG = [[0.0105, 0], [0.0125, 0.012], [0.015, 0.16], [0.0185, 0.27], [0.0165, 0.285], [0.02, 0.292], [0.0165, 0.3], [0.0175, 0.41], [0.015, 0.435]] as const;
const SEAT = [[-0.165, -0.19], [0.165, -0.19], [0.187, -0.172], [0.19, -0.13], [0.176, 0.13], [0.165, 0.17], [0.14, 0.185], [-0.14, 0.185], [-0.165, 0.17], [-0.176, 0.13], [-0.19, -0.13], [-0.187, -0.172]] as const;

function crest(a: Carver, z: number, tall: number, color: number): void {
  const bow = (x: number) => 0.196 - 0.24 * x * x;
  const xs = Array.from({ length: 9 }, (_, i) => -0.19 + i * 0.0475);
  const outline = (low: number, high: number) => xs.map((x): readonly [number, number, number] => [x, bow(x) + low, z + high - (Math.abs(x) / 0.19) ** 4 * 0.012]);
  const ring = [outline(-0.009, -tall / 2 + 0.012), outline(-0.012, 0), outline(-0.006, tall / 2 - 0.003), outline(0.004, tall / 2), outline(0.011, tall / 2 - 0.008), outline(0.009, -tall / 2 + 0.012), outline(-0.009, -tall / 2 + 0.012)];
  a.sheet(ring, [0, 0.19, z], () => ({ color }), 60);
  for (const side of [0, 8]) a.sheet([[ring[0]![side]!, ring[1]![side]!, ring[2]![side]!], [ring[5]![side]!, ring[4]![side]!, ring[3]![side]!]], [0, 0.19, z], () => ({ color }));
}

function joined(a: Carver, color: number): void {
  a.plate(SEAT, 0.032, [0, 0, 0.4405], color, 0.008);
  a.plate(SEAT.map(([x, y]) => [x * 0.78, y * 0.78 - 0.006] as const), 0.0015, [0, 0, 0.4722], blend(color, WHITE, 0.09));
  for (const s of SIDES) {
    a.lathe(LEG, [s * 0.153, -0.152, 0], WALNUT, 12, { smooth: 40 });
    a.tube(curved([[s * 0.15, 0.176, 0], [s * 0.148, 0.156, 0.24], [s * 0.148, 0.158, 0.46], [s * 0.156, 0.178, 0.7], [s * 0.164, 0.192, 0.86]], 3), 0.0155, WALNUT, 9);
    a.tube([[s * 0.153, -0.15, 0.16], [s * 0.149, 0.158, 0.19]], 0.0085, WALNUT, 7);
    a.tube([[s * 0.055, 0.165, 0.462], [s * 0.06, 0.186, 0.7], [s * 0.064, 0.196, 0.84]], 0.007, WALNUT, 7);
    screw(a, [s * 0.155, 0.176, 0.88], [UP, 0, 0], WALNUT);
    for (const y of [-0.152, 0.176]) a.cylinder(0.0125, 0.003, [s * (y < 0 ? 0.153 : 0.15), y, 0], IRON, 0, 10);
  }
  a.tube([[-0.15, 0.003, 0.176], [0.15, 0.003, 0.176]], 0.0085, WALNUT, 7);
  a.tube([[0, 0.167, 0.462], [0, 0.19, 0.7], [0, 0.199, 0.84]], 0.007, WALNUT, 7);
  crest(a, 0.87, 0.09, color);
}

export function chair(a: Carver, x: number, y: number, turn: number, color: number): void {
  a.at([x, y, 0], [0, 0, turn], () => a.closeUp(() => joined(a, color), () => {
    a.box([0.38, 0.38, 0.045], [0, 0, 0.45], color, 0.015);
    for (const [lx, ly] of [[-0.16, -0.16], [0.16, -0.16], [-0.16, 0.16], [0.16, 0.16]] as const) a.box([0.035, 0.035, 0.44], [lx, ly, 0.22], WALNUT);
    for (const lx of [-0.16, 0, 0.16]) a.box([0.03, 0.03, 0.4], [lx, 0.17, 0.66], WALNUT);
    a.box([0.38, 0.04, 0.09], [0, 0.17, 0.87], color, 0.015);
  }));
}

export function stool(a: Carver, x: number, y: number, color: number): void {
  a.closeUp(() => a.at([x, y, 0], UNTURNED, () => {
    a.lathe([[0.146, 0], [0.15, 0.004], [0.148, 0.012], [0.06, 0.022], [0.03, 0.034], [0.026, 0.05], [0.025, 0.36], [0.034, 0.37], [0.034, 0.385], [0.021, 0.39], [0.021, 0.6], [0.05, 0.622]], [0, 0, 0], STEEL, 16, { ...POLISHED, smooth: 40 });
    a.lathe([[0.158, 0.62], [0.164, 0.624], [0.164, 0.64], [0.158, 0.644]], [0, 0, 0], STEEL, 20, { ...POLISHED, isOpen: true });
    a.lathe([[0.15, 0.62], [0.16, 0.643], [0.172, 0.652], [0.173, 0.668], [0.164, 0.681], [0.13, 0.689], [0.05, 0.687], [0.012, 0.681], [0, 0.681]], [0, 0, 0], color, 20, { ...GLOSSY, smooth: 60 });
    a.ring(0.169, 0.0035, [0, 0, 0.6715], blend(color, WHITE, 0.25), 20, 5);
    a.ball(0.011, [0, 0, 0.6825], blend(color, IRON, 0.3), 1, { stretch: [1, 1, 0.5] });
    a.ring(0.19, 0.0095, [0, 0, STOOL_RING - 0.012], STEEL, 20, 8);
    for (let k = 0; k < 3; k += 1) a.tube([[Math.cos(k * 2.0944) * 0.024, Math.sin(k * 2.0944) * 0.024, STOOL_RING - 0.03], [Math.cos(k * 2.0944) * 0.188, Math.sin(k * 2.0944) * 0.188, STOOL_RING - 0.012]], 0.0065, STEEL, 7, POLISHED);
  }), () => {
    a.cylinder(0.17, 0.07, [x, y, 0.62], color, 0.02, 12);
    a.cylinder(0.025, 0.6, [x, y, 0.02], STEEL, 0, 6);
    a.cylinder(0.15, 0.03, [x, y, 0], STEEL, 0, 10);
    a.ring(0.19, 0.012, [x, y, STOOL_RING - 0.012], STEEL, 14, 5);
    for (const turn of [0, UP]) a.box([0.38, 0.018, 0.014], [x, y, STOOL_RING - 0.012], STEEL, 0, { turn: [0, 0, turn] });
  });
}

function stuffed(a: Carver, [w, d, t]: Vec, color: number): void {
  const [piping, stripe] = [blend(color, WALNUT, 0.45), blend(color, PAPER, 0.6)];
  const isStriped = a.random() < 0.5;
  a.pillow([w, d, t * 1.15], UNTURNED, (_, column) => ({ color: isStriped && column % 3 === 1 ? stripe : color }), 0.22);
  const edge = Array.from({ length: 40 }, (_, i): Vec => {
    const [side, along] = [Math.floor(i / 10), Math.sin((((i % 10) / 10) * 2 - 1) * UP)];
    const [u, v] = [[along, -1], [1, along], [-along, 1], [-1, -along]][side] as [number, number];
    return [u * (1 - PINCH * (1 - v * v) * Math.abs(u)) * w * 0.5, v * (1 - PINCH * (1 - u * u) * Math.abs(v)) * d * 0.5, 0];
  });
  a.tube(edge, 0.0045, piping, 6, { isClosed: true });
  for (const s of SIDES) a.ball(0.0125, [0, 0, s * t * 0.45], piping, 1, { stretch: [1, 1, 0.5] });
}

export function cushion(a: Carver, size: Vec, at: Vec, color: number, turn: Vec, bevel = 0.05): void {
  const isUpright = size[1] < size[2];
  a.good("cushion", () => a.closeUp(() => a.at(at, turn, () => (isUpright ? a.at(UNTURNED, [UP, 0, 0], () => stuffed(a, [size[0], size[2], size[1]], color)) : stuffed(a, size, color))), () => a.box(size, at, color, bevel, { turn })), turn);
}
