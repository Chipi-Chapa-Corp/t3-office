import { encodeLook, lookOfIdentity } from "@t3-office/protocol";
import * as THREE from "three";
import type { Crowd, Person } from "../people/crowd.ts";
import { Keeper } from "./keeper.ts";
import type { Stance } from "./plan.ts";
import type { Shop } from "./shopPlan.ts";
import type { Shops } from "./shops.ts";

const SEEN_WITHIN = 13;

interface Employee {
  readonly keeper: Keeper;
  readonly person: Person;
}

export class Shopkeepers {
  readonly #scene: THREE.Scene;
  readonly #staff = new Map<Shop, Employee>();

  constructor(scene: THREE.Scene) {
    this.#scene = scene;
  }

  step(shops: Shops, crowd: Crowd, people: readonly THREE.Vector3[], focus: THREE.Vector3, seconds: number, dt: number): void {
    for (const shop of this.#staff.keys()) if (!shops.list.includes(shop)) this.#dismiss(shop);
    for (const [i, shop] of shops.list.entries()) {
      if (Math.hypot(shop.x - focus.x, shop.z - focus.z) > SEEN_WITHIN) {
        this.#dismiss(shop);
        continue;
      }
      const { keeper, person } = this.#staff.get(shop) ?? this.#employ(shop, shops.posts[i]!, crowd);
      const { yaw, headYaw, headPitch, right, left } = keeper.step(people.filter(({ x, z }) => shops.roomAt(x, z) === shop), seconds, dt);
      const { body, head, rightArm, rightElbow, leftArm, leftElbow } = person.skeleton;
      body.rotation.y = yaw;
      head.rotation.set(headPitch, headYaw, 0, "YXZ");
      rightArm.rotation.set(right[0], 0, -right[1]);
      rightElbow.rotation.x = right[2];
      [leftArm.rotation.x, leftElbow.rotation.x] = left;
    }
  }

  dispose(): void {
    for (const shop of this.#staff.keys()) this.#dismiss(shop);
  }

  #employ(shop: Shop, post: Stance, crowd: Crowd): Employee {
    const { trade, building } = shop;
    const person = crowd.enter(encodeLook(lookOfIdentity(`${trade}:${building.seed}`)), () => undefined);
    person.skeleton.root.position.set(post.x, shop.y, post.z);
    this.#scene.add(person.skeleton.root);
    const employee = { keeper: new Keeper(post, (building.seed % 97) * 0.7), person };
    this.#staff.set(shop, employee);
    return employee;
  }

  #dismiss(shop: Shop): void {
    const employee = this.#staff.get(shop);
    if (!employee) return;
    this.#staff.delete(shop);
    this.#scene.remove(employee.person.skeleton.root);
    employee.person.leave();
  }
}
