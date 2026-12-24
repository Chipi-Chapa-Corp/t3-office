import { WORLD_SCALE } from "@t3-office/protocol";
import { resolveCircleCollisions } from "../../collisions.ts";
import { PLAYER_COLLISION_RADIUS } from "../../playerMotion.ts";
import { Roofs, RoofWalk, type Vehicle } from "../vehicles/roofWalk.ts";
import { collideProps } from "../solids.ts";
import type { Spot } from "../townPlan.ts";

export const FRAME = 1 / 60;
const GRAVITY = 20.5;
const JUMP = 6.2;
const HASTENS = 0.2;

export type Car = { -readonly [Key in keyof Vehicle]: Vehicle[Key] };

export const parkCar = (asset: string, more: Partial<Vehicle> = {}): Car => ({
  id: `trip-${asset}`, asset, isAway: false, crew: null, tint: 0, steer: 0, travelled: 0, doors: 0, lights: 0, x: 3, y: 0, z: -2, yaw: 0.7, pitch: 0, roll: 0, speed: 0, moved: [0, 0], ...more,
});

export function rollOn(car: Car): void {
  car.moved = [Math.sin(car.yaw) * car.speed * FRAME, Math.cos(car.yaw) * car.speed * FRAME];
  car.x += car.moved[0];
  car.z += car.moved[1];
}

export class Jumper {
  readonly walk = new RoofWalk();
  velocity: Spot = [0, 0];
  rise = 0;
  furthestPush = 0;

  constructor(readonly roofs: Roofs, readonly cars: readonly Car[], public at: Spot, public feet = 0) {}

  get isGrounded(): boolean {
    return this.rise === 0;
  }

  jump(): void {
    this.rise = JUMP;
  }

  step(run: Spot, drive = () => this.cars.forEach(rollOn)): void {
    const { walk, roofs } = this;
    const inTheWay = this.cars.filter((car) => car !== walk.vehicle && !roofs.isStoodUpTo(car, this.feet));
    const colliders = collideProps(inTheWay.map(({ asset, x, y, z, yaw }) => ({ asset, x, y, z, rotY: yaw, scale: 1 })));
    this.velocity = [this.velocity[0] + (run[0] - this.velocity[0]) * HASTENS, this.velocity[1] + (run[1] - this.velocity[1]) * HASTENS];
    const [toX, toZ] = [this.at[0] + this.velocity[0] * FRAME, this.at[1] + this.velocity[1] * FRAME];
    const pushed = resolveCircleCollisions(toX / WORLD_SCALE, toZ / WORLD_SCALE, PLAYER_COLLISION_RADIUS, colliders, this.feet);
    this.at = roofs.keepOut([pushed.x * WORLD_SCALE, pushed.y * WORLD_SCALE], this.feet, walk.vehicle);
    const [keptX, keptZ] = walk.settle(roofs.under(this.at, this.feet, walk.vehicle));
    this.velocity = [this.velocity[0] + keptX, this.velocity[1] + keptZ];
    drive();
    const [fromX, fromZ] = this.at;
    const carried = walk.carry(roofs, this.feet, this.isGrounded, FRAME);
    if (carried) {
      this.at = carried.at;
      this.furthestPush = Math.max(this.furthestPush, Math.hypot(this.at[0] - fromX - carried.moved[0], this.at[1] - fromZ - carried.moved[1]));
    }
    const ground = this.groundIn(walk.vehicle);
    if (this.rise > 0 || this.feet > ground + 0.02) {
      this.rise -= GRAVITY * FRAME;
      this.feet += this.rise * FRAME;
    }
    if (this.feet <= ground || this.rise === 0) [this.feet, this.rise] = [ground, 0];
  }

  groundIn(vehicle: Vehicle | null): number {
    return this.roofs.under(this.at, this.feet, vehicle)?.height ?? 0;
  }
}
