// custo_avancado.test.mjs — Camada B (ampliação): acabamentos, clichês, ribbon,
// tinta flexo/digital, múltiplas etapas, margens negativas e extremos.
// Usa as funções REAIS do app.html (extraídas). Valores esperados calculados à mão
// a partir das fórmulas documentadas (oráculo independente). Rodar: node --test "tests/js/*.test.mjs"
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadApp } from './load.mjs';

const near = (a, b, tol = 1e-6, msg) => assert.ok(Math.abs(a - b) <= tol, (msg || '') + ` esperado ${b}, obtido ${a}`);

// ---- base: 1 etapa flexo por_cor (cores=1, carr=1); geometria 50×(30+3) ----
// Oráculo independente: qtd=330 m; qtdRodar=330/0,95; metrosRodar=+desp(50); m2=×0,1
const QTD = 330, QTDRODAR = 330 / 0.95, METROS = QTDRODAR + 50, M2 = METROS * 0.1; // 39,7368421
const TOT = 10000;
const baseProd = () => ({
  alt_etiqueta: 30, gap_etiqueta: 3, cores: 1, impressao: 'flexo',
  larg_substrato: 100, larg_etiqueta: 50, carreiras: 1, repeticoes: 1,
  espaco_carreiras: 0, esqueleto_lateral: 0, chapado: false,
  ocupacao_tinta: 0, custo_faca: 0, materia_prima_id: 1, ribbon_id: null
});
const baseEtapas = [{ grupo: 'IMP', carreiras: 1, ordem: 1 }];
const baseConv = [{ um: 'MI', fator: 1000 }];
function ctxBase(extraMP = []) {
  return loadApp({
    CUSTO_PARAMS: { preco_cliche_cm2: 0.17 },
    MAQUINAS_GRUPOS_DB: [{ nome: 'IMP', display: 'IMP', modo: 'por_cor', setup_min_cor: 10, desp_m_cor: 50, velocidade: 1000, desp_prod_pct: 5 }],
    MAQUINAS_SUB_DB: [{ id: 10, grupo: 'IMP', nome: 'SUB1', velocidade: 1000 }],
    CUSTO_HORA_SUB: { '10': 60 },
    MATERIAS_PRIMAS: [{ id: 1, tipo: 'substrato', nome: 'SUB', valor_m2: 1, icms_pct: 18, ipi_pct: 5, largura_mm: 100 }, ...extraMP]
  });
}
const matLine = (r, nomeInclui) => (r.linhas || []).filter(x => x.g === 'mat' && x.label.includes(nomeInclui))[0];

// ---------------------------------------------------- verniz localizado (gera clichê próprio)
test('custoProduto: verniz localizado (ocupação) + clichê com geometria própria', () => {
  const a = ctxBase();
  const acabs = [{ nome: 'VL', tipo_calculo: 'verniz', gramatura: 4, preco_kg: 50, ocupacao: 40, icms_pct: 0,
    gera_cliche: true, cliche_carreiras: 2, cliche_repeticoes: 3, cliche_espaco: 0, cliche_esqueleto: 0 }];
  const r = a.custoProduto(baseProd(), baseEtapas, baseConv, acabs, 10, 'MI');
  // verniz: m2*(4/1000)*(40/100)*50 = m2*0,08
  near(r.variavel.acabamentos, M2 * 0.08);
  // clichês: cor(1× geom 1,1 -> 9×7=63) + verniz(geom 2,3 -> lc=14, ac=14, 196) ; ×0,17
  assert.equal(r.fixo.nCliche, 2);
  near(r.fixo.cliche, (63 + 196) * 0.17, 1e-9); // 44,03
});

// ---------------------------------------------------- cold stamping (fita + clichê, fallback geom do produto)
test('custoProduto: cold stamping (fita) + clichê (fallback geometria do produto)', () => {
  const a = ctxBase();
  const acabs = [{ nome: 'COLD', tipo_calculo: 'stamping', fita_larg_mm: 40, fita_alt_mm: 20, valor_m2: 5, icms_pct: 0, gera_cliche: true }];
  const r = a.custoProduto(baseProd(), baseEtapas, baseConv, acabs, 10, 'MI');
  // stamping: (40*20/1e6)*10000*5 = 0,0008*10000*5 = 40
  near(r.variavel.acabamentos, 40);
  assert.equal(r.fixo.nCliche, 2);                 // cor + cold (ambos geom 63)
  near(r.fixo.cliche, (63 + 63) * 0.17, 1e-9);     // 21,42
});

