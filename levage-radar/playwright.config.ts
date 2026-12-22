import { defineConfig, devices } from "@playwright/test";

/**
 * Tests de bout en bout. Le digicode utilisé ici est un code FICTIF propre aux tests,
 * fourni au serveur local par variable d'environnement (jamais le code réel).
 */
export const TEST_PIN = process.env.E2E_PIN ?? "424242";

export default defineConfig({
  testDir: "e2e",
  timeout: 60_000,
  expect: { timeout: 10_000 },
  fullyParallel: false,
  workers: 1,
  reporter: [["list"]],
  use: { baseURL: "http://localhost:4173", locale: "fr-FR", timezoneId: "Europe/Paris", trace: "off" },
  projects: [
    { name: "ordinateur", use: { ...devices["Desktop Chrome"], viewport: { width: 1440, height: 900 } } },
    { name: "mobile", use: { ...devices["Pixel 7"] } },
  ],
  webServer: {
    command: "npx vite preview --port 4173 --strictPort",
    url: "http://localhost:4173/api/health",
    reuseExistingServer: false,
    env: { APP_PIN: TEST_PIN, SESSION_SECRET: "e2e-secret", MI_LOCAL_PGLITE: "1" },
    timeout: 60_000,
  },
});
