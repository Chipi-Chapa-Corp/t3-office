import { defineConfig } from "vitest/config";

const PACK = "?pack";

export default defineConfig({
  plugins: [{ name: "pack-addresses", load: (id) => (id.endsWith(PACK) ? `export default ${JSON.stringify(id)};` : undefined) }],
  test: {
    include: ["packages/**/*.test.ts"],
    setupFiles: process.env.CHECKS_TRACES ? ["packages/checks/src/setup.ts"] : [],
    testTimeout: 60_000,
    minWorkers: 1,
  },
});
