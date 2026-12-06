// =====================================================================
// tests/load/loadtest.mjs — Harness de CARGA SÓ-LEITURA (Camada D).
//
// Simula N clientes concorrentes reproduzindo o conjunto de leituras do
// recarregarDoBanco() do app.html (caminho "light" = o que CADA evento de
// Realtime dispara). Mede latência por requisição e por "reload" completo.
//
// SEGURANÇA / REGRAS:
//  - APENAS a branch de HOMOLOGAÇÃO (ref jtbomdvnkilbsniatejs). Guard aborta
//    se a URL contiver o ref de produção ou não for a de homolog.
//  - SÓ GET (leitura) + 1 sign-in por papel. NENHUMA escrita, migration,
//    push ou deploy. Qualquer método != GET no read-set aborta.
//  - Credenciais vêm do tests/e2e/.env (dotenv), nunca do repositório.
//    Este arquivo não contém segredos (repo é público). Imprime só métricas.
//  - URL/chave pública (anon) são lidas de homolog/config.js.
//
// Uso:  node tests/load/loadtest.mjs            (níveis 10,20,30,50 x 3 iter)
//       VUS=10,20 ITERS=5 node tests/load/loadtest.mjs
// =====================================================================
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const __dir = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dir, '..', '..');

// --- carrega .env de tests/e2e (mesmo mecanismo da suíte autorizada) ---
try {
  const envTxt = readFileSync(join(ROOT, 'tests', 'e2e', '.env'), 'utf8');
  for (const line of envTxt.split(/\r?\n/)) {
    const s = line.trim();
    if (!s || s.startsWith('#')) continue;
    const i = s.indexOf('=');
    if (i < 0) continue;
    const k = s.slice(0, i).trim();
    if (!(k in process.env)) process.env[k] = s.slice(i + 1).trim();
  }
} catch { /* sem .env: segue, sign-in falhará e será reportado */ }

// --- URL + chave pública (anon) de homolog/config.js ---
const cfg = readFileSync(join(ROOT, 'homolog', 'config.js'), 'utf8');
const URL_M = cfg.match(/SUPABASE_URL\s*=\s*"([^"]+)"/);
const KEY_M = cfg.match(/SUPABASE_ANON_KEY\s*=\s*"([^"]+)"/);
if (!URL_M || !KEY_M) { console.error('Não achei URL/ANON em homolog/config.js'); process.exit(1); }
const SUPABASE_URL = URL_M[1].replace(/\/+$/, '');
const ANON = KEY_M[1];

// --- GUARD de ambiente (nunca produção) ---
const PROD_REF = 'bsfikgsrmrxdfzpptzia';
const HOMOLOG_REF = 'jtbomdvnkilbsniatejs';
if (SUPABASE_URL.includes(PROD_REF) || !SUPABASE_URL.includes(HOMOLOG_REF)) {
  console.error('BLOQUEADO: URL não é a branch de homologação. Abortado.');
  process.exit(1);
}

// --- read-set do reload "light" (mesma ordem SEQUENCIAL do app.html) ---
// Cada item: [rotulo, path PostgREST]. TODOS são GET.
const READSET = [
  ['overrides',        'overrides?select=*&order=pedido,item,entrega_key'],
  ['categorias_obs',   'categorias_obs?select=*&order=ordem'],
  ['vendedores',       'vendedores?select=*'],
  ['maquinas_grupos',  'maquinas_grupos?select=*'],
  ['maquinas_sub',     'maquinas_sub?select=*'],
  ['materias_primas',  'materias_primas?select=*&order=nome'],
  ['maquinas_sub_custo','maquinas_sub_custo?select=*'],
  ['produtos',         'produtos?select=codigo_pa,materia_prima_id,substrato'],
  ['ordens',           'ordens?select=id,pedido,item&order=pedido,item'],
  ['ordem_operacoes',  'ordem_operacoes?select=*&order=ordem_id,etapa_idx'],
  ['ordem_pendencias', 'ordem_pendencias?select=*&status=eq.aberta'],
  ['pendencia_tipos',  'pendencia_tipos?select=nome&ativo=eq.true&order=ordem'],
];

