import type { PackedGeometry } from "../kitFormat.ts";
import { Carver } from "../carver.ts";
import { blend, GLOW_CODE, mix, Sculptor, type Vec } from "../sculptor.ts";
import { CARS, DRIVER, FAR, FLEET, GLAZING, GROUND, SIGNAL_LAMPS, TRAM, TRAM_DOOR, TRAM_SECTION, TRAM_TAIL, TWO_WHEELERS, type TwoWheelerName, WHEEL, WHEEL_STYLES } from "./catalog.ts";
import { type CarvedCar, carveCar, carveDriverOf } from "./cars.ts";
import { carvePorter } from "./porter.ts";
import { carveTramDoor, carveTramSection } from "./tram.ts";
import { carveWheel } from "./trim.ts";
import { carveLegs, carveTwoWheeler } from "./twoWheelers.ts";

const BEAM_LENGTH = 8.5;
const BEAM_COLOR = 0xe8c98a;
const SHADE_SPREAD = 0.3;
const SHADE_CORNER = 0.32;
const SHADE_RINGS = [0, 0.28, 0.5, 0.74, 1] as const;
const CORNER_STEPS = 5;

function layGrid(sculptor: Sculptor, rows: number, columns: number, pointAt: (across: number, along: number) => { readonly at: Vec; readonly color: number }): void {
  const ids = Array.from({ length: rows + 1 }, (_, row) =>
    Array.from({ length: columns + 1 }, (__, column) => {
      const { at, color } = pointAt((column / columns) * 2 - 1, row / rows);
      return sculptor.vertex(at, [0, 1, 0], color);
    }),
  );
  for (let row = 0; row < rows; row += 1) {
    for (let column = 0; column < columns; column += 1) {
      const [a, b, c, d] = [ids[row]![column]!, ids[row]![column + 1]!, ids[row + 1]![column + 1]!, ids[row + 1]![column]!];
      sculptor.triangle(a, d, c);
      sculptor.triangle(a, c, b);
    }
  }
}

function layShade(sculptor: Sculptor, length: number, halfWidth: number): void {
  const corner = Math.min(SHADE_CORNER, halfWidth);
  const inner = corner * 0.1;
  const around = CORNER_STEPS * 4;
  const rings = SHADE_RINGS.map((t) =>
    Array.from({ length: around }, (_, i) => {
      const quarter = Math.floor(i / CORNER_STEPS);
      const angle = ((quarter + (i % CORNER_STEPS) / (CORNER_STEPS - 1)) * Math.PI) / 2;
      const reach = mix(inner, corner + SHADE_SPREAD, t);
      const x = (quarter === 0 || quarter === 3 ? 1 : -1) * (halfWidth - corner) + Math.cos(angle) * reach;
      const z = (quarter < 2 ? 1 : -1) * (length / 2 - corner) + Math.sin(angle) * reach;
      return sculptor.vertex([x, 0, z], [0, 1, 0], blend(0xffffff, 0, t * t * (3 - 2 * t)));
    }),
  );
  for (let i = 2; i < around; i += 1) sculptor.triangle(rings[0]![0]!, rings[0]![i]!, rings[0]![i - 1]!);
  for (const [k, ring] of rings.slice(1).entries()) {
    ring.forEach((far, i) => {
      const next = (i + 1) % around;
      sculptor.triangle(rings[k]![i]!, rings[k]![next]!, ring[next]!);
      sculptor.triangle(rings[k]![i]!, ring[next]!, far);
    });
  }
}

function carveGround(length: number, halfWidth: number): PackedGeometry {
  const sculptor = new Sculptor();
  layShade(sculptor, length, halfWidth);
  sculptor.code = GLOW_CODE;
  layGrid(sculptor, 10, 10, (across, along) => {
    const strength = Math.min(1, along * 5) * (1 - along) ** 1.4 * Math.max(0, Math.cos(across * Math.PI * 0.5)) * (0.7 + 0.3 * Math.abs(Math.sin(across * Math.PI)));
    return { at: [across * (halfWidth + 0.1 + along * 1.5), 0.004, length / 2 + 0.15 + along * BEAM_LENGTH], color: blend(0, BEAM_COLOR, strength) };
  });
  return sculptor.build();
}

function carveModel(name: string, { length, halfWidth }: { readonly length: number; readonly halfWidth: number }, carve: (isFar: boolean) => CarvedCar): [string, PackedGeometry][] {
  const near = carve(false);
  return [[name, near.body.build()], [name + GLAZING, near.glass.build()], [name + GROUND, carveGround(length, halfWidth)], [name + FAR, carve(true).body.build()]];
}

const SIGNAL_GLASS = [["stop", 0xff4a3a, 0x5a2430], ["clear", 0xffb52e, 0x5c4526], ["go", 0x4fe08a, 0x1f4a40]] as const;

function carveSignalLamps(lit: keyof typeof SIGNAL_LAMPS): PackedGeometry {
  const a = new Carver(46, 0);
  for (const [k, [phase, bright, dark]] of SIGNAL_GLASS.entries()) {
    a.cylinder(0.1, 0.05, [0, -0.22, 2.99 - k * 0.28], phase === lit ? bright : dark, 0.01, 14, { turn: [Math.PI / 2, 0, 0], glow: phase === lit });
  }
  return a.build();
}

export function carveFleet(): [string, PackedGeometry][] {
  const wheels = WHEEL_STYLES.map((style): [string, PackedGeometry] => {
    const a = new Carver(33, 0.2);
    carveWheel(a, style);
    return [WHEEL + style, a.build()];
  });
  const riders = (Object.keys(TWO_WHEELERS) as TwoWheelerName[]).flatMap((name): [string, PackedGeometry][] => [
    [name, carveTwoWheeler(name, false).build()],
    [name + FAR, carveTwoWheeler(name, true).build()],
    [name + GROUND, carveGround(TWO_WHEELERS[name].length, TWO_WHEELERS[name].halfWidth * 0.6)],
  ]);
  const legs = carveLegs().map(([name, leg]): [string, PackedGeometry] => [name, leg.build()]);
  return [...CARS.flatMap((name) => carveModel(name, FLEET[name], (isFar) => carveCar(name, isFar))), ...carveModel(TRAM, TRAM_SECTION, (isFar) => carveTramSection(isFar, false)), ...carveModel(TRAM_TAIL, TRAM_SECTION, (isFar) => carveTramSection(isFar, true)), ...CARS.map((name): [string, PackedGeometry] => [name + DRIVER, carveDriverOf(name).build()]), ...riders, ...legs, ...carvePorter(carveGround(0.34, 0.16)), [TRAM_DOOR, carveTramDoor().build()], ...(Object.keys(SIGNAL_LAMPS) as (keyof typeof SIGNAL_LAMPS)[]).map((phase): [string, PackedGeometry] => [SIGNAL_LAMPS[phase], carveSignalLamps(phase)]), ...wheels];
}
