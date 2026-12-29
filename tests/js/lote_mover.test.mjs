// "Mover para a máquina" em lote: separa itens MANUAIS (override) dos de APONTAMENTO
// (atribuirMaquina). Regressão do bug "pediu confirmação mas não efetivou" quando o
// apontamento está ativo em todas as máquinas (item com r.apEntry era gravado só em
// overrides, que o painel ignora). Função PURA lotePlanoMover extraída do app.html.
import test from 'node:test';
import assert from 'node:assert/strict';
import { loadApp } from './load.mjs';

const app = () => loadApp({ window: { _podeEditar: true } });
const arr = (x) => Array.from(x);                    // array do vm -> array do host
const apontPairs = (x) => arr(x).map((o) => [o.key, o.opId]); // objetos cross-realm -> tuplas

const manual = (key, grupo) => ({ key, grupo });                        // sem apEntry
const apont  = (key, grupo, opId) => ({ key, grupo, apEntry: { status: 'aguardando' }, opAtual: { opId } });

test('manual (sem apontamento) vai pelo caminho de override', () => {
  const a = app();
  const p = a.lotePlanoMover([manual('10|1|SEM-DATA', 'DIGITAL')], 'DIGITAL', 'DIGITAL 1');
  assert.deepEqual(arr(p.manual), ['10|1|SEM-DATA']);
  assert.equal(p.apont.length, 0);
  assert.equal(p.grupoDif.length, 0);
});

test('apontamento no MESMO grupo vai pelo caminho de atribuirMaquina (com opId)', () => {
  const a = app();
  const p = a.lotePlanoMover([apont('20|1|SEM-DATA', 'CORTE', 'op-uuid-1')], 'CORTE', 'VOREY');
  assert.equal(p.manual.length, 0);
  assert.deepEqual(apontPairs(p.apont), [['20|1|SEM-DATA', 'op-uuid-1']]);
  assert.equal(p.grupoDif.length, 0);
});

test('apontamento em grupo diferente do destino não entra em apont nem em manual', () => {
  const a = app();
  const p = a.lotePlanoMover([apont('30|1|SEM-DATA', 'DIGITAL', 'op-uuid-2')], 'CORTE', 'VOREY');
  assert.equal(p.manual.length, 0);
  assert.equal(p.apont.length, 0);
  assert.deepEqual(arr(p.grupoDif), ['30|1|SEM-DATA']);
});

test('seleção mista separa cada item no caminho certo', () => {
  const a = app();
  const rows = [
    manual('10|1|SEM-DATA', 'CORTE'),
    apont('20|1|SEM-DATA', 'CORTE', 'op-a'),
    apont('30|1|SEM-DATA', 'DIGITAL', 'op-b'),  // grupo diferente -> grupoDif
  ];
  const p = a.lotePlanoMover(rows, 'CORTE', 'VOREY');
  assert.deepEqual(arr(p.manual), ['10|1|SEM-DATA']);
  assert.deepEqual(apontPairs(p.apont), [['20|1|SEM-DATA', 'op-a']]);
  assert.deepEqual(arr(p.grupoDif), ['30|1|SEM-DATA']);
});

test('item com apEntry mas sem opAtual/opId cai como manual (fallback seguro)', () => {
  const a = app();
  const semOp = { key: '40|1|SEM-DATA', grupo: 'CORTE', apEntry: { status: 'aguardando' } }; // sem opAtual
  const p = a.lotePlanoMover([semOp], 'CORTE', 'VOREY');
  assert.deepEqual(arr(p.manual), ['40|1|SEM-DATA']);
  assert.equal(p.apont.length, 0);
});

test('lista vazia / nulos não quebram', () => {
  const a = app();
  for (const inp of [[], [null, undefined], undefined]) {
    const p = a.lotePlanoMover(inp, 'CORTE', 'VOREY');
    assert.equal(p.manual.length, 0);
    assert.equal(p.apont.length, 0);
    assert.equal(p.grupoDif.length, 0);
  }
});
