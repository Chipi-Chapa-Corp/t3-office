// @vitest-environment happy-dom
import { createElement } from "react";
import { act, cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { HINT_LIFETIME_MS } from "./ControlsHint.tsx";
import { FirstPersonHud } from "./FirstPersonHud.tsx";
import { TelescopeView } from "./TelescopeView.tsx";

const isHintVisible = () => getComputedStyle(screen.getByText(/look around/)).visibility === "visible";
const wait = (ms: number) => act(() => vi.advanceTimersByTime(ms));
const hud = (isHoldingMouse: boolean, isCovered: boolean) => createElement(FirstPersonHud, { isHoldingMouse, isCovered });

beforeEach(() => void vi.useFakeTimers());
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe.each([
  ["first person", () => hud(false, false)],
  ["telescope", () => createElement(TelescopeView)],
])("controls of the %s", (_name, view) => {
  it("are shown long enough to read, then go away", () => {
    render(view());
    wait(HINT_LIFETIME_MS - 1);
    expect(isHintVisible()).toBe(true);
    wait(1);
    expect(isHintVisible()).toBe(false);
  });

  it("are shown again on the next visit", () => {
    render(view()).unmount();
    wait(HINT_LIFETIME_MS);
    render(view());
    expect(isHintVisible()).toBe(true);
  });
});

it("a closed window or a released mouse does not bring back a hint whose time is over", () => {
  const { rerender } = render(hud(false, false));
  wait(HINT_LIFETIME_MS / 2);
  rerender(hud(false, true));
  expect(isHintVisible()).toBe(false);
  wait(HINT_LIFETIME_MS / 2);
  rerender(hud(false, false));
  expect(isHintVisible()).toBe(false);
  rerender(hud(true, false));
  rerender(hud(false, false));
  expect(isHintVisible()).toBe(false);
});

it("the hint gives way at once when the mouse is held", () => {
  const { rerender } = render(hud(false, false));
  rerender(hud(true, false));
  expect(isHintVisible()).toBe(false);
});
