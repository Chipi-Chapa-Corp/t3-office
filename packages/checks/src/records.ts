import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { EVERYTHING, type Inputs } from "./inputs.ts";
import { ROOT } from "./trace.ts";

const REFS = "refs/checked/";
const RECORDS = path.join(ROOT, "node_modules/.checked");

const fileOf = (name: string): string => path.join(RECORDS, `${name}.json`);

interface Pass {
  readonly seconds: number;
  readonly inputs: readonly number[];
}

export interface CheckRecord {
  readonly inputs: ReadonlyArray<readonly [name: string, content: string]>;
  readonly passes: Readonly<Record<string, Pass>>;
}

export interface Replay {
  readonly seconds: number;
  readonly inputs: readonly string[];
}

export function readRecords(name: string): CheckRecord[] {
  const file = fileOf(name);
  const kept = fs.existsSync(file) ? [fs.readFileSync(file, "utf8")] : [];
  return [...kept, ...readPublished(path.basename(file))].map((text) => JSON.parse(text) as CheckRecord);
}

function readPublished(file: string): string[] {
  const commits = execFileSync("git", ["for-each-ref", "--sort=-creatordate", "--format=%(objectname)", REFS], { cwd: ROOT, encoding: "utf8" }).split("\n").filter(Boolean);
  const answer = execFileSync("git", ["cat-file", "--batch"], { cwd: ROOT, input: commits.map((commit) => `${commit}:${file}\n`).join(""), maxBuffer: 2 ** 30 });
  const texts: string[] = [];
  for (let at = 0; at < answer.length; ) {
    const start = answer.indexOf("\n", at) + 1;
    const [, type, size] = answer.toString("utf8", at, start).trim().split(" ");
    if (type !== "blob") {
      at = start;
      continue;
    }
    const end = start + Number(size);
    texts.push(answer.toString("utf8", start, end));
    at = end + 1;
  }
  return texts;
}

export class History {
  readonly #records: ReadonlyArray<{ readonly record: CheckRecord; readonly changed: ReadonlySet<number> }>;

  constructor(records: readonly CheckRecord[], now: Inputs) {
    this.#records = records.map((record) => ({
      record,
      changed: new Set(record.inputs.flatMap(([name, content], index) => (now.contentOf(name) === content ? [] : [index]))),
    }));
  }

  replay(check: string): Replay | null {
    for (const { record, changed } of this.#records) {
      const pass = record.passes[check];
      if (pass && !pass.inputs.some((input) => changed.has(input))) return { seconds: pass.seconds, inputs: pass.inputs.map((input) => record.inputs[input]![0]) };
    }
    return null;
  }

  reasonToRun(check: string): string {
    let nearest: string[] | null = null;
    for (const { record, changed } of this.#records) {
      const pass = record.passes[check];
      if (!pass) continue;
      const differences = pass.inputs.filter((input) => changed.has(input)).map((input) => record.inputs[input]![0]);
      if (!nearest || differences.length < nearest.length) nearest = differences;
    }
    if (!nearest) return "never passed before";
    const [first, ...others] = nearest.map((input) => (input === EVERYTHING ? "an input nobody tracks" : input));
    return others.length ? `${first} and ${others.length} more changed` : `${first} changed`;
  }

  usualSeconds(check: string): number {
    return this.#records.find(({ record }) => record.passes[check])?.record.passes[check]!.seconds ?? Infinity;
  }
}

export function writeRecord(name: string, passes: ReadonlyMap<string, Replay>, now: Inputs): void {
  const names = [...new Set([...passes.values()].flatMap(({ inputs }) => inputs))].sort();
  const indexes = new Map(names.map((input, index) => [input, index]));
  const lines = [...passes].sort(([a], [b]) => a.localeCompare(b)).map(([check, { seconds, inputs }]) => `${JSON.stringify(check)}:${JSON.stringify({ seconds, inputs: inputs.map((input) => indexes.get(input)) })}`);
  fs.mkdirSync(RECORDS, { recursive: true });
  fs.writeFileSync(fileOf(name), `{"inputs":[\n${names.map((input) => JSON.stringify([input, now.contentOf(input)])).join(",\n")}\n],"passes":{\n${lines.join(",\n")}\n}}\n`);
}
