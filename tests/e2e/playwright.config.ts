import 'dotenv/config'; // carrega tests/e2e/.env (não versionado) com baseURL e credenciais
import { defineConfig } from '@playwright/test';

// Camada C — E2E do frontend de HOMOLOGAÇÃO (nunca produção).
// baseURL vem do ambiente: aponte para o frontend de homolog (pasta homolog/ servida
// localmente, OU um deploy de teste) cujo config.js usa a branch jtbomdvnkilbsniatejs.
// NUNCA aponte para o deploy de produção (daprint-rastreamento.vercel.app).
export default defineConfig({
  testDir: './specs',
  timeout: 30_000,
  expect: { timeout: 7_000 },
  retries: 0,
  reporter: [['list']],
  use: {
    baseURL: process.env.E2E_BASE_URL || 'http://localhost:5500',
    headless: true,
    trace: 'on-first-retry',
    screenshot: 'only-on-failure',
  },
  // Sobe sozinho um servidor estático da pasta homolog/ (config aponta p/ a branch de
  // homolog). reuseExistingServer: aproveita um já aberto na mesma porta. NUNCA produção.
  webServer: {
    command: 'node serve-homolog.mjs',
    url: 'http://localhost:5500/config.js',
    reuseExistingServer: true,
    timeout: 20_000,
  },
});
