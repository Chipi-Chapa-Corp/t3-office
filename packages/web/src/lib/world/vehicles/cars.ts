import { Carver } from "../carver.ts";
import { follow, spot } from "./bodyPlan.ts";
import { type CarName, FLEET } from "./catalog.ts";
import { Coachwork } from "./coachwork.ts";
import type { Design } from "./design.ts";
import { carveDriver } from "./people.ts";
import { estate } from "./estates.ts";
import { ESCARGOT, TEARDROP } from "./roundCars.ts";
import { BAMBINO, COOPER, QUATRELLE } from "./smallCars.ts";
import { carveFarWheel, dashboard, seats, SIDES, steeringWheel, wipers } from "./trim.ts";
import { BAKER, CAMPER } from "./vans.ts";

const DESIGNS: Readonly<Record<CarName, Design>> = {
  car_bambino: BAMBINO,
  car_escargot: ESCARGOT,
  car_cooper: COOPER,
  car_teardrop: TEARDROP,
  car_quatrelle: QUATRELLE,
  car_wagon: estate(false),
  car_taxi: estate(true),
  car_camper: CAMPER,
  car_baker: BAKER,
};

export interface CarvedCar {
  readonly body: Carver;
  readonly glass: Carver;
}

export function carveCar(name: CarName, isFar: boolean): CarvedCar {
  const design = DESIGNS[name];
  const { length, halfWidth, wheels } = FLEET[name];
  const [body, glass] = [new Carver(31, isFar ? 0 : 0.5), new Carver(32, 0)];
  const radius = wheels.radius + design.archGap;
  const arches = [wheels.front, wheels.rear].map(({ at }, i) => ({ at, radius, up: wheels.radius, skirt: i === 1 && design.skirt !== undefined ? design.skirt : Infinity }));
  const shell = new Coachwork(body, glass, { ...design.plan, length, half: halfWidth, arches }, isFar);
  shell.build();
  design.dress(shell, body);
  if (isFar) {
    for (const { at, track } of [wheels.front, wheels.rear]) for (const s of SIDES) carveFarWheel(body, spot(at, s * track, wheels.radius), wheels.radius, wheels.width);
    return { body, glass };
  }
  const { seating, helm, dash } = design;
  seats(body, seating);
  dashboard(body, dash.ahead, follow(design.plan.deck, dash.ahead) + 0.02, dash.half, dash.color);
  steeringWheel(body, helm.ahead, seating.side, helm.up, helm.tilt);
  wipers(shell, body);
  return { body, glass };
}

export function carveDriverOf(name: CarName): Carver {
  const { seating, helm, driver, size } = DESIGNS[name];
  const a = new Carver(38, 0.3);
  carveDriver(a, driver, [seating.rows[0]!, seating.side, seating.hip], [helm.ahead, helm.up], size);
  return a;
}
