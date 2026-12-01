// concorrencia.test.mjs — Camada B: contrato do coalescedor single-flight REAL do app.html.
// Extrai `makeCoalesced` (sem alterar o app.html) e valida que, sob eventos Realtime
// simultaneos, os reloads NAO empilham: 1 em andamento + no maximo 1 "trailing" que
// captura tudo que chegou no meio. Protege a otimizacao de concorrencia contra regressao.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { extractFunctions } from './extract.mjs';
import { APP_HTML } from './load.mjs';

const { makeCoalesced, opLockConflito } = (() => {
  const fns = extractFunctions(APP_HTML, ['makeCoalesced', 'opLockConflito']);
  // eslint-disable-next-line no-new-func
  const mk = new Function(fns.makeCoalesced + '\nreturn makeCoalesced;')();
  // eslint-disable-next-line no-new-func
  const ol = new Function(fns.opLockConflito + '\nreturn opLockConflito;')();
  return { makeCoalesced: mk, opLockConflito: ol };
})();

const tick = (ms = 0) => new Promise(r => setTimeout(r, ms));

test('rajada durante 1 reload em andamento => exatamente 2 execucoes (1 + trailing)', async () => {
  let runs = 0, concorrentes = 0, maxConcorrentes = 0;
  const run = async () => {
    runs++; concorrentes++; maxConcorrentes = Math.max(maxConcorrentes, concorrentes);
    await tick(10);
    concorrentes--;
  };
  const coalesced = makeCoalesced(run);
  const p = coalesced();            // inicia o 1o reload (fica ~10ms em andamento)
  for (let i = 0; i < 20; i++) coalesced();  // 20 eventos durante o reload
  await p;
  await tick(30);                   // deixa o trailing terminar
  assert.equal(runs, 2, 'deveria rodar o inicial + 1 trailing, nao 21');
  assert.equal(maxConcorrentes, 1, 'nunca pode haver dois reloads ao mesmo tempo');
});

test('chamadas sequenciais (sem sobreposicao) executam cada uma', async () => {
  let runs = 0;
  const coalesced = makeCoalesced(async () => { runs++; await tick(1); });
  await coalesced();
  await coalesced();
  await coalesced();
  assert.equal(runs, 3);
});

test('estado reseta: apos uma rajada, uma nova chamada volta a executar', async () => {
  let runs = 0;
  const coalesced = makeCoalesced(async () => { runs++; await tick(10); });
  const p = coalesced();
  coalesced(); coalesced();
  await p; await tick(30);          // 2 execucoes (1 + trailing)
  assert.equal(runs, 2);
  await coalesced();               // nova rajada isolada
  assert.equal(runs, 3, 'o coalescedor deve voltar a aceitar chamadas apos encerrar');
});

test('uma excecao no reload nao trava o coalescedor (busy volta a false)', async () => {
  let runs = 0;
  const coalesced = makeCoalesced(async () => { runs++; await tick(1); if (runs === 1) throw new Error('falha simulada'); });
  await assert.rejects(() => coalesced());   // 1a chamada lanca
  await coalesced();                          // 2a precisa executar (nao ficou travado)
  assert.equal(runs, 2);
});

// ---- optimistic locking: contrato da deteccao de conflito (funcao pura real) ----
test('opLockConflito: mesma versao => sem conflito', () => {
  assert.equal(opLockConflito({ id: 'a', lock_version: 3 }, { id: 'a', lock_version: 3 }), false);
});
test('opLockConflito: versao avancou => conflito', () => {
  assert.equal(opLockConflito({ id: 'a', lock_version: 3 }, { id: 'a', lock_version: 4 }), true);
});
test('opLockConflito: operacao sumiu (reconstruida por outro) => conflito', () => {
  assert.equal(opLockConflito({ id: 'a', lock_version: 3 }, undefined), true);
});
test('opLockConflito: sem baseline => nunca bloqueia', () => {
  assert.equal(opLockConflito(null, { id: 'a', lock_version: 9 }), false);
});
test('opLockConflito: versao como string x number ("3" vs 3) => sem conflito', () => {
  assert.equal(opLockConflito({ id: 'a', lock_version: '3' }, { id: 'a', lock_version: 3 }), false);
});
