// calculos.test.mjs — Camada B: testes unitários dos cálculos REAIS do app.html.
// As funções são extraídas do app.html (sem refatorá-lo) e exercidas com entradas
// fixas; os valores ESPERADOS são calculados à mão a partir das fórmulas (oráculo
// independente da própria função). Rodar: `node --test tests/js`
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadApp } from './load.mjs';

const near = (a, b, tol = 1e-6, msg) => assert.ok(Math.abs(a - b) <= tol, (msg || '') + ` esperado ${b}, obtido ${a}`);

// ---------------------------------------------------------------- conversões
test('fatorConvFicha: tabela, case-insensitive, fallbacks e zero explícito', () => {
  const a = loadApp();
  const conv = [{ um: 'MI', fator: 1000 }, { um: 'CX', fator: 500 }];
  assert.equal(a.fatorConvFicha(conv, 'MI'), 1000);
  assert.equal(a.fatorConvFicha(conv, 'mi'), 1000);          // case-insensitive
  assert.equal(a.fatorConvFicha(conv, 'CX'), 500);
  assert.equal(a.fatorConvFicha([], 'UN'), 1);               // fallback UN
  assert.equal(a.fatorConvFicha([], 'MI'), 1000);            // fallback MI
  assert.equal(a.fatorConvFicha(null, 'MI'), 1000);          // conv nulo -> fallback
  assert.equal(a.fatorConvFicha([], 'XYZ'), 1);              // desconhecido -> 1
  assert.equal(a.fatorConvFicha(conv, null), 1);             // um nulo -> 1
  assert.equal(a.fatorConvFicha([{ um: 'CX', fator: 0 }], 'CX'), 0); // zero explícito preservado
});

test('nAcabFicha: conta verniz/laminação só quando o grupo aplica', () => {
  const a = loadApp();
  assert.equal(a.nAcabFicha({ acab_verniz: true, acab_laminacao: true }, { aplica_verniz: true, aplica_laminacao: true }), 2);
  assert.equal(a.nAcabFicha({ acab_verniz: true, acab_laminacao: true }, { aplica_verniz: true, aplica_laminacao: false }), 1);
  assert.equal(a.nAcabFicha({ acab_verniz: false, acab_laminacao: true }, { aplica_verniz: true, aplica_laminacao: true }), 1);
  assert.equal(a.nAcabFicha({}, {}), 0);
});

// ------------------------------------------------- estimativa por etapa / carreiras
test('estimarEtapa (fixo, metros): metragem, setup, produção, desperdício', () => {
  const a = loadApp();
  const prod = { alt_etiqueta: 30, gap_etiqueta: 3, cores: 1 };
  const o = { qtd: 10, um: 'MI' };
  const conv = [{ um: 'MI', fator: 1000 }];
  const g = { modo: 'fixo', setup_min: 10, desperdicio_m: 50, velocidade: 1000, desp_prod_pct: 5 };
  const r = a.estimarEtapa(prod, o, g, { carreiras: 1 }, conv);
  // tot=10*1000=10000; passo=33; qtd=(10000/1)*33/1000=330 m
  near(r.qtd, 330); assert.equal(r.unit, 'm');
  near(r.setup, 10); near(r.desp, 50); near(r.vel, 1000);
  near(r.prodMin, 330 / 1000 * 60); // 19.8
  near(r.despProd, 330 * 0.05);     // 16.5
});

test('estimarEtapa (fixo): carreiras dividem a metragem', () => {
  const a = loadApp();
  const prod = { alt_etiqueta: 30, gap_etiqueta: 3, cores: 1 };
  const g = { modo: 'fixo', setup_min: 10, desperdicio_m: 50, velocidade: 1000 };
  const r1 = a.estimarEtapa(prod, { qtd: 10, um: 'MI' }, g, { carreiras: 1 }, [{ um: 'MI', fator: 1000 }]);
  const r2 = a.estimarEtapa(prod, { qtd: 10, um: 'MI' }, g, { carreiras: 2 }, [{ um: 'MI', fator: 1000 }]);
  near(r1.qtd, 330); near(r2.qtd, 165); // 2 carreiras -> metade dos metros
});

