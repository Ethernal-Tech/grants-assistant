import { defineConfig, devices } from "@playwright/test";

const port = 3200;
export const base = "/grants";

export default defineConfig({
  testDir: "e2e",
  forbidOnly: Boolean(process.env.CI),
  fullyParallel: true,
  workers: 4,
  // Everything is answered on this computer, so waiting longer never helps.
  timeout: 15_000,
  reporter: "list",
  // Without movement, except where a test asks for it: here, the coin is drawn without a graphics card.
  use: { ...devices["Desktop Chrome"], baseURL: `http://localhost:${port}${base}/`, contextOptions: { reducedMotion: "reduce" } },
  webServer: {
    // The exported files under a path, as on github.io.
    command: `npm run build && node e2e/support/serve.mjs ${port} ${base}`,
    url: `http://localhost:${port}${base}/`,
    env: { NEXT_PUBLIC_BASE_PATH: base },
    reuseExistingServer: false,
    timeout: 180_000,
  },
});
