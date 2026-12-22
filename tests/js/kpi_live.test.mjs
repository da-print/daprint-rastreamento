// Camada B — tempo "EM ANDAMENTO" dos cards Tempo rodando / Paradas (período Hoje).
// Testa as funções REAIS do app.html: kpiLiveBuckets (minutos por fase a partir do LOG,
// até "agora") e kpiLiveSomaLog (soma dos itens abertos). Para item com produção aberta,
// a view daria prod_real_min negativo; aqui o cálculo é pelo log e sempre ≥ 0.
import test from 'node:test';
import assert from 'node:assert/strict';
import { loadApp } from './load.mjs';

const CAP = 12 * 3600 * 1000;
const MIN = 60 * 1000;
function app() { return loadApp({ KPI_LIVE_CAP_MS: CAP }); }
// Eventos com ts em epoch ms (kpiCarregarLive já converte com new Date(ts).getTime()).
const ev = (tipo, ts) => ({ tipo, ts });
const near = (a, b, tol = 0.05) => Math.abs(a - b) < tol;

test('buckets: produção finalizada (fechada) -> aberto=false, prodMin = fim-inicio', () => {
  const ctx = app();
  const b = ctx.kpiLiveBuckets([ev('setup_inicio', 0), ev('setup_fim', 60 * 1000), ev('prod_inicio', 2 * MIN), ev('prod_fim', 12 * MIN)], 99 * MIN);
  assert.equal(b.aberto, false);
  assert.ok(near(b.setupMin, 1), 'setup 1min: ' + b.setupMin);
  assert.ok(near(b.prodMin, 10), 'prod 10min: ' + b.prodMin);
  assert.ok(near(b.parMin, 0));
});

test('buckets: produção ABERTA com parada fechada -> prod positivo (caso que dava negativo na view)', () => {
  const ctx = app();
  // prod_inicio@0; roda 20min; parada 20->23min (fechada); volta; agora=25min.
  const events = [ev('prod_inicio', 0), ev('parada_inicio', 20 * MIN), ev('parada_fim', 23 * MIN)];
  const b = ctx.kpiLiveBuckets(events, 25 * MIN);
  assert.equal(b.aberto, true);
  assert.ok(near(b.prodMin, 22), 'prod = 20 (antes da parada) + 2 (após retomar) = 22: ' + b.prodMin);
  assert.ok(near(b.parMin, 3), 'parada fechada 3min: ' + b.parMin);
  assert.ok(b.prodMin > 0, 'nunca negativo');
});

test('buckets: setup aberto -> setupMin cresce até agora, aberto=true', () => {
  const ctx = app();
  const b = ctx.kpiLiveBuckets([ev('setup_inicio', 0)], 5 * MIN);
  assert.equal(b.aberto, true);
  assert.ok(near(b.setupMin, 5), 'setup 5min: ' + b.setupMin);
});

test('buckets: parado -> produção até a parada + parada aberta até agora', () => {
  const ctx = app();
  const b = ctx.kpiLiveBuckets([ev('prod_inicio', 0), ev('parada_inicio', 10 * MIN)], 15 * MIN);
  assert.equal(b.aberto, true);
  assert.ok(near(b.prodMin, 10), 'prod 10min: ' + b.prodMin);
  assert.ok(near(b.parMin, 5), 'parada aberta 5min: ' + b.parMin);
});

test('buckets: segmento aberto há >12h = esquecido (não soma o segmento aberto)', () => {
  const ctx = app();
  const b = ctx.kpiLiveBuckets([ev('prod_inicio', 0)], 13 * 3600 * 1000);
  assert.equal(b.aberto, true);
  assert.equal(b.prodMin, 0, 'segmento aberto >12h ignorado');
});

test('buckets: reabertura zera o estado (sem bloco aberto depois dela)', () => {
  const ctx = app();
  const b = ctx.kpiLiveBuckets([ev('prod_inicio', 0), ev('prod_fim', 10 * MIN), ev('reabertura', 11 * MIN)], 20 * MIN);
  assert.equal(b.aberto, false);
  assert.ok(near(b.prodMin, 10));
});

test('buckets: lancamento/observacao não mudam o estado (produção segue aberta)', () => {
  const ctx = app();
  const b = ctx.kpiLiveBuckets([ev('prod_inicio', 0), ev('lancamento', 2 * MIN), ev('observacao', 3 * MIN), ev('setup_lancamento', 4 * MIN)], 10 * MIN);
  assert.equal(b.aberto, true);
  assert.ok(near(b.prodMin, 10), 'prod 10min: ' + b.prodMin);
});

test('somaLog: soma os itens abertos de window._kpiLive (até nowMs)', () => {
  const ctx = app();
  const now = 30 * MIN;
  ctx.window._kpiLive = {
    A: { events: [ev('prod_inicio', 0)] },                 // 30min prod
    B: { events: [ev('setup_inicio', 0), ev('setup_fim', 5 * MIN), ev('prod_inicio', 5 * MIN), ev('parada_inicio', 20 * MIN)] } // 5 setup, 15 prod, 10 par
  };
  const s = ctx.kpiLiveSomaLog(['A', 'B'], now);
  assert.ok(near(s.setupMin, 5), 'setup 5: ' + s.setupMin);
  assert.ok(near(s.prodMin, 45), 'prod 30+15=45: ' + s.prodMin);
  assert.ok(near(s.parMin, 10), 'par 10: ' + s.parMin);
});

test('somaLog: id sem âncora e lista vazia -> zero', () => {
  const ctx = app();
  ctx.window._kpiLive = {};
  let s = ctx.kpiLiveSomaLog(['X'], 10 * MIN);
  assert.equal(s.setupMin, 0); assert.equal(s.prodMin, 0); assert.equal(s.parMin, 0);
  s = ctx.kpiLiveSomaLog([], 10 * MIN);
  assert.equal(s.prodMin, 0);
});
