import { Carver } from "../carver.ts";
import type { CityPlan } from "../cityPlan.ts";
import { SIGNS } from "../houseRow.ts";
import type { PackedKit } from "../kitFormat.ts";
import { joinKits, packModel } from "../kitFormat.ts";
import type { Skin } from "../mesh.ts";
import type { Quad } from "../plan.ts";
import type { Vec } from "../sculptor.ts";
import { hasShop } from "../shopPlan.ts";
import { pointOn } from "../streets/path.ts";
import { spotOnLane } from "../streets/streets.ts";
import type { Spot } from "../townPlan.ts";
import { CHROME, lacquer, RUBBER } from "../vehicles/bodyPlan.ts";
import { type Chart, isInside, type Landmark, offChart, ontoChart, SHEET } from "./landmarks.ts";

export const SHEET_SCALE = 0.1;
export const SHEET_PARTS = { board: "cab#board", pointer: "cab#pointer", flag: "cab#flag", ring: "cab#ring" } as const;

const BIG = 1 / SHEET_SCALE;
const WALNUT = lacquer(0x6b3f25);
const BRASS: Skin = { color: 0xd9b25f, code: CHROME.code };
const [ENAMEL, STREET, KERB, LAWN, POND, INK, RAIL, LEATHER, STITCH, TERRACOTTA] = [0xf3e8cd, 0xfffdf6, 0xc9b99a, 0xa9c08a, 0x86b7c4, 0x2f3850, 0xc8453a, 0x7a3b26, 0xe9cf9a, 0xc56a45] as const;
const FACES_READER: Vec = [0, 0, 0];
const FRAME = 0.012;
const LAYER = 0.0007;
const LARGEST_PRINT = 0.0052;
const SIGN_PRINT = 0.0046;
const TILE_GAP = 0.7;
const DOTS = 6;
const SKYLIGHTS = 6;
const EDGE = 0.012;
const ROOF = 0xd9805a;
const HOUSE = 0xe2d2ae;

const at = (across: number, up: number, out: number): Vec => [across * BIG, -out * BIG, up * BIG];
const sized = (width: number, height: number, depth: number): Vec => [width * BIG, depth * BIG, height * BIG];
const isPale = (color: number) => ((color >> 16) & 255) * 0.3 + ((color >> 8) & 255) * 0.59 + (color & 255) * 0.11 > 140;
const plain = (text: string) => text.toUpperCase().replaceAll("É", "E");

function print(a: Carver, text: string, size: number, [across, up]: Spot, out: number, color: number): void {
  a.write(plain(text), size * BIG, at(across, up, out), color, FACES_READER, size * BIG * 0.075);
}

