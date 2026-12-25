import { spawnSync } from "node:child_process";
import { parseArgs } from "node:util";
import { Inputs } from "./inputs.ts";
import { History, readRecords, writeRecord } from "./records.ts";
import { ROOT } from "./trace.ts";

const { values: { name, reads }, positionals } = parseArgs({
  allowPositionals: true,
  options: { name: { type: "string" }, reads: { type: "string", multiple: true, default: [] } },
});

const now = new Inputs();
const command = positionals.join(" ");
const check = [...reads, command].join(" ");
const history = new History(process.env.CHECKS_AFRESH ? [] : readRecords(name!), now);
const replay = history.replay(check);
if (replay) {
  console.log(`Passed before with the same inputs: ${command}`);
  writeRecord(name!, new Map([[check, replay]]), now);
} else {
  console.log(`${command}: ${history.reasonToRun(check)}`);
  const start = performance.now();
  const { status } = spawnSync("bash", ["-euo", "pipefail", "-c", command], { cwd: ROOT, stdio: "inherit" });
  if (status === 0) writeRecord(name!, new Map([[check, { seconds: Math.round(performance.now() - start) / 1000, inputs: reads }]]), now);
  process.exitCode = status ?? 1;
}
