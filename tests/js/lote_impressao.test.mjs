// Total de M/L da impressão e seleção em lote do painel.
import test from 'node:test';
import assert from 'node:assert/strict';
import { loadApp } from './load.mjs';

const app = () => loadApp({
  window: { _podeEditar: true },
  fmtQtd: (n) => String(n)
});

test('impressão soma o M/L da configuração da OS, não o da planilha', () => {
  const a = app();
  const r = { saldo: 10, um: 'MI', ml: 900, grupo: 'FLEXO', estPorGrupo: { FLEXO: { qtdRodar: 400, setupDesp: 50, unidadeEst: 'm' } } };
  assert.equal(a.totalPorUnidadeImpressao([r]), '10 MI | 450 M/L');
});

test('impressão usa a planilha para item sem ficha e separa batidas', () => {
  const a = app();
  const semFicha = { saldo: 1, um: 'MI', ml: 300, grupo: 'FLEXO' };
  const batida = { saldo: 2, um: 'MI', ml: 0, grupo: 'BATIDA', estPorGrupo: { BATIDA: { qtdRodar: 1000, setupDesp: 0, unidadeEst: 'un' } } };
  assert.equal(a.totalPorUnidadeImpressao([semFicha, batida]), '3 MI | 300 M/L | 1000 batidas/páginas');
});

test('lote: só gestor/editor, sem apontamento ativo, em produção ou carteira', () => {
  const a = app();
  assert.equal(a.loteElegivel({ status: 'EM_PRODUCAO' }), true);
  assert.equal(a.loteElegivel({ status: 'EM_CARTEIRA' }), true);
  assert.equal(a.loteElegivel({ status: 'EM_PRODUCAO', apEntry: {} }), false);
  assert.equal(a.loteElegivel({ status: 'AGUARDANDO_FATURAMENTO' }), false);
  a.window._podeEditar = false;
  assert.equal(a.loteElegivel({ status: 'EM_PRODUCAO' }), false);
});

test('lote: um registro por parcela, só com os campos alterados', () => {
  const a = app();
  const regs = a.loteRegistros(['10|1|2026-01-05', '11|2|SEM-DATA'], { grupo: 'FLEXO', sub: '' }, 'u', 't');
  assert.deepEqual(JSON.parse(JSON.stringify(regs[0])),
    { pedido: 10, item: 1, entrega_key: '2026-01-05', grupo: 'FLEXO', sub: '', atualizado_por: 'u', atualizado_em: 't', ausente_desde: null });
  assert.equal(regs[1].entrega_key, 'SEM-DATA');
});

const appTempo = (extra = {}) => loadApp({
  VELOCIDADES: { 'FLEXO 1': 1000 }, SETUP_FIXO: { FLEXO: 30 }, DESPERDICIO: {},
  MAQUINAS_SUB_DB: [{ grupo: 'FLEXO', nome: 'FLEXO 1', velocidade: 1000 }],
  ...extra
});
const manual = { grupo: 'FLEXO', ml: 9000, estPorGrupo: { FLEXO: { qtdRodar: 600, setupEst: 60, prodEst: 20, unidadeEst: 'm' } } };

test('tempo segue a configuração da OS, não o M/L da planilha', () => {
  const a = appTempo();
  assert.equal(a.tempoExibido(manual), (60 + 20) / 60);
});

test('tempo usa a velocidade da sub-máquina escolhida', () => {
  const a = appTempo();
  assert.equal(a.tempoExibido({ ...manual, sub: 'FLEXO 1' }), (60 + 36) / 60);
});

test('tempo com apontamento desconta setup feito e produção lançada', () => {
  const a = appTempo();
  const r = { grupo: 'FLEXO', apEntry: { status: 'em_producao', setupEst: 60, prodEst: 40, qtdRodar: 100, produzido: 50 } };
  assert.equal(a.tempoExibido(r), 20 / 60);
});

test('impressão mostra a pendência aberta e ignora a observação antiga', () => {
  const a = loadApp({
    PEND: { '5|1': [{ tipo: 'Aguardando faca' }] }, MP_NOME_POR_PA: {},
    apEsc: String, fmtQtd: String, fmtData: () => ''
  });
  const html = a.linhaImpressaoHtml({ pedido: 5, item: 1, obs: 'Solicitar faca' });
  assert.match(html, /<td>Aguardando faca<\/td>/);
  assert.doesNotMatch(html, /Solicitar faca/);
  assert.match(a.linhaImpressaoHtml({ pedido: 6, item: 1, obs: 'Solicitar faca' }), /<td>-<\/td><\/tr>/);
});
