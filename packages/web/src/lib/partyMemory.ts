export type MemoryPhase = "idle" | "showing" | "racing" | "round_over";

export interface MemorySeatProgress {
  readonly step: number;
  readonly done: boolean;
  readonly fault: boolean;
}

export interface MemoryShowStep {
  readonly index: number;
  readonly litAtMs: number;
  readonly offAtMs: number;
}

export interface MemoryShowSchedule {
  readonly steps: readonly MemoryShowStep[];
  readonly racingAtMs: number;
}

export interface MemoryKeyInput {
  readonly code: string;
  readonly key: string;
  readonly ctrlKey: boolean;
  readonly metaKey: boolean;
  readonly altKey: boolean;
}

export interface MemoryTilePressResult {
  readonly outcome: "good" | "miss";
  readonly nextProgress: MemorySeatProgress;
}

export const MEMORY_SHOW_INITIAL_MS = 360;
export const MEMORY_SHOW_STEP_MS = 580;
export const MEMORY_SHOW_LIT_MS = 400;

const CODE_TILE_RE = /^(?:Digit|Numpad)([1-9])$/;
const KEY_TILE_RE = /^([1-9])$/;

export function getMemoryShowSchedule(patternLength: number): MemoryShowSchedule {
  if (patternLength <= 0) {
    return { steps: [], racingAtMs: MEMORY_SHOW_INITIAL_MS };
  }
  const steps: MemoryShowStep[] = [];
  for (let index = 0; index < patternLength; index += 1) {
    const litAtMs = MEMORY_SHOW_INITIAL_MS + index * MEMORY_SHOW_STEP_MS;
    steps.push({ index, litAtMs, offAtMs: litAtMs + MEMORY_SHOW_LIT_MS });
  }
  const lastStep = steps[steps.length - 1]!;
  return { steps, racingAtMs: lastStep.offAtMs };
}

export function canAcceptMemoryInput(phase: MemoryPhase, lastTileShown: boolean): boolean {
  return phase === "racing" || (phase === "showing" && lastTileShown);
}

export function canApplyMemoryProgress(phase: MemoryPhase): boolean {
  return phase === "racing" || phase === "showing";
}

export function resolveMemoryTileFromKey(event: MemoryKeyInput): number | null {
  if (event.ctrlKey || event.metaKey || event.altKey) return null;
  const codeMatch = CODE_TILE_RE.exec(event.code);
  if (codeMatch) {
    return Number(codeMatch[1]) - 1;
  }
  const keyMatch = KEY_TILE_RE.exec(event.key);
  if (keyMatch) {
    return Number(keyMatch[1]) - 1;
  }
  return null;
}

export function evaluateMemoryTilePress(
  pattern: readonly number[],
  current: MemorySeatProgress,
  tile: number,
): MemoryTilePressResult | null {
  if (current.done || current.fault || pattern.length === 0) return null;
  if (tile === pattern[current.step]) {
    const nextStep = current.step + 1;
    return {
      outcome: "good",
      nextProgress: {
        step: nextStep,
        done: nextStep >= pattern.length,
        fault: false,
      },
    };
  }
  return {
    outcome: "miss",
    nextProgress: {
      step: current.step,
      done: false,
      fault: true,
    },
  };
}
