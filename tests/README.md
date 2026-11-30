# Suíte de testes do PCP — Camada A (SQL / RLS)

Suíte automatizada e **repetível** para validar segurança, integridade financeira e regras de banco
do PCP, sem repetir a homologação manual a cada atualização.

## Ambiente (OBRIGATÓRIO)

- **Rodar SOMENTE na branch de homologação:** `jtbomdvnkilbsniatejs`.
- **Produção `bsfikgsrmrxdfzpptzia`: PROIBIDA qualquer escrita.**
- Todo arquivo começa por um **GUARD** que aborta se o seed de homologação (`TESTE-PA-*`) não existir
  (produção não tem o seed ⇒ a suíte não roda lá).
- **Nunca** alterar RLS, RPCs, triggers, views ou regras de negócio para um teste passar.

## Pré-requisitos (uma vez por branch)

1. **Seed fictício** aplicado (OS `900001–900004`, produtos `TESTE-PA-*`, `HOMOLOG-MP-A/B`, grupo/sub
   `HOMOLOG-IMP`/`HOMOLOG-SUB-1`) — ver `../A2_seed_homologacao.md` (scratchpad) §2.
2. **4 usuários de teste** no Auth da branch + `profiles` (§3 do mesmo doc):
   `gestor/editor/operador/rep .homolog@teste.local` (papéis gestor / editor / visualizador_maquina / representante).
   Senhas definidas por você — **nunca** a de produção; **não** há segredos neste repositório.

## Como rodar

Dois mecanismos, por limitação de privilégio (ver "Por que dois modos"):

| Arquivo | Onde rodar | Como |
|---|---|---|
| `sql/A_estrutura_seguranca.sql` | **Conector read-only** ou SQL Editor | roda e retorna grade `grupo,id,status,descricao` |
| `sql/B_integridade_views.sql` | **Conector read-only** ou SQL Editor | idem |
| `sql/C_rls_por_papel.sql` | **SQL Editor** (como `postgres`) | cola e roda; leia os `NOTICE PASS …`; um `FAIL` lança erro |
| `sql/D_rpc_set_ordem_mp.sql` | **SQL Editor** | idem (transacional; faz rollback) |
| `sql/E_t6_bloqueio_naogestor.sql` | **SQL Editor** | idem |
| `sql/G_producao_apontamento.sql` | **SQL Editor** | idem (cria fixture mínimo e faz rollback) |

**A e B** são somente-leitura e retornam uma grade PASS/FAIL (fácil de automatizar).
**C/D/E/G** usam `set local role authenticated` + simulação de JWT do usuário de teste (único jeito
legítimo de exercer RLS/gate sem virar admin) e por isso só rodam no SQL Editor como `postgres`.

### Por que dois modos
O conector MCP roda como `supabase_read_only_user`: é **read-only**, tem `rolbypassrls=true` (ignora RLS)
e **não pode** `set role authenticated` (`permission denied`). Logo, pelo conector só dá para validar
estrutura/integridade/views (perspectiva gestor). Testes de **RLS por papel, gate e escrita** exigem o
papel `authenticated` real (bypassrls=false) — feito no SQL Editor. **Não** se usa admin para simular operador.

## Segurança e isolamento
- Testes de escrita são **transacionais** (`begin … rollback`): não deixam resíduo.
- Rollback desfaz as gravações da própria transação (não assume efeitos externos/multi-transação).
- Fixtures ficam na faixa `900000+` / prefixo `TESTE-`/`HOMOLOG-`, isolados dos dados reais.
- Confirme o projeto (`jtbomdvnkilbsniatejs`) antes de rodar. **Nunca** na produção.
- Nenhum segredo no repositório; o frontend publicado não é tocado.

## Inventário de testes
- **A1–A7** (estrutura/segurança): RPC `set_ordem_mp` (SECURITY DEFINER + gate `sou_gestor()` + `search_path`),
  EXECUTE (`authenticated` sim / `anon` não), RLS da sidecar, policies `omc_*`=`posso_editar()`,
  view `security_invoker=true`, view lê a sidecar, `materias_primas` SELECT = `posso_editar()`.
- **B1–B6** (integridade/views): `ordens`↔sidecar sem divergência/órfãos; view reflete snapshot (900001),
  fallback do cadastro (900002), NULL sem MP (900003), congelamento (900004).
- **C1–C6** (RLS por papel / T7): operador e representante **não** veem sidecar nem financeiro; gestor vê.
- **D/T1–T3,T5** (RPC): incluir, alterar (upsert), remover snapshot; idempotência/congelamento.
- **E/T6** (bloqueio): editor e operador são barrados pelo gate `sou_gestor()`.
- **G1–G5** (produção): transições de status por apontamento (setup/produção/parada/lançamento).

## Reexecução
Rode novamente os arquivos (A/B pelo conector; C/D/E/G no SQL Editor). Todos são idempotentes /
transacionais e podem repetir sem limpar nada. Se o seed sumir, recrie-o (doc do seed) e os 4 usuários.

## Camada B — unitários de cálculo (IMPLEMENTADA)
Em `tests/js/` (Node, sem dependências). Testa as funções REAIS do `app.html` (extraídas, sem
refatorar) com oráculos independentes. Comando único:
```
node --test "tests/js/*.test.mjs"
```
Cobre conversões, estimativa por etapa/carreiras, setup/produção, cascata, custo (substrato, hora,
clichê, verniz/cold/hot/laminação, ribbon, tinta flexo/digital), impostos/margem (inclusive negativos)
e extremos/nulos/arredondamentos. Ver `tests/js/README.md`.

## Camada C — E2E Playwright (leitura: 9/9 PASS em 2026-11-30)
Em `tests/e2e/` — só homologação, com gravações barradas na rede e credenciais só por `.env` local.
Os testes de gravação continuam `test.fixme` (exigem autorização). Comando (só leitura):
```
cd tests/e2e && npx playwright test 00_guard 01_login 02_ordens 03_config_os "05_bloqueio_financeiro.spec.ts:16"
```
Ver `tests/e2e/README.md`. (As propostas originais `camada_B_proposta.md` / `camada_C_proposta.md`
ficam como registro histórico do desenho.)
