import { defineConfig, devices } from "@playwright/test";

export const E2E_URL = "http://localhost:3201";

/** Parcours complets sur le build de production, avec la base de test repeuplée. */
export default defineConfig({
  testDir: "tests/e2e",
  outputDir: ".playwright/resultats",
  reporter: [["list"], ["html", { outputFolder: ".playwright/rapport", open: "never" }]],
  // Une seule base : les parcours passent l'un après l'autre.
  workers: 1,
  forbidOnly: Boolean(process.env.CI),
  timeout: 45_000,
  expect: { timeout: 10_000 },
  use: {
    ...devices["Pixel 7"],
    baseURL: E2E_URL,
    channel: "chrome",
    locale: "fr-FR",
    // Un téléphone réglé loin de Paris doit lire les heures du salon.
    timezoneId: "America/Montreal",
    serviceWorkers: "block",
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  webServer: {
    command: "tsx tests/e2e/server.ts",
    url: E2E_URL,
    timeout: 300_000,
    reuseExistingServer: false,
    stdout: "pipe",
    gracefulShutdown: { signal: "SIGTERM", timeout: 5_000 },
  },
});
