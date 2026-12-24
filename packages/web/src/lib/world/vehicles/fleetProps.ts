import type { PackedGeometry } from "../kitFormat.ts";
import { Carver } from "../carver.ts";
import { blend, GLOW_CODE, LAMP_CODES, Sculptor, type Vec } from "../sculptor.ts";
import { CARS, DRIVER, FAR, FLEET, GLAZING, GROUND, SIGNAL_LAMPS, TRAM, TRAM_DOOR, TRAM_SECTION, TRAM_TAIL, TWO_WHEELERS, type TwoWheelerName, WHEEL, WHEEL_STYLES } from "./catalog.ts";
import { type CarvedCar, carveCar, carveDriverOf } from "./cars.ts";
import { carvePorter } from "./porter.ts";
import { carveTramDoor, carveTramSection } from "./tram.ts";
import { carveWheel } from "./trim.ts";
import { carveLegs, carveTwoWheeler } from "./twoWheelers.ts";

const BEAM_LENGTH = 8.5;
const BEAM_COLOR = 0xe8c98a;
const SHADE_SPREAD = 0.28;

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

function carveGround(length: number, halfWidth: number): PackedGeometry {
  const sculptor = new Sculptor();
  const [reachX, reachZ] = [halfWidth + SHADE_SPREAD, length / 2 + SHADE_SPREAD];
  layGrid(sculptor, 8, 6, (across, along) => {
    const [x, z] = [across * reachX, (along * 2 - 1) * reachZ];
    const inside = Math.min(reachX - Math.abs(x), reachZ - Math.abs(z)) / (SHADE_SPREAD * 2);
    return { at: [x, 0, z], color: blend(0, 0xffffff, Math.min(1, inside)) };
  });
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

function carveSignalLamps(): PackedGeometry {
  const a = new Carver(46, 0);
  const lamps = [[0xff5a4a, LAMP_CODES.brake], [0xffc04a, LAMP_CODES.left], [0x5ce08a, LAMP_CODES.right]] as const;
  for (const [k, [color, code]] of lamps.entries()) a.cylinder(0.1, 0.05, [0, -0.22, 2.99 - k * 0.28], color, 0.01, 14, { turn: [Math.PI / 2, 0, 0], code });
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
  return [...CARS.flatMap((name) => carveModel(name, FLEET[name], (isFar) => carveCar(name, isFar))), ...carveModel(TRAM, TRAM_SECTION, (isFar) => carveTramSection(isFar, false)), ...carveModel(TRAM_TAIL, TRAM_SECTION, (isFar) => carveTramSection(isFar, true)), ...CARS.map((name): [string, PackedGeometry] => [name + DRIVER, carveDriverOf(name).build()]), ...riders, ...legs, ...carvePorter(carveGround(0.34, 0.16)), [TRAM_DOOR, carveTramDoor().build()], [SIGNAL_LAMPS, carveSignalLamps()], ...wheels];
}
