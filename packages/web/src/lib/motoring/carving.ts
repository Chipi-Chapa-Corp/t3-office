import { Carver } from "../world/carver.ts";
import { joinKits, type PackedGeometry, type PackedKit, packModel } from "../world/kitFormat.ts";
import { CHROME, DARK } from "../world/vehicles/bodyPlan.ts";
import { WHEEL_STYLES } from "../world/vehicles/catalog.ts";
import { carveGround } from "../world/vehicles/fleetProps.ts";
import { carveWheel } from "../world/vehicles/trim.ts";
import { MODELS, type ModelName } from "./models.ts";
import { WALNUT } from "./interior.ts";
import { PARTS } from "./parts.ts";
import { carvePickup } from "./pickup.ts";
import { carveRiviera } from "./riviera.ts";
import { carveSpider } from "./spider.ts";
import { carveWoody } from "./woody.ts";

export interface CarvedMotor {
  readonly body: Carver;
  readonly glass: Carver;
  readonly doors: readonly Carver[];
}

const CARVERS: Readonly<Record<ModelName, (isFar: boolean) => CarvedMotor>> = { spider: carveSpider, riviera: carveRiviera, woody: carveWoody, pickup: carvePickup };

function carveHelm(radius: number): Carver {
  const a = new Carver(62, 0.2);
  a.ring(radius, 0.0135, [0, 0, 0], WALNUT.color, 36, 8);
  for (const turn of [0, 1.8, -1.8]) {
    const [sin, cos] = [Math.sin(turn), Math.cos(turn)];
    a.tube([[sin * 0.03, cos * 0.03, -0.028], [sin * radius * 0.55, cos * radius * 0.55, -0.02], [sin * radius * 0.96, cos * radius * 0.96, 0]], 0.0085, CHROME.color, 6, { code: CHROME.code });
  }
  a.cylinder(0.042, 0.03, [0, 0, -0.03], DARK.color, 0.01, 18);
  a.cylinder(0.03, 0.012, [0, 0, -0.004], CHROME.color, 0.005, 18, { code: CHROME.code });
  return a;
}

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
      [name + PARTS.helm, carveHelm(MODELS[name].helm.radius).build()],
    ];
  });
  const wheels = WHEEL_STYLES.map((style): [string, PackedGeometry] => {
    const a = new Carver(33, 0.2);
    carveWheel(a, style);
    return [PARTS.wheel + style, a.build()];
  });
  return joinKits([...motors, ...wheels, [PARTS.needle, carveNeedle().build()] as const, [PARTS.ground, carveGround()] as const].map(([name, geometry]) => packModel(name, geometry)));
}