// ---------------------------------------------------- hot stamping (fita + zinco fixo)
test('custoProduto: hot stamping (fita) + zinco fixo (não gera clichê)', () => {
  const a = ctxBase();
  const acabs = [{ nome: 'HOT', tipo_calculo: 'stamping', fita_larg_mm: 30, fita_alt_mm: 15, valor_m2: 8, gera_zinco: true, valor_zinco: 120 }];
  const r = a.custoProduto(baseProd(), baseEtapas, baseConv, acabs, 10, 'MI');
  near(r.variavel.acabamentos, (30 * 15 / 1e6) * 10000 * 8); // 36
  near(r.fixo.zinco, 120);
  assert.equal(r.fixo.nCliche, 1);                 // só o clichê de cor
  near(r.fixo.total, 63 * 0.17 + 120, 1e-9);       // 10,71 + 120 = 130,71
});

// ---------------------------------------------------- laminação (filme) + crédito ICMS
test('custoProduto: laminação (filme) gera linha de material com crédito de ICMS', () => {
  const a = ctxBase();
  const acabs = [{ nome: 'LAM', tipo_calculo: 'filme', valor_m2: 0.5, icms_pct: 12 }];
  const r = a.custoProduto(baseProd(), baseEtapas, baseConv, acabs, 10, 'MI');
  near(r.variavel.acabamentos, M2 * 0.5);
  const ln = matLine(r, 'Laminação');
  assert.ok(ln, 'linha de laminação presente');
  near(ln.total, M2 * 0.5);
  near(ln.icms, M2 * 0.5 * 0.12); // crédito ICMS da laminação
});

// ---------------------------------------------------- ribbon (rolos por teto)
test('custoProduto: ribbon = metros/carreiras → rolos (ceil) × valor do rolo', () => {
  const a = ctxBase([{ id: 2, tipo: 'ribbon', nome: 'RB', comprimento_m: 300, valor_rolo: 90, icms_pct: 0 }]);
  const prod = baseProd(); prod.ribbon_id = 2; prod.carreiras_ribbon = 1;
  const r = a.custoProduto(prod, baseEtapas, baseConv, [], 10, 'MI');
  // metrosRb=(10000/1)*33/1000=330; rolos=ceil(330/300)=2; custo=2*90=180
  near(r.variavel.ribbon, 180);
});

test('ribbon: arredondamento do nº de rolos (ceil) em limites exatos', () => {
  // via custoProduto, variando comprimento do rolo
  const mk = (comp) => {
    const a = ctxBase([{ id: 2, tipo: 'ribbon', nome: 'RB', comprimento_m: comp, valor_rolo: 10 }]);
    const prod = baseProd(); prod.ribbon_id = 2; prod.carreiras_ribbon = 1;
    return a.custoProduto(prod, baseEtapas, baseConv, [], 10, 'MI').variavel.ribbon;
  };
  near(mk(330), 10);   // 330/330 = 1 rolo
  near(mk(329), 20);   // ceil(330/329)=2 rolos
  near(mk(165), 20);   // 330/165 = 2 rolos exatos
});

// ---------------------------------------------------- tinta flexo (NÃO multiplica por cores)
test('custoTintaFlexo: m²×(gram/1000)×ocupação%×R$/kg, independente de nº de cores', () => {
  const a = ctxBase([{ tipo: 'tinta', sub_id: null, nome: 'TF', gramatura: 1.5, preco_kg: 40, ativo: true }]);
  const c1 = a.custoTintaFlexo({ ocupacao_tinta: 80, cores: 1 }, 10);
  const c5 = a.custoTintaFlexo({ ocupacao_tinta: 80, cores: 5 }, 10);
  near(c1, 10 * (1.5 / 1000) * 0.8 * 40); // 0,48
  near(c5, c1, 1e-12, 'tinta flexo NAO deve variar com nº de cores:'); // prova "não × cores"
});

