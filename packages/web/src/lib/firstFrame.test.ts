import { expect, it, vi } from "vitest";
import { getFirstFrameProgress, onFirstFrameProgress, reportFirstFrame } from "./firstFrame.ts";

it("only moves forward, also when the first frame turns out to need more", () => {
  const listener = vi.fn();
  onFirstFrameProgress(listener);
  reportFirstFrame(5, 10);
  reportFirstFrame(5, 20);
  expect(getFirstFrameProgress()).toBe(0.5);
  expect(listener).toHaveBeenCalledOnce();
  reportFirstFrame(20, 20);
  expect(getFirstFrameProgress()).toBe(1);
});
