import type { WorkBench } from "@t3-office/protocol";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { BenchStore } from "./benchStore.ts";

const WHEEL = "pottery-12-wheel-1";
const FRAME_MS = 16;

function sit() {
  const sent: WorkBench[] = [];
  const store = new BenchStore((request) => sent.push(request), () => Date.now());
  store.setAll([], "me");
  const echo = ({ id, work }: WorkBench) => store.hear({ id, work, by: "me", at: Date.now() });
  return { store, sent, echo };
}

describe("work on a bench", () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => void vi.useRealTimers());

  it("shows at once, is told ten times a second at most, and the last change is always told", () => {
    const { store, sent } = sit();
    for (let i = 0; i < 63; i += 1) {
      store.work(WHEEL, `w${i}`);
      expect(store.get(WHEEL)?.work).toBe(`w${i}`);
      vi.advanceTimersByTime(FRAME_MS);
    }
    expect(sent.length).toBeLessThanOrEqual(11);
    vi.advanceTimersByTime(1_000);
    expect(sent.at(-1)?.work).toBe("w62");
  });

  it("does not jump back when the server repeats what I did a moment ago", () => {
    const { store, sent, echo } = sit();
    store.work(WHEEL, "a");
    vi.advanceTimersByTime(100);
    store.work(WHEEL, "b");
    store.work(WHEEL, "c");
    echo(sent[0]!);
    expect(store.get(WHEEL)?.work).toBe("c");
    vi.advanceTimersByTime(100);
    echo(sent[1]!);
    expect(store.get(WHEEL)?.work).toBe("c");
  });

  it("follows somebody else at once and is empty when they clear it", () => {
    const { store } = sit();
    store.work(WHEEL, "mine");
    store.hear({ id: WHEEL, work: "theirs", by: "bob", at: 5 });
    expect(store.get(WHEEL)).toMatchObject({ work: "theirs", by: "bob" });
    store.hear({ id: WHEEL, work: "", by: "bob", at: 6 });
    expect(store.get(WHEEL)).toBeNull();
  });
});
