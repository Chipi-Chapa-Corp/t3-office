import { Carver } from "../world/carver.ts";
import { joinKits, type PackedGeometry, type PackedKit, packModel } from "../world/kitFormat.ts";
import { carveArm, carvePost } from "./gateModels.ts";
import { DARK } from "../world/vehicles/bodyPlan.ts";
import { WHEEL_STYLES } from "../world/vehicles/catalog.ts";
import { carveGround } from "../world/vehicles/fleetProps.ts";
import { carveWheel } from "../world/vehicles/trim.ts";
import { MODELS, type ModelName } from "./models.ts";
import { PARTS } from "./parts.ts";
import { carveDelorean } from "./delorean.ts";
import { carvePickup } from "./pickup.ts";
import { carveCover, carveKey, carveRacer } from "./racer.ts";
import { carveRiviera } from "./riviera.ts";
import { carveScooter } from "./scooter.ts";
import { carveSpider } from "./spider.ts";
import { carveWoody } from "./woody.ts";

export interface CarvedMotor {
  readonly body: Carver;
  readonly glass: Carver;
  readonly doors: readonly Carver[];
  readonly helm: Carver;}

const CARVERS: Readonly<Record<ModelName, (isFar: boolean) => CarvedMotor>> = { spider: carveSpider, riviera: carveRiviera, woody: carveWoody, pickup: carvePickup, scooter: carveScooter, racer: carveRacer, delorean: carveDelorean };

function carveNeedle(): Carver {
  const a = new Carver(63, 0);
  a.box([0.09, 0.82, 0.03], [0, -0.32, 0.27], 0xc0392b, 0);
  a.cylinder(0.13, 0.1, [0, 0, 0.22], DARK.color, 0, 12);
  return a;
}

export function carveMotors(): PackedKit {
  const motors = (Object.keys(MODELS) as ModelName[]).flatMap((name): [string, PackedGeometry][] => {
    const near = CARVERS[name](false);
    return [
      [name, near.body.build()],
      [name + PARTS.glass, near.glass.build()],
      [name + PARTS.far, CARVERS[name](true).body.build()],
      ...near.doors.map((door, i): [string, PackedGeometry] => [name + PARTS.door + i, door.build()]),
      [name + PARTS.helm, near.helm.build()],
    ];
  });
  const wheels = WHEEL_STYLES.map((style): [string, PackedGeometry] => {
    const a = new Carver(33, 0.2);
    carveWheel(a, style);
    return [PARTS.wheel + style, a.build()];
  });
  const clockwork = [["racer" + PARTS.key, carveKey().build()], ["racer" + PARTS.cover, carveCover().build()]] as const;
  return joinKits([...motors, ...wheels, ...clockwork, [PARTS.needle, carveNeedle().build()] as const, [PARTS.ground, carveGround()] as const, [PARTS.gatePost, carvePost().build()] as const, [PARTS.gateArm, carveArm().build()] as const].map(([name, geometry]) => packModel(name, geometry)));
}
