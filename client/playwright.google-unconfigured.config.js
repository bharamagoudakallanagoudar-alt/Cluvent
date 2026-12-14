import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "./e2e-unconfigured",
  timeout: 30000,
  expect: { timeout: 7000 },
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [["list"]],
  outputDir: "C:/Users/sevan/Documents/Codex/2026-12-10/hey/work/cluvent-unconfigured-test-output",
  use: {
    baseURL: "http://127.0.0.1:5175",
    channel: "chrome",
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  webServer: {
    command: "npm.cmd run dev -- --configLoader runner --config vite.e2e.config.js --port 5175 --strictPort --host 127.0.0.1",
    url: "http://127.0.0.1:5175",
    reuseExistingServer: false,
    timeout: 120000,
    env: {
      VITE_GOOGLE_CLIENT_ID: "",
      VITE_SHOW_SAMPLE_FALLBACK: "false",
    },
  },
});
