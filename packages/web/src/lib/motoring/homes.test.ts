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

const LANE = 5.7;
const AIMS_AHEAD = 5;

it("parks every car where it can pull out into the street without touching anything", () => {
  stubBrowser();
  const layout = createMap(8, 7);
  const town = new Neighbourhood(layout, buildOfficeWorld3D(layout).exteriorFootprint);
  const homes = parkMotors(town);
  const lane = town.plan.garden.z1 + LANE;
  const report = homes.map((home) => {
    const others = homes.filter((other) => other !== home).map((other) => new Chassis(MODELS[other.model].handling, { ...other, y: ROAD_Y, pitch: 0, roll: 0 }).block);
    const still = [...town.open.colliders.filter(({ x, y, top }) => top > CLIMBS && Math.hypot(x * WORLD_SCALE - home.x, y * WORLD_SCALE - home.z) < 40).map(blockOf), ...others];
    const chassis = new Chassis(MODELS[home.model].handling, { ...home, y: ROAD_Y, pitch: 0, roll: 0 });
    const { body } = chassis;
    let hit = 0;
    let seconds = 0;
    for (; seconds < 6 && Math.abs(body.z - lane) > 0.6; seconds += 1 / 60) {
      const error = Math.atan2(AIMS_AHEAD, lane - body.z) - body.yaw;
      const isFast = Math.hypot(body.vx, body.vz) > 6;
      chassis.drive({ drive: isFast ? 0 : 1, steer: Math.abs(error) < 0.05 ? 0 : Math.sign(error), isHandbrakeOn: false }, { heightAt: () => ROAD_Y, gripAt: () => 1, dragAt: () => 0, still, moving: [] }, 1 / 60);
      hit = Math.max(hit, chassis.takeHit());
    }
    return { id: home.id, x: home.x, hit, seconds };
  });
  expect(report.filter(({ hit, seconds }) => hit > 0 || seconds > 4)).toEqual([]);
}, 60_000);