// ---------------------------------------------------- tinta digital (base + branca) e sem clichê de cor
test('custoTintaDigital: base + branca (add-on) por m²', () => {
  const a = ctxBase([
    { tipo: 'tinta', sub_id: '5', tinta_branca: false, valor_m2: 2, ativo: true },
    { tipo: 'tinta', sub_id: '5', tinta_branca: true, valor_m2: 1, ativo: true }
  ]);
  near(a.custoTintaDigital({ tinta_branca: true }, 10, '5'), 10 * (2 + 1)); // 30
  near(a.custoTintaDigital({ tinta_branca: false }, 10, '5'), 10 * 2);      // 20
});

test('custoProduto (digital): consome tinta digital e NÃO gera clichê de cor', () => {
  const a = loadApp({
    CUSTO_PARAMS: { preco_cliche_cm2: 0.17 },
    MAQUINAS_GRUPOS_DB: [{ nome: 'DIGITAL', display: 'Digital', modo: 'fixo', setup_min: 5, desperdicio_m: 20, velocidade: 500, desp_prod_pct: 0 }],
    MAQUINAS_SUB_DB: [{ id: 30, grupo: 'DIGITAL', nome: 'DIGSUB', velocidade: 500 }],
    CUSTO_HORA_SUB: { '30': 100 },
    MATERIAS_PRIMAS: [
      { id: 1, tipo: 'substrato', nome: 'SUB', valor_m2: 1, largura_mm: 100 },
      { id: 9, tipo: 'tinta', sub_id: '30', tinta_branca: false, valor_m2: 2, ativo: true }
    ]
  });
  const prod = baseProd(); prod.impressao = 'digital'; prod.cores = 4; // cores>0 mas digital => sem clichê de cor
  const r = a.custoProduto(prod, [{ grupo: 'DIGITAL', carreiras: 1, ordem: 1 }], baseConv, [], 10, 'MI');
  // DIG fixo: qtd=330, desp=20, pct=0 => qtdRodar=330; metros=350; m2=35
  near(r.m2, 35);
  near(r.variavel.tinta, 35 * 2); // 70
  assert.equal(r.fixo.nCliche, 0);
  near(r.fixo.cliche, 0);
});

// ---------------------------------------------------- clichês e acabamentos (normalização MP→acab)
test('custoAcabsNorm: mapeia tipo da MP para tipo_calculo e repassa params do produto', () => {
  const a = loadApp({ MATERIAS_PRIMAS: [
    { id: 11, tipo: 'laminacao', nome: 'L1', valor_m2: 0.5, icms_pct: 12 },
    { id: 12, tipo: 'stamping', nome: 'S1', valor_m2: 5, gera_cliche: true },
    { id: 13, tipo: 'verniz', nome: 'V1', gramatura: 4, preco_kg: 50, gera_cliche: true }
  ]});
  const norm = a.custoAcabsNorm([
    { materia_prima_id: 11 },
    { materia_prima_id: 12, fita_larg_mm: 40, fita_alt_mm: 20 },
    { materia_prima_id: 13, ocupacao: 40, cliche_carreiras: 2 }
  ]);
  assert.equal(norm.length, 3);
  assert.equal(norm[0].tipo_calculo, 'filme');
  assert.equal(norm[1].tipo_calculo, 'stamping'); assert.equal(norm[1].fita_larg_mm, 40);
  assert.equal(norm[2].tipo_calculo, 'verniz'); assert.equal(norm[2].ocupacao, 40); assert.equal(norm[2].cliche_carreiras, 2);
});

