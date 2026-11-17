import { defineConfig } from "@playwright/test";
const remoteURL = process.env.PRINTASAURUS_TEST_URL;
export default defineConfig({
  testDir: "./tests/browser",
  timeout: 60000,
  expect: { timeout: 15000 },
  fullyParallel: false,
  workers: 1,
  use: {
    baseURL: remoteURL || "http://127.0.0.1:5178",
    viewport: { width: 1440, height: 1000 },
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    launchOptions: {
      executablePath:
        process.env.PRINTASAURUS_CHROME ||
        (process.env.CI ? undefined : "/usr/bin/chromium"),
      args: ["--no-sandbox"],
    },
  },
  webServer: remoteURL
    ? undefined
    : [
        {
          command: "npm run dev -- --port 5178 --strictPort",
          url: "http://127.0.0.1:5178",
          reuseExistingServer: !process.env.CI,
          timeout: 30000,
        },
        {
          command: "npm run preview -- --port 5179 --strictPort",
          url: "http://127.0.0.1:5179",
          reuseExistingServer: !process.env.CI,
          timeout: 30000,
        },
      ],
});
