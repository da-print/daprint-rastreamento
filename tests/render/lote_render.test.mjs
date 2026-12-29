// Camada RENDER — testa os HTML-builders puros do painel (saída HTML), que a Camada B não cobre.
// Estratégia: extrai a função REAL do app.html (extract.mjs, sem alterar o app), roda num vm com
// os COLABORADORES STUBADOS (não testamos a matemática deles, só a lógica do builder: qual célula
// recebe o quê), e usa jsdom para parsear a saída e consultar o DOM.
// Trava a classe de bug que corrigimos no olho (linha do lote: M/L Rest. em branco, select sumindo).
import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';
import { JSDOM } from 'jsdom';
import { extractFunctions } from '../js/extract.mjs';

const APP = fileURLToPath(new URL('../../app.html', import.meta.url));

function render(membros, { podeEditar = true } = {}) {
  const fns = extractFunctions(APP, ['linhaLoteHtml']);
  const ctx = {
    apEsc: (s) => String(s == null ? '' : s),
    jsAttr: (s) => "'" + String(s) + "'",
    fmtQtd: (n) => String(n),
    fmtData: (d) => String(d == null ? '' : d),
    formatarTempo: () => '1h',
    loteTeiaML: () => 99,           // teia estável p/ o teste
    loteTeiaHoras: () => 1,
    grupoApontamentoOn: () => false,
    rjGrupoOperadorMonta: () => false,
    gInfoDe: () => ({ subs: ['SUB-1', 'SUB-2'] }),
    perm: () => true,
    AP_STATUS_LABEL: { aguardando: 'Aguardando', em_producao: 'Produção' },
    AP_SUB_CLASS: {},
    MP_NOME_POR_PA: {},
    PEND: {},
    window: { _podeEditar: podeEditar },
    Math, Number, String, Array, Object, JSON,
  };
  vm.createContext(ctx);
  vm.runInContext(fns.linhaLoteHtml, ctx, { filename: 'linhaLoteHtml.js' });
  const html = ctx.linhaLoteHtml(membros, false);
  const dom = new JSDOM(`<table><tbody>${html}</tbody></table>`);
  return dom.window.document.querySelector('tr.lote-row');
}

function fixture({ status = 'aguardando', liderSub = null } = {}) {
  const mk = (pedido, lider) => ({
    opAtual: { loteLider: lider, loteId: 'L1' },
    apEntry: { status, unidadeEst: 'm', produzido: 0, opId: lider ? 'OP-LIDER' : 'OP-' + pedido },
    pedido, item: 1, prioridade: false, clienteNome: 'Cli', produto: 'PA1',
    produtoDesc: 'PA1 - desc', entrega: '2027-01-05', saldo: 1, um: 'MI',
    grupo: 'IMP', status: status === 'aguardando' ? 'EM_CARTEIRA' : 'EM_PRODUCAO',
    sub: lider ? liderSub : null, key: 'k' + pedido,
  });
  return [mk(990202, true), mk(990201, false)];
}

test('estrutura: a linha do lote tem 12 colunas', () => {
  const tr = render(fixture());
  assert.equal(tr.querySelectorAll('td').length, 12);
});

test('aguardando + gestor: coluna Máquina traz o select de sub-máquina (atribui ao LÍDER)', () => {
  const tr = render(fixture({ status: 'aguardando' }), { podeEditar: true });
  const maq = tr.querySelectorAll('td')[10];
  const sel = maq.querySelector('select.sel-maquina');
  assert.ok(sel, 'coluna Máquina deveria ter <select class="sel-maquina">');
  assert.match(sel.getAttribute('onchange'), /atribuirMaquina\('OP-LIDER'/);
  // as sub-máquinas do grupo viram <option>
  assert.ok([...sel.querySelectorAll('option')].some((o) => o.value === 'SUB-1'));
});

test('aguardando + NÃO-gestor: coluna Máquina fica só-leitura (sem select)', () => {
  const tr = render(fixture({ status: 'aguardando', liderSub: 'SUB-1' }), { podeEditar: false });
  const maq = tr.querySelectorAll('td')[10];
  assert.equal(maq.querySelector('select'), null);
  assert.match(maq.textContent, /SUB-1/); // mostra a sub escolhida, em leitura
});

test('M/L Rest. NUNCA fica em branco (teia − produzido)', () => {
  const tr = render(fixture({ status: 'aguardando' }));
  const mlRest = tr.querySelectorAll('td')[7];
  assert.ok(mlRest.textContent.trim().length > 0, 'M/L Rest. não pode ficar vazio');
  assert.match(mlRest.textContent, /99/); // loteTeiaML()=99, produzido=0 -> rest 99
});

test('M/L (coluna 7) mostra a teia uma vez, não a soma por item', () => {
  const tr = render(fixture());
  const ml = tr.querySelectorAll('td')[6];
  assert.match(ml.textContent, /99/);
  assert.match(ml.textContent.toLowerCase(), /teia/);
});

test('status: badge "lote de N" com a contagem de membros', () => {
  const tr = render(fixture());
  assert.match(tr.querySelector('td:nth-child(10)').textContent, /lote de 2/);
});
