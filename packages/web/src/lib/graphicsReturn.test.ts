// @vitest-environment happy-dom
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { watchGraphics } from "./graphicsReturn.ts";

let isBlocked = false;

beforeEach(() => {
  vi.useFakeTimers();
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockImplementation((() =>
    isBlocked ? null : { getExtension: () => ({ loseContext: () => undefined }) }) as unknown as HTMLCanvasElement["getContext"]);
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

function loseGraphics() {
  const canvas = document.createElement("canvas");
  const [onLost, onReturned] = [vi.fn(), vi.fn()];
  const stop = watchGraphics(canvas, onLost, onReturned);
  canvas.dispatchEvent(new Event("webglcontextlost"));
  return { onLost, onReturned, stop };
}

it("raises the scene once, as soon as the browser gives graphics again", () => {
  isBlocked = true;
  const { onLost, onReturned } = loseGraphics();
  expect(onLost).toHaveBeenCalledOnce();
  vi.advanceTimersByTime(120_000);
  expect(onReturned).not.toHaveBeenCalled();
  isBlocked = false;
  vi.advanceTimersByTime(10_000);
  expect(onReturned).toHaveBeenCalledOnce();
});

it("stops asking when the scene is gone", () => {
  isBlocked = true;
  const { onReturned, stop } = loseGraphics();
  stop();
  isBlocked = false;
  vi.advanceTimersByTime(10_000);
  expect(onReturned).not.toHaveBeenCalled();
});
