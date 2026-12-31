import { defineConfig } from "@playwright/test";

/** PLAYWRIGHT_CHROMIUM : chemin d'un Chromium déjà installé, sinon celui de Playwright. */
const executablePath = process.env.PLAYWRIGHT_CHROMIUM || undefined;

export default defineConfig({
  testDir: "tests/e2e",
  // Une seule base de test : les parcours s'enchaînent.
  workers: 1,
  fullyParallel: false,
  timeout: 60_000,
  expect: { timeout: 10_000 },
  use: {
    baseURL: "http://localhost:3100",
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: true,
    locale: "fr-FR",
    timezoneId: "Europe/Paris",
    trace: "retain-on-failure",
    launchOptions: { executablePath },
  },
  webServer: {
    command:
      "npx wrangler d1 migrations apply site-vanille-e2e --local -c tests/e2e/wrangler.jsonc --persist-to .wrangler/e2e && npx next dev -p 3100",
    url: "http://localhost:3100/suivi",
    reuseExistingServer: !process.env.CI,
    env: { E2E: "1", CI: "1", NO_PROXY: "localhost,127.0.0.1" },
    timeout: 120_000,
  },
});
