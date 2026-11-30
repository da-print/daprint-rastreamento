import { test as base, expect } from '@playwright/test';
import type { Page } from '@playwright/test';

// Refs dos projetos Supabase (públicos; NÃO são segredos).
export const PROD_REF = 'bsfikgsrmrxdfzpptzia';     // PRODUÇÃO — proibido
export const HOMOLOG_REF = 'jtbomdvnkilbsniatejs';  // homologação

const HOMOLOG_HOST = HOMOLOG_REF + '.supabase.co';

// RPCs chamadas por POST que apenas CONSULTAM (as demais são tratadas como escrita).
const RPC_LEITURA = new Set(['listar_orfas_atencao', 'listar_historico', 'listar_uploads', 'listar_usuarios']);

// Devolve o motivo do bloqueio, ou null se a requisição é permitida.
// 1) Supabase: SOMENTE o projeto de homologação.
// 2) Somente leitura: fora login/sessão, nenhum método que grave dados.
export function motivoBloqueio(method: string, rawUrl: string): string | null {
  if (rawUrl.includes(PROD_REF)) return 'PRODUÇÃO';
  const u = new URL(rawUrl);
  if (!/(^|\.)supabase\.(co|in|net)$/i.test(u.hostname)) return null;
  if (u.hostname !== HOMOLOG_HOST) return 'projeto Supabase diferente da homologação';
  if (['GET', 'HEAD', 'OPTIONS'].includes(method)) return null;
  if (method === 'POST' && (u.pathname === '/auth/v1/token' || u.pathname === '/auth/v1/logout')) return null;
  const rpc = u.pathname.match(/^\/rest\/v1\/rpc\/([a-z0-9_]+)$/i);
  if (method === 'POST' && rpc && RPC_LEITURA.has(rpc[1])) return null;
  return 'gravação em modo somente leitura';
}

// Fixture `page` endurecida: aborta o que motivoBloqueio() recusar e FALHA o teste
// se algo tiver sido bloqueado.
export const test = base.extend({
  page: async ({ page }, use) => {
    const bloqueios: string[] = [];
    await page.route('**/*', (route) => {
      const req = route.request();
      const motivo = motivoBloqueio(req.method(), req.url());
      if (!motivo) return route.continue();
      const u = new URL(req.url()); // sem query string no relatório
      bloqueios.push(`${motivo}: ${req.method()} ${u.hostname}${u.pathname}`);
      return route.abort('blockedbyclient');
    });
    // WebSocket (Realtime) não passa por page.route. Fora da homologação ele é
    // interceptado e fechado sem conectar ao servidor, e o teste falha.
    await page.routeWebSocket(
      (u) => /(^|\.)supabase\.(co|in|net)$/i.test(u.hostname) && u.hostname !== HOMOLOG_HOST,
      (ws) => {
        bloqueios.push('websocket fora da homologação: ' + new URL(ws.url()).hostname);
        ws.close();
      },
    );
    await use(page);
    expect(bloqueios, 'requisições proibidas detectadas').toEqual([]);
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
