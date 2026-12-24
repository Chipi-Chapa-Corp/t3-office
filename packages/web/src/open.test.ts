// @vitest-environment happy-dom
import type { FrontendBuildInfo } from "@t3-office/protocol";
import { beforeEach, expect, it, vi } from "vitest";

const DAY_MS = 24 * 60 * 60 * 1000;
let started: string[];
let saved: Map<string, string>;

function build(buildId: string, code = ""): FrontendBuildInfo {
  const script = (name: string) => `data:text/javascript,${code};globalThis.started.push("${name}")//${Math.random()}`;
  return { buildId, earlyJs: script(`${buildId} early`), entryJs: script(buildId), cssFiles: [], startFiles: [] };
}

async function launch(newest: FrontendBuildInfo, expected: string): Promise<void> {
  started.length = 0;
  for (const [key, value] of saved) saved.set(key, value.replaceAll(/\/\/0\.\d+/g, () => `//${Math.random()}`));
  document.head.innerHTML = "";
  document.head.append(Object.assign(document.createElement("meta"), { name: "build", content: JSON.stringify(newest) }));
  vi.resetModules();
  await import("./open.ts");
  await vi.waitFor(() => expect(started).toEqual([`${expected} early`, expected]));
}

beforeEach(() => {
  started = [];
  Object.assign(globalThis, { started });
  saved = new Map();
  vi.stubGlobal("localStorage", {
    getItem: (key: string) => saved.get(key) ?? null,
    setItem: (key: string, value: string) => void saved.set(key, value),
    removeItem: (key: string) => void saved.delete(key),
  });
  vi.useRealTimers();
});

it("opens the version that worked last time, and the new one the time after that", async () => {
  await launch(build("first"), "first");
  window.__T3_OFFICE_VERSIONS__!.settle();
  await launch(build("second"), "first");
  window.__T3_OFFICE_VERSIONS__!.settle();
  await launch(build("second"), "second");
});

it("opens the version that an update brought into the open page", async () => {
  await launch(build("first"), "first");
  window.__T3_OFFICE_VERSIONS__!.settle();
  window.__T3_OFFICE_VERSIONS__!.keep(build("second"));
  await launch(build("third"), "second");
});

it("does not come back to a version that never got ready", async () => {
  await launch(build("first"), "first");
  window.__T3_OFFICE_VERSIONS__!.settle();
  await launch(build("second"), "first");
  await launch(build("second"), "second");
});

it("opens the new version when the files of the kept one are gone", async () => {
  await launch(build("first"), "first");
  window.__T3_OFFICE_VERSIONS__!.keep(build("lost", `throw new Error("gone")`));
  await launch(build("second"), "second");
});

it.each([
  { trouble: "a model is missing on the host", startFiles: ["/assets/lost.bin"], happen: () => document.querySelector("link")!.dispatchEvent(new Event("error")) },
  { trouble: "it crashes", startFiles: [], happen: () => window.__T3_OFFICE_VERSIONS__!.giveUp() },
  { trouble: "it has not joined after half a minute", startFiles: [], happen: () => vi.advanceTimersByTime(30_000) },
  {
    trouble: "it is not ready a minute after joining",
    startFiles: [],
    happen: () => {
      window.__T3_OFFICE_VERSIONS__!.join();
      vi.advanceTimersByTime(60_000);
    },
  },
])("puts the new version in place of the kept one when $trouble", async ({ startFiles, happen }) => {
  await launch(build("first"), "first");
  window.__T3_OFFICE_VERSIONS__!.keep({ ...build("kept"), startFiles });
  const applyUpdate = vi.fn();
  window.__T3_OFFICE_HOT__ = { applyUpdate };
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
  const newest = build("newest");
  await launch(newest, "kept");
  if (startFiles.length === 0) expect(applyUpdate).not.toHaveBeenCalled();
  happen();
  await vi.waitFor(() => expect(applyUpdate).toHaveBeenCalledExactlyOnceWith(newest, true));
  await launch(newest, "newest");
});

it("does not hurry a slow device that has joined", async () => {
  await launch(build("first"), "first");
  window.__T3_OFFICE_VERSIONS__!.settle();
  const applyUpdate = vi.fn();
  window.__T3_OFFICE_HOT__ = { applyUpdate };
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
  await launch(build("second"), "first");
  await vi.advanceTimersByTimeAsync(25_000);
  window.__T3_OFFICE_VERSIONS__!.join();
  await vi.advanceTimersByTimeAsync(55_000);
  expect(applyUpdate).not.toHaveBeenCalled();
});

it("lets a kept version that got ready stay, also when it joins again", async () => {
  await launch(build("first"), "first");
  window.__T3_OFFICE_VERSIONS__!.settle();
  const applyUpdate = vi.fn();
  window.__T3_OFFICE_HOT__ = { applyUpdate };
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
  await launch(build("second"), "first");
  window.__T3_OFFICE_VERSIONS__!.settle();
  window.__T3_OFFICE_VERSIONS__!.join();
  await vi.advanceTimersByTimeAsync(90_000);
  expect(applyUpdate).not.toHaveBeenCalled();
});

it("does not keep a version that crashed after it got ready", async () => {
  await launch(build("first"), "first");
  window.__T3_OFFICE_VERSIONS__!.settle();
  window.__T3_OFFICE_VERSIONS__!.giveUp();
  await launch(build("second"), "second");
});

it("opens the new version when the kept one is older than a day", async () => {
  await launch(build("first"), "first");
  window.__T3_OFFICE_VERSIONS__!.settle();
  vi.useFakeTimers({ toFake: ["Date"], now: Date.now() + DAY_MS });
  await launch(build("second"), "second");
});
