import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["packages/**/*.test.ts"],
    setupFiles: process.env.CHECKS_TRACES ? ["packages/checks/src/setup.ts"] : [],
    testTimeout: 60_000,
  },
});
