import childProcess from "node:child_process";
import fs from "node:fs";
import { registerHooks, syncBuiltinESMExports } from "node:module";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

type Operation = (...args: unknown[]) => unknown;
type Operations = Record<string, unknown>;

const PRELOAD = pathToFileURL(path.join(import.meta.dirname, "preload.ts")).href;
const MAKES_CHILDREN = ["spawn", "spawnSync", "execFile", "execFileSync", "exec", "execSync", "fork"];
const PATTERNS = ["glob", "globSync"];
const INSTALLED = /\/node_modules(\/|$)/;

export const ROOT = path.resolve(import.meta.dirname, "../../..");

export function startTrace(log: string): (file: string) => void {
  const { appendFileSync, existsSync } = fs;
  const seen = new Set([log]);

  const note = (file: string): void => {
    if (seen.has(file) || INSTALLED.test(file)) return;
    seen.add(file);
    appendFileSync(log, `${existsSync(file) ? "+" : "-"}${file}\n`);
  };

  const wrap = (operations: Operations, name: string, before: (args: unknown[]) => void): void => {
    const original = operations[name] as Operation;
    const traced = function (this: unknown, ...args: unknown[]) {
      before(args);
      return Reflect.apply(original, this, args);
    };
    operations[name] = Object.defineProperties(traced, Object.getOwnPropertyDescriptors(original));
  };

  const noteTarget = ([target]: unknown[]): void => {
    if (typeof target === "string") note(path.resolve(target));
    else if (Buffer.isBuffer(target)) note(path.resolve(target.toString()));
    else if (typeof target === "object" && target !== null && "href" in target) note(fileURLToPath(String(target.href)));
  };
  for (const operations of [fs, fs.promises] as unknown as Operations[]) {
    for (const [name, operation] of Object.entries(operations)) {
      if (typeof operation !== "function" || /^[A-Z_]/.test(name)) continue;
      wrap(operations, name, PATTERNS.includes(name) ? () => note(ROOT) : noteTarget);
    }
  }

  for (const name of MAKES_CHILDREN) {
    wrap(childProcess as unknown as Operations, name, ([command, ...rest]) => {
      const options = rest.find((arg): arg is childProcess.SpawnOptions => typeof arg === "object" && arg !== null && !Array.isArray(arg));
      const isTraced = !options?.env || options.env.CHECKS_TRACE === log;
      const isNode = name === "fork" || command === process.execPath;
      if (!isTraced || name.startsWith("exec") && !name.startsWith("execFile")) note(ROOT);
      if (!isNode) note(path.join("/", String(command)));
      for (const arg of rest.flat()) if (typeof arg === "string" && existsSync(arg)) note(path.resolve(arg));
    });
  }
  syncBuiltinESMExports();

  registerHooks({
    load(url, context, nextLoad) {
      if (url.startsWith("file:")) note(fileURLToPath(url));
      return nextLoad(url, context);
    },
  });

  process.env.CHECKS_TRACE = log;
  process.env.NODE_OPTIONS = `--import=${PRELOAD}`;
  return note;
}
