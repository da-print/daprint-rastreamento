import { test as base, expect } from '@playwright/test';
import type { Page } from '@playwright/test';

// Refs dos projetos Supabase (públicos; NÃO são segredos).
export const PROD_REF = 'bsfikgsrmrxdfzpptzia';     // PRODUÇÃO — proibido
export const HOMOLOG_REF = 'jtbomdvnkilbsniatejs';  // homologação

// Fixture `page` endurecida: ABORTA qualquer requisição que toque o projeto de PRODUÇÃO.
// Defesa em profundidade — mesmo que a baseURL esteja errada, nada chega à produção.
export const test = base.extend({
  page: async ({ page }, use) => {
    await page.route('**/*', (route) => {
      const url = route.request().url();
      if (url.includes(PROD_REF)) return route.abort('blockedbyclient');
      return route.continue();
    });
    page.on('request', (r) => {
      if (r.url().includes(PROD_REF)) throw new Error('BLOQUEIO: requisição à PRODUÇÃO detectada: ' + r.url());
    });
    await use(page);
  },
});
export { expect };

// Extrai o REF efetivo do SUPABASE_URL do config.js (ignora as constantes de guard
// PROD_REF/HOMOLOG_REF que o próprio arquivo contém). Retorna ex.: 'jtbomdvnkilbsniatejs'.
export function supabaseRefFromConfig(cfg: string): string | null {
  const m = cfg.match(/SUPABASE_URL\s*=\s*["']https?:\/\/([a-z0-9]+)\.supabase\.co/i);
  return m ? m[1] : null;
}

// Confirma ANTES de qualquer escrita que o alvo EFETIVO é a branch de homolog.
export async function confirmHomologTarget(page: Page) {
  await page.goto('/');
  const cfg = await page.evaluate(async () => {
    try { const r = await fetch('/config.js'); return await r.text(); } catch { return ''; }
  });
  const ref = supabaseRefFromConfig(cfg);
  if (ref === PROD_REF) throw new Error('ALVO É PRODUÇÃO (' + PROD_REF + ') — abortado');
  if (ref !== HOMOLOG_REF) throw new Error('SUPABASE_URL não aponta para a branch de homolog (ref=' + ref + ') — abortado');
}
