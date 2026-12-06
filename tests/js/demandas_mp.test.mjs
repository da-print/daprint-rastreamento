// demandas_mp.test.mjs — Camada B: agregação da aba "Demandas de MP".
// Usa as funções REAIS do app.html (demQtd / demAgrega / produtoCodeBase, extraídas).
// A lógica de agrupamento/atribuição é testada com uma qtyFn injetada (oráculo simples);
// demQtd é verificado contra a mesma matemática de substrato do custoProduto. Nada de DOM/supabase.
// Rodar: node --test "tests/js/*.test.mjs"
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadApp } from './load.mjs';

const near = (a, b, tol = 1e-6, msg) => assert.ok(Math.abs(a - b) <= tol, (msg || '') + ` esperado ${b}, obtido ${a}`);

// qtyFn determinística: ml = saldo, m2 = saldo*2, etiquetas = saldo*10, passo fixo.
const qtyStub = (prod, etapas, conv, saldo) => ({ etiquetas: saldo * 10, passo: 4, larg: prod.larg_substrato, ml: saldo, m2: saldo * 2 });

// MPs físicas (como v_mp_fisico): sem nada financeiro.
const MP = {
  '1': { id: 1, nome: 'Couche S2045', tipo: 'substrato', largura_mm: 214, comprimento_m: null, ativo: true },
  '2': { id: 2, nome: 'BOPP Fosco', tipo: 'laminacao', largura_mm: 220, comprimento_m: null, ativo: true },
  '3': { id: 3, nome: 'Verniz UV', tipo: 'verniz', largura_mm: null, comprimento_m: null, ativo: true },
  '4': { id: 4, nome: 'Ribbon Cera 110', tipo: 'ribbon', largura_mm: 110, comprimento_m: 300, ativo: true }
};

test('demQtd: espelha a matemática de substrato do custoProduto (M/L + M²)', () => {
  const a = loadApp({
    MAQUINAS_GRUPOS_DB: [{ nome: 'IMP', display: 'IMP', modo: 'por_cor', setup_min_cor: 10, desp_m_cor: 50, velocidade: 1000, desp_prod_pct: 5 }]
  });
  const prod = { alt_etiqueta: 30, gap_etiqueta: 3, larg_substrato: 100, larg_etiqueta: 50, carreiras: 1, cores: 1, impressao: 'flexo' };
  const etapas = [{ grupo: 'IMP', carreiras: 1, ordem: 1 }];
  const conv = [{ um: 'MI', fator: 1000 }];
  const q = a.demQtd(prod, etapas, conv, 10, 'MI'); // 10 MI = 10.000 et
  const QTDRODAR = 330 / 0.95, METROS = QTDRODAR + 50; // mesma do custo_avancado
  assert.equal(q.etiquetas, 10000);
  assert.equal(q.passo, 33);
  near(q.ml, METROS);
  near(q.m2, METROS * 0.1); // × larg_substrato(100)/1000
});

test('demAgrega — substrato: agrupa por MP+largura; larguras diferentes = grupos distintos', () => {
  const a = loadApp();
  const prodMap = {
    PA1: { codigo_pa: 'PA1', larg_substrato: 214, materia_prima_id: 1 },
    PA2: { codigo_pa: 'PA2', larg_substrato: 214, materia_prima_id: 1 },
    PA3: { codigo_pa: 'PA3', larg_substrato: 160, materia_prima_id: 1 }
  };
  const peds = [
    { pedido: 100, item: 1, produto: 'PA1 - A', saldo: 3, um: 'MI', cliente_nome_origem: 'Cli A' },
    { pedido: 101, item: 1, produto: 'PA2 - B', saldo: 2, um: 'MI', cliente_nome_origem: 'Cli B' },
    { pedido: 102, item: 1, produto: 'PA3 - C', saldo: 5, um: 'MI', cliente_nome_origem: 'Cli C' }
  ];
  const g = a.demAgrega(peds, prodMap, {}, {}, {}, MP, qtyStub);
  assert.equal(g.substrato.length, 2); // 214mm (2 pedidos) + 160mm (1)
  const g214 = g.substrato.filter(x => x.largura === 214)[0];
  assert.ok(g214 && g214.mpId === 1 && g214.nome === 'Couche S2045');
  assert.equal(g214.itens.length, 2);
  near(g214.totalML, 5);   // 3+2
  near(g214.totalM2, 10);  // 6+4
  const g160 = g.substrato.filter(x => x.largura === 160)[0];
  assert.equal(g160.itens.length, 1);
  near(g160.totalML, 5);
  // ordenado por totalML desc (empate 5=5 aceita qualquer ordem, mas ambos presentes)
});

