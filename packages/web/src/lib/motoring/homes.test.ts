import { WORLD_SCALE } from "@t3-office/protocol";
import { expect, it } from "vitest";
import { buildOfficeWorld3D } from "../office3dBuilder.ts";
import { createMap } from "../physics/testing/officeMap.ts";
import { stubBrowser } from "../physics/testing/realModels.ts";
import { ROAD_Y } from "../world/levels.ts";
import { Neighbourhood } from "../world/neighbourhood.ts";
import { blockOf } from "./bump.ts";
import { Chassis, CLIMBS } from "./chassis.ts";
import { parkMotors } from "./homes.ts";
import { MODELS } from "./models.ts";

const AIMS_AHEAD = 3.5;
const WALKING_PACE = 2.2;
const TURNS_BEFORE = 1;
const FULL_LOCK = 0.6;

it.each([0, 8])("parks every car beside an office of %i rooms where it can drive out into the street without touching anything", (rooms) => {
  stubBrowser();
  const layout = createMap(rooms, 7);
  const town = new Neighbourhood(layout, buildOfficeWorld3D(layout).exteriorFootprint);
  const { lane } = town.plan.rental;
  const homes = parkMotors(town).filter(({ id }) => !id.startsWith("motor:moped-"));
  const middle = (lane.x0 + lane.x1) / 2;
  const report = homes.map((home) => {
    const others = homes.filter((other) => other !== home).map((other) => new Chassis(MODELS[other.model].handling, { ...other, y: ROAD_Y, pitch: 0, roll: 0 }).block);
    const still = [...town.open.colliders.filter(({ x, y, top }) => top > CLIMBS && Math.hypot(x * WORLD_SCALE - home.x, y * WORLD_SCALE - home.z) < 40).map(blockOf), ...others];
    const chassis = new Chassis(MODELS[home.model].handling, { ...home, y: ROAD_Y, pitch: 0, roll: 0 });
    const { body, handling: { wheelBase } } = chassis;
    const turnsAt = middle - wheelBase / Math.tan(FULL_LOCK) - TURNS_BEFORE;
    let hit = 0;
    let seconds = 0;
    for (; seconds < 25 && body.z > lane.z0; seconds += 1 / 60) {
      const isOut = body.x - (Math.sin(body.yaw) * wheelBase) / 2 > turnsAt;
      const error = (isOut ? Math.atan2(middle - body.x, -AIMS_AHEAD) : home.yaw) - body.yaw;
      const turn = Math.atan2(Math.sin(error), Math.cos(error));
      const isFast = Math.hypot(body.vx, body.vz) > WALKING_PACE;
      chassis.drive({ drive: isFast ? 0 : 1, steer: Math.abs(turn) < 0.05 ? 0 : Math.sign(turn), isHandbrakeOn: false }, { heightAt: () => ROAD_Y, gripAt: () => 1, dragAt: () => 0, still, moving: [] }, 1 / 60);
      hit = Math.max(hit, chassis.takeHit());
    }
    return { id: home.id, hit, seconds };
  });
  expect(report.filter(({ hit, seconds }) => hit > 0 || seconds > 20)).toEqual([]);
}, 60_000);

it("makes a scooter of every moped at the kerb of the high street, none locked and each with its own name", () => {
  stubBrowser();
  const layout = createMap(3, 7);
  const town = new Neighbourhood(layout, buildOfficeWorld3D(layout).exteriorFootprint);
  const kerb = parkMotors(town).filter(({ id }) => id.startsWith("motor:moped-"));
  expect(kerb.length).toBeGreaterThan(6);
  expect(new Set(kerb.map(({ id }) => id)).size).toBe(kerb.length);
  expect(kerb.every(({ model, key }) => model === "scooter" && key === null)).toBe(true);
});