function carveBoard({ roads, lawns, garden, buildings, streets: { halts, lanes }, walkable }: CityPlan, chart: Chart, landmarks: readonly Landmark[]): Carver {
  const a = new Carver(71, 0.15);
  const { halfWidth, halfHeight } = SHEET;
  const [[west, south], [east, north]] = [offChart(chart, [-halfWidth, -halfHeight]), offChart(chart, [halfWidth, halfHeight])];
  const drawn: Quad = { x0: west, x1: east, z0: north, z1: south };
  const clip = ({ x0, x1, z0, z1 }: Quad): Quad => ({ x0: Math.max(x0, west), x1: Math.min(x1, east), z0: Math.max(z0, north), z1: Math.min(z1, south) });
  const lay = (quad: Quad, layer: number, color: number, wider = 0) => {
    const { x0, x1, z0, z1 } = clip(quad);
    if (x1 <= x0 || z1 <= z0) return;
    const [[left, bottom], [right, top]] = [ontoChart(chart, [x0, z1]), ontoChart(chart, [x1, z0])];
    a.box(sized(right - left + wider, top - bottom + wider, LAYER), at((left + right) / 2, (bottom + top) / 2, LAYER * (layer - 0.5)), color);
  };

  a.box(sized((halfWidth + FRAME) * 2, (halfHeight + FRAME) * 2, 0.012), at(0, 0, -0.0066), WALNUT.color, 0.004 * BIG, { code: WALNUT.code });
  a.box(sized(halfWidth * 2, halfHeight * 2, LAYER), at(0, 0, -LAYER / 2), ENAMEL);
  for (const side of [-1, 1]) {
    a.tube([at(-halfWidth, side * halfHeight, 0), at(halfWidth, side * halfHeight, 0)], 0.0022 * BIG, BRASS.color, 6, { code: BRASS.code });
    a.tube([at(side * halfWidth, -halfHeight, 0), at(side * halfWidth, halfHeight, 0)], 0.0022 * BIG, BRASS.color, 6, { code: BRASS.code });
    for (const end of [-1, 1]) {
      const corner: Spot = [side * (halfWidth + FRAME * 0.35), end * (halfHeight + FRAME * 0.35)];
      a.cylinder(0.0042 * BIG, 0.002 * BIG, at(...corner, 0), BRASS.color, 0.0006 * BIG, 14, { code: BRASS.code, turn: [Math.PI / 2, 0, 0] });
      a.box(sized(0.006, 0.0009, 0.0006), at(...corner, 0.002), INK, 0, { turn: [0, side * end * 0.7, 0] });
    }
    const strap = side * 0.11;
    a.tube([[halfHeight + 0.006, 0.002], [halfHeight + 0.022, -0.004], [halfHeight + 0.034, -0.03], [halfHeight + 0.03, -0.075]].map(([up, out]): Vec => at(strap, up!, out!)), 0.0085 * BIG, LEATHER, 6);
    a.box(sized(0.026, 0.02, 0.006), at(strap, halfHeight + 0.004, 0.001), BRASS.color, 0.0018 * BIG, { code: BRASS.code });
    a.box(sized(0.016, 0.011, 0.007), at(strap, halfHeight + 0.004, 0.0014), LEATHER);
    a.tube([at(strap, halfHeight + 0.022, 0.0052), at(strap, halfHeight + 0.034, -0.02)], 0.0006 * BIG, STITCH, 3);
    a.tube([at(side * 0.15, -halfHeight + 0.03, -0.012), at(side * 0.15, -halfHeight + 0.045, -0.1)], 0.004 * BIG, BRASS.color, 8, { code: BRASS.code });
    a.cylinder(0.012 * BIG, 0.006 * BIG, at(side * 0.15, -halfHeight + 0.03, -0.018), BRASS.color, 0.002 * BIG, 14, { code: BRASS.code, turn: [Math.PI / 2, 0, 0] });
  }
  a.box(sized(0.1, 0.013, 0.003), at(0, halfHeight + FRAME * 0.45, 0.0006), BRASS.color, 0.0012 * BIG, { code: BRASS.code });
  print(a, "TOWN CABS", 0.0072, [0, halfHeight + FRAME * 0.45], 0.0024, INK);
  print(a, "POINT AND WE GO", 0.0036, [0, -halfHeight - FRAME * 0.5], 0.0002, BRASS.color);

  for (const lawn of lawns) lay(lawn, 1, LAWN);
  lay(garden, 1.4, LAWN);
  for (const road of roads) lay(road, 2, KERB, 0.0016);
  for (const road of roads) lay(road, 3, STREET);
  const rail = (lane: number, along: number): Spot => {
    const { x, z } = spotOnLane(lanes[lane]!, along, 0);
    return [x, z];
  };
  for (const { lane, at: along } of halts) {
    const [across, up] = ontoChart(chart, rail(lane, along));
    if (isInside(walkable, rail(lane, along))) a.cylinder(0.0032 * BIG, 0.0016 * BIG, at(across, up, LAYER * 3), RAIL, 0.0005 * BIG, 12, { turn: [Math.PI / 2, 0, 0] });
  }
  for (const line of new Set(halts.map(({ lane }) => lane))) {
    const { x } = pointOn(lanes[line]!, halts.find(({ lane }) => lane === line)!.at);
    a.tube([north, south].map((z) => at(...ontoChart(chart, [x, z]), LAYER * 3)), 0.0006 * BIG, RAIL, 4);
  }

  const office: Quad = { x0: garden.x0 + 8, x1: garden.x1 - 8, z0: garden.z0 + 8, z1: garden.z1 - 8 };
  lay(office, 4, INK, 0.002);
  const [[left, bottom], [right, top]] = [ontoChart(chart, [office.x0, office.z1]), ontoChart(chart, [office.x1, office.z0])];
  const [middle, across, deep]: [Spot, number, number] = [[(left + right) / 2, (bottom + top) / 2], right - left, top - bottom];
  a.box(sized(across, deep, 0.004), at(...middle, 0.002), TERRACOTTA, 0.0012 * BIG);
  a.box(sized(across - 0.007, deep - 0.007, 0.0012), at(...middle, 0.0044), ROOF, 0.0004 * BIG);
  for (const side of [-1, 1]) for (let i = 0; i < SKYLIGHTS; i += 1) a.box(sized(0.005, 0.0034, 0.0012), at(middle[0] + ((i + 0.5) / SKYLIGHTS - 0.5) * (across - 0.016), middle[1] + side * (deep / 2 - 0.0095), 0.0054), POND, 0.0003 * BIG);
  print(a, "OFFICE", 0.011, middle, 0.0052, STREET);

  for (const building of buildings.filter(({ x, z }) => isInside(drawn, [x, z]))) {
    const { x, z, rotY, w, d, sign, color } = building;
    const isSideways = Math.abs(Math.sin(rotY)) > 0.5;
    const middle: Spot = ontoChart(chart, [x - Math.sin(rotY) * (d / 2), z - Math.cos(rotY) * (d / 2)]);
    if (Math.abs(middle[0]) > halfWidth - EDGE || Math.abs(middle[1]) > halfHeight - EDGE) continue;
    const [wide, high] = (isSideways ? [d, w] : [w, d]).map((size) => (size - TILE_GAP) * chart.scale) as [number, number];
    if (!hasShop(building)) {
      a.box(sized(wide, high, 0.0016), at(...middle, 0.0008), HOUSE, 0.0005 * BIG);
      continue;
    }
    a.box(sized(wide, high, 0.003), at(...middle, 0.0015), color, 0.0008 * BIG);
    const text = plain(SIGNS[sign]!);
    print(a, text, Math.min(LARGEST_PRINT, (wide * 1.12) / (text.length + 0.4)), middle, 0.0031, isPale(color) ? INK : STREET);
  }

  for (const { name, on: [x, z] } of landmarks.filter(({ isAway }) => isAway)) {
    const [across, up] = ontoChart(chart, [x, z]);
    const wide = plain(name).length * SIGN_PRINT * 0.78 + 0.014;
    a.box(sized(wide, 0.0112, 0.0026), at(across, up, 0.0013), INK, 0.0012 * BIG);
    a.box(sized(wide - 0.0022, 0.009, 0.0004), at(across, up, 0.0027), RAIL, 0.0004 * BIG);
    print(a, name, SIGN_PRINT, [across - 0.004, up], 0.0031, STREET);
    const tip = across + wide / 2 - 0.0052;
    a.tube([at(tip, up + 0.0028, 0.0032), at(tip, up - 0.0028, 0.0032)], 0.0005 * BIG, STREET, 4);
    for (const side of [-1, 1]) a.tube([at(tip + side * 0.0019, up - 0.0007, 0.0032), at(tip, up - 0.0028, 0.0032)], 0.0005 * BIG, STREET, 4);
  }

  const rose: Spot = [halfWidth - 0.024, -halfHeight + 0.026];
  a.ring(0.013 * BIG, 0.0006 * BIG, at(...rose, LAYER * 4), BRASS.color, 24, 4, [Math.PI / 2, 0, 0]);
  for (let i = 0; i < 4; i += 1) {
    const angle = (i * Math.PI) / 2;
    a.tube([at(...rose, LAYER * 4), at(rose[0] + Math.sin(angle) * (i === 0 ? 0.014 : 0.009), rose[1] + Math.cos(angle) * (i === 0 ? 0.014 : 0.009), LAYER * 4)], 0.0008 * BIG, i === 0 ? RAIL : INK, 4);
  }
  print(a, "N", 0.006, [rose[0], rose[1] + 0.0195], LAYER * 4, INK);
  return a;
}