test('demAgrega — soma saldo de linhas da MESMA OS (pedido+item)', () => {
  const a = loadApp();
  const prodMap = { PA1: { codigo_pa: 'PA1', larg_substrato: 214, materia_prima_id: 1 } };
  const peds = [
    { pedido: 100, item: 1, produto: 'PA1 - A', saldo: 3, um: 'MI', cliente_nome_origem: 'Cli A' },
    { pedido: 100, item: 1, produto: 'PA1 - A', saldo: 2, um: 'MI', cliente_nome_origem: 'Cli A' }
  ];
  const g = a.demAgrega(peds, prodMap, {}, {}, {}, MP, qtyStub);
  assert.equal(g.substrato.length, 1);
  assert.equal(g.substrato[0].itens.length, 1); // 1 OS
  near(g.substrato[0].totalML, 5); // saldo 3+2 -> qtyStub ml=saldo=5
  assert.equal(g.substrato[0].itens[0].qtdPedido, 5);
});

test('demAgrega — entrega do item = MENOR data entre as parcelas (ignora nulos)', () => {
  const a = loadApp();
  const prodMap = { PA1: { codigo_pa: 'PA1', larg_substrato: 214, materia_prima_id: 1 } };
  const peds = [
    { pedido: 100, item: 1, produto: 'PA1 - A', saldo: 2, um: 'MI', cliente_nome_origem: 'Cli A', entrega: '2026-12-20' },
    { pedido: 100, item: 1, produto: 'PA1 - A', saldo: 3, um: 'MI', cliente_nome_origem: 'Cli A', entrega: '2026-12-05' },
    { pedido: 100, item: 1, produto: 'PA1 - A', saldo: 1, um: 'MI', cliente_nome_origem: 'Cli A', entrega: null }
  ];
  const g = a.demAgrega(peds, prodMap, {}, {}, {}, MP, qtyStub);
  assert.equal(g.substrato[0].itens[0].entrega, '2026-12-05'); // menor data, nulo não atrapalha
});

test('demAgrega — item sem nenhuma entrega fica com entrega null', () => {
  const a = loadApp();
  const prodMap = { PA1: { codigo_pa: 'PA1', larg_substrato: 214, materia_prima_id: 1 } };
  const peds = [
    { pedido: 100, item: 1, produto: 'PA1 - A', saldo: 2, um: 'MI', cliente_nome_origem: 'Cli A' }
  ];
  const g = a.demAgrega(peds, prodMap, {}, {}, {}, MP, qtyStub);
  assert.equal(g.substrato[0].itens[0].entrega, null);
});

test('demAgrega — laminação: só MP tipo laminacao; verniz é ignorado', () => {
  const a = loadApp();
  const prodMap = { PA1: { codigo_pa: 'PA1', larg_substrato: 214, materia_prima_id: 1 } };
  const peds = [{ pedido: 100, item: 1, produto: 'PA1 - A', saldo: 4, um: 'MI', cliente_nome_origem: 'Cli A' }];
  const acabLinks = { PA1: [2, 3] }; // 2=laminacao, 3=verniz
  const g = a.demAgrega(peds, prodMap, {}, {}, acabLinks, MP, qtyStub);
  assert.equal(g.laminacao.length, 1);
  assert.equal(g.laminacao[0].mpId, 2);
  near(g.laminacao[0].totalML, 4);   // igual ao substrato
  near(g.laminacao[0].totalM2, 8);
  assert.equal(g.laminacao[0].largura, 214); // largura da ficha (substrato), não a da MP
});

