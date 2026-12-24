import path from "node:path";
import { afterAll } from "vitest";
import { ROOT, startTrace } from "./trace.ts";

interface VitestWorker {
  readonly ctx: { readonly files: ReadonlyArray<{ readonly filepath: string }> };
  readonly moduleExecutionInfo: ReadonlyMap<string, unknown>;
}

const VIRTUAL = "/@";
const worker = Reflect.get(globalThis, "__vitest_worker__") as VitestWorker;
const [test] = worker.ctx.files;
const note = startTrace(path.join(process.env.CHECKS_TRACES!, encodeURIComponent(path.relative(ROOT, test!.filepath))));

afterAll(() => {
  for (const module of worker.moduleExecutionInfo.keys()) if (!module.startsWith(VIRTUAL)) note(module.split("?")[0]!);
});
