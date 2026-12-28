// Consolidação de produção (fase 3) — APROPRIAÇÃO do lote no KPI/custo.
// No lote os itens rodam JUNTOS a mesma passada: cada item mostra o REAL inteiro do líder (tempo +
// metros) e o ESTIMADO reapropriado às CARREIRAS DO LOTE (metros ∝ 1/carreiras). kpiLoteApropriar é
// PURA (mapas por argumento). Os totais por máquina deduplicam pelo líder (testado no app, não aqui).
import test from 'node:test';
import assert from 'node:assert/strict';
import { loadApp } from './load.mjs';

const app = (ov = {}) => loadApp({ window: {}, ...ov });
const near = (a, b, eps = 1e-6) => assert.ok(Math.abs(a - b) <= eps, `${a} ≈ ${b}`);

// Seed: lote de 3, carreiras do LOTE 1/2/3; na FICHA todos em 1 carreira (qtd_est 33/66/99).
// Líder = item C (3 carreiras). Real do líder: 12 setup, 20 prod, 5 parada, 35 m, 3 desp setup.
function fixture() {
  const ops = [
    { operacao_id: 'a', setup_real_min: 0, prod_real_min: 0, parada_min: 0, qtd_real: 370, desp_setup_real: 0, setup_est_min: 2, prod_est_min: 2, qtd_rodar_est: 33, qtd_est: 33, desp_setup_est: 1, desp_prod_est: 0, vel_est: 1000 },
    { operacao_id: 'b', setup_real_min: 0, prod_real_min: 0, parada_min: 0, qtd_real: 370, desp_setup_real: 0, setup_est_min: 4, prod_est_min: 4, qtd_rodar_est: 66, qtd_est: 66, desp_setup_est: 2, desp_prod_est: 0, vel_est: 1000 },
    { operacao_id: 'c', setup_real_min: 12, prod_real_min: 20, parada_min: 5, qtd_real: 35, desp_setup_real: 3, setup_est_min: 6, prod_est_min: 6, qtd_rodar_est: 99, qtd_est: 99, desp_setup_est: 3, desp_prod_est: 0, vel_est: 1000 }
  ];
  const lote = { a: 'L1', b: 'L1', c: 'L1' };
  const lider = { L1: 'c' };
  const loteCarr = { a: 1, b: 2, c: 3 };   // carreiras do LOTE
  const fichaCarr = { a: 1, b: 1, c: 1 };  // carreiras de ficha (ordem_operacoes)
  return { ops, lote, lider, loteCarr, fichaCarr };
}

test('kpiLoteApropriar: cada item mostra o REAL inteiro do líder (tempo + metros, não divide)', () => {
  const a = app();
  const { ops, lote, lider, loteCarr, fichaCarr } = fixture();
  a.kpiLoteApropriar(ops, lote, lider, loteCarr, fichaCarr);
  ops.forEach(o => {
    assert.equal(o.setup_real_min, 12);
    assert.equal(o.prod_real_min, 20);
    assert.equal(o.parada_min, 5);
    assert.equal(o.qtd_real, 35);       // os três viram passar os 35 m (não 370 nem a fração)
    assert.equal(o.desp_setup_real, 3);
  });
});

test('kpiLoteApropriar: estimado reapropriado às carreiras do lote (metros ∝ 1/carreiras)', () => {
  const a = app();
  const { ops, lote, lider, loteCarr, fichaCarr } = fixture();
  a.kpiLoteApropriar(ops, lote, lider, loteCarr, fichaCarr);
  const byId = Object.fromEntries(ops.map(o => [o.operacao_id, o]));
  near(byId.a.qtd_est, 33);  // 1000 et em 1 carreira = 33 m (ficha=lote=1 → inalterado)
  near(byId.b.qtd_est, 33);  // 66 × (ficha 1 / lote 2) = 33
  near(byId.c.qtd_est, 33);  // 99 × (1/3) = 33
  near(byId.b.qtd_rodar_est, 33);
  near(byId.c.qtd_rodar_est, 33);
  near(byId.c.prod_est_min, 6 * (1/3));
});

test('kpiLoteApropriar: desvio por item = rodado(35) − estimado(33) coerente', () => {
  const a = app();
  const { ops, lote, lider, loteCarr, fichaCarr } = fixture();
  a.kpiLoteApropriar(ops, lote, lider, loteCarr, fichaCarr);
  ops.forEach(o => near(o.qtd_real - o.qtd_est, 2)); // 35 − 33 = 2 por item
});

test('kpiLoteApropriar: setup e velocidade não escalam com carreiras', () => {
  const a = app();
  const { ops, lote, lider, loteCarr, fichaCarr } = fixture();
  const byId0 = Object.fromEntries(fixture().ops.map(o => [o.operacao_id, o]));
  a.kpiLoteApropriar(ops, lote, lider, loteCarr, fichaCarr);
  const byId = Object.fromEntries(ops.map(o => [o.operacao_id, o]));
  assert.equal(byId.b.setup_est_min, byId0.b.setup_est_min); // setup não muda
  assert.equal(byId.b.vel_est, 1000);
  ops.forEach(o => { assert.equal(o._lote, 'L1'); });
  assert.equal(byId.c._loteLider, true);
  assert.equal(byId.a._loteLider, false);
});

test('kpiLoteApropriar: ops fora de lote ficam intactas', () => {
  const a = app();
  const { ops, lote, lider, loteCarr, fichaCarr } = fixture();
  const solo = { operacao_id: 'z', prod_real_min: 99, qtd_real: 500, qtd_est: 480, vel_est: 600 };
  a.kpiLoteApropriar(ops.concat([solo]), lote, lider, loteCarr, fichaCarr);
  assert.equal(solo.prod_real_min, 99);
  assert.equal(solo.qtd_real, 500);
  assert.equal(solo._lote, undefined);
});

test('kpiLoteApropriar: degrada (líder fora do período) mantém os valores', () => {
  const a = app();
  const f = fixture();
  const semLider = f.ops.filter(o => o.operacao_id !== 'c');
  a.kpiLoteApropriar(semLider, f.lote, f.lider, f.loteCarr, f.fichaCarr);
  assert.equal(semLider[0].qtd_real, 370); // inalterado (não achou o líder)
  assert.equal(semLider[0]._lote, undefined);
});
