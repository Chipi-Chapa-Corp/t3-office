import * as THREE from "three";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { KitBatch } from "./kitBatch.ts";
import { TownSeats } from "./seats.ts";
import { Sways } from "./sways.ts";

const swing = { asset: "swing", x: 4, y: 0, z: -2, rotY: 0.6, scale: 1 };
const FRAME = 1 / 30;

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

it("swings the sitter together with the swing, and comes to rest after they leave", () => {
  const sways = new Sways([{ ...swing, asset: "bench" }, swing]);
  const [seat] = new TownSeats([swing]).all;
  const hung = new THREE.Matrix4();
  sways.attach({ pose: (_: number, at: THREE.Matrix4) => hung.copy(at) } as unknown as KitBatch, 0);
  const pass = (seconds: number, frame: () => void) => {
    for (let i = 0; i < seconds / FRAME; i += 1) {
      vi.advanceTimersByTime(FRAME * 1000);
      frame();
    }
  };
  expect(sways.live(FRAME)).toBe(false);

  let [furthest, highest] = [0, 0];
  pass(12, () => {
    const { ahead, lift } = sways.carry(seat!);
    const before = hung.clone();
    expect(sways.live(FRAME)).toBe(true);
    [furthest, highest] = [Math.max(furthest, Math.abs(ahead)), Math.max(highest, lift)];
    const plank = new THREE.Vector3(0, 0.6, 0).applyMatrix4(hung);
    const sitter = new THREE.Vector3(swing.x + Math.sin(swing.rotY) * ahead, 0.6 + lift, swing.z + Math.cos(swing.rotY) * ahead);
    expect(plank.distanceTo(sitter)).toBeLessThan(0.05);
    expect(before.equals(hung)).toBe(false);
  });
  expect(furthest).toBeGreaterThan(0.6);
  expect(highest).toBeGreaterThan(0.1);

  let frames = 0;
  pass(20, () => (frames += sways.live(FRAME) ? 1 : 0));
  expect(frames).toBeLessThan(20 / FRAME);
  expect(new THREE.Vector3(0, 0.6, 0).applyMatrix4(hung).distanceTo(new THREE.Vector3(swing.x, 0.6, swing.z))).toBeLessThan(0.02);
});
