import path from "node:path";
import { build, type Rollup } from "vite";

const STUDIO = path.resolve(import.meta.dirname, "../src/lib/world/testing/studio.ts");

export async function bundleStudio(): Promise<string> {
  const built = (await build({
    configFile: false,
    logLevel: "error",
    build: { write: false, minify: false, target: "esnext", rollupOptions: { input: STUDIO, output: { inlineDynamicImports: true } } },
  })) as Rollup.RollupOutput;
  return built.output[0].code;
}
