import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeAll, expect, it } from "vitest";

const SOURCE = path.resolve(import.meta.dirname, "../../..");
const root = fs.mkdtempSync(path.join(os.tmpdir(), "t3-office-replay-"));
const lab = "packages/lab";
const test = (body: string, imports = "") => `import { expect, it } from "vitest";\n${imports}\nit("holds", async () => {\n${body}\n});\n`;

const FILES: Record<string, string> = {
  ".gitignore": "node_modules\n",
  "package.json": '{ "type": "module" }',
  "pnpm-lock.yaml": "lockfileVersion: 9\n",
  [`${lab}/imported.ts`]: 'import { deep } from "./deep.ts";\nexport const imported = deep;\n',
  [`${lab}/deep.ts`]: "export const deep = 1;\n",
  [`${lab}/imports.test.ts`]: test("expect(imported).toBeGreaterThan(0);", 'import { imported } from "./imported.ts";'),
  [`${lab}/later.ts`]: "export const later = 1;\n",
  [`${lab}/dynamic.test.ts`]: test('expect((await import("./later.ts")).later).toBeGreaterThan(0);'),
  [`${lab}/model.bin`]: "model",
  [`${lab}/reads.test.ts`]: test('expect(fs.readFileSync(new URL("./model.bin", import.meta.url)).length).toBeGreaterThan(0);', 'import fs from "node:fs";'),
  [`${lab}/shelf/one.txt`]: "one",
  [`${lab}/lists.test.ts`]: test('expect(readdirSync("packages/lab/shelf").length).toBeGreaterThan(0);', 'import { readdirSync } from "node:fs";'),
  [`${lab}/probes.test.ts`]: test('await access("packages/lab/optional.txt").catch(() => undefined);', 'import { access } from "node:fs/promises";'),
  [`${lab}/places/a/place.ts`]: "export const place = 1;\n",
  [`${lab}/globs.test.ts`]: test('expect(Object.keys(import.meta.glob("./places/*/place.ts")).length).toBeGreaterThan(0);'),
  [`${lab}/child.ts`]: 'import fs from "node:fs";\nimport "./grandchild.ts";\nfs.readFileSync("packages/lab/childs.txt");\n',
  [`${lab}/grandchild.ts`]: "export {};\n",
  [`${lab}/childs.txt`]: "read by a child",
  [`${lab}/starts.test.ts`]: test('execFileSync(process.execPath, ["packages/lab/child.ts"]);', 'import { execFileSync } from "node:child_process";'),
  [`${lab}/__snapshots__/snapshots.test.ts.snap`]: '// Vitest Snapshot v1, https://vitest.dev/guide/snapshot.html\n\nexports[`holds 1`] = `1`;\n',
  [`${lab}/snapshots.test.ts`]: test("expect(1).toMatchSnapshot();"),
  [`${lab}/untraced.test.ts`]: test('execFileSync(process.execPath, ["--version"], { env: {} });', 'import { execFileSync } from "node:child_process";'),
  [`${lab}/fails.test.ts`]: test("expect(1).toBe(2);"),
  [`${lab}/unrelated.ts`]: "export {};\n",
};
const ALL = Object.keys(FILES).filter((file) => file.endsWith(".test.ts")).map((file) => path.basename(file, ".test.ts"));
const ALWAYS = ["fails", "untraced"];

const git = (...args: string[]) => execFileSync("git", ["-c", "user.name=lab", "-c", "user.email=lab@example.com", ...args], { cwd: root, stdio: ["ignore", "pipe", "ignore"], encoding: "utf8" });
const commit = () => {
  git("add", "-A");
  git("commit", "-qm", "change");
};
const write = (file: string, content: string) => {
  fs.mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
  fs.writeFileSync(path.join(root, file), content);
};
const check = (...options: string[]) => {
  const { NODE_OPTIONS, CHECKS_TRACE, CHECKS_TRACES, ...env } = process.env;
  return execFileSync(process.execPath, ["packages/checks/src/test.ts", "--name", "lab", lab, ...options], { cwd: root, encoding: "utf8", env, stdio: ["ignore", "pipe", "ignore"] });
};
const planned = () => check("--plan").split("\n").filter(Boolean).map((file) => path.basename(file, ".test.ts")).sort();

beforeAll(() => {
  for (const [file, content] of Object.entries(FILES)) write(file, content);
  fs.cpSync(import.meta.dirname, path.join(root, "packages/checks/src"), { recursive: true });
  fs.copyFileSync(path.join(SOURCE, "vitest.config.ts"), path.join(root, "vitest.config.ts"));
  fs.mkdirSync(path.join(root, "node_modules"));
  for (const name of ["vitest", ".bin"]) fs.symlinkSync(path.join(SOURCE, "node_modules", name), path.join(root, "node_modules", name));
  git("init", "-q");
  commit();
  expect(() => check()).toThrow();
});

afterAll(() => fs.rmSync(root, { recursive: true, force: true }));

it.each<[change: string, file: string, reruns: string[]]>([
  ["nothing a test reads", `${lab}/unrelated.ts`, []],
  ["a module imported through another one", `${lab}/deep.ts`, ["imports"]],
  ["a module imported while the test runs", `${lab}/later.ts`, ["dynamic"]],
  ["a file read from disk", `${lab}/model.bin`, ["reads"]],
  ["a new file in a listed directory", `${lab}/shelf/two.txt`, ["lists"]],
  ["a file that was looked for and missing", `${lab}/optional.txt`, ["probes"]],
  ["a new match of a glob", `${lab}/places/b/place.ts`, ["globs"]],
  ["a file read by a child process", `${lab}/childs.txt`, ["starts"]],
  ["a module imported by a child process", `${lab}/grandchild.ts`, ["starts"]],
  ["a snapshot", `${lab}/__snapshots__/snapshots.test.ts.snap`, ["snapshots"]],
  ["the test itself", `${lab}/reads.test.ts`, ["reads"]],
  ["the lockfile", "pnpm-lock.yaml", ALL],
  ["the configuration of the tests", "vitest.config.ts", ALL],
  ["the workflow", ".github/workflows/ci.yml", ALL],
])("runs exactly the tests that see a change of %s", (_change, file, reruns) => {
  const before = git("rev-parse", "HEAD").trim();
  write(file, `${fs.existsSync(path.join(root, file)) ? fs.readFileSync(path.join(root, file), "utf8") : ""}\n`);
  commit();
  expect(planned()).toEqual([...new Set([...reruns, ...ALWAYS])].sort());
  git("reset", "-q", "--hard", before);
});

it("runs every test again when asked to start afresh", () => {
  process.env.CHECKS_AFRESH = "1";
  expect(planned()).toEqual([...ALL].sort());
  delete process.env.CHECKS_AFRESH;
});
