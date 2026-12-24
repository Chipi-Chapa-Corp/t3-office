import * as THREE from "three";
import { cloneModel, tintNamedMaterial } from "../modelLoader.ts";
import { Keeper } from "./keeper.ts";
import type { Shop } from "./shopPlan.ts";
import type { Shops } from "./shops.ts";

const SEEN_WITHIN = 13;
const SCALE = 1.12;
const APRONS = [0x2f5d58, 0x8c4a3f, 0x35507a, 0xb27a35, 0x6d5080, 0x486b3f] as const;

interface Body {
  readonly root: THREE.Object3D;
  readonly pivot: THREE.Object3D;
  readonly head: THREE.Object3D;
  readonly right: readonly [shoulder: THREE.Object3D, elbow: THREE.Object3D];
  readonly left: readonly [shoulder: THREE.Object3D, elbow: THREE.Object3D];
}

interface Employee {
  readonly keeper: Keeper;
  readonly body: Body;
}

function hire({ building }: Shop): Body {
  const root = cloneModel("player", { cloneMaterials: true })!;
  tintNamedMaterial(root, "HoodieMat", APRONS[building.seed % APRONS.length]!);
  root.scale.setScalar(SCALE);
  root.traverse((node) => {
    node.castShadow = false;
  });
  const joint = (name: string) => root.getObjectByName(name)!;
  joint("Mouth").visible = false;
  joint("BodyPivot").rotation.order = "YXZ";
  return {
    root,
    pivot: joint("BodyPivot"),
    head: joint("HeadPivot"),
    right: [joint("RightArmPivot"), joint("RightElbowPivot")],
    left: [joint("LeftArmPivot"), joint("LeftElbowPivot")],
  };
}

export class Shopkeepers {
  readonly #scene: THREE.Scene;
  readonly #staff = new Map<Shop, Employee>();

  constructor(scene: THREE.Scene) {
    this.#scene = scene;
  }

  step(shops: Shops, people: readonly THREE.Vector3[], focus: THREE.Vector3, seconds: number, dt: number): void {
    for (const shop of this.#staff.keys()) if (!shops.list.includes(shop)) this.#dismiss(shop);
    for (const [i, shop] of shops.list.entries()) {
      const isSeen = Math.hypot(shop.x - focus.x, shop.z - focus.z) < SEEN_WITHIN;
      if (!isSeen) {
        this.#dismiss(shop);
        continue;
      }
      const { keeper, body } = this.#staff.get(shop) ?? this.#employ(shop, shops.posts[i]!);
      const pose = keeper.step(people.filter(({ x, z }) => shops.roomAt(x, z) === shop), seconds, dt);
      body.pivot.rotation.y = pose.yaw;
      body.head.rotation.set(pose.headPitch, pose.headYaw, 0, "YXZ");
      const [forward, outward, elbow] = pose.right;
      body.right[0].rotation.set(forward, 0, -outward);
      body.right[1].rotation.x = elbow;
      [body.left[0].rotation.x, body.left[1].rotation.x] = pose.left;
    }
  }

  dispose(): void {
    for (const shop of this.#staff.keys()) this.#dismiss(shop);
  }

  #employ(shop: Shop, post: Shops["posts"][number]): Employee {
    const employee = { keeper: new Keeper(post, (shop.building.seed % 97) * 0.7), body: hire(shop) };
    employee.body.root.position.set(post.x, shop.y, post.z);
    this.#scene.add(employee.body.root);
    this.#staff.set(shop, employee);
    return employee;
  }

  #dismiss(shop: Shop): void {
    const employee = this.#staff.get(shop);
    if (!employee) return;
    this.#staff.delete(shop);
    this.#scene.remove(employee.body.root);
    employee.body.root.traverse((node) => {
      if (node instanceof THREE.Mesh) for (const material of [node.material].flat()) material.dispose();
    });
  }
}
