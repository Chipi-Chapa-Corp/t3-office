import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { ROOT } from "./trace.ts";

export const EVERYTHING = ".";
const IMAGE = "the image of the machine";
export const CONFIGURATION = "the shared configuration";
const GLOB = "glob:";
const GLOB_CALLS = /import\.meta\.glob[^(]*\(\s*(\[[^\]]*\]|"[^"]*")/g;
const CONFIGURES = /^(\.github|patches|packages\/checks)$|^(packages\/[^/]+\/)?(package|tsconfig[^/]*)\.json$|^(pnpm-|\.npmrc|\.env|vite)[^/]*$/;
const MADE_FROM = new Map([[process.env.STT_MODELS_DIR, "Containerfile"]]);

const git = (...args: string[]): string => execFileSync("git", args, { cwd: ROOT, encoding: "utf8", maxBuffer: 2 ** 30 });
const digest = (text: string): string => createHash("sha1").update(text).digest("hex");

export class Inputs {
  readonly #contents = new Map<string, string>();
  readonly #answers = new Map<string, string>();

  constructor(commit = "HEAD") {
    this.#contents.set(EVERYTHING, git("rev-parse", `${commit}^{tree}`).trim());
    for (const entry of git("ls-tree", "-r", "-t", "-z", commit).split("\0").filter(Boolean)) {
      const [description, file] = entry.split("\t") as [string, string];
      this.#contents.set(file, description.split(" ")[2]!);
    }
  }

  get files(): string[] {
    return [...this.#contents.keys()];
  }

  contentOf(input: string): string {
    let answer = this.#answers.get(input);
    if (answer === undefined) this.#answers.set(input, answer = this.#read(input));
    return answer;
  }

  #read(input: string): string {
    if (input === CONFIGURATION) return digest(this.files.filter((file) => CONFIGURES.test(file)).map((file) => file + this.#contents.get(file)).join("\n") + process.version);
    if (input === IMAGE) return `${process.env.ImageOS}-${process.env.ImageVersion}`;
    if (input.startsWith(GLOB)) return digest(this.files.filter((file) => path.matchesGlob(file, input.slice(GLOB.length))).join("\n"));
    return this.#contents.get(input) ?? "missing";
  }

  fromTrace(log: string): string[] {
    const inputs = new Set([CONFIGURATION]);
    for (const line of fs.readFileSync(log, "utf8").split("\n").filter(Boolean)) {
      const input = this.#describe(line.slice(1), line.startsWith("+"));
      if (input === null) continue;
      inputs.add(input);
      if (/\.tsx?$/.test(input) && this.#contents.has(input)) for (const glob of globsOf(input)) inputs.add(glob);
    }
    return [...inputs].sort();
  }

  #describe(file: string, exists: boolean): string | null {
    const input = path.relative(ROOT, file) || EVERYTHING;
    if (!input.startsWith("..")) return exists && !this.#contents.has(input) ? EVERYTHING : input;
    if (file === os.tmpdir() || file.startsWith(`${os.tmpdir()}/`)) return null;
    for (const [directory, source] of MADE_FROM) if (directory && file.startsWith(directory)) return source;
    return IMAGE;
  }
}

function globsOf(file: string): string[] {
  const source = fs.readFileSync(path.join(ROOT, file), "utf8");
  const calls = [...source.matchAll(GLOB_CALLS)];
  if (calls.length !== source.split("import.meta.glob").length - 1) return [EVERYTHING];
  return calls.flatMap(([, patterns]) => [...patterns!.matchAll(/"([^"]+)"/g)].map(([, pattern]) => GLOB + path.join(path.dirname(file), pattern!)));
}
