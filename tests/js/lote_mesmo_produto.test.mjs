// Consolidação de produção — modo "MESMO PRODUTO" (50_).
// Dois pedidos do mesmo PA rodam JUNTOS: 1 corrida nas carreiras da ficha, soma as quantidades.
// No KPI de desempenho (kpiLoteApropriar) a passada é RATEADA por QUANTIDADE: cada OS recebe a sua
// fatia do real (frac = qtd_i/Σqtd = 1/escala) e mantém o ESTIMADO PRÓPRIO (igual ao custo, LOTE_FRAC).
// Como as fatias somam a passada, os itens são marcados _loteRateado (os totais NÃO deduplicam).
// Função PURA. Mapas (LOTE_TEIA/LOTE_FRAC/LOTE_ESCALA) e custoRealOSLote validados em homolog.
import test from 'node:test';
import assert from 'node:assert/strict';
import { loadApp } from './load.mjs';

const app = () => loadApp({ window: {} });
const near = (a, b, eps = 1e-6) => assert.ok(Math.abs(a - b) <= eps, `${a} ≈ ${b}`);

// Lote de 2 do MESMO produto. Líder = pedido B (maior qtd). Carreiras da ficha = 1 p/ ambos.
// Etiquetas: A=10000, B=20000 → Σ=30000 → escala A=3, B=1,5 → frac A=1/3, B=2/3.
// Estimados próprios: A=30 m, B=60 m. Real do líder (corrida combinada): setup 10, prod 18, qtd 90.
function fixture() {
  const ops = [
    { operacao_id: 'a', operador_id: null, maquina: null, data_ref: 50, setup_real_min: 0, prod_real_min: 0, parada_min: 0, qtd_real: 0, desp_setup_real: 0, setup_est_min: 3, prod_est_min: 3, qtd_rodar_est: 30, qtd_est: 30, desp_setup_est: 1, desp_prod_est: 0, vel_est: 1000 },
    { operacao_id: 'b', operador_id: 'OP1', maquina: 'M1', data_ref: 1000, inicio_prod: 900, fim_prod: 1000, ultimo_evento: 1000, setup_real_min: 10, prod_real_min: 18, parada_min: 0, qtd_real: 90, desp_setup_real: 0, setup_est_min: 6, prod_est_min: 6, qtd_rodar_est: 60, qtd_est: 60, desp_setup_est: 2, desp_prod_est: 0, vel_est: 1000 }
  ];
  const lote = { a: 'L1', b: 'L1' };
  const lider = { L1: 'b' };
  const loteCarr = { a: 1, b: 1 };   // mesmo produto: carreiras_item = carreiras da ficha
  const fichaCarr = { a: 1, b: 1 };
  const escala = { a: 3, b: 1.5 };   // Σqtd/qtd_i → frac = 1/escala
  return { ops, lote, lider, loteCarr, fichaCarr, escala };
}

test('mesmo produto: RATEIA o real por quantidade (frac=1/escala); soma = passada do líder', () => {
  const a = app();
  const { ops, lote, lider, loteCarr, fichaCarr, escala } = fixture();
  a.kpiLoteApropriar(ops, lote, lider, loteCarr, fichaCarr, escala);
  const byId = Object.fromEntries(ops.map(o => [o.operacao_id, o]));
  near(byId.a.qtd_real, 30);  near(byId.a.prod_real_min, 6);  near(byId.a.setup_real_min, 10 / 3);  // frac 1/3
  near(byId.b.qtd_real, 60);  near(byId.b.prod_real_min, 12); near(byId.b.setup_real_min, 20 / 3);  // frac 2/3
  // a soma das fatias = a passada única do líder
  near(byId.a.qtd_real + byId.b.qtd_real, 90);
  near(byId.a.prod_real_min + byId.b.prod_real_min, 18);
  near(byId.a.setup_real_min + byId.b.setup_real_min, 10);
});

