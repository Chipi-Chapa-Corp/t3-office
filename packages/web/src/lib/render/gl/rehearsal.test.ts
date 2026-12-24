import { expect, it, vi } from "vitest";
import { rehearse } from "./rehearsal.ts";

it("goes on without a rehearsal when the browser gives no second graphics context", async () => {
  vi.stubGlobal("document", { createElement: () => ({ getContext: () => null }) });
  await expect(rehearse([{ vertexShader: "", fragmentShader: "" }], "high-performance")).resolves.toBeUndefined();
});
