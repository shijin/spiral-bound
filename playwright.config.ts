import { defineConfig, devices } from "@playwright/test";

// Tests run against the production build, not the dev server, so they check
// exactly what students will get.
export default defineConfig({
  testDir: "./tests/e2e",
  // Named *.e2e.ts so Vitest never picks these up as unit tests.
  testMatch: "**/*.e2e.ts",
  webServer: {
    command: "pnpm build && pnpm preview --port 4173 --strictPort",
    url: "http://localhost:4173",
    reuseExistingServer: !process.env.CI,
  },
  use: { baseURL: "http://localhost:4173" },
  projects: [
    { name: "chromium", use: { ...devices["Desktop Chrome"] } },
    { name: "firefox", use: { ...devices["Desktop Firefox"] } },
    { name: "webkit", use: { ...devices["Desktop Safari"] } },
  ],
});