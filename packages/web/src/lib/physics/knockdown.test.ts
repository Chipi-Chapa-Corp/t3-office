import { describe, expect, it } from "vitest";
import { WORLD_SCALE, buildOfficeColliders, distanceToCollider, lookOfIdentity } from "@t3-office/protocol";
import { BODY_END_RADIUS, BODY_REACH, type LyingBody, layDown, makeRoomForBody, stepFallen } from "../knockdown3d.ts";
import { fit } from "../people/testing/pokes.ts";
import { PLAYER_COLLISION_RADIUS } from "../playerMotion.ts";
import { createMap } from "./testing/officeMap.ts";

const DT = 1 / 60;

describe("a stunned person", () => {
  it.each(["petite", "average", "towering"] as const)("falls on their back, lies there and stands again when the stun ends: %s", (height) => {
    const { skeleton, extent } = fit({ ...lookOfIdentity("someone"), height });
    const bodyPivot = skeleton.body;
    bodyPivot.rotation.y = 0.7;
    const measure = (fallen: number) => {
      bodyPivot.rotation.x = 0;
      bodyPivot.position.y = 0;
      layDown(bodyPivot, fallen);
      return extent();
    };
    const standing = measure(0);
    expect(bodyPivot.position.toArray()).toEqual([0, 0, 0]);

    let fallen = 0;
    for (let stunLeftMs = 2_600; stunLeftMs > 0; stunLeftMs -= DT * 1000) {
      fallen = stepFallen(fallen, stunLeftMs, DT);
      expect(measure(fallen).min.y).toBeGreaterThan(-0.12);
      if (stunLeftMs > 2_200 || stunLeftMs < 400) continue;
      const lying = measure(fallen);
      expect(Math.abs(lying.min.y)).toBeLessThan(0.06);
      expect(lying.max.y).toBeLessThan(standing.max.y * 0.35);
      const reach = Math.hypot(lying.max.x, lying.max.z) * WORLD_SCALE;
      expect(reach).toBeLessThan((BODY_REACH + BODY_END_RADIUS) * WORLD_SCALE);
    }
    expect(fallen).toBe(0);
  });

  it("slides away from walls and furniture until the whole body fits", () => {
    const map = createMap(3, 3);
    const colliders = buildOfficeColliders(map, []);
    const clearance = (x: number, y: number) => Math.min(...colliders.map((collider) => distanceToCollider(collider, x, y)));
    const { x: left, y: top, w, h } = map.hallwayRect;
    const stuck: string[] = [];
    let checked = 0;
    for (let x = left; x < left + w; x += 40) {
      for (let y = top; y < top + h; y += 20) {
        if (clearance(x, y) < PLAYER_COLLISION_RADIUS || clearance(x, y) > BODY_REACH + BODY_END_RADIUS) continue;
        for (const angle of [0, 0.8, Math.PI / 2, 2.4]) {
          let body: LyingBody = { x, y, angle };
          for (let time = 0; time < 1.8; time += DT) body = makeRoomForBody(body, colliders, map, 0, DT);
          for (const reach of [-BODY_REACH, BODY_REACH]) {
            const gap = clearance(body.x + Math.sin(body.angle) * reach, body.y + Math.cos(body.angle) * reach);
            if (gap < BODY_END_RADIUS - 1) stuck.push(`${x},${y} at ${angle}: ${gap}`);
          }
          checked += 1;
        }
      }
    }
    expect(stuck).toEqual([]);
    expect(checked).toBeGreaterThan(20);
  });
});
