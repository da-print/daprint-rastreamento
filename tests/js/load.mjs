// load.mjs — carrega as funções REAIS de cálculo do app.html num contexto vm,
// com globais controláveis pelos testes. NÃO altera o app.html.
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';
import { extractFunctions } from './extract.mjs';

export const APP_HTML = fileURLToPath(new URL('../../app.html', import.meta.url));

// Funções puras / de cálculo exercidas na Camada B (todas sem DOM/supabase).
export const FN_NAMES = [
  'kNum', 'apFmt', 'fmtMin',
  'fatorConvFicha', 'nAcabFicha', 'estimarEtapa',
  'custoGmap', 'custoEsts',
  'custoClichePreco', 'custoHoraGrupo', 'custoSubDaEtapa',
  'custoTintaFlexo', 'custoTintaDigital', 'custoAcabsNorm', 'custoProduto',
  'margemCalcNum',
  'produtoCodeBase', 'demQtd', 'demAgrega',
  'rolosParaEtiq', 'rolosParaMetros', 'metrosParaRolos',
  'parseNum', 'metrosReais', 'mlOpManual', 'mlExibido', 'mlUnidadeExibida', 'totalPorUnidadeImpressao',
  'loteElegivel', 'loteRegistros', 'lotePlanoMover',
  'rjElegivel', 'rjPodeSelecionar', 'rjGrupoOperadorMonta',
  'loteDistribuiCarreiras', 'loteMetros', 'loteApropria',
  'kpiLiveBuckets', 'kpiLiveSomaLog', 'kpiLoteApropriar', 'loteCustoReal',
  'normChave', 'getSetupMin', 'getDesperdicio', 'getVelocidade', 'tempoHoras', 'tempoExibido',
  'padItem3', 'linhaImpressaoHtml'
];

// Cria um contexto novo (isolado) com os globais que as funções leem. Cada teste
// pode sobrescrever ctx.MATERIAS_PRIMAS, ctx.IMPOSTO_TAXA, etc. antes de chamar.
export function loadApp(overrides = {}) {
  const fns = extractFunctions(APP_HTML, FN_NAMES);
  const ctx = {
    // globais lidos pelas funções (defaults vazios -> testes definem o necessário)
    IMPOSTO_UF: [], IMPOSTO_TAXA: [],
    CUSTO_PARAMS: {}, MATERIAS_PRIMAS: [], CUSTO_HORA_SUB: {},
    MAQUINAS_GRUPOS_DB: [], MAQUINAS_SUB_DB: [],
    // builtins
    Math, Number, String, Array, Object, JSON, parseInt, parseFloat, isNaN,
    Date, console,
    window: {},
    ...overrides
  };
  vm.createContext(ctx);
  vm.runInContext(Object.values(fns).join('\n\n'), ctx, { filename: 'app_functions.js' });
  ctx.__source = fns; // para inspeção/diagnóstico
  return ctx;
}
