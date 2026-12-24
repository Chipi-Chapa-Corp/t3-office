import * as THREE from "three";
import { encodeLook, LOOK_OPTIONS, lookOfShopkeeper } from "@t3-office/protocol";
import { Crowd } from "../../../people/crowd.ts";
import { orderFigure } from "../../../people/figures.ts";
import { orderKit } from "../../../world/kit.ts";
import { cutawayUniforms } from "../../../world/cutaway.ts";
import { KitBatch } from "../../../world/kitBatch.ts";
import { joinKits, packModel } from "../../../world/kitFormat.ts";
import { Kit } from "../../../world/kitMesh.ts";
import type { Placement } from "../../../world/plan.ts";
import { ballAt, rollBall } from "../ballRun.ts";
import { placeEscalator, stepsAt } from "../escalator.ts";
import { placeFronts } from "../mallFronts.ts";
import { placeFurniture } from "../mallFurniture.ts";
import { glazeMall } from "../mallGlass.ts";
import { ESCALATORS, LIFT, MALL, UNITS } from "../mallPlan.ts";
import { MALL_PROPS } from "../mallProps.ts";

interface Lab {
  readonly scene: THREE.Scene;
  readonly camera: THREE.PerspectiveCamera;
}

export const AT = { x: 400, z: 0 } as const;
const shift = (p: Placement): Placement => ({ ...p, x: p.x + AT.x, z: p.z + AT.z, isShadowless: true });
const whole = (asset: string): Placement => ({ asset, x: 0, y: 0, z: 0, rotY: 0, scale: 1 });

const GUESTS: Readonly<Record<string, readonly string[]>> = {
  STRIDE: ["shelf_curios"],
  "SEVEN NOTES": ["shelf_jars", "shelf_bottles", "apothecary"],
  FLOWERS: ["flower_steps", "window_plants"],
  ECHO: ["arcade_row"],
  BOOKS: ["shelf_books"],
  OH: ["shelf_curios", "shelf_tins"],
  CLOTHES: ["shelf_curios", "sleeve_wall"],
  PHOTO: ["mirror_station"],
  TOYS: ["shelf_toys"],
  "FOOD COURT": ["pizza_oven", "menu_board", "shelf_bottles"],
  ARCADE: ["arcade_row", "claw_machine"],
  "BALL WORKSHOP": ["shelf_curios", "shelf_tins"],
};

function guests(): Placement[] {
  return UNITS.flatMap(({ name, quad: { x0, x1, z0, z1 }, opens, level }) => {
    const [isFront, list] = [opens === "front", GUESTS[name]!];
    const long = isFront ? x1 - x0 : z1 - z0;
    const count = Math.floor((long - 0.6) / 1.4);
    return Array.from({ length: count }, (_, i): Placement => {
      const at = ((i + 0.5) / count - 0.5) * long;
      const base = { asset: list[i % list.length]!, y: level * MALL.storey, scale: 1, tint: 0xb98a5a };
      if (isFront) return { ...base, x: (x0 + x1) / 2 + at, z: z0 + 0.35, rotY: 0 };
      const isRight = opens === "left";
      return { ...base, x: isRight ? x1 - 3.6 : x0 + 3.6, z: (z0 + z1) / 2 + at, rotY: isRight ? -Math.PI / 2 : Math.PI / 2 };
    });
  });
}

const VISITORS: readonly (readonly [number, number, number, number])[] = [
  [-1.6, 0, -4.6, 3.1], [-0.8, 0, -4.9, 3.4], [3.1, 0, -14.1, -2], [8.2, 0, -13.2, 1.5], [-7.6, 0, -12.6, -1.6], [2, 0, -2.2, 0.2],
  [-8.4, 4, -9.5, 1.5], [8, 4, -14.2, -1.6], [0.5, 8, -9.7, 3.1], [-0.6, 8, -9.8, 2.8], [8.1, 8, -7.4, -1.5], [12.9, 8, -11.6, 0.4], [-7.6, 8, -20.2, 1.2],
];

