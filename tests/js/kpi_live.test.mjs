// Camada B — tempo "EM ANDAMENTO" dos cards Tempo rodando / Paradas (período Hoje).
// Testa as funções REAIS do app.html: kpiLiveAnchorFromEvents (estado pelo log) e
// kpiLiveSoma (soma até agora, com guarda de 12h). NÃO toca produção/view.
// Obs.: objetos retornados nascem no realm do vm; compara-se por CAMPO (não deepEqual).
import test from 'node:test';
import assert from 'node:assert/strict';
import { loadApp } from './load.mjs';

const CAP = 12 * 3600 * 1000;
function app() { return loadApp({ KPI_LIVE_CAP_MS: CAP }); }
const ev = (tipo, ts) => ({ tipo, ts }); // ts em epoch ms
function eqAnchor(a, kind, since) { assert.ok(a, 'âncora não-nula'); assert.equal(a.kind, kind); assert.equal(a.since, since); }

test('anchor: produção aberta (termina em prod_inicio) -> rodando desde o prod_inicio', () => {
  const ctx = app();
  eqAnchor(ctx.kpiLiveAnchorFromEvents([ev('setup_inicio', 1000), ev('setup_fim', 2000), ev('prod_inicio', 3000)]), 'rodando', 3000);
});

test('anchor: produção finalizada (prod_fim depois) -> null', () => {
  const ctx = app();
  assert.equal(ctx.kpiLiveAnchorFromEvents([ev('prod_inicio', 3000), ev('prod_fim', 9000)]), null);
});

test('anchor: setup aberto -> rodando desde o setup_inicio', () => {
  const ctx = app();
  eqAnchor(ctx.kpiLiveAnchorFromEvents([ev('setup_inicio', 5000)]), 'rodando', 5000);
});

test('anchor: parada em curso -> parada desde o parada_inicio', () => {
  const ctx = app();
  eqAnchor(ctx.kpiLiveAnchorFromEvents([ev('prod_inicio', 3000), ev('lancamento', 4000), ev('parada_inicio', 6000)]), 'parada', 6000);
});

test('anchor: parada encerrada na fase produção volta a rodando desde o parada_fim', () => {
  const ctx = app();
  eqAnchor(ctx.kpiLiveAnchorFromEvents([ev('prod_inicio', 3000), ev('parada_inicio', 6000), ev('parada_fim', 8000)]), 'rodando', 8000);
});

test('anchor: parada encerrada na fase setup volta a em_setup (rodando)', () => {
  const ctx = app();
  eqAnchor(ctx.kpiLiveAnchorFromEvents([ev('setup_inicio', 1000), ev('parada_inicio', 2000), ev('parada_fim', 3000)]), 'rodando', 3000);
});

test('anchor: reabertura zera o estado -> null (sem bloco aberto)', () => {
  const ctx = app();
  assert.equal(ctx.kpiLiveAnchorFromEvents([ev('prod_inicio', 3000), ev('prod_fim', 9000), ev('reabertura', 10000)]), null);
});

test('anchor: lancamento/observacao não mexem no estado (segue rodando)', () => {
  const ctx = app();
  eqAnchor(ctx.kpiLiveAnchorFromEvents([ev('prod_inicio', 3000), ev('setup_lancamento', 3500), ev('lancamento', 4000), ev('observacao', 4500)]), 'rodando', 3000);
});

test('soma: rodando há ~2h -> ~120 min; parada há ~30min -> ~30 min', () => {
  const ctx = app();
  const now = Date.now();
  ctx.window._kpiLive = {
    A: { kind: 'rodando', since: now - 2 * 3600 * 1000 },
    B: { kind: 'parada', since: now - 30 * 60 * 1000 }
  };
  const r = ctx.kpiLiveSoma(['A', 'B']);
  assert.ok(Math.abs(r.rodMin - 120) < 0.5, 'rodMin ~120: ' + r.rodMin);
  assert.ok(Math.abs(r.parMin - 30) < 0.5, 'parMin ~30: ' + r.parMin);
});

test('soma: bloco aberto há >12h é esquecido (não entra)', () => {
  const ctx = app();
  const now = Date.now();
  ctx.window._kpiLive = { A: { kind: 'rodando', since: now - 13 * 3600 * 1000 } };
  assert.equal(ctx.kpiLiveSoma(['A']).rodMin, 0);
});

test('soma: opId sem âncora e lista vazia -> zero', () => {
  const ctx = app();
  ctx.window._kpiLive = {};
  let r = ctx.kpiLiveSoma(['X']); assert.equal(r.rodMin, 0); assert.equal(r.parMin, 0);
  r = ctx.kpiLiveSoma([]); assert.equal(r.rodMin, 0); assert.equal(r.parMin, 0);
});
