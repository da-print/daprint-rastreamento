import 'dotenv/config'; // carrega tests/e2e/.env (não versionado) com baseURL e credenciais
import { defineConfig } from '@playwright/test';

// Camada C — E2E do frontend de HOMOLOGAÇÃO (nunca produção).
// baseURL vem do ambiente: aponte para o frontend de homolog (pasta homolog/ servida
// localmente, OU um deploy de teste) cujo config.js usa a branch jtbomdvnkilbsniatejs.
// NUNCA aponte para o deploy de produção (daprint-rastreamento.vercel.app).
// Os testes só rodam contra o servidor local da pasta homolog/.
const BASE_URL = process.env.E2E_BASE_URL || 'http://localhost:5500';
if (!['localhost', '127.0.0.1'].includes(new URL(BASE_URL).hostname)) {
  throw new Error('E2E_BASE_URL deve ser local (localhost ou 127.0.0.1) — abortado');
}

export default defineConfig({
  testDir: './specs',
  timeout: 30_000,
  expect: { timeout: 7_000 },
  retries: 0,
  reporter: [['list']],
  use: {
    baseURL: BASE_URL,
    serviceWorkers: 'block', // requisições de service worker escapariam do page.route
    headless: true,
    trace: 'off', // o trace gravaria a senha digitada e os tokens de sessão em disco
    screenshot: 'only-on-failure',
  },
  // Sobe sozinho um servidor estático da pasta homolog/ (config aponta p/ a branch de
  // homolog). reuseExistingServer: aproveita um já aberto na mesma porta. NUNCA produção.
  webServer: {
    command: 'node serve-homolog.mjs',
    url: 'http://127.0.0.1:5500/config.js',
    reuseExistingServer: true,
    timeout: 20_000,
  },
});
