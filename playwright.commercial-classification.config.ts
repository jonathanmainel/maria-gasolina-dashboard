import { defineConfig } from "@playwright/test";

const baseURL = "http://127.0.0.1:5199";
export default defineConfig({
  testDir: "./e2e",
  testMatch: ["commercial-classification.browser.ts", "monthly-pacing.browser.ts", "period-trends.browser.ts", "network-map.browser.ts"],
  timeout: 60_000,
  expect: { timeout: 12_000 },
  use: {
    baseURL, browserName: "chromium", timezoneId: "America/Sao_Paulo", reducedMotion: "reduce",
    trace: "retain-on-failure", launchOptions: { executablePath: process.env.PLAYWRIGHT_CHROMIUM_PATH },
  },
  webServer: {
    command: [
      "vite build --configLoader runner --mode demo --base / --outDir .preview/commercial-classification",
      "vite preview --configLoader runner --base / --outDir .preview/commercial-classification --host 127.0.0.1 --port 5199 --strictPort",
    ].join(" && "),
    env: {
      VITE_SUPABASE_URL: "http://127.0.0.1:55498",
      VITE_SUPABASE_PUBLISHABLE_KEY: "synthetic-local-only",
      VITE_ENABLE_INTRADAY_SYNC: "0",
    },
    url: baseURL,
    timeout: 120_000,
    reuseExistingServer: false,
  },
});
