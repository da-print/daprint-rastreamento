// Consolidação de produção (fase 3) — lote no KPI e no CUSTO.
// No lote os itens rodam JUNTOS a mesma passada. DOIS tratamentos:
//  • KPI de DESEMPENHO (kpiLoteApropriar): cada item mostra o REAL inteiro do líder (tempo + metros)
//    e o ESTIMADO reapropriado às CARREIRAS DO LOTE (metros ∝ 1/carreiras). Totais deduplicam o líder.
//  • CUSTO/MARGEM real (kpiLoteRatearCusto): o custo da passada é RATEADO por ocupação de carreiras
//    f_i = carreiras_item ÷ Σ carreiras, para a soma das N OS = 1 passada (não cobrar N×).
// Ambas PURAS (mapas por argumento).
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

// ===== CUSTO/MARGEM real: RATEIO por ocupação de carreiras (kpiLoteRatearCusto) =====
// Ao contrário do KPI de desempenho, o CUSTO da passada é dividido entre os produtos por
// f_i = carreiras_item ÷ Σ carreiras. Carreiras 1/2/3 → Σ=6 → f = 1/6, 1/3, 1/2.
const fracFix = { a: 1/6, b: 1/3, c: 1/2 };

test('kpiLoteRatearCusto: cada OS paga a SUA fração do real (tempo + metros)', () => {
  const a = app();
  const { ops, lote, lider } = fixture();
  a.kpiLoteRatearCusto(ops, lote, lider, fracFix);
  const byId = Object.fromEntries(ops.map(o => [o.operacao_id, o]));
  near(byId.a.setup_real_min, 12 * 1/6); near(byId.a.prod_real_min, 20 * 1/6);
  near(byId.a.parada_min, 5 * 1/6); near(byId.a.qtd_real, 35 * 1/6); near(byId.a.desp_setup_real, 3 * 1/6);
  near(byId.b.prod_real_min, 20 * 1/3); near(byId.b.qtd_real, 35 * 1/3);
  near(byId.c.prod_real_min, 20 * 1/2); near(byId.c.qtd_real, 35 * 1/2);  // líder também rateia (é 1 dos produtos)
});

test('kpiLoteRatearCusto: a soma das OS do lote = UMA passada (não cobra N×)', () => {
  const a = app();
  const { ops, lote, lider } = fixture();
  a.kpiLoteRatearCusto(ops, lote, lider, fracFix);
  const soma = (f) => ops.reduce((s, o) => s + (o[f] || 0), 0);
  near(soma('setup_real_min'), 12); near(soma('prod_real_min'), 20);
  near(soma('parada_min'), 5); near(soma('qtd_real'), 35); near(soma('desp_setup_real'), 3);
});

test('kpiLoteRatearCusto: não toca o estimado da ficha (só os campos reais)', () => {
  const a = app();
  const { ops, lote, lider } = fixture();
  const byId0 = Object.fromEntries(fixture().ops.map(o => [o.operacao_id, o]));
  a.kpiLoteRatearCusto(ops, lote, lider, fracFix);
  const byId = Object.fromEntries(ops.map(o => [o.operacao_id, o]));
  assert.equal(byId.c.qtd_est, byId0.c.qtd_est);           // estimado intacto (custoRealOS usa a ficha)
  assert.equal(byId.c.qtd_rodar_est, byId0.c.qtd_rodar_est);
  assert.equal(byId.c.prod_est_min, byId0.c.prod_est_min);
  ops.forEach(o => assert.equal(o._lote, 'L1'));
  assert.equal(byId.c._loteLider, true);
});

test('kpiLoteRatearCusto: ops fora de lote intactas; degrada sem líder e sem fração', () => {
  const a = app();
  const { ops, lote, lider } = fixture();
  const solo = { operacao_id: 'z', prod_real_min: 99, qtd_real: 500 };
  a.kpiLoteRatearCusto(ops.concat([solo]), lote, lider, fracFix);
  assert.equal(solo.prod_real_min, 99); assert.equal(solo._lote, undefined);
  // sem líder no conjunto → não rateia
  const f2 = fixture();
  const semLider = f2.ops.filter(o => o.operacao_id !== 'c');
  a.kpiLoteRatearCusto(semLider, f2.lote, f2.lider, fracFix);
  assert.equal(semLider[0].qtd_real, 370);
  // fração ausente (0) → op não é mexida mesmo com líder presente
  const f3 = fixture();
  a.kpiLoteRatearCusto(f3.ops, f3.lote, f3.lider, { c: 1 });
  const byId3 = Object.fromEntries(f3.ops.map(o => [o.operacao_id, o]));
  assert.equal(byId3.a.qtd_real, 370);  // sem fração → intacta
  near(byId3.c.qtd_real, 35 * 1);       // líder com f=1 → a passada inteira
});