function invite(scene: THREE.Scene): Crowd {
  const crowd = new Crowd(orderFigure);
  VISITORS.forEach(([x, y, z, yaw], i) => {
    const { root, body, leftArm, rightArm } = crowd.enter(encodeLook(lookOfShopkeeper(`mall:${i * 7}`, LOOK_OPTIONS.outerColor[(i * 5) % LOOK_OPTIONS.outerColor.length]!)), () => undefined).skeleton;
    root.position.set(AT.x + x, y, AT.z + z);
    body.rotation.y = yaw;
    [leftArm.rotation.x, rightArm.rotation.x] = [i % 3 ? 0.1 : -0.7, i % 2 ? -0.12 : 0.1];
    root.updateMatrixWorld(true);
  });
  scene.add(crowd.mesh);
  return crowd;
}

export async function raiseMall({ scene, camera }: Lab): Promise<string> {
  const started = performance.now();
  const models = Object.entries(MALL_PROPS).map(([name, make]) => packModel(name, make().build()));
  const kit = new Kit(joinKits(models));
  const carved = performance.now() - started;
  const run = rollBall();
  const still = [...[0, 1, 2].flatMap((i) => [`mall_storey_${i}`, `mall_trim_${i}`]), "mall_deck", "mall_vault", "ball_track", "ball_basin", "ball_hopper"].map(whole);
  const lift = { x: 0, z: (LIFT.car.z0 + LIFT.car.z1) / 2, rotY: Math.PI, scale: 1 } as const;
  const fixed = [...still, ...placeFronts(), ...placeFurniture(false), ...ESCALATORS.map(placeEscalator), { ...lift, asset: "lift_shaft", y: 0 }];
  const balls = [0, 6.5, 17, 27, 33, 44, 52].map((offset, i) => ({ offset, tint: [0xe85a3c, 0xf2c14a, 0x4fa3b5, 0xf3ead8, 0x7d5aa8, 0x5f9a6a, 0xd97a94][i]! }));
  const movers = (clock: number): Placement[] => [
    ...stepsAt(clock),
    { ...lift, asset: "lift_car", y: MALL.storey * Math.min(2, Math.max(0, Math.sin(clock * 0.25) * 1.4 + 1)) },
    ...balls.map(({ offset, tint }): Placement => {
      const [x, y, z] = ballAt(run, (clock + offset) % run.seconds)!;
      return { asset: "run_ball", x, y, z, rotY: 0, scale: 1, tint };
    }),
  ];
  const hall = new KitBatch(kit, fixed.map(shift), "shop");
  const moving = new KitBatch(kit, movers(0).map(shift), "shop");
  const townKit = await orderKit();
  const plants = new KitBatch(townKit, placeFurniture(true).map(shift), "street");
  const goods = new KitBatch(townKit, guests().map(shift), "shop");
  const glass = glazeMall();
  glass.position.set(AT.x, 0, AT.z);
  const { value: peek } = cutawayUniforms.uPeek;
  peek.set = (x, y, z) => THREE.Vector4.prototype.set.call(peek, x, y, z, 0.01) as THREE.Vector4;
  const style = document.createElement("style");
  style.textContent = "body * { visibility: hidden !important } canvas { visibility: visible !important }";
  document.head.append(style);
  const crowd = invite(scene);
  const root = new THREE.Group();
  root.add(hall.root, moving.root, plants.root, goods.root, glass);
  scene.add(root);
  root.updateMatrixWorld(true);
  const page = window as unknown as { __eye: readonly [number, number, number, number, number, number, number] | null };
  const look = camera.lookAt.bind(camera);
  const target = new THREE.Vector3();
  camera.lookAt = ((spot: THREE.Vector3) => {
    movers(performance.now() / 1000).map(shift).forEach((p, i) => moving.move(i, p));
    crowd.update(1 / 60);
    if (!page.__eye) return look(spot);
    const [x, y, z, tx, ty, tz, fov] = page.__eye;
    camera.position.set(AT.x + x, y, AT.z + z);
    look(target.set(AT.x + tx, ty, AT.z + tz));
    camera.fov = fov;
    camera.updateProjectionMatrix();
  }) as typeof camera.lookAt;
  const corners = models.map(({ models: [model], index }) => [model!.name, index.length] as const).sort((a, b) => b[1] - a[1]);
  return `carved in ${Math.round(carved)} ms, ${corners.reduce((sum, [, n]) => sum + n, 0)} corners: ${corners.slice(0, 16).map(([name, n]) => `${name} ${n}`).join(", ")}`;
}
