// @vitest-environment happy-dom
import { createElement } from "react";
import { afterEach, expect, it, vi } from "vitest";
import { announceReady, startApp } from "./liveUpdate.tsx";

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

async function update(buildId: string, entryJs: string): Promise<void> {
  const build = { buildId, entryJs, earlyJs: entryJs, cssFiles: [], startFiles: [] };
  window.__T3_OFFICE_HOT__!.applyUpdate(build, false);
  await import(/* @vite-ignore */ entryJs);
  await new Promise((resolve) => setImmediate(resolve));
  window.__T3_OFFICE_HOT__!.applyUpdate(build, false);
}

it("shows the working version again when the next one crashes, and does not try that one twice", async () => {
  vi.spyOn(console, "error").mockImplementation(() => undefined);
  const report = vi.spyOn(navigator, "sendBeacon").mockReturnValue(true);
  const container = document.body.appendChild(document.createElement("div"));
  startApp(container, () => createElement("p", null, "working"), "/assets/old.js");
  await vi.waitFor(() => expect(container.textContent).toBe("working"));

  const crashed = vi.fn();
  Object.assign(globalThis, { crashed });
  const entryJs = `data:text/javascript,window.__T3_OFFICE_HOT__.registerApp(() => { crashed(); throw new Error("broken build"); })`;
  await update("broken", entryJs);
  await vi.waitFor(() => expect(crashed).toHaveBeenCalled());
  await vi.waitFor(() => expect(container.textContent).toBe("working"));
  announceReady();
  await vi.waitFor(() => expect(report).toHaveBeenCalledOnce());
  expect(report.mock.calls[0]![1]).toMatch(/version broken.*broken build/);

  crashed.mockClear();
  await update("broken", entryJs);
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
  await update("stuck", entryJs);
  await vi.waitFor(() => expect(container.textContent).toBe("stuck"));
  await vi.advanceTimersByTimeAsync(55_000);
  expect(container.textContent).toBe("stuck");
  await vi.advanceTimersByTimeAsync(10_000);
  await vi.waitFor(() => expect(container.textContent).toBe(kept));
});

it("keeps the working version on the screen until the next one has prepared its world", async () => {
  let finish = (): void => undefined;
  Object.assign(globalThis, { show: (text: string) => () => createElement("p", null, text), prepared: new Promise<void>((resolve) => (finish = resolve)) });
  const container = document.body.appendChild(document.createElement("div"));
  startApp(container, () => createElement("p", null, "working"), "/assets/old.js");
  const entryJs = `data:text/javascript,window.__T3_OFFICE_HOT__.registerApp(show("next"), prepared)`;
  await update("next", entryJs);
  await new Promise((resolve) => setTimeout(resolve, 100));
  expect(container.textContent).toBe("working");
  finish();
  await new Promise((resolve) => setTimeout(resolve));
  await update("next", entryJs);
  await vi.waitFor(() => expect(container.textContent).toBe("next"));
  announceReady();
});

it("shows the next version as soon as it is loaded when the one on the screen fails meanwhile", async () => {
  Object.assign(globalThis, { show: (text: string) => () => createElement("p", null, text) });
  const container = document.body.appendChild(document.createElement("div"));
  startApp(container, () => createElement("p", null, "stuck"), "/assets/old.js");
  const entryJs = `data:text/javascript,window.__T3_OFFICE_HOT__.registerApp(show("rescue"))`;
  const build = { buildId: "rescue", entryJs, earlyJs: entryJs, cssFiles: [], startFiles: [] };
  window.__T3_OFFICE_HOT__!.applyUpdate(build, false);
  window.__T3_OFFICE_HOT__!.applyUpdate(build, true);
  await vi.waitFor(() => expect(container.textContent).toBe("rescue"));
  announceReady();
});

it("goes back to a version that this page has already loaded", async () => {
  Object.assign(globalThis, { show: (text: string) => () => createElement("p", null, text) });
  const entryOf = (text: string) => `data:text/javascript,window.__T3_OFFICE_HOT__.registerApp(show("${text}"))`;
  const container = document.body.appendChild(document.createElement("div"));
  startApp(container, () => createElement("p", null, "first"), entryOf("first"));
  await vi.waitFor(() => expect(container.textContent).toBe("first"));
  await import(entryOf("first"));

  for (const text of ["second", "first", "second"]) {
    await update(text, entryOf(text));
    await vi.waitFor(() => expect(container.textContent).toBe(text));
    announceReady();
    await new Promise((resolve) => setTimeout(resolve));
  }
});
