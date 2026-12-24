import { describe, expect, it } from "vitest";
import {
  MEMORY_SHOW_INITIAL_MS,
  MEMORY_SHOW_LIT_MS,
  MEMORY_SHOW_STEP_MS,
  canAcceptMemoryInput,
  canApplyMemoryProgress,
  evaluateMemoryTilePress,
  getMemoryShowSchedule,
  resolveMemoryTileFromKey,
  type MemoryKeyInput,
  type MemorySeatProgress,
} from "./partyMemory.ts";

function makeKey(overrides: Partial<MemoryKeyInput>): MemoryKeyInput {
  return {
    code: "",
    key: "",
    ctrlKey: false,
    metaKey: false,
    altKey: false,
    ...overrides,
  };
}

describe("partyMemory", () => {
  describe("getMemoryShowSchedule", () => {
    it("transitions directly to racing when the final tile turns off with no dead gap", () => {
      for (const len of [1, 3, 4, 5, 6]) {
        const schedule = getMemoryShowSchedule(len);
        expect(schedule.steps).toHaveLength(len);
        const last = schedule.steps[len - 1]!;
        expect(last.litAtMs).toBe(MEMORY_SHOW_INITIAL_MS + (len - 1) * MEMORY_SHOW_STEP_MS);
        expect(last.offAtMs).toBe(last.litAtMs + MEMORY_SHOW_LIT_MS);
        expect(schedule.racingAtMs).toBe(last.offAtMs);
      }
    });

    it("handles an empty pattern safely", () => {
      const schedule = getMemoryShowSchedule(0);
      expect(schedule.steps).toEqual([]);
      expect(schedule.racingAtMs).toBe(MEMORY_SHOW_INITIAL_MS);
    });
  });

  describe("canAcceptMemoryInput & canApplyMemoryProgress", () => {
    it("rejects local input during showing before the last tile appears and accepts once the last tile is revealed", () => {
      expect(canAcceptMemoryInput("idle", false)).toBe(false);
      expect(canAcceptMemoryInput("idle", true)).toBe(false);
      expect(canAcceptMemoryInput("showing", false)).toBe(false);
      expect(canAcceptMemoryInput("showing", true)).toBe(true);
      expect(canAcceptMemoryInput("racing", false)).toBe(true);
      expect(canAcceptMemoryInput("racing", true)).toBe(true);
      expect(canAcceptMemoryInput("round_over", true)).toBe(false);
    });

    it("accepts peer progress updates during showing and racing only", () => {
      expect(canApplyMemoryProgress("idle")).toBe(false);
      expect(canApplyMemoryProgress("showing")).toBe(true);
      expect(canApplyMemoryProgress("racing")).toBe(true);
      expect(canApplyMemoryProgress("round_over")).toBe(false);
    });
  });

  describe("resolveMemoryTileFromKey", () => {
    it("resolves top-row Digit1-Digit9 across EN, RU, Shift, and AZERTY layouts", () => {
      for (let d = 1; d <= 9; d += 1) {
        expect(resolveMemoryTileFromKey(makeKey({ code: `Digit${d}`, key: String(d) }))).toBe(d - 1);
      }
      expect(resolveMemoryTileFromKey(makeKey({ code: "Digit3", key: "№" }))).toBe(2);
      expect(resolveMemoryTileFromKey(makeKey({ code: "Digit1", key: "&" }))).toBe(0);
      expect(resolveMemoryTileFromKey(makeKey({ code: "Digit2", key: "é" }))).toBe(1);
    });

    it("resolves Numpad1-Numpad9 with NumLock both on and off", () => {
      for (let d = 1; d <= 9; d += 1) {
        expect(resolveMemoryTileFromKey(makeKey({ code: `Numpad${d}`, key: String(d) }))).toBe(d - 1);
      }
      expect(resolveMemoryTileFromKey(makeKey({ code: "Numpad2", key: "ArrowDown" }))).toBe(1);
      expect(resolveMemoryTileFromKey(makeKey({ code: "Numpad7", key: "Home" }))).toBe(6);
    });

    it("falls back to event.key 1-9 when code is unmapped", () => {
      for (let d = 1; d <= 9; d += 1) {
        expect(resolveMemoryTileFromKey(makeKey({ code: "Unidentified", key: String(d) }))).toBe(d - 1);
      }
    });

    it("ignores zero, non-digit keys, and modifier shortcuts", () => {
      expect(resolveMemoryTileFromKey(makeKey({ code: "Digit0", key: "0" }))).toBeNull();
      expect(resolveMemoryTileFromKey(makeKey({ code: "Numpad0", key: "0" }))).toBeNull();
      expect(resolveMemoryTileFromKey(makeKey({ code: "KeyA", key: "a" }))).toBeNull();
      expect(resolveMemoryTileFromKey(makeKey({ code: "Digit1", key: "1", ctrlKey: true }))).toBeNull();
      expect(resolveMemoryTileFromKey(makeKey({ code: "Digit1", key: "1", metaKey: true }))).toBeNull();
      expect(resolveMemoryTileFromKey(makeKey({ code: "Digit1", key: "1", altKey: true }))).toBeNull();
    });
  });

  describe("evaluateMemoryTilePress", () => {
    it("advances step by step through rapid consecutive presses and marks done on final tile", () => {
      const pattern = [2, 6, 4];
      let prog: MemorySeatProgress = { step: 0, done: false, fault: false };

      const r1 = evaluateMemoryTilePress(pattern, prog, 2);
      expect(r1).toEqual({ outcome: "good", nextProgress: { step: 1, done: false, fault: false } });
      prog = r1!.nextProgress;

      const r2 = evaluateMemoryTilePress(pattern, prog, 6);
      expect(r2).toEqual({ outcome: "good", nextProgress: { step: 2, done: false, fault: false } });
      prog = r2!.nextProgress;

      const r3 = evaluateMemoryTilePress(pattern, prog, 4);
      expect(r3).toEqual({ outcome: "good", nextProgress: { step: 3, done: true, fault: false } });
      prog = r3!.nextProgress;

      expect(evaluateMemoryTilePress(pattern, prog, 0)).toBeNull();
    });

    it("faults on a wrong tile and ignores further presses after fault", () => {
      const pattern = [2, 6, 4];
      const r1 = evaluateMemoryTilePress(pattern, { step: 0, done: false, fault: false }, 5);
      expect(r1).toEqual({ outcome: "miss", nextProgress: { step: 0, done: false, fault: true } });
      expect(evaluateMemoryTilePress(pattern, r1!.nextProgress, 2)).toBeNull();
    });
  });
});
