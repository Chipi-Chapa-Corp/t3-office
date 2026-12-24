import { beforeEach, expect, it, vi } from "vitest";
import { FullLookGrace, rememberCompiled, wereCompiledBefore } from "./lookSwitch.ts";

const shader = (name: string) => ({ vertexShader: `vertex ${name}`, fragmentShader: `fragment ${name}` });

beforeEach(() => {
  const kept = new Map<string, string>();
  vi.stubGlobal("localStorage", { getItem: (key: string) => kept.get(key) ?? null, setItem: (key: string, value: string) => kept.set(key, value) });
});

it("starts in the full look only when this browser has compiled every shader of it", () => {
  const [ground, facade] = [shader("ground"), shader("facade")];
  expect(wereCompiledBefore([ground])).toBe(false);
  rememberCompiled([ground, facade]);
  expect(wereCompiledBefore([facade, ground])).toBe(true);
  expect(wereCompiledBefore([ground, shader("facade after an update")])).toBe(false);
});

it("waits a moment for the full look on a fast machine and never on a slow one", () => {
  const fast = new FullLookGrace(1000);
  expect(fast.isOver(1050)).toBe(false);
  expect(fast.isOver(1400)).toBe(false);
  expect(fast.isOver(1451)).toBe(true);
  expect(new FullLookGrace(1000).isOver(1900)).toBe(true);
});
