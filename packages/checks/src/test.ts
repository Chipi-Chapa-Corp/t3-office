import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { parseArgs } from "node:util";
import { Inputs } from "./inputs.ts";
import { History, readRecords, type Replay, writeRecord } from "./records.ts";
import { readPassed } from "./reporter.ts";
import { ROOT } from "./trace.ts";

const { values: options, positionals: areas } = parseArgs({
  allowPositionals: true,
  options: {
    name: { type: "string" },
    except: { type: "string", multiple: true, default: [] },
    pool: { type: "string", default: "forks" },
    workers: { type: "string", default: String(os.availableParallelism()) },
    plan: { type: "boolean" },
  },
});
const isIn = (areas: readonly string[], file: string) => areas.some((area) => file.startsWith(`${area}/`));

const now = new Inputs();
const history = new History(process.env.CHECKS_AFRESH ? [] : readRecords(options.name!), now);
const tests = now.files.filter((file) => file.endsWith(".test.ts") && isIn(areas, file) && !isIn(options.except, file));
const passes = new Map<string, Replay>();
const toRun: string[] = [];
for (const test of tests) {
  const replay = history.replay(test);
  if (replay) passes.set(test, replay);
  else toRun.push(test);
}
if (options.plan) {
  console.log(toRun.join("\n"));
  process.exit();
}
const saved = [...passes.values()].reduce((total, { seconds }) => total + seconds, 0);
console.log(`${passes.size} of ${tests.length} test files passed before with the same inputs, which saves ${Math.round(saved)} s of tests. Running ${toRun.length}:`);
for (const test of toRun) console.log(`  ${test}: ${history.reasonToRun(test)}`);

if (toRun.length > 0) {
  const traces = fs.mkdtempSync(path.join(os.tmpdir(), "t3-office-checks-"));
  const { status } = spawnSync(
    path.join(ROOT, "node_modules/.bin/vitest"),
    ["run", "--reporter=default", `--reporter=${path.join(import.meta.dirname, "reporter.ts")}`, "--pool", options.pool, "--minWorkers", options.workers, "--maxWorkers", options.workers, ...toRun],
    { cwd: ROOT, stdio: "inherit", env: { ...process.env, CHECKS_TRACES: traces } },
  );
  process.exitCode = status ?? 1;
  for (const { test, seconds } of readPassed(traces)) passes.set(test, { seconds, inputs: now.fromTrace(path.join(traces, encodeURIComponent(test))) });
}
writeRecord(options.name!, passes, now);
