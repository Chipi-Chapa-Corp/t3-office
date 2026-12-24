// @vitest-environment happy-dom
import { createElement } from "react";
import { afterEach, expect, it, vi } from "vitest";
import { announceReady, startApp } from "./liveUpdate.tsx";

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

it("shows the working version again when the next one crashes, and does not try that one twice", async () => {
  vi.spyOn(console, "error").mockImplementation(() => undefined);
  const report = vi.spyOn(navigator, "sendBeacon").mockReturnValue(true);
  const container = document.body.appendChild(document.createElement("div"));
  startApp(container, () => createElement("p", null, "working"), "/assets/old.js");
  await vi.waitFor(() => expect(container.textContent).toBe("working"));

  const crashed = vi.fn();
  Object.assign(globalThis, { crashed });
  const entryJs = `data:text/javascript,window.__T3_OFFICE_HOT__.registerApp(() => { crashed(); throw new Error("broken build"); })`;
  window.__T3_OFFICE_HOT__!.applyUpdate({ buildId: "broken", entryJs, earlyJs: entryJs, cssFiles: [], startFiles: [] });
  await vi.waitFor(() => expect(crashed).toHaveBeenCalled());
  await vi.waitFor(() => expect(container.textContent).toBe("working"));
  announceReady();
  await vi.waitFor(() => expect(report).toHaveBeenCalledOnce());
  expect(report.mock.calls[0]![1]).toMatch(/version broken.*broken build/);

  crashed.mockClear();
  window.__T3_OFFICE_HOT__!.applyUpdate({ buildId: "broken", entryJs, earlyJs: entryJs, cssFiles: [], startFiles: [] });
  await new Promise((resolve) => setTimeout(resolve, 100));
  expect(crashed).not.toHaveBeenCalled();
});

it.each([
  { tab: "open", isHidden: false, kept: "working" },
  { tab: "hidden, where nothing is drawn,", isHidden: true, kept: "stuck" },
])("after a minute without getting ready in an $tab tab it shows the $kept version", async ({ isHidden, kept }) => {
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
  vi.spyOn(console, "error").mockImplementation(() => undefined);
  vi.spyOn(navigator, "sendBeacon").mockReturnValue(true);
  vi.spyOn(document, "hidden", "get").mockReturnValue(isHidden);
  Object.assign(globalThis, { show: (text: string) => () => createElement("p", null, text) });
  const container = document.body.appendChild(document.createElement("div"));
  startApp(container, () => createElement("p", null, "working"), "/assets/old.js");
  await vi.waitFor(() => expect(container.textContent).toBe("working"));

  const entryJs = `data:text/javascript,window.__T3_OFFICE_HOT__.registerApp(show("stuck"))//${kept}`;
  window.__T3_OFFICE_HOT__!.applyUpdate({ buildId: "stuck", entryJs, earlyJs: entryJs, cssFiles: [], startFiles: [] });
  await vi.waitFor(() => expect(container.textContent).toBe("stuck"));
  await vi.advanceTimersByTimeAsync(55_000);
  expect(container.textContent).toBe("stuck");
  await vi.advanceTimersByTimeAsync(10_000);
  await vi.waitFor(() => expect(container.textContent).toBe(kept));
});

it("goes back to a version that this page has already loaded", async () => {
  Object.assign(globalThis, { show: (text: string) => () => createElement("p", null, text) });
  const entryOf = (text: string) => `data:text/javascript,window.__T3_OFFICE_HOT__.registerApp(show("${text}"))`;
  const container = document.body.appendChild(document.createElement("div"));
  startApp(container, () => createElement("p", null, "first"), entryOf("first"));
  await vi.waitFor(() => expect(container.textContent).toBe("first"));
  await import(entryOf("first"));

  for (const text of ["second", "first", "second"]) {
    window.__T3_OFFICE_HOT__!.applyUpdate({ buildId: text, entryJs: entryOf(text), earlyJs: entryOf(text), cssFiles: [], startFiles: [] });
    await vi.waitFor(() => expect(container.textContent).toBe(text));
    announceReady();
    await new Promise((resolve) => setTimeout(resolve));
  }
});