// ---------------------------------------------------- múltiplas etapas
test('custoProduto (2 etapas): hora soma ambas; m² da 1ª etapa em metros', () => {
  const a = loadApp({
    CUSTO_PARAMS: { preco_cliche_cm2: 0.17 },
    MAQUINAS_GRUPOS_DB: [
      { nome: 'IMP', display: 'IMP', modo: 'por_cor', setup_min_cor: 10, desp_m_cor: 50, velocidade: 1000, desp_prod_pct: 5 },
      { nome: 'CORTE', display: 'Corte', modo: 'fixo', setup_min: 5, desperdicio_m: 30, velocidade: 2000, desp_prod_pct: 10 }
    ],
    MAQUINAS_SUB_DB: [{ id: 10, grupo: 'IMP', nome: 'S1', velocidade: 1000 }, { id: 20, grupo: 'CORTE', nome: 'S2', velocidade: 2000 }],
    CUSTO_HORA_SUB: { '10': 60, '20': 90 },
    MATERIAS_PRIMAS: [{ id: 1, tipo: 'substrato', nome: 'SUB', valor_m2: 1, largura_mm: 100 }]
  });
  const etapas = [{ grupo: 'IMP', carreiras: 1, ordem: 1 }, { grupo: 'CORTE', carreiras: 1, ordem: 2 }];
  const r = a.custoProduto(baseProd(), etapas, baseConv, [], 10, 'MI');
  // cascata: qr0=330/0,85+30=418,235294 ; qr1=330/0,90=366,666667
  const qr0 = 330 / 0.85 + 30, qr1 = 330 / 0.90;
  // hora: IMP acerto 10 + exec qr0/1000*60 ; CORTE acerto 5/60*90=7,5 + exec qr1/2000*90
  const horaEsp = (10 + qr0 / 1000 * 60) + (7.5 + qr1 / 2000 * 90);
  near(r.variavel.hora, horaEsp, 1e-6);
  // m² da 1ª etapa em metros (prm): metros=qr0+50 ; m2=×0,1
  near(r.m2, (qr0 + 50) * 0.1, 1e-6);
});

// ---------------------------------------------------- margens negativas e caminho ok=false
test('margemCalcNum: margem negativa quando custo > receita', () => {
  const a = loadApp({ IMPOSTO_UF: [], IMPOSTO_TAXA: [] });
  const r = a.margemCalcNum(3000, 1000, false, 0, 'SP');
  near(r.subtotal1, 3000); near(r.finalTotal, 0); near(r.resultado, 3000);
  near(r.margem, -2000); near(r.margemPct, -200);
});

test('margemCalcNum: taxa "após" >=100% → ok=false, subtotal1 = custo (sem divisão inválida)', () => {
  const a = loadApp({ IMPOSTO_UF: [], IMPOSTO_TAXA: [{ nome: 'X', aliquota: 120, posicao: 'apos', ativo: true }] });
  const r = a.margemCalcNum(1000, 5000, true, 0, '');
  assert.equal(r.ok, false);
  near(r.subtotal1, 1000);            // não aplica divisão por valor <=0
  near(r.resultado, 1000);            // finalPct=0 (uf '' não achada, sem taxas final)
  near(r.margem, 4000);
});

// ---------------------------------------------------- extremos / arredondamento
test('estimarEtapa: carreiras 0/ausente → trata como 1 (max(1,·))', () => {
  const a = loadApp();
  const prod = { alt_etiqueta: 30, gap_etiqueta: 3, cores: 1 };
  const g = { modo: 'fixo', setup_min: 10, desperdicio_m: 50, velocidade: 1000 };
  near(a.estimarEtapa(prod, { qtd: 10, um: 'MI' }, g, { carreiras: 0 }, [{ um: 'MI', fator: 1000 }]).qtd, 330);
  near(a.estimarEtapa(prod, { qtd: 10, um: 'MI' }, g, {}, [{ um: 'MI', fator: 1000 }]).qtd, 330);
});

test('fatorConvFicha: fator muito grande preservado', () => {
  const a = loadApp();
  assert.equal(a.fatorConvFicha([{ um: 'CX', fator: 1e9 }], 'CX'), 1e9);
});

test('apFmt: negativos e arredondamento a 2 casas em valores grandes', () => {
  const a = loadApp();
  assert.equal(a.apFmt(-2.5), '-2,5');
  assert.equal(a.apFmt(1234.567), '1234,57'); // round(123456.7)/100 = 1234.57
  assert.equal(a.apFmt(-0), '0');
});
