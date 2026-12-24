import { defineConfig } from "vitest/config";

export default defineConfig({
  // For the "@/" imports.
  resolve: { tsconfigPaths: true },
  // Browser tests (e2e/) never run here, and no test calls the network.
  test: { include: ["{src,scripts}/**/*.test.ts"] },
});