test('estimarEtapa (por_cor): setup e desperdício escalam por nº de cores', () => {
  const a = loadApp();
  const prod = { alt_etiqueta: 30, gap_etiqueta: 3, cores: 3 };
  const g = { modo: 'por_cor', setup_min_cor: 5, desp_m_cor: 20, velocidade: 1000 };
  const r = a.estimarEtapa(prod, { qtd: 10, um: 'MI' }, g, { carreiras: 1 }, [{ um: 'MI', fator: 1000 }]);
  near(r.setup, 15); near(r.desp, 60); near(r.qtd, 330); assert.equal(r.unit, 'm');
});

test('estimarEtapa (unidade/batida): imagens = carreiras×repetições, qtd em "un"', () => {
  const a = loadApp();
  const prod = { alt_etiqueta: 30, gap_etiqueta: 3, cores: 1 };
  const g = { modo: 'unidade', setup_min: 8, desp_un: 2, velocidade: 1000 };
  const r = a.estimarEtapa(prod, { qtd: 10, um: 'MI' }, g, { carreiras: 2, repeticoes: 2 }, [{ um: 'MI', fator: 1000 }]);
  // img=4; qtd=10000/4=2500 batidas; prodMin=2500/1000*60=150
  near(r.qtd, 2500); assert.equal(r.unit, 'un');
  near(r.setup, 8); near(r.desp, 2); near(r.prodMin, 150);
});

test('estimarEtapa (validação): tudo zero', () => {
  const a = loadApp();
  const r = a.estimarEtapa({ cores: 4 }, { qtd: 10, um: 'MI' }, { modo: 'validacao' }, {}, []);
  // comparação campo a campo (objeto vem do contexto vm; deepStrictEqual cruza realms)
  for (const k of ['setup', 'prodMin', 'qtd', 'desp', 'despProd', 'vel']) assert.equal(r[k], 0, 'campo ' + k);
  assert.equal(r.unit, '');
});

// --------------------------------------------------------------- cascata (quanto rodar)
test('custoEsts: cascata "quanto rodar" (desp% próprio+seguintes + acerto das seguintes)', () => {
  const a = loadApp({
    MAQUINAS_GRUPOS_DB: [
      { nome: 'G1', modo: 'fixo', setup_min: 10, desperdicio_m: 50, velocidade: 1000, desp_prod_pct: 5 },
      { nome: 'G2', modo: 'fixo', setup_min: 5, desperdicio_m: 30, velocidade: 1000, desp_prod_pct: 10 }
    ]
  });
  const prod = { alt_etiqueta: 30, gap_etiqueta: 3, cores: 1 };
  const etapas = [{ grupo: 'G1', carreiras: 1 }, { grupo: 'G2', carreiras: 1 }];
  const ests = a.custoEsts(prod, etapas, [{ um: 'MI', fator: 1000 }], 10, 'MI');
  // qtd de cada etapa = 330 m. Etapa1: pct=0.15, setupNext=30 -> 330/0.85+30
  near(ests[0].qtdRodar, 330 / 0.85 + 30, 1e-6);  // 418.235294...
  near(ests[1].qtdRodar, 330 / 0.90, 1e-6);       // 366.666...
});

// ----------------------------------------------------------------- formatação
test('apFmt: nulo, decimais com vírgula, arredondamento a 2 casas', () => {
  const a = loadApp();
  assert.equal(a.apFmt(null), '—');
  assert.equal(a.apFmt(19.8), '19,8');
  assert.equal(a.apFmt(1000), '1000');
  assert.equal(a.apFmt(2.5), '2,5');
  assert.equal(a.apFmt(0), '0');
});

test('fmtMin: <60 "min", >=60 "HhMM", negativo, rollover de 60min', () => {
  const a = loadApp();
  assert.equal(a.fmtMin(30), '30 min');
  assert.equal(a.fmtMin(0), '0 min');
  assert.equal(a.fmtMin(59.4), '59,4 min');
  assert.equal(a.fmtMin(90), '1h30');
  assert.equal(a.fmtMin(600), '10h00');
  assert.equal(a.fmtMin(-90), '-1h30');
  assert.equal(a.fmtMin(119.6), '2h00'); // m arredonda p/ 60 -> vira hora cheia
});