async function signIn(email, password) {
  const r = await fetch(`${SUPABASE_URL}/auth/v1/token?grant_type=password`, {
    method: 'POST',
    headers: { 'apikey': ANON, 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
  });
  if (!r.ok) throw new Error('sign-in falhou (' + r.status + ')');
  const j = await r.json();
  if (!j.access_token) throw new Error('sign-in sem token');
  return j.access_token;
}

async function getOne(token, path) {
  const t0 = performance.now();
  const r = await fetch(`${SUPABASE_URL}/rest/v1/${path}`, {
    headers: { 'apikey': ANON, 'Authorization': 'Bearer ' + token, 'Accept': 'application/json' },
  });
  const body = await r.text(); // drena o corpo (mede transferência real)
  const ms = performance.now() - t0;
  return { ms, ok: r.ok, status: r.status, bytes: body.length };
}

// um "reload" = read-set inteiro em SEQUÊNCIA (como o app hoje)
async function reloadSeq(token, perReq) {
  const t0 = performance.now();
  let okAll = true;
  for (const [rot, path] of READSET) {
    const res = await getOne(token, path);
    perReq.push({ rot, ...res });
    if (!res.ok) okAll = false;
  }
  return { ms: performance.now() - t0, ok: okAll };
}

// variante PARALELA (mede o ganho potencial da correção proposta)
async function reloadPar(token) {
  const t0 = performance.now();
  const rs = await Promise.all(READSET.map(([, path]) => getOne(token, path)));
  return { ms: performance.now() - t0, ok: rs.every(r => r.ok) };
}

function stats(arr) {
  if (!arr.length) return { n: 0 };
  const s = [...arr].sort((a, b) => a - b);
  const q = p => s[Math.min(s.length - 1, Math.floor(p * s.length))];
  return {
    n: s.length,
    p50: +q(0.50).toFixed(1), p95: +q(0.95).toFixed(1),
    max: +s[s.length - 1].toFixed(1), min: +s[0].toFixed(1),
    avg: +(s.reduce((a, b) => a + b, 0) / s.length).toFixed(1),
  };
}

async function runLevel(token, vus, iters, mode) {
  const reloadMs = [], reqByRot = {}, errs = [];
  const t0 = performance.now();
  await Promise.all(Array.from({ length: vus }, async () => {
    for (let i = 0; i < iters; i++) {
      try {
        if (mode === 'par') { const r = await reloadPar(token); reloadMs.push(r.ms); if (!r.ok) errs.push('reload !ok'); }
        else {
          const per = []; const r = await reloadSeq(token, per); reloadMs.push(r.ms);
          for (const x of per) { (reqByRot[x.rot] = reqByRot[x.rot] || []).push(x.ms); if (!x.ok) errs.push(x.rot + ' ' + x.status); }
        }
      } catch (e) { errs.push(String(e.message || e)); }
    }
  }));
  const wall = performance.now() - t0;
  const totalReloads = reloadMs.length;
  return { vus, iters, mode, wall: +wall.toFixed(0), reloads: totalReloads,
    reloadsPerSec: +((totalReloads / wall) * 1000).toFixed(2),
    reload: stats(reloadMs), errs: errs.length, errSample: errs.slice(0, 5), reqByRot };
}

(async () => {
  const VUS = (process.env.VUS || '10,20,30,50').split(',').map(Number);
  const ITERS = Number(process.env.ITERS || 3);
  console.log('=== Load test (SÓ-LEITURA) contra HOMOLOG', SUPABASE_URL, '===');
  console.log('read-set:', READSET.length, 'requisições/reload | iters/VU:', ITERS, '| níveis:', VUS.join(','));

  let token;
  try {
    token = await signIn(process.env.E2E_GESTOR_EMAIL, process.env.E2E_GESTOR_PASSWORD);
    console.log('sign-in gestor: OK (papel que lê TUDO = pior caso de leitura)');
  } catch (e) {
    console.error('sign-in gestor falhou:', e.message, '\n→ defina E2E_GESTOR_EMAIL/PASSWORD em tests/e2e/.env'); process.exit(2);
  }

  // baseline 1 cliente (latência sem concorrência) — seq e par
  const baseSeq = await runLevel(token, 1, 5, 'seq');
  const basePar = await runLevel(token, 1, 5, 'par');
  console.log('\n--- BASELINE (1 cliente, 5 iter) ---');
  console.log('reload SEQ :', JSON.stringify(baseSeq.reload), 'ms');
  console.log('reload PAR :', JSON.stringify(basePar.reload), 'ms  (ganho potencial da paralelização)');
  console.log('por requisição (SEQ):');
  for (const [rot] of READSET) if (baseSeq.reqByRot[rot]) console.log('   ', rot.padEnd(18), JSON.stringify(stats(baseSeq.reqByRot[rot])));

  console.log('\n--- RAMPA DE CONCORRÊNCIA (modo SEQ = comportamento atual) ---');
  const results = [];
  for (const vus of VUS) {
    const r = await runLevel(token, vus, ITERS, 'seq');
    results.push(r);
    console.log(`VUs=${String(vus).padStart(2)} | reloads=${r.reloads} | wall=${r.wall}ms | reloads/s=${r.reloadsPerSec} | reload p50=${r.reload.p50} p95=${r.reload.p95} max=${r.reload.max} | erros=${r.errs}${r.errs ? ' ' + JSON.stringify(r.errSample) : ''}`);
    if (r.errs / r.reloads > 0.2) { console.log('  >20% de erros — interrompendo a rampa (limite seguro).'); break; }
    await new Promise(res => setTimeout(res, 800)); // respiro entre níveis
  }
  console.log('\n=== FIM ===');
})();
