import { defineConfig, devices } from "@playwright/test";

// Tests run against the production build, not the dev server, so they check
// exactly what students will get.
export default defineConfig({
  testDir: "./tests/e2e",
  // Named *.e2e.ts so Vitest never picks these up as unit tests.
  testMatch: "**/*.e2e.ts",
  webServer: {
    command: "pnpm build && pnpm preview --host 127.0.0.1 --port 4173 --strictPort",
    url: "http://127.0.0.1:4173",
    reuseExistingServer: !process.env.CI,
  },
  use: { baseURL: "http://127.0.0.1:4173" },
  projects: [
    { name: "chromium", use: { ...devices["Desktop Chrome"] } },
    // Firefox and Safari's engine run these tests more slowly, and with all
    // three browsers at once an odd test can miss its time limit. One retry
    // stops that failing the run; a real fault still fails twice. Chrome gets
    // none, so a fault there always shows straight away.
    { name: "firefox", retries: 1, use: { ...devices["Desktop Firefox"] } },
    { name: "webkit", retries: 1, use: { ...devices["Desktop Safari"] } },
  ],
});