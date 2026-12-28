// Consolidação de produção (fase 3) — RATEIO do lote no KPI/custo pela fração de carreiras.
// kpiRateioLote é PURA (mapas passados por argumento). Verifica: Σ por máquina = a passada UMA vez,
// cada OS = sua fatia de ocupação, estimados escalados p/ a teia, ops fora de lote intactas, degradação.
import test from 'node:test';
import assert from 'node:assert/strict';
import { loadApp } from './load.mjs';

const app = (ov = {}) => loadApp({ window: {}, ...ov });
const near = (a, b, eps = 1e-6) => assert.ok(Math.abs(a - b) <= eps, `${a} ≈ ${b}`);

// Cenário do seed: lote de 3, carreiras 1/2/3 (Σ=6), teia L=33. Líder = item C (3 carreiras).
// Líder cru = estimativa SOLO da ficha (3000 et, 1 carreira → qtd_est 99, rodar 99).
function fixture() {
  const ops = [
    { operacao_id: 'a', setup_real_min: 0, prod_real_min: 0, parada_min: 0, qtd_real: 33, desp_setup_real: 0, setup_est_min: 2, prod_est_min: 2, qtd_rodar_est: 33, qtd_est: 33, desp_setup_est: 1, desp_prod_est: 0, vel_est: 1000 },
    { operacao_id: 'b', setup_real_min: 0, prod_real_min: 0, parada_min: 0, qtd_real: 33, desp_setup_real: 0, setup_est_min: 4, prod_est_min: 4, qtd_rodar_est: 66, qtd_est: 66, desp_setup_est: 2, desp_prod_est: 0, vel_est: 1000 },
    { operacao_id: 'c', setup_real_min: 12, prod_real_min: 20, parada_min: 5, qtd_real: 33, desp_setup_real: 3, setup_est_min: 6, prod_est_min: 6, qtd_rodar_est: 99, qtd_est: 99, desp_setup_est: 3, desp_prod_est: 0, vel_est: 1000 }
  ];
  const teia = { L1: 33 };
  const frac = { a: 1/6, b: 2/6, c: 3/6 };
  const lote = { a: 'L1', b: 'L1', c: 'L1' };
  const lider = { L1: 'c' };
  return { ops, teia, frac, lote, lider };
}

test('kpiRateioLote: Σ real = a passada UMA vez (tempo e metros do líder)', () => {
  const a = app();
  const { ops, teia, frac, lote, lider } = fixture();
  a.kpiRateioLote(ops, teia, frac, lote, lider);
  const sum = (k) => ops.reduce((s, o) => s + o[k], 0);
  near(sum('setup_real_min'), 12);   // só o líder tinha tempo; agora distribuído, soma = o do líder
  near(sum('prod_real_min'), 20);
  near(sum('parada_min'), 5);
  near(sum('qtd_real'), 33);         // metros da teia contados UMA vez (não 3×33=99)
  near(sum('desp_setup_real'), 3);
});

test('kpiRateioLote: cada OS recebe sua fatia (fração de carreiras)', () => {
  const a = app();
  const { ops, teia, frac, lote, lider } = fixture();
  a.kpiRateioLote(ops, teia, frac, lote, lider);
  const byId = Object.fromEntries(ops.map(o => [o.operacao_id, o]));
  near(byId.a.prod_real_min, 20 * 1/6);
  near(byId.b.prod_real_min, 20 * 2/6);
  near(byId.c.prod_real_min, 20 * 3/6);
  near(byId.a.qtd_real, 33 * 1/6);
  near(byId.c.qtd_real, 33 * 3/6);
});

test('kpiRateioLote: estimados escalam p/ a teia e somam a passada', () => {
  const a = app();
  const { ops, teia, frac, lote, lider } = fixture();
  a.kpiRateioLote(ops, teia, frac, lote, lider);
  const sum = (k) => ops.reduce((s, o) => s + o[k], 0);
  near(sum('qtd_est'), 33);          // líquido da teia (não 33+66+99)
  near(sum('qtd_rodar_est'), 33);    // 99 (solo líder) × fL(=33/99) = 33
  near(sum('setup_est_min'), 6);     // um setup (o do líder) dividido
  near(sum('prod_est_min'), 6 * (33/99));
  ops.forEach(o => assert.equal(o.vel_est, 1000)); // velocidade não é aditiva
  ops.forEach(o => assert.equal(o._loteRateado, 'L1'));
});

test('kpiRateioLote: desperdício consistente (rodado − líquido) por OS', () => {
  const a = app();
  const { ops, teia, frac, lote, lider } = fixture();
  // líder rodou 36 (teia real) p/ um líquido de 33 → 3 de refugo na passada
  ops[2].qtd_real = 36;
  a.kpiRateioLote(ops, teia, frac, lote, lider);
  const sum = (k) => ops.reduce((s, o) => s + o[k], 0);
  near(sum('qtd_real') - sum('qtd_est'), 3); // refugo da passada contado uma vez
});

test('kpiRateioLote: ops fora de lote ficam intactas', () => {
  const a = app();
  const { ops, teia, frac, lote, lider } = fixture();
  const solo = { operacao_id: 'z', prod_real_min: 99, qtd_real: 500, qtd_est: 480, vel_est: 600 };
  const all = ops.concat([solo]);
  a.kpiRateioLote(all, teia, frac, lote, lider);
  assert.equal(solo.prod_real_min, 99);
  assert.equal(solo.qtd_real, 500);
  assert.equal(solo._loteRateado, undefined);
});

test('kpiRateioLote: degrada (sem teia / sem líder carregado) mantém os valores', () => {
  const a = app();
  // sem teia
  let f = fixture();
  a.kpiRateioLote(f.ops, {}, f.frac, f.lote, f.lider);
  assert.equal(f.ops[2].qtd_real, 33);
  assert.equal(f.ops[0]._loteRateado, undefined);
  // líder fora do período (removido de ops)
  f = fixture();
  const semLider = f.ops.filter(o => o.operacao_id !== 'c');
  a.kpiRateioLote(semLider, f.teia, f.frac, f.lote, f.lider);
  assert.equal(semLider[0].qtd_real, 33); // inalterado
});
