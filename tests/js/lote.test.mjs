// Consolidação de produção (fase 1) — apropriação "somar e distribuir nas carreiras" + elegibilidade.
// Funções PURAS extraídas do app.html; mesmo passo garantido pela trava da montagem.
import test from 'node:test';
import assert from 'node:assert/strict';
import { loadApp } from './load.mjs';

const app = (ov = {}) => loadApp({ window: { _podeEditar: true }, ...ov });
const arr = (x) => Array.from(x);
const near = (a, b, eps = 1e-9) => assert.ok(Math.abs(a - b) <= eps, `${a} ≈ ${b}`);

test('loteDistribuiCarreiras: quantidades iguais dividem igual e somam N', () => {
  const a = app();
  assert.deepEqual(arr(a.loteDistribuiCarreiras([1000, 1000], 2)), [1, 1]);
  assert.deepEqual(arr(a.loteDistribuiCarreiras([1000, 1000, 1000], 3)), [1, 1, 1]);
});

test('loteDistribuiCarreiras: distribui ∝ quantidade, cada item ≥ 1', () => {
  const a = app();
  assert.deepEqual(arr(a.loteDistribuiCarreiras([1000, 2000], 3)), [1, 2]);
  assert.deepEqual(arr(a.loteDistribuiCarreiras([1000, 2000, 3000], 6)), [1, 2, 3]);
  // o item pequeno nunca fica com 0 carreira
  const d = a.loteDistribuiCarreiras([10, 10000], 3);
  assert.equal(arr(d).reduce((x, y) => x + y, 0), 3);
  assert.ok(arr(d).every((c) => c >= 1));
});

test('loteDistribuiCarreiras: N abaixo do nº de itens é elevado p/ 1 por item', () => {
  const a = app();
  const d = a.loteDistribuiCarreiras([1000, 2000], 1); // pede 1, mas são 2 itens
  assert.deepEqual(arr(d), [1, 1]);
});

test('loteDistribuiCarreiras: sem quantidade (tudo 0) dá 1 por item e sobra no 1º', () => {
  const a = app();
  assert.deepEqual(arr(a.loteDistribuiCarreiras([0, 0], 2)), [1, 1]);
  assert.deepEqual(arr(a.loteDistribuiCarreiras([0, 0], 3)), [2, 1]);
});

test('loteMetros: comprimento = o item mais apertado (mesma teia)', () => {
  const a = app();
  // passo 3mm = 0,003 m; A 1000 et em 1 carreira = 3,0 m; B 2000 et em 2 carreiras = 3,0 m
  near(a.loteMetros([{ qtd: 1000, carr: 1 }, { qtd: 2000, carr: 2 }], 3), 3.0);
  // A 1200 em 1 carreira = 3,6 m domina
  near(a.loteMetros([{ qtd: 1200, carr: 1 }, { qtd: 2000, carr: 2 }], 3), 3.6);
  assert.equal(a.loteMetros([{ qtd: 1000, carr: 1 }], 0), 0); // passo 0 degrada
});

test('loteApropria: exemplo do desenho (1000/2000, 3 carreiras) fecha exato', () => {
  const a = app();
  const r = a.loteApropria([1000, 2000], 3, 3);
  assert.deepEqual(arr(r.carr), [1, 2]);
  near(r.metros, 3.0);
  near(arr(r.out)[0], 1000);
  near(arr(r.out)[1], 2000);
  near(arr(r.sobra)[0], 0);
  near(arr(r.sobra)[1], 0);
});

test('loteApropria: quantidades que não fecham geram sobreprodução no menor', () => {
  const a = app();
  const r = a.loteApropria([1200, 2000], 3, 3); // carr [1,2], L=3,6
  assert.deepEqual(arr(r.carr), [1, 2]);
  near(r.metros, 3.6);
  near(arr(r.out)[0], 1200); // o que domina sai exato
  near(arr(r.out)[1], 2400); // o outro sobreproduz
  near(arr(r.sobra)[0], 0);
  near(arr(r.sobra)[1], 400);
});

test('rjElegivel: gestor, etapa aguardando e fora de lote', () => {
  const a = app();
  const base = { status: 'EM_PRODUCAO', grupo: 'DIGITAL', opAtual: { status: 'aguardando', loteId: null } };
  assert.equal(a.rjElegivel(base), true);
  assert.equal(a.rjElegivel({ ...base, opAtual: { status: 'em_setup', loteId: null } }), false);
  assert.equal(a.rjElegivel({ ...base, opAtual: { status: 'aguardando', loteId: 'x' } }), false);
  assert.equal(a.rjElegivel({ status: 'EM_CARTEIRA', grupo: 'DIGITAL', opAtual: { status: 'aguardando' } }), false);
  assert.equal(a.rjElegivel({ status: 'EM_PRODUCAO', grupo: 'DIGITAL' }), false); // sem opAtual
});

test('rjElegivel: operador só no grupo com operador_monta_lote', () => {
  const a = app({
    window: { _podeEditar: false, _ehOperador: true, _loteReady: true },
    MAQUINAS_GRUPOS_DB: [{ nome: 'DIGITAL', operador_monta_lote: true }, { nome: 'FLEXO', operador_monta_lote: false }]
  });
  const mk = (g) => ({ status: 'EM_PRODUCAO', grupo: g, opAtual: { status: 'aguardando', loteId: null } });
  assert.equal(a.rjElegivel(mk('DIGITAL')), true);
  assert.equal(a.rjElegivel(mk('FLEXO')), false);  // sem a flag
  assert.equal(a.rjGrupoOperadorMonta('DIGITAL'), true);
  assert.equal(a.rjGrupoOperadorMonta('FLEXO'), false);
});

test('loteElegivel: continua valendo p/ §34 (gestor, sem apontamento ativo)', () => {
  const a = app();
  assert.equal(a.loteElegivel({ status: 'EM_PRODUCAO' }), true);
  assert.equal(a.loteElegivel({ status: 'EM_PRODUCAO', apEntry: {} }), false); // sem opAtual aguardando
  // mas um item aguardando (apEntry) agora é elegível p/ rodar junto
  assert.equal(a.loteElegivel({ status: 'EM_PRODUCAO', apEntry: {}, grupo: 'DIGITAL', opAtual: { status: 'aguardando', loteId: null } }), true);
});
