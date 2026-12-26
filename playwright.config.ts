import { defineConfig, devices } from "@playwright/test";

export const E2E_URL = "http://localhost:3201";

/**
 * `E2E_WEBKIT=1` rejoue les parcours sous WebKit, le moteur de Safari, en gabarit
 * iPhone 13 ; `E2E_WEBKIT="iPhone SE"` choisit un autre appareil. Un seul par
 * lancement : les parcours modifient la base. `WEBKIT_EXECUTABLE` désigne un lanceur
 * quand il manque au système des bibliothèques attendues par ce WebKit.
 */
const { E2E_WEBKIT, WEBKIT_EXECUTABLE } = process.env;
const webkit = {
  ...(devices[E2E_WEBKIT ?? ""] ?? devices["iPhone 13"]),
  launchOptions: { executablePath: WEBKIT_EXECUTABLE },
};
const chrome = { ...devices["Pixel 7"], channel: "chrome" };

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
    baseURL: E2E_URL,
    locale: "fr-FR",
    // Un téléphone réglé loin de Paris doit lire les heures du salon.
    timezoneId: "America/Montreal",
    serviceWorkers: "block",
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  projects: [E2E_WEBKIT ? { name: "webkit", use: webkit } : { name: "chrome", use: chrome }],
  webServer: {
    command: "tsx tests/e2e/server.ts",
    url: E2E_URL,
    timeout: 300_000,
    reuseExistingServer: false,
    stdout: "pipe",
    gracefulShutdown: { signal: "SIGTERM", timeout: 5_000 },
  },
});