test('mesmo produto: ESTIMADO fica o PRÓPRIO de cada OS (não escala) → desvio por OS coerente', () => {
  const a = app();
  const { ops, lote, lider, loteCarr, fichaCarr, escala } = fixture();
  a.kpiLoteApropriar(ops, lote, lider, loteCarr, fichaCarr, escala);
  const byId = Object.fromEntries(ops.map(o => [o.operacao_id, o]));
  near(byId.a.qtd_est, 30); near(byId.a.qtd_rodar_est, 30); near(byId.a.prod_est_min, 3);
  near(byId.b.qtd_est, 60); near(byId.b.qtd_rodar_est, 60); near(byId.b.prod_est_min, 6);
  // desvio por OS = fatia rodada − estimado próprio (30−30=0, 60−60=0 nesta corrida exata)
  near(byId.a.qtd_real - byId.a.qtd_est, 0);
  near(byId.b.qtd_real - byId.b.qtd_est, 0);
});

test('mesmo produto: setup_est/velocidade NÃO mudam; membro herda operador/máquina/data do líder', () => {
  const a = app();
  const { ops, lote, lider, loteCarr, fichaCarr, escala } = fixture();
  a.kpiLoteApropriar(ops, lote, lider, loteCarr, fichaCarr, escala);
  const byId = Object.fromEntries(ops.map(o => [o.operacao_id, o]));
  assert.equal(byId.a.setup_est_min, 3);   // setup estimado não muda (é da ficha)
  assert.equal(byId.a.vel_est, 1000);      // velocidade não muda
  assert.equal(byId.a.operador_id, 'OP1'); // membro herda do líder
  assert.equal(byId.a.maquina, 'M1');
  assert.equal(byId.a.data_ref, 1000);
});

test('mesmo produto: marca _lote, _loteLider e _loteRateado (totais somam as fatias, sem dedupe)', () => {
  const a = app();
  const { ops, lote, lider, loteCarr, fichaCarr, escala } = fixture();
  a.kpiLoteApropriar(ops, lote, lider, loteCarr, fichaCarr, escala);
  const byId = Object.fromEntries(ops.map(o => [o.operacao_id, o]));
  assert.equal(byId.a._lote, 'L1'); assert.equal(byId.a._loteLider, false); assert.equal(byId.a._loteRateado, true);
  assert.equal(byId.b._lote, 'L1'); assert.equal(byId.b._loteLider, true);  assert.equal(byId.b._loteRateado, true);
});

test('escalaByOp presente ⇒ rateia o real e mantém o estimado próprio (precedência sobre carreiras)', () => {
  const a = app();
  // Dois itens iguais (escala 2 cada = frac 1/2); líder y com qtd_real 20 → cada um fica com 10.
  const ops = [
    { operacao_id: 'x', qtd_est: 10, qtd_rodar_est: 10, prod_est_min: 4, desp_prod_est: 0, setup_real_min: 1, prod_real_min: 1, parada_min: 0, qtd_real: 20, desp_setup_real: 0 },
    { operacao_id: 'y', operador_id: 'O', maquina: 'MM', qtd_est: 20, qtd_rodar_est: 20, prod_est_min: 8, desp_prod_est: 0, setup_real_min: 1, prod_real_min: 1, parada_min: 0, qtd_real: 20, desp_setup_real: 0 }
  ];
  a.kpiLoteApropriar(ops, { x: 'L', y: 'L' }, { L: 'y' }, { x: 1, y: 1 }, { x: 1, y: 1 }, { x: 2, y: 2 });
  const byId = Object.fromEntries(ops.map(o => [o.operacao_id, o]));
  near(byId.x.qtd_real, 10); near(byId.y.qtd_real, 10);   // real rateado (frac 1/2)
  near(byId.x.qtd_est, 10);  near(byId.y.qtd_est, 20);    // estimado próprio (NÃO escala)
  assert.equal(byId.x._loteRateado, true);
});
