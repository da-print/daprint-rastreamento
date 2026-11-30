import type { Page } from '@playwright/test';

export type Papel = 'gestor' | 'editor' | 'operador' | 'rep';

// Credenciais SOMENTE de variáveis de ambiente (nunca no repositório).
const ENV: Record<Papel, [string, string]> = {
  gestor: ['E2E_GESTOR_EMAIL', 'E2E_GESTOR_PASSWORD'],
  editor: ['E2E_EDITOR_EMAIL', 'E2E_EDITOR_PASSWORD'],
  operador: ['E2E_OPERADOR_EMAIL', 'E2E_OPERADOR_PASSWORD'],
  rep: ['E2E_REP_EMAIL', 'E2E_REP_PASSWORD'],
};

export function creds(papel: Papel): { email: string; password: string } | null {
  const [e, p] = ENV[papel];
  const email = process.env[e], password = process.env[p];
  return email && password ? { email, password } : null;
}

// Login real pela tela index.html (#email / #senha / #btn-entrar → app.html).
export async function login(page: Page, papel: Papel) {
  const c = creds(papel);
  if (!c) throw new Error('SEM CREDENCIAIS para ' + papel + ' (defina ' + ENV[papel].join(' e ') + ')');
  await page.goto('/index.html');
  await page.fill('#email', c.email);
  try {
    await page.fill('#senha', c.password);
  } catch {
    // O erro original do fill() traz o valor digitado no log: não repassar.
    throw new Error('falha ao preencher o campo #senha (' + papel + ')');
  }
  await Promise.all([
    page.waitForURL(/app\.html/, { timeout: 15_000 }),
    page.click('#btn-entrar'),
  ]);
}
