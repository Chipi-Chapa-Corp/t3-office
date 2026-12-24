// @vitest-environment happy-dom
import { createElement } from "react";
import { act, cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { HINT_LIFETIME_MS } from "./ControlsHint.tsx";
import type { MouseMode } from "../lib/world/viewpoint.ts";
import { FirstPersonHud } from "./FirstPersonHud.tsx";
import { TelescopeView } from "./TelescopeView.tsx";

const isHintVisible = (hint = /look around/) => getComputedStyle(screen.getByText(hint)).visibility === "visible";
const wait = (ms: number) => act(() => vi.advanceTimersByTime(ms));
const hud = (mouse: MouseMode, isCovered: boolean) => createElement(FirstPersonHud, { mouse, isCovered });

beforeEach(() => void vi.useFakeTimers());
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe.each([
  ["first person", () => hud("free", false)],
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
  const { rerender } = render(hud("free", false));
  wait(HINT_LIFETIME_MS / 2);
  rerender(hud("free", true));
  expect(isHintVisible()).toBe(false);
  wait(HINT_LIFETIME_MS / 2);
  rerender(hud("free", false));
  expect(isHintVisible()).toBe(false);
  rerender(hud("held", false));
  rerender(hud("free", false));
  expect(isHintVisible()).toBe(false);
});

it("the hint gives way at once when the mouse is held", () => {
  const { rerender } = render(hud("free", false));
  rerender(hud("held", false));
  expect(isHintVisible()).toBe(false);
});

it("the way back to the cursor is told from the moment it matters, and only where the mouse is not locked", () => {
  const { rerender } = render(hud("free", false));
  wait(HINT_LIFETIME_MS * 2);
  rerender(hud("held", false));
  expect(isHintVisible(/Esc/)).toBe(false);
  rerender(hud("loose", false));
  wait(HINT_LIFETIME_MS - 1);
  expect(isHintVisible(/Esc/)).toBe(true);
  wait(1);
  expect(isHintVisible(/Esc/)).toBe(false);
});
