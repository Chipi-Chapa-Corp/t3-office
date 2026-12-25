import { defineConfig } from "vitest/config";

const PACK = "?pack";

export default defineConfig({
  plugins: [{ name: "pack-addresses", load: (id) => (id.endsWith(PACK) ? `export default ${JSON.stringify(id)};` : undefined) }],
  test: {
    include: ["packages/**/*.test.ts"],
    testTimeout: 60_000,
    minWorkers: 1,
  },
});
