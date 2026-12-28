// Consolidação de produção (fase 3) — lote no KPI e no CUSTO.
// No lote os itens rodam JUNTOS a mesma passada. DOIS tratamentos:
//  • KPI de DESEMPENHO (kpiLoteApropriar): cada item mostra o REAL inteiro do líder (tempo + metros)
//    e o ESTIMADO reapropriado às CARREIRAS DO LOTE (metros ∝ 1/carreiras). Totais deduplicam o líder.
//  • CUSTO/MARGEM real (loteCustoReal): o custo da passada é APROPRIADO por ocupação de carreiras
//    f_i = carreiras_item ÷ Σ carreiras (setup, tempo, substrato rateiam; clichê por produto fica cheio),
//    para a soma das N OS = 1 passada (não cobrar N×).
// Ambas PURAS.
import test from 'node:test';
import assert from 'node:assert/strict';
import { loadApp } from './load.mjs';

const app = (ov = {}) => loadApp({ window: {}, ...ov });
const near = (a, b, eps = 1e-6) => assert.ok(Math.abs(a - b) <= eps, `${a} ≈ ${b}`);

// Seed: lote de 3, carreiras do LOTE 1/2/3; na FICHA todos em 1 carreira (qtd_est 33/66/99).
// Líder = item C (3 carreiras). Real do líder: 12 setup, 20 prod, 5 parada, 35 m, 3 desp setup.
function fixture() {
  const ops = [
    { operacao_id: 'a', operador_id: null, maquina: null, data_ref: 50, setup_real_min: 0, prod_real_min: 0, parada_min: 0, qtd_real: 370, desp_setup_real: 0, setup_est_min: 2, prod_est_min: 2, qtd_rodar_est: 33, qtd_est: 33, desp_setup_est: 1, desp_prod_est: 0, vel_est: 1000 },
    { operacao_id: 'b', operador_id: null, maquina: null, data_ref: 50, setup_real_min: 0, prod_real_min: 0, parada_min: 0, qtd_real: 370, desp_setup_real: 0, setup_est_min: 4, prod_est_min: 4, qtd_rodar_est: 66, qtd_est: 66, desp_setup_est: 2, desp_prod_est: 0, vel_est: 1000 },
    { operacao_id: 'c', operador_id: 'OP1', maquina: 'M1', data_ref: 1000, inicio_prod: 900, fim_prod: 1000, ultimo_evento: 1000, setup_real_min: 12, prod_real_min: 20, parada_min: 5, qtd_real: 35, desp_setup_real: 3, setup_est_min: 6, prod_est_min: 6, qtd_rodar_est: 99, qtd_est: 99, desp_setup_est: 3, desp_prod_est: 0, vel_est: 1000 }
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

test('kpiLoteApropriar: membros herdam operador/máquina/data do líder (não ficam órfãos no PDF por operador)', () => {
  const a = app();
  const { ops, lote, lider, loteCarr, fichaCarr } = fixture();
  a.kpiLoteApropriar(ops, lote, lider, loteCarr, fichaCarr);
  const byId = Object.fromEntries(ops.map(o => [o.operacao_id, o]));
  ['a', 'b'].forEach(id => {
    assert.equal(byId[id].operador_id, 'OP1');  // antes era null → sumia das visões por operador
    assert.equal(byId[id].maquina, 'M1');
    assert.equal(byId[id].data_ref, 1000);      // segue o período do líder (mesma passada)
    assert.equal(byId[id].fim_prod, 1000);
  });
  assert.equal(byId.c.operador_id, 'OP1');       // líder inalterado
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

// ===== CUSTO/MARGEM real: APROPRIAÇÃO por carreiras (loteCustoReal) =====
// Pura (números). O custo real de cada item do lote é montado a partir do LÍDER, rateando por
// f_i = carreiras_item ÷ Σ carreiras. Setup (tempo+metros), tempo de produção e SUBSTRATO (da teia
// do lote) rateiam por f_i; os METROS DE PRODUÇÃO exibidos continuam os da teia (cheios). O clichê
// (por produto nas carreiras do lote) e os demais materiais/faca são tratados em custoRealOSLote.
// Líder: setup 0, prod 10 min, 35 m, desp_setup 0. Teia 660 mm, substrato R$2,00/m².
function liderFix() { return { setup_real_min: 0, prod_real_min: 10, parada_min: 0, qtd_real: 35, desp_setup_real: 0 }; }

test('loteCustoReal: tempo de produção rateado por f_i (10 min → 1/6, 1/3, 1/2)', () => {
  const a = app();
  near(a.loteCustoReal(liderFix(), 1/6, 660, 2, 0).prodMin, 10 * 1/6);
  near(a.loteCustoReal(liderFix(), 1/3, 660, 2, 0).prodMin, 10 * 1/3);
  near(a.loteCustoReal(liderFix(), 1/2, 660, 2, 0).prodMin, 10 * 1/2);
});

test('loteCustoReal: substrato = fatia da teia (soma dos 3 = 1 passada = R$46,20)', () => {
  const a = app();
  const A = a.loteCustoReal(liderFix(), 1/6, 660, 2, 0);
  const B = a.loteCustoReal(liderFix(), 1/3, 660, 2, 0);
  const C = a.loteCustoReal(liderFix(), 1/2, 660, 2, 0);
  near(A.subTotal, 7.70); near(B.subTotal, 15.40); near(C.subTotal, 23.10);
  near(A.subTotal + B.subTotal + C.subTotal, 46.20);  // 35 m × 660 mm × R$2,00 = 1 teia
  near(A.subM2 + B.subM2 + C.subM2, 35 * 0.66);        // m² reconcilia à teia
});

test('loteCustoReal: metros de PRODUÇÃO exibidos = teia (cheios, não a fatia)', () => {
  const a = app();
  near(a.loteCustoReal(liderFix(), 1/6, 660, 2, 0).teiaProd, 35);
  near(a.loteCustoReal(liderFix(), 1/2, 660, 2, 0).teiaProd, 35);
});

test('loteCustoReal: setup (tempo+metros) rateado; ICMS do substrato acompanha', () => {
  const a = app();
  const lider = { setup_real_min: 6, prod_real_min: 10, parada_min: 2, qtd_real: 35, desp_setup_real: 3 };
  const r = a.loteCustoReal(lider, 1/2, 660, 2, 18);
  near(r.setupMin, 3); near(r.setupMetros, 1.5); near(r.parada, 1);
  near(r.subM2, 1/2 * (35 + 3) * 0.66);          // substrato consome produção + acerto da teia
  near(r.subIcms, r.subTotal * 18 / 100);
});

test('loteCustoReal: f_i=0 ou líder vazio não quebra (zera)', () => {
  const a = app();
  const z = a.loteCustoReal(liderFix(), 0, 660, 2, 0);
  near(z.prodMin, 0); near(z.subTotal, 0);
  const e = a.loteCustoReal({}, 1/2, 660, 2, 0);
  near(e.prodMin, 0); near(e.teiaProd, 0); near(e.subTotal, 0);
});
