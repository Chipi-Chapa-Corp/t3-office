import fs from "node:fs";
import path from "node:path";
import type { Reporter, TestModule } from "vitest/node";
import { ROOT } from "./trace.ts";

const REPORT = "passed.json";

interface Passed {
  readonly test: string;
  readonly seconds: number;
}

export function readPassed(directory: string): Passed[] {
  return JSON.parse(fs.readFileSync(path.join(directory, REPORT), "utf8")) as Passed[];
}

export default class PassedReporter implements Reporter {
  onTestRunEnd(modules: readonly TestModule[], unhandledErrors: readonly unknown[]): void {
    const passed: Passed[] = unhandledErrors.length > 0 ? [] : modules.filter((module) => module.ok()).map((module) => {
      const { collectDuration, duration } = module.diagnostic();
      return { test: path.relative(ROOT, module.moduleId), seconds: Math.round(collectDuration + duration) / 1000 };
    });
    fs.writeFileSync(path.join(process.env.CHECKS_TRACES!, REPORT), JSON.stringify(passed));
  }
}
