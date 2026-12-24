import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { CAR_FLIGHT_MS, type Collider, WORLD_SCALE, buildOfficeColliders, distanceToCollider } from "@t3-office/protocol";
import { findImpact, getSlideShare } from "../carHit.ts";
import type { BuiltExteriorWorld } from "../exteriorWorld3d.ts";
import { loadModel } from "../modelLoader.ts";
import { buildOfficeWorld3D, toLayoutX, toLayoutY, toWorldX, toWorldZ } from "../office3dBuilder.ts";
import { PLAYER_COLLISION_RADIUS, movePlayer } from "../playerMotion.ts";
import { buildSkateparkColliders } from "../skatepark3d.ts";
import { Neighbourhood } from "../world/neighbourhood.ts";
import type { VehiclePose } from "../vehicleRide.ts";
import { createMap } from "./testing/officeMap.ts";
import { listModelFiles, stubBrowser } from "./testing/realModels.ts";
import { buildVisibleWorld } from "./testing/visibleWorld.ts";

const GRAVITY = 20.5;
const PERSON = { yaw: 0, speed: 0, halfLength: 0.36 } as const;
const MAP = createMap(3, 3);
const FAR_AWAY = 1e6;

interface Street {
  readonly exterior: BuiltExteriorWorld;
  readonly colliders: readonly Collider[];
}

const STREETS: Readonly<Record<string, () => Street>> = {
  classic: () => buildVisibleWorld(MAP, []),
  experimental: () => {
    const exterior = new Neighbourhood(MAP, buildOfficeWorld3D(MAP).exteriorFootprint);
    return { exterior, colliders: [...buildOfficeColliders(MAP, []), ...buildSkateparkColliders(MAP), ...exterior.colliders] };
  },
};

beforeAll(async () => {
  stubBrowser();
  await Promise.all(listModelFiles().map((model) => loadModel(model)));
}, 60_000);
afterAll(() => {
  vi.unstubAllGlobals();
});

function findSpotAhead({ x, z, yaw, halfLength }: VehiclePose, room: number) {
  return {
    x: toLayoutX(x + Math.sin(yaw) * (halfLength + room)),
    y: toLayoutY(z + Math.cos(yaw) * (halfLength + room)),
  };
}

function pickCarOnStraight({ exterior, colliders }: Street, room: number) {
  for (let i = 0; i < 1200; i += 1) {
    exterior.updateCars(1 / 30, FAR_AWAY, FAR_AWAY, []);
    const car = exterior.traffic.find(
      (car) => {
        const { yaw, speed, x, z } = car;
        const spot = findSpotAhead(car, room);
        const reached = movePlayer(spot, spot, colliders, MAP, 0);
        return (
        reached.x === spot.x && reached.y === spot.y &&
        speed > 5 &&
        Math.abs(Math.sin(yaw * 2)) < 0.001 &&
        !exterior.traffic.some((other) => other.x !== x && Math.hypot(other.x - x, other.z - z) < 14)
        );
      },
    );
    if (car) return car;
  }
  throw new Error("no car drives alone on a straight");
}

describe.each(
  Object.keys(STREETS).flatMap((street) => [20, 60].map((fps) => ({ street, fps }))),
)("cars and people on the $street street at $fps fps", ({ street, fps }) => {
  const dt = 1 / fps;
  const build = STREETS[street]!;

  it("stops before somebody who stands far ahead, without a jolt, and the next car stops behind it", () => {
    const world = build();
    const { exterior } = world;
    const car = pickCarOnStraight(world, 14);
    const spot = findSpotAhead(car, 14);
    const person = { ...PERSON, x: toWorldX(spot.x), z: toWorldZ(spot.y) };
    let lastSpeed = car.speed;
    for (let time = 0; time < 40; time += dt) {
      exterior.updateCars(dt, FAR_AWAY, FAR_AWAY, [person]);
      expect(lastSpeed - car.speed).toBeLessThan(11.01 * dt);
      lastSpeed = car.speed;
      expect(findImpact(exterior.traffic, person, dt)).toBeNull();
      for (const other of exterior.traffic) {
        if (other === car) continue;
        const gap = Math.hypot(other.x - car.x, other.z - car.z) - other.halfLength - car.halfLength;
        if (Math.cos(other.yaw - car.yaw) > 0.9) expect(gap).toBeGreaterThan(0.2);
      }
    }
    expect(car.speed).toBeLessThan(0.05);
    const room = Math.hypot(person.x - car.x, person.z - car.z) - car.halfLength - PERSON.halfLength;
    expect(room).toBeGreaterThan(0.3);
    expect(room).toBeLessThan(4);
  });

  it("hits somebody who steps out right in front, throws them clear onto free ground and stops", () => {
    const world = build();
    const { exterior, colliders } = world;
    const car = pickCarOnStraight(world, 1.2);
    const at = findSpotAhead(car, 1.2);
    const start = { ...at };
    let velocity = { x: 0, y: 0 };
    let height = 0;
    let rise = 0;
    let hitAt = Infinity;
    let restsAt = Infinity;
    for (let time = 0; time < 5; time += dt) {
      const person = { ...PERSON, x: toWorldX(at.x), z: toWorldZ(at.y) };
      const impact = hitAt < Infinity ? null : findImpact(exterior.traffic, person, dt);
      if (impact) {
        hitAt = time;
        velocity = { x: impact.vx / WORLD_SCALE, y: impact.vz / WORLD_SCALE };
        rise = impact.up;
      }
      const isAirborne = height > 0 || rise > 0;
      if (!isAirborne) {
        const share = getSlideShare(Math.hypot(velocity.x, velocity.y) * WORLD_SCALE, dt);
        velocity = { x: velocity.x * share, y: velocity.y * share };
      }
      const moved = movePlayer(at, { x: at.x + velocity.x * dt, y: at.y + velocity.y * dt }, colliders, MAP, height);
      velocity = { x: (moved.x - at.x) / dt, y: (moved.y - at.y) / dt };
      if (hitAt < Infinity && restsAt === Infinity && height === 0 && !impact && velocity.x === 0 && velocity.y === 0) restsAt = time;
      at.x = moved.x;
      at.y = moved.y;
      if (isAirborne) {
        rise -= GRAVITY * dt;
        height = Math.max(0, height + rise * dt);
        if (height === 0) rise = 0;
      }
      exterior.updateCars(dt, FAR_AWAY, FAR_AWAY, [person]);
    }
    expect(restsAt - hitAt).toBeLessThan(CAR_FLIGHT_MS / 1000);
    expect(Math.hypot(at.x - start.x, at.y - start.y) * WORLD_SCALE).toBeGreaterThan(3);
    for (const collider of colliders) {
      expect(distanceToCollider(collider, at.x, at.y)).toBeGreaterThan(PLAYER_COLLISION_RADIUS - 0.5);
    }
    expect(car.speed).toBeLessThan(0.1);
  });
});
