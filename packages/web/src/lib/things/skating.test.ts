import { WORLD_SCALE } from "@t3-office/protocol";
import { describe, expect, it } from "vitest";
import { createMap } from "../physics/testing/officeMap.ts";
import { movePlayer } from "../playerMotion.ts";
import { getSkateparkWorldRect, sampleSkateparkSurface } from "../skatepark3d.ts";
import { HEAVY } from "./heavy.ts";
import { BOARD_TRICKS, trickAt } from "./skateTricks.ts";
import { PUSHED_SPEED, Skating, type Terrain } from "./skating.ts";

const layout = createMap(2, 3);
const park = getSkateparkWorldRect(layout);
const WEST = -Math.PI / 2;
const EAST = Math.PI / 2;
const FAR_AWAY = { x: park.minX - 400, z: park.cz };
const FRAME_RATES = [20, 60, 144];

interface Moment {
  readonly time: number;
  readonly x: number;
  readonly height: number;
  readonly surface: number;
  readonly speed: number;
  readonly angle: number;
  readonly isUp: boolean;
}

function rideFrom(at: { readonly x: number; readonly z: number }, angle: number, speed: number, heading: number | null, seconds: number, fps: number, press: (moment: Moment, skating: Skating) => void = () => undefined, firstFrame = 1): Moment[] {
  const skating = new Skating(BOARD_TRICKS.length);
  const dt = 1 / fps;
  const body = { x: at.x / WORLD_SCALE, y: at.z / WORLD_SCALE, vx: (Math.sin(angle) * speed) / WORLD_SCALE, vy: (Math.cos(angle) * speed) / WORLD_SCALE, angle };
  const surface = () => sampleSkateparkSurface(body.x, body.y, layout);
  const air = { airY: surface().surfaceY, airVy: 0, prevSurfaceY: 0 };
  const terrain: Terrain = {
    groundAt: (x, y) => sampleSkateparkSurface(x, y, layout),
    move: (from, to, elevation) => movePlayer(from, to, [], layout, elevation),
  };
  return Array.from({ length: Math.round(seconds * fps) }, (_, i) => {
    skating.ride(body, heading, PUSHED_SPEED, air, i === 0 ? dt * firstFrame : dt, terrain);
    const moment = { time: (i + 1) * dt, x: body.x * WORLD_SCALE, height: air.airY, surface: surface().surfaceY, speed: Math.hypot(Math.hypot(body.vx, body.vy) * WORLD_SCALE, air.airVy), angle: body.angle, isUp: skating.isUp };
    press(moment, skating);
    return moment;
  });
}

const kicker = { x: park.cx + 9, z: park.cz };
const quarterFoot = { x: park.minX + 5.75, z: park.cz };

