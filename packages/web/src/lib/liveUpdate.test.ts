// @vitest-environment happy-dom
import { createElement } from "react";
import { expect, it, vi } from "vitest";
import { startApp } from "./liveUpdate.tsx";

it("shows the working version again when the next one crashes", async () => {
  vi.spyOn(console, "error").mockImplementation(() => undefined);
  const container = document.body.appendChild(document.createElement("div"));
  startApp(container, () => createElement("p", null, "working"), "/assets/old.js");
  await vi.waitFor(() => expect(container.textContent).toBe("working"));

  const crashed = vi.fn();
  Object.assign(globalThis, { crashed });
  const entryJs = `data:text/javascript,window.__T3_OFFICE_HOT__.registerApp(() => { crashed(); throw new Error("broken build"); })`;
  window.__T3_OFFICE_HOT__!.applyUpdate({ buildId: "broken", entryJs, cssFiles: [] });
  await vi.waitFor(() => expect(crashed).toHaveBeenCalled());
  await vi.waitFor(() => expect(container.textContent).toBe("working"));
});
