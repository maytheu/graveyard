import { defineConfig } from "@playwright/test";

// E2E runs against an already-running server (default: the Docker deploy on :3000).
// Override with E2E_BASE_URL, e.g. E2E_BASE_URL=http://localhost:5001 pnpm e2e
export default defineConfig({
  testDir: "tests/e2e",
  timeout: 45_000,
  expect: { timeout: 10_000 },
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [["list"]],
  use: {
    baseURL: process.env.E2E_BASE_URL ?? "http://localhost:3000",
    viewport: { width: 1280, height: 900 },
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
});