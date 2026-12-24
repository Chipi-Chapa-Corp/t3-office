import { describe, expect, it } from "vitest";
import { type Block, blockAt, findBumps } from "./bump.ts";
import { Chassis, type Pedals, sidewaysOf, speedOf, type Terrain } from "./chassis.ts";
import { MODELS } from "./models.ts";

const SPIDER = MODELS.spider.handling;
const FLAT: Terrain = { heightAt: () => 0, gripAt: () => 1, dragAt: () => 0, still: [], moving: [] };
const FRAME = 1 / 60;
const start = (terrain: Partial<Terrain> = {}, z = 0) => {
  const chassis = new Chassis(SPIDER, { x: 0, y: 0, z, yaw: 0, pitch: 0, roll: 0 });
  const ground = { ...FLAT, ...terrain };
  const drive = (pedals: Partial<Pedals>, seconds: number, watch: () => void = () => undefined) => {
    for (let t = 0; t < seconds; t += FRAME) {
      chassis.drive({ drive: 0, steer: 0, isHandbrakeOn: false, ...pedals }, ground, FRAME);
      watch();
    }
  };
  return { ...chassis, chassis, body: chassis.body, drive };
};
const wall = (x: number, z: number, yaw: number, halfW: number, halfL: number): Block => blockAt(x, z, yaw, halfW, halfL, 0);

describe("the feel of a player's car", () => {
  it("pulls away quickly, brakes in a short way and stands still without creeping", () => {
    const { body, drive } = start();
    drive({ drive: 1 }, 2);
    expect(speedOf(body)).toBeGreaterThan(13.6);
    drive({ drive: 1 }, 6);
    expect(speedOf(body)).toBeGreaterThan(21);
    const [from, fast] = [body.z, speedOf(body)];
    let stopped = 0;
    drive({ drive: -1 }, 3, () => (stopped ||= speedOf(body) <= 0 ? body.z : 0));
    expect(stopped - from).toBeLessThan((fast * fast) / (2 * 11));
    drive({}, 6);
    const { x, z } = body;
    drive({}, 5);
    expect([body.x, body.z, body.vx, body.vz]).toEqual([x, z, 0, 0]);
  });

  it("turns inside a crossroads of today's town and does not spin on dry ground", () => {
    const { body, drive } = start();
    drive({ drive: 0.6 }, 1);
    let widest = 0;
    for (let i = 0; i < 500; i += 1) drive({ drive: speedOf(body) < 5 ? 0.4 : 0, steer: 1 }, FRAME / 2, () => (widest = Math.max(widest, body.x)));
    expect(widest / 2).toBeLessThan(4.5);
    const fast = start();
    fast.drive({ drive: 1 }, 5);
    let most = 0;
    fast.drive({ drive: 1, steer: 1 }, 3, () => (most = Math.max(most, Math.abs(Math.atan2(sidewaysOf(fast.body), speedOf(fast.body))))));
    expect(most).toBeLessThan(0.35);
  });

  it("slides with the handbrake, more in the rain, and catches itself when the keys are let go", () => {
    const slideOf = (grip: number) => {
      const { body, drive } = start({ gripAt: () => grip });
      drive({ drive: 1 }, 4);
      let most = 0;
      drive({ steer: 1, isHandbrakeOn: true, drive: 0.3 }, 0.8, () => (most = Math.max(most, Math.abs(Math.atan2(sidewaysOf(body), speedOf(body))))));
      drive({ drive: 0.5 }, 2);
      return { most, after: Math.abs(sidewaysOf(body)) };
    };
    const [dry, wet] = [slideOf(1), slideOf(0.62)];
    expect(dry.most).toBeGreaterThan(0.3);
    expect(wet.most).toBeGreaterThan(0.3);
    for (const { after } of [dry, wet]) expect(after).toBeLessThan(0.6);
  });

  it("leans out of a bend and dips its nose under the brakes", () => {
    const { body, drive } = start();
    drive({ drive: 1 }, 3);
    drive({ drive: 0.5, steer: 1 }, 0.8);
    expect(body.lean).toBeGreaterThan(0.02);
    drive({}, 1.5);
    drive({ drive: -1 }, 0.35);
    expect(body.dip).toBeGreaterThan(0.02);
  });

  it("leans into the bend on two wheels", () => {
    const chassis = new Chassis(MODELS.scooter.handling, { x: 0, y: 0, z: 0, yaw: 0, pitch: 0, roll: 0 });
    for (let t = 0; t < 4; t += FRAME) chassis.drive({ drive: 1, steer: t < 3 ? 0 : 1, isHandbrakeOn: false }, FLAT, FRAME);
    expect(chassis.body.spin).toBeGreaterThan(0.3);
    expect(chassis.body.lean).toBeLessThan(-0.2);
  });

  it("feels the same at 30 and at 144 frames a second", () => {
    const run = (fps: number) => {
      const chassis = new Chassis(SPIDER, { x: 0, y: 0, z: 0, yaw: 0, pitch: 0, roll: 0 });
      for (let i = 0; i < fps * 4; i += 1) chassis.drive({ drive: 1, steer: i < fps * 2 ? 0 : 0.6, isHandbrakeOn: false }, FLAT, 1 / fps);
      return chassis.body;
    };
    const [slow, fast] = [run(30), run(144)];
    expect(Math.hypot(slow.x - fast.x, slow.z - fast.z)).toBeLessThan(0.6);
  });

  it("jumps off a ramp and lands on its wheels", () => {
    const { body, drive } = start({ heightAt: (_, z) => (z > 20 && z < 26 ? (z - 20) * 0.25 : 0) });
    let highest = 0;
    drive({ drive: 1 }, 4.5, () => (highest = Math.max(highest, body.isUp ? body.y : 0)));
    expect(highest).toBeGreaterThan(1.3);
    expect(body.y).toBe(0);
    expect(body.isUp).toBe(false);
  });
});

describe("nothing passes through a player's car", () => {
  const PLACES = Array.from({ length: 24 }, (_, i) => i);
  it.each(PLACES)("stops at whatever stands in its way, however it meets it (%i)", (i) => {
    const angle = (i / 24) * Math.PI;
    const things = [wall((i % 7) * 0.35 - 1, 26, angle, 0.06, 0.06), wall(0, 40, angle, 9, 0.2), wall(-6, 180, 0, 0.3, 200), wall(6, 180, 0, 0.3, 200)];
    const { chassis, body, drive } = start({ still: things });
    let deepest = 0;
    drive({ drive: 1, steer: ((i % 5) - 2) / 4 }, 9, () => {
      for (const thing of things) for (const { depth } of findBumps(chassis.block, thing)) deepest = Math.max(deepest, depth);
    });
    expect(deepest).toBeLessThan(0.05);
    expect(Math.abs(body.x)).toBeLessThan(6);
  });

  it("glances off a wall instead of sticking to it", () => {
    const { body, drive } = start({ still: [wall(-3, 60, 0, 1.5, 80)] });
    drive({ drive: 1 }, 2);
    body.yaw = -0.2;
    drive({ drive: 1 }, 2.5);
    expect(speedOf(body)).toBeGreaterThan(6);
  });

  it("is pushed along by a moving car that touches it", () => {
    const { body, drive } = start({ moving: [{ ...wall(0, -3.6, 0, 0.8, 2), vx: 0, vz: 4 }] });
    drive({}, 0.3);
    expect(body.z).toBeGreaterThan(0.2);
  });
});