test('demAgrega — ribbon: rolos INTEIROS por pedido (ceil); total = soma dos pedidos', () => {
  const a = loadApp();
  const prodMap = {
    PA1: { codigo_pa: 'PA1', larg_substrato: 100, materia_prima_id: null, ribbon_id: 4, carreiras_ribbon: 1 },
    PA2: { codigo_pa: 'PA2', larg_substrato: 100, materia_prima_id: null, ribbon_id: 4, carreiras_ribbon: 1 }
  };
  // mRb = (etiquetas/cr)*passo/1000; qtyStub => etiquetas=saldo*10, passo=4 => mRb = saldo*0,04
  const peds = [
    { pedido: 100, item: 1, produto: 'PA1 - A', saldo: 10000, um: 'UN', cliente_nome_origem: 'Cli A' }, // 400 m -> ceil(400/300)=2
    { pedido: 101, item: 1, produto: 'PA2 - B', saldo: 5000, um: 'UN', cliente_nome_origem: 'Cli B' }   // 200 m -> ceil(200/300)=1
  ];
  const g = a.demAgrega(peds, prodMap, {}, {}, {}, MP, qtyStub);
  assert.equal(g.ribbon.length, 1);
  const r = g.ribbon[0];
  assert.equal(r.comprimento_m, 300);
  const rolos = r.itens.map(i => i.rolos);             // inteiro por pedido, ordenado desc
  assert.equal(rolos.length, 2); assert.equal(rolos[0], 2); assert.equal(rolos[1], 1);
  assert.equal(r.totalRolos, 3);                       // SOMA dos pedidos (não ceil do total=2)
});

test('demAgrega — reflete override da OS (subMpId + largura do resolvedor)', () => {
  const a = loadApp();
  const prodMap = { PA1: { codigo_pa: 'PA1', larg_substrato: 322, materia_prima_id: 1 } };
  const peds = [{ pedido: 100, item: 1, produto: 'PA1 - A', saldo: 4, um: 'MI', cliente_nome_origem: 'Cli A' }];
  // resolvedor simula "Configurações da OS": troca p/ MP 1 (mesmo) mas largura 214 e ml override
  const resolver = () => ({ etiquetas: 40, passo: 4, larg: 214, ml: 500, m2: 500 * 214 / 1000, subMpId: 1 });
  const g = a.demAgrega(peds, prodMap, {}, {}, {}, MP, resolver);
  assert.equal(g.substrato.length, 1);
  assert.equal(g.substrato[0].largura, 214);     // largura da OS, não os 322 da ficha
  near(g.substrato[0].totalML, 500);
  near(g.substrato[0].totalM2, 500 * 214 / 1000);
});

test('demAgrega — produto sem ficha (fora do prodMap) é ignorado', () => {
  const a = loadApp();
  const prodMap = { PA1: { codigo_pa: 'PA1', larg_substrato: 214, materia_prima_id: 1 } };
  const peds = [
    { pedido: 100, item: 1, produto: 'PA1 - A', saldo: 3, um: 'MI', cliente_nome_origem: 'Cli A' },
    { pedido: 101, item: 1, produto: 'SEM - X', saldo: 9, um: 'MI', cliente_nome_origem: 'Cli Z' }
  ];
  const g = a.demAgrega(peds, prodMap, {}, {}, {}, MP, qtyStub);
  assert.equal(g.substrato.length, 1);
  assert.equal(g.substrato[0].itens.length, 1);
  near(g.substrato[0].totalML, 3);
});