function carvePointer(): Carver {
  const a = new Carver(72, 0.1);
  const paint = lacquer(0xf2b23a);
  for (const side of [-1, 1]) for (const end of [-1, 1]) a.cylinder(0.0019 * BIG, 0.0016 * BIG, at(side * 0.0046 - 0.0008, end * 0.0062, 0.0021), RUBBER.color, 0.0004 * BIG, 10, { turn: [0, Math.PI / 2, 0] });
  a.box(sized(0.0098, 0.0225, 0.0036), at(0, 0, 0.0036), paint.color, 0.0013 * BIG, { code: paint.code });
  a.box(sized(0.0084, 0.0112, 0.0034), at(0, -0.0012, 0.0066), INK, 0.0012 * BIG);
  a.box(sized(0.0078, 0.0088, 0.0012), at(0, -0.0012, 0.0084), paint.color, 0.0004 * BIG, { code: paint.code });
  a.box(sized(0.0046, 0.0016, 0.0014), at(0, -0.0012, 0.0096), STREET, 0.0003 * BIG, { glow: true });
  for (const side of [-1, 1]) a.ball(0.0009 * BIG, at(side * 0.0032, 0.0112, 0.0042), STREET, 1, { glow: true });
  return a;
}

function carveFlag(): Carver {
  const a = new Carver(73, 0.1);
  a.cylinder(0.0028 * BIG, 0.0014 * BIG, at(0, 0, 0.0014), INK, 0.0004 * BIG, 14, { turn: [Math.PI / 2, 0, 0] });
  a.tube([at(0, 0, 0), at(0, 0.002, 0.011), at(0, 0.005, 0.021)], 0.0007 * BIG, BRASS.color, 6, { code: BRASS.code });
  a.at(at(0.0062, 0.0088, 0.018), [0, 0, 0], () => a.box(sized(0.012, 0.0082, 0.0008), [0, 0, 0], RAIL, 0.0003 * BIG));
  a.ball(0.0013 * BIG, at(0, 0.0052, 0.0215), BRASS.color, 2, { code: BRASS.code });
  return a;
}

function carveRing(): Carver {
  const a = new Carver(74, 0.1);
  a.ring(0.008 * BIG, 0.0009 * BIG, at(0, 0, 0.0042), RAIL, 28, 6, [Math.PI / 2, 0, 0]);
  for (let i = 0; i < DOTS; i += 1) {
    const angle = (i / DOTS) * Math.PI * 2;
    a.ball(0.0009 * BIG, at(Math.cos(angle) * 0.0045, Math.sin(angle) * 0.0045, 0.0042), RAIL, 1);
  }
  return a;
}

export function carveSheet(plan: CityPlan, chart: Chart, landmarks: readonly Landmark[]): PackedKit {
  const { board, pointer, flag, ring } = SHEET_PARTS;
  return joinKits([packModel(board, carveBoard(plan, chart, landmarks).build()), packModel(pointer, carvePointer().build()), packModel(flag, carveFlag().build()), packModel(ring, carveRing().build())]);
}