describe.each(FRAME_RATES)("a skateboard at %i frames a second", (fps) => {
  it("needs pushing on the flat, tops out below a bicycle and rolls out", () => {
    const pushed = rideFrom(FAR_AWAY, 0, 0, 0, 4, fps);
    expect(pushed.at(-1)!.speed).toBeCloseTo(PUSHED_SPEED, 1);
    expect(pushed.find(({ speed }) => speed > PUSHED_SPEED * 0.9)!.time).toBeGreaterThan(1);
    const rolling = rideFrom(FAR_AWAY, 0, 10, null, 12, fps);
    expect(rolling.at(-1)!.speed).toBe(0);
    expect(rolling.some(({ isUp }) => isUp)).toBe(false);
  });

  it("runs up the quarter pipe as high as its speed carries it and comes back with what it had", () => {
    const run = rideFrom(quarterFoot, WEST, 8, null, 2.4, fps);
    const highest = Math.max(...run.map(({ height }) => height));
    expect(highest).toBeLessThan((8 * 8) / (2 * HEAVY));
    expect(highest).toBeGreaterThan(((8 * 8) / (2 * HEAVY)) * 0.6);
    const back = run.at(-1)!;
    expect(Math.sin(back.angle)).toBeCloseTo(1, 5);
    expect(back.x).toBeGreaterThan(quarterFoot.x - 0.5);
  });

  it("flies out of the quarter pipe and lands on it again, facing down", () => {
    const run = rideFrom(quarterFoot, WEST, 13.5, null, 3, fps);
    const top = Math.max(...run.map(({ surface }) => surface));
    expect(Math.max(...run.map(({ height }) => height))).toBeGreaterThan(top + 0.6);
    expect(Math.min(...run.map(({ x }) => x))).toBeGreaterThan(park.minX + 0.3);
    const flight = run.filter(({ isUp, height }) => isUp && height > top - 0.5);
    expect(flight.at(-1)!.time - flight[0]!.time).toBeGreaterThan(0.4);
    const landed = run.findIndex(({ isUp, time }) => !isUp && time > flight[0]!.time);
    expect(Math.sin(run[landed]!.angle)).toBeGreaterThan(0.99);
    expect(run.slice(landed).find(({ surface }) => surface === 0)!.speed).toBeGreaterThan(9);
  });

  it("never has more energy than it was pushed to", () => {
    const energy = ({ speed, height }: Moment) => (speed * speed) / 2 + HEAVY * height;
    for (const [from, angle] of [[quarterFoot, WEST], [kicker, WEST], [{ x: park.cx - 4.1, z: park.cz - 7.3 }, EAST], [{ x: park.cx + 5, z: park.cz + 6 }, WEST]] as const) {
      const run = rideFrom(from, angle, 13, null, 5, fps);
      expect(Math.max(...run.map(energy)) / ((13 * 13) / 2)).toBeLessThan(1.06);
    }
  });

  it("leaves the big ramp with air enough for a kickflip that is over before it lands", () => {
    let trick: { readonly signal: number; readonly at: number } | null = null;
    const run = rideFrom(kicker, WEST, 13.5, WEST, 2.2, fps, ({ isUp, time }, skating) => {
      if (!isUp || trick) return;
      const signal = skating.jump();
      if (signal !== null) trick = { signal, at: time };
    });
    const { signal, at } = trick!;
    const landing = run.find(({ time, isUp }) => time > at && !isUp)!.time;
    expect(trickAt({ signal, seconds: (landing - at) / 2 }, BOARD_TRICKS).roll).not.toBe(0);
    expect(trickAt({ signal, seconds: landing - at }, BOARD_TRICKS).roll).toBe(0);
    expect(landing - at).toBeGreaterThan(0.5);
  });

  it("jumps on the flat, once, and turns wherever the rider wants", () => {
    let presses = 0;
    const run = rideFrom(FAR_AWAY, 0, 9, 2.5, 3, fps, ({ time }, skating) => {
      if (time > 0.5 && presses === 0) expect(skating.jump()).toBe(presses++);
    });
    expect(Math.max(...run.map(({ height }) => height))).toBeCloseTo(36 / (2 * HEAVY), 0);
    expect(Math.cos(run.at(-1)!.angle - 2.5)).toBeGreaterThan(0.99);
  });
});

describe.each([
  ["the quarter pipe", quarterFoot, 13.5],
  ["the big ramp", kicker, 13.5],
] as const)("a jump off %s", (_, from, speed) => {
  it("is as high at any frame rate, wherever between two frames the board reaches the lip", () => {
    const heights = [20, 30, 60, 144].flatMap((fps) =>
      Array.from({ length: 16 }, (_unused, phase) => Math.max(...rideFrom(from, WEST, speed, null, 1.6, fps, undefined, (phase + 1) / 16).map(({ height }) => height))));
    expect(Math.max(...heights) - Math.min(...heights), heights.map((height) => height.toFixed(3)).join(" ")).toBeLessThan(0.02);
  });
});

describe("a board turning over under the feet", () => {
  const CORNERS = [[-0.112, 0.052], [0.112, 0.052], [-0.112, -0.052], [0.112, -0.052]] as const;

  it.each(BOARD_TRICKS.map((trick, i) => [i, trick] as const))("never passes through the shoes in trick %i", (_i, trick) => {
    for (let p = 0; p <= 1; p += 0.01) {
      const { roll, feet } = trick(p);
      const highest = Math.max(...CORNERS.map(([aside, up]) => aside * Math.sin(roll) + up * Math.cos(roll)));
      expect(highest).toBeLessThan(0.052 + feet + 0.006);
    }
  });
});
