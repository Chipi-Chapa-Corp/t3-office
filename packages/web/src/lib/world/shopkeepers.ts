import { encodeLook, LOOK_OPTIONS, type Look, lookOfShopkeeper } from "@t3-office/protocol";
import * as THREE from "three";
import type { Bystander } from "../people/bystanders.ts";
import type { Crowd, Person } from "../people/crowd.ts";
import type { Hall } from "./halls.ts";
import { Keeper } from "./keeper.ts";
import type { Stance } from "./plan.ts";
import type { Shop } from "./shopPlan.ts";
import type { OpenShops } from "./openShops.ts";

const SEEN_WITHIN = 13;

interface Employee {
  readonly keeper: Keeper;
  readonly person: Person;
}

function clothLike(paint: number): Look["outerColor"] {
  const toneOf = (color: number) => new THREE.Vector3().setFromColor(new THREE.Color(color));
  const wanted = toneOf(paint);
  const missedBy = (cloth: number) => toneOf(cloth).distanceTo(wanted);
  return LOOK_OPTIONS.outerColor.reduce((best, cloth) => (missedBy(cloth) < missedBy(best) ? cloth : best));
}

export class Shopkeepers {
  readonly #staff = new Map<Shop | Hall, Employee>();

  step(shops: OpenShops, crowd: Crowd, people: readonly THREE.Vector3[], focus: THREE.Vector3, seconds: number, dt: number): void {
    const staffed: readonly (Shop | Hall)[] = [...shops.list, ...shops.halls];
    for (const shop of this.#staff.keys()) if (!staffed.includes(shop)) this.#dismiss(shop);
    for (const shop of staffed) {
      const post = shops.postIn(shop);
      if (!post || Math.hypot(shop.x - focus.x, shop.z - focus.z) > SEEN_WITHIN) {
        this.#dismiss(shop);
        continue;
      }
      const { keeper, person } = this.#staff.get(shop) ?? this.#employ(shop, post, crowd);
      const idle = keeper.step(people.filter(({ x, y, z }) => shops.premisesAt(x, z, y) === shop), seconds, dt);
      const direction = shops.venues.livingIn(shop)?.direction;
      const { headYaw, headPitch, isWaving, right, left } = direction?.pose ?? idle;
      const { x, y, z } = direction?.spot ?? post;
      const { root, body, head, rightArm, rightElbow, leftArm, leftElbow } = person.skeleton;
      person.isWaving = isWaving;
      root.position.set(x, y, z);
      body.rotation.y = direction?.spot.rotY ?? idle.yaw;
      head.rotation.set(headPitch, headYaw, 0, "YXZ");
      rightArm.rotation.set(right[0], 0, -right[1]);
      rightElbow.rotation.x = right[2];
      [leftArm.rotation.x, leftElbow.rotation.x] = left;
      root.updateMatrixWorld(true);
      direction?.bend(person.skeleton);
    }
  }

  *present(): Iterable<Bystander> {
    for (const { person: { skeleton: { root, body } } } of this.#staff.values()) yield { id: null, at: root.position, yaw: body.rotation.y };
  }

  dispose(): void {
    for (const shop of this.#staff.keys()) this.#dismiss(shop);
  }

  #employ(shop: Shop | Hall, post: Stance, crowd: Crowd): Employee {
    const { trade, building, decor } = shop;
    const person = crowd.enter(encodeLook(lookOfShopkeeper(`${trade}:${building.seed}`, clothLike(decor.paint))), () => undefined);
    person.skeleton.root.position.set(post.x, shop.y, post.z);
    const employee = { keeper: new Keeper(post, (building.seed % 97) * 0.7), person };
    this.#staff.set(shop, employee);
    return employee;
  }

  #dismiss(shop: Shop | Hall): void {
    const employee = this.#staff.get(shop);
    if (!employee) return;
    this.#staff.delete(shop);
    employee.person.leave();
  }
}
