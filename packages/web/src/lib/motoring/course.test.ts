import type { Course } from "@t3-office/protocol";
import { describe, expect, it } from "vitest";
import { turnBetween } from "../gait3d.ts";
import { Chassis, type Terrain } from "./chassis.ts";
import { Follower, foresee, plot, Reporter } from "./course.ts";
import { MODELS } from "./models.ts";

const SPIDER = MODELS.spider.handling;
const FLAT: Terrain = { heightAt: () => 0, gripAt: () => 1, dragAt: () => 0, still: [], moving: [] };
const FRAME = 1000 / 60;
const DELAY = 150;

const pedalsAt = (seconds: number) => {
  const phase = seconds % 12;
  return { drive: phase < 8 ? 1 : phase < 9.5 ? -1 : 0.5, steer: phase < 3 ? 0 : Math.sign(Math.sin(phase * 1.7)), isHandbrakeOn: phase > 7 && phase < 7.6 };
};

function watchDrive(seconds: number, jitter: (message: number) => number) {
  const chassis = new Chassis(SPIDER, { x: 0, y: 0, z: 0, yaw: 0, pitch: 0, roll: 0 });
  const reporter = new Reporter();
  const underway: { course: Course; arrives: number }[] = [];
  let follower: Follower | null = null;
  const path: { x: number; z: number; yaw: number; off: number; turnedOff: number }[] = [];
  let messages = 0;
  for (let now = 0; now < seconds * 1000; now += FRAME) {
    chassis.drive(pedalsAt(now / 1000), FLAT, FRAME / 1000);
    const told = reporter.reportOn(plot(chassis.body, now, 1));
    if (told) underway.push({ course: told, arrives: now + DELAY + jitter((messages += 1)) });
    for (const { course } of underway.filter(({ arrives }) => arrives <= now && arrives > now - FRAME)) {
      if (follower) follower.hear(course, now);
      else follower = new Follower(course, now);
    }
    if (!follower) continue;
    const { x, z, yaw } = follower.showAt(now);
    path.push({ x, z, yaw, off: Math.hypot(x - chassis.body.x, z - chassis.body.z), turnedOff: Math.abs(turnBetween(yaw, chassis.body.yaw)) });
  }
  return { path, messages };
}

describe("a car that somebody else drives, 150 ms away", () => {
  const { path, messages } = watchDrive(60, (message) => (message * 37) % 60);

  it("is shown close to where it is now", () => {
    const sorted = path.map(({ off }) => off).sort((a, b) => a - b);
    expect(sorted[Math.floor(sorted.length * 0.5)]!).toBeLessThan(0.35);
    expect(sorted[Math.floor(sorted.length * 0.95)]!).toBeLessThan(1);
  });

  it("moves smoothly: no jumps from one frame to the next", () => {
    const steps = path.slice(1).map(({ x, z }, i) => [x - path[i]!.x, z - path[i]!.z] as const);
    const jolts = steps.slice(1).map(([x, z], i) => Math.hypot(x - steps[i]![0], z - steps[i]![1])).sort((a, b) => a - b);
    expect(jolts[Math.floor(jolts.length * 0.99)]!).toBeLessThan(0.05);
    expect(jolts.at(-1)!).toBeLessThan(0.12);
  });

  it("costs few messages", () => {
    expect(messages / 60).toBeLessThan(12);
  });

  it("rolls out and stands when the messages stop", () => {
    const course: Course = { clock: 0, at: [0, 0, 0], turn: [0, 0, 0], heading: 0, speed: 14, gain: 0, bend: 0, spin: 0, steer: 0, lights: 0 };
    const [late, later] = [foresee(course, 4000), foresee(course, 9000)];
    expect(later.z - late.z).toBeLessThan(0.05);
    expect(late.z).toBeLessThan(18);
  });
});
