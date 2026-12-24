import type { DriveThing, ThingRequest } from "@t3-office/protocol";
import * as THREE from "three";
import type { Skeleton } from "../people/skeleton.ts";
import type { OfficeSoundEngine } from "../soundEngine.ts";
import type { BearerBody } from "../things/bearerBody.ts";
import type { Neighbourhood } from "../world/neighbourhood.ts";
import type { CameraPose, Viewpoint } from "../world/viewpoint.ts";
import { eyeAboard, sitAboard } from "./aboard.ts";
import { Chase } from "./chase.ts";
import { parkMotors } from "./homes.ts";
import type { MotorHome } from "./models.ts";
import type { Motor } from "./motor.ts";
import { MotorSounds } from "./motorSounds.ts";
import { type Knock, Motors, type MotorWorld } from "./motors.ts";
import { MotorStage } from "./motorStage.ts";
import type { MotorStore } from "./motorStore.ts";

const eye = new THREE.Vector3();

export class Motoring {
  readonly motors: Motors;
  readonly stage = new MotorStage();
  readonly chase = new Chase();
  readonly #sounds: MotorSounds;
  readonly #drivers = new Map<Motor, BearerBody>();

  constructor(store: MotorStore, send: (request: ThingRequest | DriveThing) => void, sounds: () => OfficeSoundEngine) {
    this.motors = new Motors(store, send);
    this.#sounds = new MotorSounds(sounds);
  }

  parkAt(place: Neighbourhood): readonly MotorHome[] {
    return parkMotors(place);
  }

  step(world: MotorWorld, pose: CameraPose, viewpoint: Viewpoint): readonly Knock[] {
    const { motors } = this;
    motors.step(world);
    for (const motor of this.#drivers.keys()) if (!world.seated.includes(motor.ticket(0))) this.#drivers.delete(motor);
    const own = world.seat === null ? null : motors.motorOf(world.seat);
    this.chase.follow(own, pose, viewpoint, world.dt);
    this.stage.draw(motors.all, own, motors.gate, viewpoint.position, world.now, world.dt);
    const knocks = motors.takeKnocks();
    this.#sounds.play(motors, knocks);
    return knocks;
  }

  sit(seat: string, skeleton: Skeleton, bearer: BearerBody): void {
    const ticket = this.motors.read(seat);
    if (!ticket) return;
    const { motor, index } = ticket;
    if (index === 0) this.#drivers.set(motor, bearer);
    const isPillion = index > 0 && motor.model.handling.leansIn;
    sitAboard(motor, index, skeleton, bearer, isPillion ? (this.#drivers.get(motor) ?? null) : null);
  }

  eyeIn(seat: string | null): THREE.Vector3 | null {
    const ticket = seat === null ? null : this.motors.read(seat);
    return ticket && eyeAboard(ticket.motor, ticket.index, eye);
  }

  dispose(): void {
    this.stage.dispose();
    this.#sounds.hush();
  }
}