// ----------------------------------------------------------------- impostos e margem
test('margemCalcNum: "após" por dentro do custo, "final" sobre a receita, ICMS por UF', () => {
  const a = loadApp({
    IMPOSTO_UF: [{ uf: 'SP', icms_pct: 18 }],
    IMPOSTO_TAXA: [
      { nome: 'PISCOFINS', aliquota: 3.65, posicao: 'apos', ativo: true },
      { nome: 'IRRF', aliquota: 1.5, posicao: 'final', ativo: true }
    ]
  });
  const r = a.margemCalcNum(1000, 2000, true, 5, 'SP');
  assert.equal(r.apos, 3.65);
  assert.equal(r.finalPct, 1.5 + 18 + 5); // 24.5
  near(r.subtotal1, 1000 / (1 - 0.0365));  // 1037.8827...
  near(r.finalTotal, 2000 * 0.245);        // 490
  near(r.resultado, 1000 / 0.9635 + 490);
  near(r.margem, 2000 - (1000 / 0.9635 + 490));
  near(r.margemPct, (2000 - (1000 / 0.9635 + 490)) / 2000 * 100);
});

test('margemCalcNum: sem nota zera impostos (comissão permanece)', () => {
  const a = loadApp({
    IMPOSTO_UF: [{ uf: 'SP', icms_pct: 18 }],
    IMPOSTO_TAXA: [{ nome: 'PISCOFINS', aliquota: 3.65, posicao: 'apos', ativo: true }]
  });
  const r = a.margemCalcNum(1000, 2000, false, 5, 'SP');
  assert.equal(r.apos, 0); assert.equal(r.icmsUF, 0);
  assert.equal(r.finalPct, 5);          // só comissão
  near(r.subtotal1, 1000);              // sem taxa "após" -> custo cheio
  near(r.finalTotal, 2000 * 0.05);      // 100
  near(r.margem, 2000 - 1100);          // 900
  near(r.margemPct, 45);
});

// --------------------------------------------------- custo (motor agregado) integração
test('custoProduto (flexo, 1 etapa): substrato, hora, clichê e total agregados', () => {
  const a = loadApp({
    CUSTO_PARAMS: { preco_cliche_cm2: 0.17 },
    MAQUINAS_GRUPOS_DB: [{ nome: 'IMP', display: 'IMP', modo: 'por_cor', setup_min_cor: 10, desp_m_cor: 50, velocidade: 1000, desp_prod_pct: 5 }],
    MAQUINAS_SUB_DB: [{ id: 10, grupo: 'IMP', nome: 'SUB1', velocidade: 1000 }],
    CUSTO_HORA_SUB: { '10': 60 },
    MATERIAS_PRIMAS: [{ id: 1, tipo: 'substrato', nome: 'SUB', valor_m2: 1, icms_pct: 18, ipi_pct: 5, largura_mm: 100 }]
  });
  const prod = {
    alt_etiqueta: 30, gap_etiqueta: 3, cores: 1, impressao: 'flexo',
    larg_substrato: 100, larg_etiqueta: 50, carreiras: 1, repeticoes: 1,
    espaco_carreiras: 0, esqueleto_lateral: 0, chapado: false,
    ocupacao_tinta: 0, custo_faca: 0, materia_prima_id: 1, ribbon_id: null
  };
  const etapas = [{ grupo: 'IMP', carreiras: 1, ordem: 1 }];
  const r = a.custoProduto(prod, etapas, [{ um: 'MI', fator: 1000 }], [], 10, 'MI'); // acabs=[]

  // oráculo (calculado à mão):
  // qtd=330 m; qtdRodar=330/0.95=347.368421; metrosRodar=347.368421+50=397.368421
  // m2=397.368421*0.1=39.7368421
  const qtdRodar = 330 / 0.95, metrosRodar = qtdRodar + 50, m2 = metrosRodar * 0.1;
  assert.equal(r.etiquetas, 10000);
  near(r.m2, m2, 1e-6);
  near(r.variavel.substrato, m2 * 1, 1e-6);                 // 39.7368
  near(r.variavel.hora, (10 / 60 * 60) + (qtdRodar / 1000 * 60), 1e-6); // acerto 10 + execução 20.8421
  assert.equal(r.fixo.nCliche, 1);
  near(r.fixo.cliche, 63 * 0.17, 1e-9);                     // clichê 9×7cm = 63cm² × 0,17 = 10,71
  near(r.totalPedido, m2 * 1 + ((10) + (qtdRodar / 1000 * 60)) + 63 * 0.17, 1e-6); // 81.2889...
});
