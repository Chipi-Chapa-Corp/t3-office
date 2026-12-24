import { WORLD_SCALE } from "@t3-office/protocol";
import { describe, expect, it } from "vitest";
import { Castors, KICKED_SPEED } from "./castors.ts";
import type { Runner } from "./shoving.ts";
import { FLAT, type Ground, type Terrain } from "./skating.ts";

const standingOn = (ground: Ground, wall = Infinity): Terrain => ({
  groundAt: () => ground,
  move: (_from, { x, y }) => ({ x, y: Math.min(wall / WORLD_SCALE, y), hitWall: false }),
});

interface Roll {
  readonly speed?: number;
  readonly heading?: number | null;
  readonly ground?: Ground;
  readonly wall?: number;
  readonly runner?: (time: number, z: number) => Runner;
}

function roll(fps: number, seconds: number, { speed = 0, heading = null, ground = FLAT, wall = Infinity, runner }: Roll) {
  const [dt, body, air] = [1 / fps, { x: 0, y: 0, vx: 0, vy: speed / WORLD_SCALE, angle: 0 }, { airY: ground.surfaceY, airVy: 0, prevSurfaceY: 0 }];
  let [time, kicks] = [0, 0];
  const castors = new Castors(() => (runner ? [runner(time, body.y * WORLD_SCALE)] : []), () => (kicks += 1));
  const terrain = standingOn(ground, wall);
  return Array.from({ length: Math.round(seconds * fps) }, () => {
    castors.ride(body, heading, castors.topSpeed, air, dt, terrain);
    time += dt;
    return { time, kicks, x: body.x * WORLD_SCALE, z: body.y * WORLD_SCALE, forward: body.vy * WORLD_SCALE, speed: Math.hypot(body.vx, body.vy) * WORLD_SCALE, angle: body.angle };
  });
}

describe.each([20, 60, 144])("an office chair at %i frames a second", (fps) => {
  it("gets going in kicks that everybody is told about, slower than somebody running", () => {
    const run = roll(fps, 6, { heading: 0 });
    const top = Math.max(...run.map(({ speed }) => speed));
    expect(top).toBeGreaterThan(KICKED_SPEED * 0.6);
    expect(top).toBeLessThan(KICKED_SPEED);
    expect(run.at(-1)!.kicks).toBeGreaterThanOrEqual(9);
    expect(run.at(-1)!.kicks).toBeLessThanOrEqual(10);
  });

  it("rolls on for a good stretch of the hall after the last kick, then stands", () => {
    const run = roll(fps, 12, { speed: 5 });
    expect(run.at(-1)!.speed).toBe(0);
    expect(run.at(-1)!.z).toBeGreaterThan(8);
    expect(run.at(-1)!.z).toBeLessThan(20);
  });

  it("rolls down a slope by itself", () => {
    const run = roll(fps, 2, { ground: { ...FLAT, slopeWorldX: -0.3 } });
    expect(run.at(-1)!.x).toBeGreaterThan(3);
    expect(run.at(-1)!.z).toBe(0);
  });

  it("bounces softly off a wall and comes to rest in front of it", () => {
    const run = roll(fps, 8, { speed: 6, wall: 3 });
    const back = Math.min(...run.map(({ forward }) => forward));
    expect(back).toBeLessThan(-1.5);
    expect(back).toBeGreaterThan(-3);
    expect(run.at(-1)!.speed).toBe(0);
  });

  it("is pushed by whoever runs behind the back rest and rolls on when they let go", () => {
    const pushed = roll(fps, 4, { runner: (time, z) => ({ x: 0, z: z - 0.8, yaw: 0, speed: time < 2 ? 9 : 0 }) });
    expect(pushed.find(({ time }) => time > 1.9)!.speed).toBeGreaterThan(7);
    expect(pushed.at(-1)!.speed).toBeGreaterThan(3);
  });

  it("is not pushed by somebody who runs past or comes from the front", () => {
    expect(roll(fps, 1, { runner: (_, z) => ({ x: 0.8, z: z - 0.8, yaw: 0, speed: 9 }) }).at(-1)!.speed).toBe(0);
    expect(roll(fps, 1, { runner: (_, z) => ({ x: 0, z: z + 0.8, yaw: Math.PI, speed: 9 }) }).at(-1)!.speed).toBe(0);
  });

  it("turns to where the friend runs", () => {
    let [x, z] = [0, -0.8];
    const run = roll(fps, 3, { runner: (time) => {
      const yaw = Math.min(1.2, time * 0.8);
      const step = 6 / fps;
      x += Math.sin(yaw) * step;
      z += Math.cos(yaw) * step;
      return { x, z, yaw, speed: 6 };
    } });
    expect(run.at(-1)!.angle).toBeGreaterThan(1);
    expect(Math.hypot(run.at(-1)!.x - x, run.at(-1)!.z - z)).toBeLessThan(1.2);
  });
});

it("a chair spins once at a time, first one way, then the other", () => {
  const castors = new Castors(() => [], () => undefined);
  const first = castors.jump();
  expect(first).toBeGreaterThan(0);
  expect(castors.jump()).toBeNull();
  castors.ride({ x: 0, y: 0, vx: 0, vy: 0, angle: 0 }, null, KICKED_SPEED, { airY: 0, airVy: 0, prevSurfaceY: 0 }, 2, standingOn(FLAT));
  expect(castors.jump()).not.toBe(first);
});
