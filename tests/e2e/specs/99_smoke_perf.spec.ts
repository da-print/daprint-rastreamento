// =====================================================================
// 99_smoke_perf.spec.ts — SMOKE logado (gestor) + perf, SÓ-LEITURA, HOMOLOG.
//
// Valida a otimização de paralelização do recarregarDoBanco():
//  - carga inicial (login → painel renderizado)
//  - tempo do reload COMPLETO e do reload LIGHT (caminho do Realtime), medido
//    no próprio navegador chamando a função real (mediana de 3)
//  - requisições DUPLICADAS ao PostgREST (o prefetch não pode buscar 2x a mesma tabela)
//  - navegação por TODAS as abas (cada view fica visível, sem erro de console)
//  - CONDIÇÃO DE CORRIDA: dois reloads light concorrentes não corrompem estado
//
// Nada grava: só login + leituras (GET) + navegação. Credenciais vêm do .env
// (support/auth), nunca impressas. Roda só contra o servidor local de homolog.
// =====================================================================
import { test, expect } from '@playwright/test';
import { creds } from '../support/auth';

const ABAS = ['painel','entregas','pendencias','kpis','fichas','materias','maquinas',
  'custo','impostos','clientes','margem','demandas','vendedores','usuarios','historico','listas','permissoes'];

function median(a: number[]) { const s=[...a].sort((x,y)=>x-y); return +s[Math.floor(s.length/2)].toFixed(0); }

test.describe.configure({ mode: 'serial' });

test('smoke perf (gestor, homolog) — carga, reload, duplicadas, abas, corrida', async ({ page }) => {
  test.setTimeout(150000);
  const label = process.env.SMOKE_LABEL || '(atual)';
  const consoleErrs: string[] = [];
  const pageErrs: string[] = [];
  const restReqs: string[] = [];           // paths /rest/v1/<tabela>
  let logging = false;                     // só conta requisições quando ligado

  page.on('console', m => { if (m.type()==='error') consoleErrs.push(m.text()); });
  page.on('pageerror', e => pageErrs.push(String(e.message||e)));
  page.on('dialog', d => { consoleErrs.push('DIALOG: '+d.message()); d.dismiss().catch(()=>{}); });
  page.on('request', r => {
    if (!logging) return;
    const u = r.url();
    const m = u.match(/\/rest\/v1\/([a-z0-9_]+)/i);
    if (m) restReqs.push(m[1]);
  });

  const c = creds('gestor');
  if (!c) { test.skip(true, 'sem credenciais de gestor no .env'); return; }

  // --- login manual (mede do submit até o painel renderizado) ---
  await page.goto('/index.html');
  await page.fill('#email', c.email);
  try { await page.fill('#senha', c.password); }
  catch { throw new Error('falha ao preencher #senha'); }

  const t0 = Date.now();
  await Promise.all([ page.waitForURL(/app\.html/, { timeout: 15000 }), page.click('#btn-entrar') ]);
  await page.waitForFunction(() => {
    const e = document.getElementById('content-painel');
    return !!e && e.innerHTML.trim().length > 0 && typeof (window as any).recarregarDoBanco === 'function';
  }, { timeout: 25000 });
  const initialMs = Date.now() - t0;

  // --- tempos do reload (função real, mediana de 3) ---
  const timeFn = (sil: boolean, light: boolean) => page.evaluate(async (a) => {
    const s = performance.now();
    await (window as any).recarregarDoBanco(a[0], a[1]);
    return performance.now() - s;
  }, [sil, light] as [boolean, boolean]);

  const full: number[] = [], lite: number[] = [];
  for (let i=0;i<3;i++) full.push(await timeFn(false, false));
  for (let i=0;i<3;i++) lite.push(await timeFn(true, true));

  // --- requisições duplicadas num reload LIGHT ---
  restReqs.length = 0; logging = true;
  await timeFn(true, true);
  logging = false;
  const counts: Record<string, number> = {};
  for (const t of restReqs) counts[t] = (counts[t]||0)+1;

  // --- navegação por todas as abas ---
  const abasErro: string[] = [];
  for (const aba of ABAS) {
    const before = consoleErrs.length + pageErrs.length;
    await page.evaluate((k) => (window as any).navAba(k), aba);
    try {
      await expect(page.locator('#'+aba+'-view')).toBeVisible({ timeout: 7000 });
    } catch { abasErro.push(aba+' (view não visível)'); }
    await page.waitForTimeout(250); // deixa lazy-load disparar
    if (consoleErrs.length + pageErrs.length > before) abasErro.push(aba+' (erro console)');
  }
  await page.evaluate(() => (window as any).navAba('painel'));

  // --- condição de corrida: dois reloads light concorrentes ---
  const errsAntesCorrida = consoleErrs.length + pageErrs.length;
  await page.evaluate(async () => {
    const w = window as any;
    await Promise.all([ w.recarregarDoBanco(true,true), w.recarregarDoBanco(true,true) ]);
  });
  const estadoOk = await page.evaluate(() => {
    const e = document.getElementById('content-painel');
    return !!e && e.innerHTML.trim().length > 0;
  });
  const errosCorrida = (consoleErrs.length + pageErrs.length) - errsAntesCorrida;

  // --- relatório ---
  console.log('\n================ SMOKE PERF ['+label+'] ================');
  console.log('carga inicial (login → painel):', initialMs, 'ms');
  console.log('reload COMPLETO  p50:', median(full), 'ms  | amostras:', full.map(x=>Math.round(x)).join(','));
  console.log('reload LIGHT     p50:', median(lite), 'ms  | amostras:', lite.map(x=>Math.round(x)).join(','));
  console.log('requisições /rest/v1 no reload LIGHT (tabela→nº):', JSON.stringify(counts));
  console.log('abas com problema:', abasErro.length ? abasErro.join('; ') : 'nenhuma ('+ABAS.length+' ok)');
  console.log('corrida (2 reloads concorrentes): estado_ok='+estadoOk+' novos_erros='+errosCorrida);
  console.log('erros de console totais:', consoleErrs.length, consoleErrs.slice(0,5).join(' || '));
  console.log('erros de página totais :', pageErrs.length, pageErrs.slice(0,5).join(' || '));
  console.log('=======================================================\n');

  // --- asserts ---
  expect(pageErrs, 'erros de página (pageerror)').toEqual([]);
  // o prefetch NÃO pode buscar a mesma tabela 2x (homolog < 1000 linhas ⇒ 1 req/tabela)
  for (const t of ['produtos','ordens','ordem_operacoes','overrides']) {
    if (counts[t] != null) expect(counts[t], 'requisições de '+t+' no reload light').toBeLessThanOrEqual(1);
  }
  expect(estadoOk, 'estado consistente após 2 reloads concorrentes').toBe(true);
  expect(errosCorrida, 'novos erros na corrida').toBe(0);
  expect(abasErro, 'abas com problema').toEqual([]);
});
