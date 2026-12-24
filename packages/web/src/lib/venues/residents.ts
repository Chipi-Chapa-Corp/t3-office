import { encodeLook } from "@t3-office/protocol";
import * as THREE from "three";
import { createGait, hangArms, planArmSwing, turnToward } from "../gait3d.ts";
import { SIDES } from "../people/anatomy.ts";
import type { Bystander } from "../people/bystanders.ts";
import type { Crowd, Person } from "../people/crowd.ts";
import { Seating } from "../people/seating.ts";
import { bearerBodyOf, gaitBodyOf } from "../people/skeleton.ts";
import { bendLegs, lowerOnto } from "../sitting3d.ts";
import { STILL } from "../world/sways.ts";
import type { LivingVenue } from "./livingVenue.ts";
import type { Errand } from "./venue.ts";
import type { Ways } from "./ways.ts";

const PACE = 1.15;
const CALMLY = 0.4;
const JOINTS_FOLLOW = 12;
const SEEN_FROM_OTHER_STOREYS = 2;
const LOOKS = { walking: 0.45, freely: 1 } as const;

class Resident {
  readonly person: Person;
  readonly #root = new THREE.Group();
  readonly #walker = new THREE.Vector3();
  readonly #seating = new Seating();
  readonly #gait;
  readonly #body;
  #errand: Errand;
  #way: THREE.Vector3[] = [];
  #yaw: number;

  constructor(living: LivingVenue, readonly look: string, errand: Errand, crowd: Crowd) {
    this.person = crowd.enter(look, () => undefined);
    const { skeleton } = this.person;
    this.#root.add(skeleton.root);
    this.#errand = errand;
    this.#yaw = living.facing(errand.turn);
    this.#root.position.copy(this.#walker.copy(living.floorAt(errand.at)));
    this.#root.updateMatrixWorld(true);
    const gaitBody = gaitBodyOf(this.#root, skeleton);
    this.#body = bearerBodyOf(gaitBody, skeleton);
    this.#gait = createGait(gaitBody);
  }

  step(living: LivingVenue, ways: Ways, errand: Errand, focus: THREE.Vector3, clock: number, dt: number): void {
    const { position } = this.#root;
    if (errand.at.some((value, axis) => value !== this.#errand.at[axis])) this.#way = ways.between(living.spotOf(position), [errand.at[0], errand.at[2]]).map(([across, out]) => living.floorAt([across, 0, out]));
    this.#errand = errand;
    this.person.wear(this.look, false, !errand.isGoingOut);
    const { x, z } = position;
    this.#walkOn(dt);
    const hasArrived = this.#way.length === 0;
    const { at, turn, posture, hands } = errand;
    const facing = living.facing(turn);
    const spot = living.floorAt(at);
    const chair = hasArrived && posture ? { floor: spot.y, height: at[1], posture, x: spot.x, z: spot.z, yaw: facing } : null;
    const isLed = this.#seating.move(position, this.#walker, chair, false, this.#yaw, this.#body, chair && !this.#seating.isDown ? dt * CALMLY : dt);
    if (!isLed) position.copy(this.#walker);
    if (this.#seating.isDown) this.#walker.copy(position);
    const [dx, dz] = [position.x - x, position.z - z];
    const isWalking = !this.#seating.isDown && Math.hypot(dx, dz) > 0.3 * dt;
    this.#yaw = turnToward(this.#yaw, this.#seating.yaw ?? (isWalking ? Math.atan2(dx, dz) : facing), dt);
    this.person.isWaving = hasArrived && hands !== null && hands.isWaving;
    this.#pose(hasArrived && !isWalking ? hands : null, isWalking, clock, dt);
    this.#root.visible = !(hasArrived && errand.isGoingOut) && Math.abs(focus.y - spot.y) < SEEN_FROM_OTHER_STOREYS;
    this.#root.updateMatrixWorld(true);
  }

  get standing(): Bystander | null {
    return this.#root.visible && !this.#seating.isDown ? { id: null, at: this.#root.position, yaw: this.#yaw } : null;
  }

  #walkOn(dt: number): void {
    const next = this.#way[0];
    if (!next || this.#seating.isDown) return;
    const step = PACE * dt;
    if (this.#walker.distanceTo(next) <= step) this.#walker.copy(this.#way.shift()!);
    else this.#walker.add(next.clone().sub(this.#walker).setLength(step));
  }

  #pose(hands: Errand["hands"], isWalking: boolean, clock: number, dt: number): void {
    const { skeleton, expression } = this.person;
    const { body: pivot } = skeleton;
    const seat = this.#seating.seatedOn(this.#body);
    const follow = Math.min(1, dt * JOINTS_FOLLOW);
    const turnTo = ({ rotation }: THREE.Object3D, x: number, z = 0) => rotation.set(rotation.x + (x - rotation.x) * follow, 0, rotation.z + (z - rotation.z) * follow);
    pivot.rotation.set(0, this.#yaw, 0);
    pivot.position.set(0, 0, 0);
    let leftLead = 0;
    let running = 0;
    if (seat) {
      this.#gait.release();
      lowerOnto(seat, skeleton, this.#yaw, STILL);
      const { leg, knee } = bendLegs(seat, STILL);
      for (const { hip, knee: joint } of this.#body.legs) {
        turnTo(hip, leg);
        turnTo(joint, knee);
      }
    } else ({ leftLead, running } = this.#gait.step(dt, true));
    const arms = (() => {
      if (isWalking) return SIDES.map((side) => ({ ...planArmSwing(-side * leftLead, running), spread: 0 }));
      if (hands) return [{ arm: hands.left[0], spread: 0, elbow: hands.left[1] }, { arm: hands.right[0], spread: hands.right[1], elbow: hands.right[2] }];
      return seat ? SIDES.map(() => ({ arm: seat.posture.arm, spread: 0, elbow: seat.posture.elbow })) : hangArms(clock);
    })();
    this.#body.arms.forEach(({ shoulder, elbow }, i) => {
      turnTo(shoulder, arms[i]!.arm, arms[i]!.spread);
      turnTo(elbow, arms[i]!.elbow);
    });
    this.#root.updateMatrixWorld(true);
    this.#seating.bend(this.#body, this.#yaw, STILL, dt);
    const isLyingDown = seat !== null && seat.posture.back < -1;
    this.person.isAsleep = isLyingDown;
    expression.turnHead(dt, isLyingDown ? 0 : isWalking ? LOOKS.walking : LOOKS.freely, { turn: Math.sin(clock * 0.9) * 0.1, tilt: hands?.headPitch ?? 0 }, 0);
  }
}

export class Residents {
  readonly #home = new Map<LivingVenue, Resident>();

  step(homes: readonly LivingVenue[], crowd: Crowd, focus: THREE.Vector3, clock: number, dt: number): void {
    for (const [living, { person }] of this.#home) {
      if (homes.includes(living)) continue;
      person.leave();
      this.#home.delete(living);
    }
    for (const living of homes) {
      const { tenant, errand } = living;
      if (!tenant || !errand) continue;
      const known = this.#home.get(living) ?? new Resident(living, encodeLook(tenant.resident.look), errand, crowd);
      this.#home.set(living, known);
      known.step(living, tenant.ways, errand, focus, clock, dt);
    }
  }

  *present(): Iterable<Bystander> {
    for (const { standing } of this.#home.values()) if (standing) yield standing;
  }

  dispose(): void {
    for (const { person } of this.#home.values()) person.leave();
    this.#home.clear();
  }
}
