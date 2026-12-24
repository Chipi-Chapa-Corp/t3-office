import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { CAR_FLIGHT_MS, type Collider, WORLD_SCALE, buildOfficeColliders, distanceToCollider } from "@t3-office/protocol";
import { findImpact, getSlideShare } from "../carHit.ts";
import type { MovingPose } from "../driving.ts";
import { loadModel } from "../modelLoader.ts";
import { buildOfficeWorld3D, toLayoutX, toLayoutY, toWorldX, toWorldZ } from "../office3dBuilder.ts";
import { PLAYER_COLLISION_RADIUS, movePlayer } from "../playerMotion.ts";
import { buildSkateparkColliders } from "../skatepark3d.ts";
import { Neighbourhood } from "../world/neighbourhood.ts";
import { inQuad } from "../world/plan.ts";
import type { VehiclePose } from "../vehicleRide.ts";
import { createMap } from "./testing/officeMap.ts";
import { MODELS, stubBrowser } from "./testing/realModels.ts";

const GRAVITY = 20.5;
const PERSON = { yaw: 0, speed: 0, halfLength: 0.36 } as const;
const MAP = createMap(3, 3);
const FAR_AWAY = { x: 1e6, z: 1e6 };
const NOON = 1_800_000_000;
const BICYCLE_HALF_WIDTH = 0.5;
const FLIES_WITHIN = 8;

interface Street {
  readonly exterior: Neighbourhood;
  readonly colliders: readonly Collider[];
  readonly pass: (dt: number, people: readonly MovingPose[]) => void;
}

function buildStreet(): Street {
  const exterior = new Neighbourhood(MAP, buildOfficeWorld3D(MAP).exteriorFootprint);
  let clock = NOON;
  return {
    exterior,
    colliders: [...buildOfficeColliders(MAP, []), ...buildSkateparkColliders(MAP), ...exterior.colliders, ...exterior.parked],
    pass: (dt, people) => {
      clock += dt;
      exterior.updateCars(clock, FAR_AWAY, { people, vehicles: [], things: [] });
    },
  };
}

beforeAll(async () => {
  stubBrowser();
  await Promise.all(MODELS.map((model) => loadModel(model)));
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

function pickCarOnStraight({ exterior, colliders, pass }: Street, room: number) {
  const { junctions, crossings } = exterior.plan.streets;
  const stops = [...junctions, ...crossings.map(({ stripes }) => stripes)];
  for (let i = 0; i < 1200; i += 1) {
    pass(1 / 30, []);
    const car = exterior.traffic.find((candidate) => {
      const { yaw, speed, x, z, halfWidth } = candidate;
      const isFree = Array.from({ length: FLIES_WITHIN * 2 }, (_, i) => room + i / 2).every((ahead) => {
        const spot = findSpotAhead(candidate, ahead);
        const reached = movePlayer(spot, spot, colliders, MAP, 0);
        return reached.x === spot.x && reached.y === spot.y;
      });
      const isOpenRoad = Array.from({ length: room + FLIES_WITHIN }, (_, i) => findSpotAhead(candidate, i)).every((spot) => !stops.some((quad) => inQuad(quad, toWorldX(spot.x), toWorldZ(spot.y))));
      const isAlone = !exterior.traffic.some((other) => other !== candidate && Math.hypot(other.x - x, other.z - z) < 14);
      return isAlone && isOpenRoad && halfWidth > BICYCLE_HALF_WIDTH && speed > 5 && Math.abs(Math.sin(yaw * 2)) < 0.001 && isFree;
    });
    if (car) return car;
  }
  throw new Error("no car drives alone on a straight");
}

describe.each([20, 60])("cars and people on the street at %i fps", { timeout: 60_000 }, (fps) => {
  const dt = 1 / fps;

  it("stops before somebody who stands far ahead, without a jolt, and the next car stops behind it", () => {
    const world = buildStreet();
    const { exterior } = world;
    const car = pickCarOnStraight(world, 14);
    const spot = findSpotAhead(car, 14);
    const person = { ...PERSON, x: toWorldX(spot.x), z: toWorldZ(spot.y) };
    let lastSpeed = car.speed;
    for (let time = 0; time < 40; time += dt) {
      world.pass(dt, [person]);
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
    const world = buildStreet();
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
      world.pass(dt, [person]);
    }
    expect(restsAt - hitAt).toBeLessThan(CAR_FLIGHT_MS / 1000);
    expect(Math.hypot(at.x - start.x, at.y - start.y) * WORLD_SCALE).toBeGreaterThan(3);
    for (const collider of colliders) {
      expect(distanceToCollider(collider, at.x, at.y)).toBeGreaterThan(PLAYER_COLLISION_RADIUS - 0.5);
    }
    expect(car.speed).toBeLessThan(0.1);
  });
});
