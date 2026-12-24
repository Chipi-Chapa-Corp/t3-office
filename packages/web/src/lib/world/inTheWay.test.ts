import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { Cutaway, type Peek, WHOLE } from "./cutaway.ts";
import { InTheWay, isUnderThePerson } from "./inTheWay.ts";
import { KIT_UNIT } from "./kitFormat.ts";
import type { Building } from "./plan.ts";
import { planShop } from "./shopPlan.ts";

const inUnits = (...metres: readonly [number, number, number]) => metres.map((length) => length / KIT_UNIT) as [number, number, number];
const TRAM = { low: inUnits(-1.2, 0, -5), high: inUnits(1.2, 3.2, 5) };
const FRAME = 1 / 60;
const PERSON = new THREE.Vector3(0, 0, 0);
const BEHIND = new THREE.Vector3(0, 2.2, 7);
const [WITH_THE_CUT, SHOWN, GONE] = [0, WHOLE.unit, WHOLE.unit * (1 + WHOLE.steps)];
const SHOP: Building = { kind: "shop", x: 0, z: 0, rotY: 0, w: 9, d: 8, floors: 3, seed: 5, color: 0xb0654a, wall: "brick", style: "canal", roof: "step", sign: 2, address: null };

function stand(x: number, z: number, yaw = 0): THREE.Matrix4 {
  return new THREE.Matrix4().makeRotationY(yaw).setPosition(x, 0, z);
}

function look(eye = BEHIND, person = PERSON, peek: Peek = "onFoot"): void {
  new Cutaway().update(eye, person, false, null, [], peek, 1);
}

function watch(tram: InTheWay, body: THREE.Matrix4, seconds: number, eye = BEHIND): number[] {
  return Array.from({ length: Math.round(seconds / FRAME) }, () => tram.step(TRAM, body, eye, isUnderThePerson(TRAM, body), FRAME));
}

const after = (body: THREE.Matrix4, eye = BEHIND) => watch(new InTheWay(), body, 0.5, eye).at(-1);

describe("a vehicle between the camera and the person", () => {
  it("goes as a whole and softly, and comes back when it has passed", () => {
    look();
    const tram = new InTheWay();
    const going = watch(tram, stand(0, 4, Math.PI / 2), 0.5);
    expect(new Set(going).size).toBeGreaterThan(8);
    expect(going).toEqual(going.toSorted((a, b) => a - b));
    expect(going.at(-1)).toBe(GONE);
    expect(watch(tram, stand(9, 4, Math.PI / 2), 0.5).at(-1)).toBe(SHOWN);
  });

  it("goes also when the camera is inside it", () => {
    look();
    expect(after(stand(0, 7))).toBe(GONE);
  });

  it("stays whole beside the person, behind them and beside the camera", () => {
    look();
    expect(after(stand(1.6, 0))).toBe(SHOWN);
    expect(after(stand(1.6, 5))).toBe(SHOWN);
    expect(after(stand(0, -1.6, Math.PI / 2))).toBe(SHOWN);
  });

  it("stays whole under a camera that looks over it", () => {
    const above = new THREE.Vector3(0, 30, 12);
    look(above);
    expect(after(stand(0, 6, Math.PI / 2), above)).toBe(SHOWN);
  });

  it("stays whole for eyes that look out of the person's head", () => {
    look(BEHIND, PERSON, "shut");
    expect(after(stand(0, 4, Math.PI / 2))).toBe(SHOWN);
  });

  it("is only cut open for the person who rides in it", () => {
    look();
    expect(after(stand(0, 1))).toBe(WITH_THE_CUT);
  });

  it("does not hide a room that is open to the street", () => {
    const shop = planShop(SHOP);
    const [person, eye] = [new THREE.Vector3(shop.x, shop.y, shop.z), new THREE.Vector3(shop.x, 5, shop.z + 16)];
    new Cutaway().update(eye, person, false, shop, [], "onFoot", 1);
    expect(after(stand(shop.x + 2.5, shop.z + 11), eye)).toBe(GONE);
    expect(after(stand(shop.x + 14, shop.z + 11), eye)).toBe(SHOWN);
  });
});
