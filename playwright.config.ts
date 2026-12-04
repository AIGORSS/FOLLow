import { defineConfig, devices } from "@playwright/test";

// Lê as chaves do .env.local (Node 22+), se existir.
try { process.loadEnvFile(".env.local"); } catch { /* sem .env.local: usa o ambiente */ }

const baseURL = process.env.E2E_BASE_URL ?? "http://localhost:3000";

/**
 * Teste ponta a ponta do fluxo principal contra um Supabase real.
 * Veja "Testes ponta a ponta" no README (precisa de SUPABASE_SERVICE_ROLE_KEY).
 */
export default defineConfig({
  testDir: "e2e",
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 5 * 60_000,
  expect: { timeout: 15_000 },
  reporter: [["list"]],
  globalSetup: "./e2e/preparar.ts",
  globalTeardown: "./e2e/limpar.ts",
  use: {
    baseURL,
    trace: "off",
    screenshot: "only-on-failure",
    locale: "pt-BR",
    timezoneId: "America/Sao_Paulo",
    ...devices["Desktop Chrome"],
    viewport: { width: 1400, height: 900 },
  },
  webServer: process.env.E2E_BASE_URL
    ? undefined
    : { command: "npm run dev", url: baseURL, reuseExistingServer: true, timeout: 120_000 },
});
