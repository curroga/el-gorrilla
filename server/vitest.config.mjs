import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    environment: "node",
    include: ["tests/**/*.test.mjs"],
    setupFiles: ["./tests/setup.mjs"],
    // Avoid competing bcrypt batches and MongoDB replicas across files.
    // Concurrent requests within a test still run together.
    fileParallelism: false,
    // Starting an in-memory MongoDB can be slow on first run (binary download).
    hookTimeout: 60000,
    // Hide request logs (morgan) and console output unless a test fails.
    silent: "passed-only",
  },
});
