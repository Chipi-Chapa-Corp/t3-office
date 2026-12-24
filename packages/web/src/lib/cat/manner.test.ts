import { beforeAll, describe, expect, it } from "vitest";
import { carveCat } from "../../../bake/bakeCat.ts";
import type { PackedFigure } from "../people/form.ts";
import { Manner, type Senses } from "./manner.ts";
import { POSES, RESTS } from "./poses.ts";
import type { Pose } from "./rig.ts";
import { lowestOf } from "./testing/contact.ts";

const ALONE: Senses = { night: 0.5, isWatched: false, isPetted: false, voice: null };
const FRAME = 1 / 30;

function live(pose: Pose, senses: Senses, seconds: number): Pose[] {
  const manner = new Manner();
  return Array.from({ length: Math.round(seconds / FRAME) }, () => manner.enliven(pose, senses, FRAME));
}

const longestShut = (frames: readonly Pose[]) => frames.reduce(({ run, longest }, { face }) => (face[0]! > 0.9 ? { run: run + 1, longest: Math.max(longest, run + 1) } : { run: 0, longest }), { run: 0, longest: 0 }).longest * FRAME;

let near: PackedFigure;
beforeAll(async () => {
  near = (await carveCat()).near;
}, 60_000);

describe("the manner of the cat", () => {
  it.each(Object.keys(RESTS) as (keyof typeof RESTS)[])("breathes without sinking into the floor: %s", (name) => {
    const frames = live(RESTS[name], ALONE, 5);
    const deepest = frames.reduce((a, b) => (b.girth[0]! > a.girth[0]! ? b : a));
    const shallowest = frames.reduce((a, b) => (b.girth[0]! < a.girth[0]! ? b : a));
    expect(deepest.girth[0]! / shallowest.girth[0]!).toBeGreaterThan(1.015);
    for (const [bone, height] of lowestOf(near, deepest)) expect(height, bone).toBeGreaterThan(-0.0025);
  });

  it("gives a slow blink only to somebody who looks at her for a while", () => {
    expect(longestShut(live(POSES.sit, ALONE, 12))).toBeLessThan(0.2);
    expect(longestShut(live(POSES.sit, { ...ALONE, isWatched: true }, 3))).toBeLessThan(0.2);
    expect(longestShut(live(POSES.sit, { ...ALONE, isWatched: true }, 8))).toBeGreaterThan(0.5);
  });

  it("keeps her eyes shut while she sleeps", () => {
    for (const { face } of live(POSES.curl, { night: 1, isWatched: true, isPetted: true, voice: 1 }, 8)) expect(face[0]).toBe(1);
  });

  it.each([["left", 1], ["right", -1]] as const)("turns the ear next to a voice first, then the other, then her head: %s", (flank, bearing) => {
    const frames = live(POSES.sit, { ...ALONE, voice: bearing }, 3);
    const other = flank === "left" ? "rightEar" : "leftEar";
    const startOf = (part: "leftEar" | "rightEar" | "head") => frames.findIndex((pose) => (pose[part][1]! - POSES.sit[part][1]!) * bearing > 0.1);
    expect(startOf(`${flank}Ear`)).toBeGreaterThanOrEqual(0);
    expect(startOf(other)).toBeGreaterThan(startOf(`${flank}Ear`));
    expect(startOf("head")).toBeGreaterThan(startOf(other));
  });

  it("shuts her eyes and presses her head up into a hand that pets her", () => {
    const { face, head } = live(POSES.loaf, { ...ALONE, isPetted: true }, 4).at(-1)!;
    expect(face[0]).toBeGreaterThan(0.8);
    expect(head[0]).toBeLessThan(POSES.loaf.head[0] - 0.15);
  });

  it("opens her pupils in the dark", () => {
    const wideAt = (night: number) => live(POSES.sit, { ...ALONE, night }, 4).at(-1)!.face[2]!;
    expect(wideAt(1)).toBeGreaterThan(wideAt(0) + 0.2);
  });
});
