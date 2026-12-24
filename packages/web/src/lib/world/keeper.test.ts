import { describe, expect, it } from "vitest";
import { turnBetween } from "../gait3d.ts";
import { Keeper, type KeeperPose } from "./keeper.ts";

const FRAME = 1 / 60;
const POST = { x: 10, y: 0, z: 4, rotY: Math.PI / 2 };
const isWaving = ({ right }: KeeperPose) => right[0] < -2;
const at = (away: number, turn: number) => ({ x: POST.x + Math.sin(POST.rotY + turn) * away, z: POST.z + Math.cos(POST.rotY + turn) * away });

function watch(keeper: Keeper, guests: readonly { x: number; z: number }[], from: number, seconds: number): KeeperPose[] {
  return Array.from({ length: Math.round(seconds / FRAME) }, (_, i) => keeper.step(guests, from + i * FRAME, FRAME));
}

describe("a shopkeeper", () => {
  it("looks down at the work until somebody comes in, then looks up and waves once", () => {
    const keeper = new Keeper(POST, 0);
    const alone = watch(keeper, [], 2, 6);
    expect(Math.min(...alone.map(({ headPitch }) => headPitch))).toBeGreaterThan(0.25);
    expect(alone.some(isWaving)).toBe(false);
    const guest = at(5, 0.4);
    const visit = watch(keeper, [guest], 8, 40);
    expect(Math.min(...visit.slice(0, 200).map(({ headPitch }) => headPitch))).toBeLessThan(0.1);
    const waves = visit.filter((pose, i) => isWaving(pose) && !(visit[i - 1] && isWaving(visit[i - 1]!)));
    expect(waves).toHaveLength(1);
    expect(visit.at(-1)!.headPitch).toBeGreaterThan(0.25);
  });

  it("faces whoever stands at the counter, on either side, without a jerk", () => {
    for (const turn of [-0.8, 0, 0.8]) {
      const keeper = new Keeper(POST, 0);
      const poses = [...watch(keeper, [], 2, 1), ...watch(keeper, [at(1.4, turn)], 3, 30)];
      const { yaw, headYaw } = poses.at(-1)!;
      expect(turnBetween(POST.rotY + turn, yaw + headYaw)).toBeCloseTo(0, 1);
      for (let i = 1; i < poses.length; i += 1) expect(Math.abs(poses[i]!.right[0] - poses[i - 1]!.right[0])).toBeLessThan(0.3);
    }
  });
});
