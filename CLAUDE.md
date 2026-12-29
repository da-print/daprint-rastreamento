# PCP — Monitoramento de Produção (estado atual)

Documento técnico/handoff do projeto PCP. Leia antes de continuar o trabalho.
Última atualização: 2026-12-27.

## 1. Visão geral

O PCP começou como um **rastreador de pedidos** ("foto do dia": `app.html` + Supabase,
tabelas substituídas a cada upload) e está evoluindo para **monitoramento de produção
com apontamentos e KPIs** (tempo real vs estimado, desperdício, disponibilidade, OEE).

**Decisões base:**
- Apontamento **por operação/máquina** (não por OS inteira).
- Ficha técnica de produtos em **cadastro manual** (ou import Excel).
- **Estender o projeto atual** (mesmo Supabase + mesmo `app.html`), não criar sistema novo.
- Ordem de trabalho: **frontend primeiro, backend depois**.
- Protótipo de validação da UX: `producao.html` (localStorage, isolado). Já serviu seu
  propósito — a implementação real está no `app.html`.

Repositório/remoto: `github.com/da-print/daprint-rastreamento`. Deploy: Vercel.

## 2. Regras de trabalho (IMPORTANTE)

- **Deploy de produção é 100% manual do usuário.** Nunca publicar na `main` nem acionar deploy
  de produção (publicar substitui a produção, então ele não publica em horário de trabalho).
  O **único** push permitido sem novo pedido é o do **protocolo de sincronização (§2.1)**, na
  branch `feat/acoes-prioridade`.
- **Usuário costuma estar conectado remotamente** e sem acesso à pasta. Para entregar
  arquivos para teste/publicação, usar `SendUserFile` (manda o arquivo na conversa).
- Aplicar migrations/alterar RLS/funções no banco de produção exige **autorização explícita
  por ação**. O schema é entregue como arquivo `.sql` para o usuário aplicar.
- Segurança: escapar todo valor vindo do banco em HTML (`esc()`/`apEsc()`); nunca expor
  dados pessoais além do necessário.

## 2.1 Protocolo permanente de sincronização entre computadores (2026-11-30)

O PCP é desenvolvido em mais de um computador. O protocolo vale **igualmente em qualquer um**:
não depende do nome do PC nem do caminho da pasta (comandos sempre na raiz do repositório).
**Nada roda em segundo plano** (sem hook, tarefa agendada ou monitor): a sincronização só
acontece quando o Claude está trabalhando no repositório.

### Ao iniciar a sessão (antes de editar qualquer arquivo)
1. `git branch --show-current`
2. `git status --short --branch`
3. `git fetch --prune origin`
4. Comparar: `git rev-list --left-right --count HEAD...@{u}` (à frente / atrás).
5. Decidir:
   - **Árvore limpa** (`git status --porcelain` vazio; ignorados não contam), **só atrás** da
     remota (avanço direto): `git pull --ff-only` e informar o que chegou.
   - **Árvore limpa e já atualizada:** seguir.
   - **Alterações locais, divergência, commits locais não publicados, outra branch, sem upstream
     ou falha no fetch/pull:** **não mexer**. Preservar tudo e informar o bloqueio (o que há e
     quais as opções). Sem `reset`, `checkout --`, `restore`, `clean`, `stash` automático, merge,
     rebase ou troca de branch por conta própria.

### Ao concluir uma tarefa aprovada pelo usuário
1. Rodar os testes pertinentes. No mínimo `node --test "tests/js/*.test.mjs"`; os E2E de
   leitura quando a mudança os afetar e o PC tiver `homolog/` e `.env` (se não rodarem, dizer).
   **Teste que grava dados exige autorização específica.** Com teste falhando, não publicar.
2. Revisar `git status` e o diff completo.
3. **Repositório é PÚBLICO:** revisar o que será publicado (conteúdo e commits ainda não
   enviados) — sem senhas, tokens, chaves secretas/`service_role`, dados reais de clientes,
   planilhas, dumps, e-mails pessoais ou detalhe novo de falha de segurança ainda aberta.
4. `git add <arquivo> <arquivo>` **só dos arquivos da tarefa**. Nunca `git add .`, `git add -A`
   nem `git commit -a`. Conferir com `git diff --cached --stat`.
5. Commit e `git fetch` de novo. Push **somente** assim:
   `git push origin feat/acoes-prioridade`. Nunca `--force`. Se for rejeitado, parar e informar.
6. Confirmar com `git ls-remote origin` que a branch remota está no commit local e que a
   `main` não mudou.

### Exige autorização explícita, a cada vez
Merge ou rebase com a `main`; qualquer push na `main`; deploy; qualquer alteração na produção
(banco, RLS, funções, Vercel); testes que gravam dados.

> **Efeito do push:** a integração GitHub↔Vercel cria um **deploy de Preview** a cada push na
> branch. Não substitui a produção, mas o Preview usa o `config.js` versionado, que aponta para o
> **banco de PRODUÇÃO**: não usar o Preview para testar gravações.

### Nunca versionar
Credenciais, `.env` (e variantes; só o `.env.example` sem segredos), `homolog/`, `.mcp.json`,
`.claude/`, arquivos `*.local.*`, resultados de teste e backups. Estão no `.gitignore`; não usar
`git add -f` para contorná-lo.

### O que NÃO viaja pelo Git (preparar em cada PC)
`homolog/` (com a chave publicável da homologação no `config.js`), `tests/e2e/.env`,
`node_modules` (`npm ci` em `tests/e2e`), configuração dos conectores MCP (somente leitura),
`*.local.*` (inclui `tests/e2e/PENDENCIAS_E2E.local.md`) e a memória do Claude. Pendência que
precise valer nos dois PCs deve ser registrada **neste documento**.

## 3. Arquitetura — duas camadas convivendo

1. **Camada-foto (legada)**: `pedidos_abertos`, `pcp`, `faturamento`, `overrides`,
   substituídas a cada upload. Boa para "onde está agora" no fluxo antigo.
2. **Camada-apontamento (nova, permanente)**: `produtos` (ficha), `ordens` (OS persistente),
   `ordem_operacoes`, `apontamentos` (log append-only). **Nunca apagada por upload.**

**Chave de ligação:** `pedido+item`. A OS (`ordens`) é identificada por pedido+item; o
roteiro vem da ficha do produto; o status vem dos apontamentos.

**Mudança de upload (decidida):** o usuário sobe **só "pedidos em aberto"** (não sobe mais
o PCP). O upload chama `sincronizar_ordens()` que cria/atualiza `ordens` a partir de
`pedidos_abertos` (merge por pedido+item, nunca apaga).

## 4. Backend — `13_producao_apontamentos.sql` (idempotente)

Arquivo único, re-executável (drop-if-exists nas policies, `add column if not exists`,
enums em do-block). Cria/altera:

- **maquinas_grupos** (ALTER, sobre `09_maquinas.sql`): + `modo` (enum `modo_maquina`:
  por_cor | fixo | unidade | validacao), `velocidade` (nominal do grupo), `desp_prod_pct`,
  `setup_min_cor`, `desp_m_cor`, `desp_un`, `aplica_verniz`, `aplica_laminacao`,
  `acab_min`, `acab_desp`, **`apontamento_ativo`** (CHAVE do rollout híbrido, default false).
  Mantém `setup_min`/`desperdicio_m` (base do modo fixo).
  Seed de exemplo: FLEXO=por_cor (verniz+laminação), BATIDA=unidade, PRE-IMPRESSAO=validacao,
  CORTE BROTECH/VOREY=fixo+acabamento; demais fixo. **Ajustar números reais pela aba Máquinas.**
  `apontamento_ativo` é semeado true p/ PRE-IMPRESSAO, DIGITAL e CORTE BROTECH / VOREY **só na 1ª
  aplicação** (do-block guard: se nenhum grupo está ON ainda) — reaplicar não sobrescreve as chaves.
- **Realtime (parte G)**: publica `apontamentos` e `ordem_operacoes` na `supabase_realtime`
  (idempotente) p/ o painel do gestor acompanhar ao vivo.
- **maquinas_sub**: já tem `velocidade` por máquina física (do 09).
- **produtos** (ficha): codigo_pa (PK), descricao, substrato, larg_substrato, larg_etiqueta,
  alt_etiqueta, **gap_etiqueta** (passo = alt+gap), cores.
- **produto_conversoes**: (produto_codigo, um, fator) — unidade da base → etiquetas (ex. MI=1000).
- **produto_etapas**: roteiro (produto_codigo, ordem, grupo, carreiras, acab_verniz, acab_laminacao).
- **ordens**: OS persistente (pedido, item, produto_codigo SOFT ref — SEM FK, pode não ter
  ficha), descricao_origem, qtd, um, entrega, pedido_cliente, **cliente_codigo, cliente_nome**
  (preenchidos pelo `sincronizar_ordens` a partir de pedidos_abertos+clientes; p/ KPIs). unique(pedido,item).
- **ordem_operacoes**: uma por etapa materializada (grupo, carreiras, acab, maquina, status
  enum `status_operacao`: aguardando|em_setup|setup_ok|em_producao|parado|finalizada) +
  **estimado em snapshot** (unidade_est, qtd_est, setup_est_min, prod_est_min, desp_setup_est,
  desp_prod_est, vel_est, **qtd_rodar_est** = quanto precisa RODAR com cascata). `prod_est_min`
  e baseado no `qtd_rodar_est` (tempo p/ rodar o necessario), nao no liquido.
- **apontamentos**: log append-only (operacao_id, tipo enum `tipo_apontamento`:
  setup_inicio/fim, prod_inicio/fim, parada_inicio/fim, lancamento, validada, reabertura;
  ts, operador_id default auth.uid(), maquina, motivo, qtd).
- **motivos_parada** (semeado).
- **Funções/triggers:**
  - `sincronizar_ordens()` (gestor): merge de `ordens` a partir de `pedidos_abertos`
    (`distinct on` pedido+item; left join `clientes` p/ cliente_codigo/cliente_nome).
    Só roda com gestor logado (NÃO pelo SQL Editor).
  - `aplicar_apontamento()` (AFTER INSERT em apontamentos): traduz o evento em status/maquina
    da operação. **O operador não faz UPDATE direto em ordem_operacoes** — o status é dirigido
    por este trigger (evita escalonamento de privilégio). No `setup_inicio` com máquina, faz o
    **re-snapshot da velocidade**: `vel_est` = velocidade da sub-máquina (maquinas_sub) e
    `prod_est_min` = qtd_rodar_est ÷ vel × 60 (ex.: VOREY 600 vs BROTECH 2000). Também no
    `apontamento_manual`. (Gestor atribuindo máquina na fila recalcula igual, no cliente.)
  - `apont_forca_valores()` (BEFORE INSERT): para não-gestor, força `ts=now()`,
    `operador_id=auth.uid()` e valida a `maquina` contra o grupo (integridade do log).
  - `apontamento_manual(operacao, bloco, ini, fim, metros, operador?, motivo?)` (SECURITY
    DEFINER): lançamento **retroativo**. Insere um bloco fechado (setup = inicio+fim; produção
    = prod_inicio+lancamento+prod_fim) com o `ts` informado. Faz a própria autorização (RLS
    bypassada): operador só na sua máquina e em seu nome; gestor/editor pode indicar o operador
    e usar qualquer data (limite 365d gestor / 30d operador). Usa a GUC transacional
    `app.apont_manual='1'` para que os dois triggers acima **preservem** o ts/operador e não
    mexam no status evento-a-evento; o status é recalculado por `status_operacao_log()`.
  - `status_operacao_log(operacao)`: deduz o status pelo **último evento por ts** (não pela
    ordem de inserção) — usado após o lançamento manual para não regredir o estado atual.
  - `excluir_ultimo_apontamento(operacao)` e `excluir_observacao(id)` (SECURITY DEFINER, só gestor):
    correção de erro de lançamento. O primeiro apaga o evento **operacional** mais recente (LIFO,
    ignora observações) e **recalcula o status** por `status_operacao_log`; chamar várias vezes p/
    desfazer vários (do último ao primeiro). O segundo remove uma observação avulsa (não mexe no status).
  - Enum `tipo_apontamento` ganhou **`observacao`** (nota livre do operador por etapa; texto em `motivo`;
    não afeta status — cai no `else` dos triggers). `apont_forca_valores` força ts/operador p/ não-gestor.
- **RLS**: reaproveita `meu_papel()`, `sou_gestor()`, `posso_editar()`, `ve_tudo()`,
  `minhas_maquinas()`; helper `grupo_na_minha_maquina()`. Operador vê/aponta só a máquina dele.
- **Views KPI** (com `security_invoker=true`): `v_operacao_kpi` (estimado × real por operação,
  com datas `inicio_prod`/`fim_prod`/`ultimo_evento`/`data_ref` p/ filtro de período, e ainda
  `vel_est`, `qtd_rodar_est`, `cliente_codigo`, `cliente_nome`, `descricao` [produto|origem]),
  `v_kpi_maquina`, `v_kpi_operador`, `v_parada_detalhe` (cada parada pareada: motivo, máquina,
  operador, minutos — base do KPI "paradas por motivo"). OEE/Disponibilidade completos faltam
  (precisam de turnos). Grants de `select` às views para `authenticated`.

## 5. Frontend — `app.html` (produção)

SPA de abas, vanilla JS + Supabase (`config.js`) + XLSX (CDN). Login em `index.html`
(email/senha; redireciona para `app.html` relativo). Papéis: gestor, editor,
visualizador, visualizador_maquina (operador), representante.

### Abas
- **Painel de produção**: fila por máquina (agrupado por `r.grupo`). Dirigido pelo apontamento.
  **Rollout híbrido (`grupoApontamentoOn`)**: a etapa atual de uma OS só é dirigida por apontamento se o
  grupo dela tiver `apontamento_ativo=true`; grupo OFF → **programação manual** (`apManual`): item em
  produção no grupo (override do gestor ou grupo da etapa atual), **sem botão Apontamento**, gestor
  move a máquina e usa **Finalizar manual** p/ mandar a faturamento. A cadeia de apontamento para na 1ª
  etapa OFF; quando as etapas ON acabam e a atual cai num grupo OFF, o item vira manual. No modal, etapa
  de grupo OFF aparece como "Programação manual" (sem ações). **Chave** fica na aba Máquinas (liga/desliga
  por grupo) → `toggleApontamentoGrupo` salva e reprocessa o painel na hora.
  **Painel ao vivo**: gestor/editor/visualizador assinam Supabase Realtime (`iniciarRealtime`) em
  `apontamentos`+`ordem_operacoes`; qualquer mudança recarrega o painel com debounce (1,5s; adia se um
  modal está aberto). Operador fica de fora (recarrega sozinho ao apontar). Requer a parte G do `13_`.
  **Visão pessoal do operador** (`renderKpiOperador`): a aba KPIs já é visível ao operador; quando
  `_ehOperador`, mostra só o PRÓPRIO desempenho (filtra `operador_id = seu uid`, via `auth.getUser()`
  → `window._meuUid`): cards (horas produtivas, setup, paradas, metros, nº OS) + tabela "Minhas ordens".
  Os filtros de gestor (grupo/máquina/operador/cliente/OS) ficam ocultos; período continua. Sem mudança
  no banco — o RLS já restringe o operador às máquinas dele (lê ordens/ordem_operacoes/apontamentos do grupo).
  **Ordenar a fila (2026-11-16, `#painel-ordenar`/`ordComparePainel`):** seletor na barra de filtros ordena os
  itens DENTRO de cada máquina/sub-máquina por Prioridade (arrastar, padrão = `ordCompare`), Data de entrega,
  **Matéria-prima** (mapa `MP_NOME_POR_PA` produto→MP carregado no `recarregarDoBanco`, degrada se o 20_ ausente),
  Cliente, Produto ou Saldo. O **arrastar continua sempre ativo**; ao soltar, grava a ordem (`ordCompare` →
  `ordens.ordem`) e volta o seletor p/ "Prioridade" (fixa a ordem manual). Só visual/por sessão; nada no banco
  além do drag.
- **Máquinas**: config completa editável (modo, velocidade, % desperdício, setup/desperdício
  por modo, acabamento verniz/laminação + custo, velocidade por sub-máquina). Grava direto.
- **Fichas técnicas**: lista de produtos com coluna **Matéria-prima** (busca filtra código/descrição/MP),
  ações **Editar** e **Espelhar** (duplica a ficha num cadastro novo), "Novo produto" (código editável),
  "Produtos em OS sem ficha" (ignora PR/SE), **import por Excel** (botão Modelo + Importar). A ficha
  seleciona a **matéria-prima** (cadastro próprio; sem mais substrato texto livre) — ver §12.
- **KPIs**: aba (`renderKPIs`/`renderKpiTabelas`). Lê `v_operacao_kpi` + `v_parada_detalhe` e
  **agrega no cliente** com filtros de **período** (hoje/7d/30d/tudo/custom) + grupo/máquina/
  operador + **cliente** + **OS** (texto ped-item). Cards com **comparativos em %** (tempo rodando;
  paradas e %; produzido × a rodar; **dois desperdícios** — ver abaixo; desvio produção; desp. setup
  real × est). **Duas visões de desperdício (decisão 2026-11-10)**: (1) **Desperdício real** =
  rodado × **líquido** — o desperdício físico de verdade; (2) **Desp. vs previsto** = rodado ×
  `qtd_rodar_est` (meta com cascata) — desempenho contra o padrão. O **líquido por etapa NÃO é o
  líquido final** da OS: para a 1ª etapa e intermediárias, base = `qtd_est` da etapa escalado por
  `(prox.qtd_rodar_est / prox.qtd_est)` — ou seja, o que a etapa precisa **entregar boa à seguinte**;
  só a **última etapa** usa o líquido final (`qtd_est`). Isso evita que a cascata das etapas de baixo
  "suje" o desperdício de uma etapa de cima (ela roda mais de propósito p/ alimentar as próximas). A
  soma dos desperdícios reais por etapa (quando na mesma unidade) telescopa p/ a OS. Helpers `kBasesLiquidas()`
  (mapa `operacao_id→base`, calculado sobre TODAS as ops da OS, independe de filtros) e `kBase(o)`;
  `KPI_BASE` global. Tabelas (colunas **agrupadas em Tempo | Metros** com separadores): **por máquina**
  (ops; Tempo: **setup em minutos** — não contagem — + produção real/est. + **desvio prod.** em min e %;
  Metros: produzido real/est., desp. real, desp. vs prev, desp. setup; **vel. média × prevista**), **por operador** (ops, **setup**, horas
  produtivas, paradas, metros — setup incluído p/ não parecer ocioso), **paradas por motivo**
  (ocorrências + tempo) e **estimado × real por OS** (nº OS, cliente, produto; Metros: produzido real/est.,
  desp. real, desp. vs prev; tempo prod real/est.; **clique na linha → popup** `kpiAbrirOS` com detalhe por
  etapa/máquina, agrupado Tempo/Metros, com desp. real + desp. vs prev por etapa e totais; popup
  **ampliado** (min(1150px,96vw)×92vh, header fixo + corpo rolável) e com **"Ocorrências por etapa"**:
  histórico de apontamentos por etapa (reusa `apHistorico`; `kpiHistHtml`/`kpiOcorrenciasHtml`, `kpiAbrirOS`
  virou async e busca `apontamentos` dos `operacao_id` da OS) — data/hora, operador, metragem lançada,
  motivo de parada e **velocidade por trecho** (metros ÷ duração do trecho) + vel. média do bloco de produção). Base
  "a rodar" = `qtd_rodar_est` com fallback p/ `qtd_est` (`kRodar`) em OS antigas.
  **Metros NÃO somam entre etapas** (decisão 2026-11-10): é o mesmo job em sequência e cada etapa roda
  em carreiras diferentes (metros nem são comparáveis). Logo, no **resumo da OS** (cards, lista de OS e
  **Total** do popup) a metragem/desperdício usa a **1ª etapa de produção que rodou** de cada OS
  (`kOsMetros`: menor `etapa_idx` com `qtd_real>0`; se nenhuma rodou, a 1ª com meta a rodar — assim
  pré-impressão/validação, sem metragem, não zeram o resumo com "Todas as máquinas"), nunca a soma.
  No resumo, a base "líquido" é o **`qtd_est` (líquido do produto)** da etapa de referência — NÃO o
  `kBase` (o que ela entrega à seguinte). **Desperdício real = só OPERACIONAL** (decisão 2026-11-10): o
  é o **refugo de PRODUÇÃO** (operacional) — o setup fica **só** no card/coluna "Desp. setup", nunca
  descontado aqui. **É SOMA por etapa** sobre a seleção = `Σ (rodado − base)`, onde **base** (`kBase`/
  `kBasesLiquidas`) = o que a etapa entrega à seguinte = `qtd_rodar_est da próxima + desp_setup_est da
  próxima` (escalado por `qtd_est` p/ as carreiras); a **última etapa** = `qtd_est` (líquido do produto).
  Ou seja: refugo da etapa = rodado − (produção da próxima + acerto da próxima); a base **já embute o
  acerto da próxima**, por isso o setup próprio NÃO entra (senão duplicaria). Assim filtrar 1 máquina
  mostra só o refugo dela (ex. Digital `610−535,94=74,06`), e a soma da OS = `74,06+57,33+45,86=177,25`;
  a Revisão (última) não desconta setup. "Desp. vs previsto" = `Σ(rodado − qtd_rodar_est)`. % via
  `kPctD` ou % do rodado. "Produzido/líquido" (1ª etapa) e tempo seguem suas regras.
  Já **tempo** (setup/produção/paradas) e **desp. setup** continuam
  **somando** (aditivos). O detalhe por etapa (cada uma no seu metro) fica no popup. "Metragem líquida"
  de uma etapa = `(etiquetas ÷ carreiras da etapa) × passo ÷ 1000` = metros com ZERO desperdício p/
  entregar a qtd pedida; varia por etapa por causa das carreiras. OEE/Disponibilidade ficam p/ fase 2
  (exigem turnos). Degrada com aviso se o `13_` atualizado não estiver aplicado.
- Categorias, Vendedores, Usuários, Histórico (legadas).

### Apontamento (modal, botão por item EM_PRODUCAO)
Conversa com ordens/ordem_operacoes/apontamentos. Estados e ações: Iniciar setup
(escolhe máquina) → Finalizar setup (metros de setup) → Iniciar produção → Lançar trecho
(metragem) / Parada (com motivo) / Retomar → Finalizar. Validação (pré-impressão): só
"Validar e finalizar". Reabrir em etapas finalizadas (soma apontamentos). Mostra
total produzido, desperdício de setup e **cronômetro ao vivo** (ancorado no relógio do cliente).
A linha de **estimado** inclui (2026-11-16) o **setup em metros** (`desp_setup_est`), além de setup/produção
em min, rodar (cheio/líquido) e velocidade.
**Máquina no modal (2026-11-16):** escolher a sub-máquina no select da etapa `aguardando`
(`apAtribuirMaquina` → `atribuirMaquina`) já **move o item p/ a fila daquela máquina** no painel e re-snapshota
velocidade/tempo — igual ao painel; só gestor/editor (operador define ao iniciar o setup, por RLS). Antes o
select só era lido ao iniciar o setup.
**Trava de metragem zerada (2026-11-16, `apFinalizarProducao`/`apFinalizarSetup`):** Finalizar produção/setup
**aproveita a metragem ainda digitada no campo** (sem precisar clicar Lançar) e, se o total ficar **zerado**,
pede **confirmação** antes de gravar (caso legítimo: produção atendida a partir de estoque). Lançar e Parada já
consumiam/validavam o campo.

**Histórico de apontamentos** (por etapa, `apHistorico`/`apHistoricoHtml`; e no popup de KPI `kpiHistHtml`):
**hierárquico** (2026-11-16) — **Setup**, depois **Produção** (bloco com o **total** dos lançamentos + nº de
trechos) e **cada Lançamento aninhado** (indentado) como subgrupo da produção; Parada / Validação / Reabertura /
**Observação** como blocos próprios, em ordem cronológica (`dd/mm hh:mm → hh:mm` + duração + metros/motivo). O
bloco de produção é criado no `prod_inicio` (posição cronológica certa) e os lançamentos entram em `prod.lancs`
— antes eram linhas soltas ordenadas por horário e o 1º trecho empatava com o início da produção, caindo perto
do setup. Traz o **nome do operador** (de `profiles.nome` via `AP_OPERADORES`; degrada p/ "—" se a RLS não
liberar); no popup de KPI cada lançamento mostra a **velocidade por trecho**. Em `<details>` recolhível.

**Observação por etapa** (`apObservar` → apontamento `tipo='observacao'`, texto em `motivo`): campo de
texto em cada etapa p/ o impressor relatar ocorrência (ex.: "máquina patinando"). Aparece no histórico
e nas "Ocorrências por etapa" do popup de KPI. Gestor exclui uma observação avulsa (✕ no histórico →
`excluir_observacao`).

**Excluir apontamento** (`apExcluirUltimo` → RPC `excluir_ultimo_apontamento`): botão **só do gestor**,
remove o **último** evento operacional (LIFO) e recalcula o status; clicar de novo desfaz o anterior.
Para corrigir erro de lançamento. Destrutivo.

**Reabrir OS finalizada por apontamento** (`reabrirApontamento`): item que fecha todas as etapas vai p/
aguardando faturamento; o botão **Reabrir** no painel (gestor/editor; `r.apFinalizado` = APONT_ESTADO
todasFinalizadas) insere `reabertura` na **última etapa** (volta p/ produção). Dali o gestor corrige ou
**estorna** via "Excluir último apontamento". Separado do `reabrirItem` (que é p/ finalizado manual).

**Lançamento manual** (`apManualFormHtml`/`apManualRegistrar` → RPC `apontamento_manual`): botão
nas etapas acionáveis (e nas finalizadas, só gestor; escondido em validação). Form: bloco
(Produção/Setup), data, hora início, hora fim, metros; **gestor** ainda escolhe o **operador**
(`AP_USERS`). Converte para ISO e chama a RPC; se a função não existir no banco, avisa p/ aplicar
o `13_`. Para quem esqueceu de iniciar/finalizar; o status é recalculado cronologicamente.

### Regras-chave do painel/apontamento (já implementadas)
- **Fila dirigida pelo apontamento**: o item aparece na fila do grupo da **etapa atual**
  (1ª não-finalizada). Ao finalizar todas as etapas → sai de produção (aguardando faturamento).
- **Flag manual de máquina**: vira só-leitura para itens com apontamento; para itens
  **aguardando**, o gestor atribui a sub-máquina pela fila (sem iniciar setup) e ordena arrastando.
- **Produção parcial encadeada** (regra geral): assim que uma etapa **lança metragem**, a
  **próxima** fica disponível na fila dela com a tag "Parcial · etapa anterior em andamento";
  isso encadeia por todo o roteiro. Item aparece em várias filas ao mesmo tempo, cada uma com
  status/cronômetro/estimativa próprios. Modal libera as etapas da cadeia.
- **Status do apontamento na fila**: badge "Setup em processo / Setup concluído / Produção
  iniciada / Parado · <motivo>" + cronômetro, para todos os itens em produção.
- **Colunas do painel**: `M/L` (total estimado da etapa), `M/L rest.` (total − produzido),
  `Tempo rest.` (desconta setup feito + produção proporcional ao restante). Só leitura do
  apontamento; sem apontamento mostra "—"/cálculo antigo.
- **PR (revenda) e SE (serviço)** não são fichas de produto — ficam fora.
- Sub-máquina: operador escolhe no apontamento (não antes), porque cada trabalho vai para a
  máquina livre do grupo (ex. FLEXO 1/2/3, BROTECH/VOREY). Coluna mostra só a sub escolhida.

### Materialização
**No upload** (2026-11-12): após `sincronizar_ordens`, o fluxo chama `materializarPendentes()` —
materializa as OS cujo produto já tem ficha mas que ainda não têm `ordem_operacoes` (pedido novo
que chegou DEPOIS da ficha já existir). Sem isso o item ficava preso em "Em carteira" mesmo com
ficha (status EM_PRODUCAO só vem de ops materializadas — inclusive grupo OFF via `ae.manual`).
Usa `lerTabelaCompleta` (passa de 1000 linhas). Itens já presos destravam ao refazer um upload.

`materializarProduto(pa)` (ao salvar ficha / importar): para cada OS do produto sem operações
(ou com todas aguardando), cria `ordem_operacoes` com o **estimado calculado**. Base: etiquetas
= qtd × fatorConv(um); metros = (etiquetas÷carreiras)×passo÷1000 (passo = alt+gap); setup por cor
= min/cor × cores (+ acabamento). **Cascata (quanto rodar)**: `qtd_rodar_est` = produção líquida
÷ (1 − Σ desp% da etapa e das seguintes) + Σ acerto(setup) das etapas seguintes — assim a 1ª etapa
já roda o extra que as próximas vão desperdiçar (não falta material). `prod_est_min` = qtd_rodar_est
÷ velocidade × 60. Decisão do usuário (2026-11-10): desperdício em 2 momentos — (1) informativo
"quanto rodar" ao operador; (2) KPI = apontado × o que deveria rodar (= qtd_rodar_est). Velocidade
na ficha usa a nominal do grupo; o **re-snapshot pela sub-máquina** ocorre ao escolher a máquina no
apontamento (ver `aplicar_apontamento`).

## 6. Como testar localmente (sem publicar)

1. Baixar `index.html`, `app.html` e `config.js` na MESMA pasta.
2. Abrir `index.html`, fazer login (email/senha).
3. Cai no `app.html` local com dados do MESMO Supabase. Não toca no deploy de produção.
   Cuidado: escritas (apontar, salvar ficha, importar) vão para o banco real — mas quase tudo
   nas tabelas novas, que a produção antiga não usa. Evitar subir planilhas em horário de trabalho.

## 7. Pendências / próximos passos

- **KPIs/relatórios — v2 FEITO** (2026-11-10): filtros cliente/OS, tabelas por máquina/operador
  expandidas, popup de detalhe por OS, comparativos em %, **velocidade por sub-máquina** (re-snapshot
  no setup) e **desperdício em cascata** (`qtd_rodar_est`). **Fase 2 pendente: OEE/Disponibilidade**,
  que exigem **turnos/calendário por máquina** (tabela `maquina_turnos` ainda não modelada) para
  calcular tempo disponível. **Requer reaplicar o `13_`** (colunas novas + views).
- Remover de vez o **flag manual legado** quando tudo estiver no apontamento.
- Importar `qtd` e outros campos em consultas sempre que calcular produzido (bug já corrigido
  no painel; atenção ao replicar).

## 8. Arquivos SQL (ordem)
`01_schema.sql` → `02_ingestao_fix.sql` → `03_rls_papeis.sql` → ... → `09_maquinas.sql` →
`10..12` → **`13_producao_apontamentos.sql`** (monitoramento; idempotente, reaplicável) →
**`14_batida_repeticoes.sql`** (coluna `repeticoes` em `produto_etapas`, p/ batida; idempotente) →
**`15_ordem_pendencias.sql`** (tabela `ordem_pendencias`; idempotente) →
**`16_ordens_roteiro_custom.sql`** (coluna `ordens.roteiro_custom`; idempotente) →
**`17_pendencia_tipos.sql`** (tabela `pendencia_tipos` + policies de gestor em `motivos_parada`; idempotente) →
**`18_papel_permissoes.sql`** (tabela `papel_permissoes`; idempotente, SEM seed) →
**`19_pendencias_resp_obs.sql`** (coluna `ordem_pendencias.responsavel_id` + tabela `pendencia_observacoes`; idempotente) →
**`20_materias_primas.sql`** (tabela `materias_primas` + coluna `produtos.materia_prima_id` + view `v_ordem_materia`; idempotente) →
**`21_mp_fornecedor_snapshot.sql`** (coluna `fornecedor` em `materias_primas` + unicidade (nome,fornecedor); colunas de snapshot `mp_*` em `ordens`; `v_ordem_materia` lê snapshot c/ fallback; idempotente) →
**`22_custo_produto.sql`** (custo do produto vendido: `maquinas_sub.custo_hora`; colunas de custo em `produtos`; tabelas `acabamentos`, `produto_acabamentos`, `ribbons`, `custo_parametros`; idempotente — ver §13) →
**`23_operador_apontamento.sql`** (operador lê o roteiro inteiro das OS que tocam a máquina dele; idempotente — ver §14) →
**`24_operador_apontamento_perf.sql`** (RLS do operador por conjunto, evita timeout; idempotente — ver §14) →
**`25_operador_pedidos_apontamento.sql`** (`item_na_minha_maquina` passa a considerar a etapa atual do apontamento; idempotente — ver §14) →
**`26_vorei_pagina.sql`** (`maquinas_sub.por_pagina`/`velocidade_pagina`, `ordem_operacoes.repeticoes`, RPC `iniciar_setup_pagina`; idempotente — ver §15) →
**`27_prioridade.sql`** (coluna `overrides.prioridade`; idempotente — ver §15) →
**`28_batida_setup.sql`** (generaliza `iniciar_setup_pagina` p/ o grupo em `modo='unidade'`; idempotente — ver §15) →
**`29_recalcular_imagens.sql`** (`_recompute_imagens` interna + `recalcular_op_imagens` chamável; lançamento manual recalcula; idempotente — ver §15) →
**`30_setup_trechos.sql`** (evento `setup_lancamento` + `parada_fim`/`status_operacao_log` cientes da fase setup×produção; idempotente — ver §15) →
**`31_custo_mp.sql`** (CUSTO v2 — **substitui o `22_` órfão, NÃO aplicar o 22_**: `tipo`+campos de custo em `materias_primas`; colunas de custo em `produtos` incl. `impressao`/`carreiras`/`repeticoes`/`tinta_branca`; `produto_etapas.maquina_custo`; `produto_acabamentos`→materias_primas; `maquinas_sub_custo` [custo_hora + insumo_m2]; `custo_parametros`; dropa a FK antiga `produtos_ribbon_id_fkey` e reconcilia `produto_acabamentos`; idempotente — ver §17) →
**`32_margem.sql`** (MARGEM fase 1: tabelas `clientes_fiscal` [cliente_codigo PK, nome, uf], `imposto_uf` [uf PK, icms_pct], `produto_preco_cliente` [produto×cliente: preco, com_nota]; `custo_parametros.pis_cofins_pct`; CHECK de UF `^[A-Z]{2}$`; RLS gestor/editor; idempotente — ver §18) →
**`33_margem_impostos.sql`** (impostos/taxas CONFIGURÁVEIS: tabela `imposto_taxa` [nome, aliquota, posicao 'apos'|'final', ativo, ordem]; `produto_preco_cliente.comissao_pct`; `clientes_fiscal.vendedor`; RLS gestor/editor; idempotente — ver §18) →
**`34_clientes_fiscal_extra.sql`** (`clientes_fiscal` + `nome_reduzido`, `familia`, `cnpj`; idempotente — ver §18) →
**`35_margem_preco_um.sql`** (`produto_preco_cliente.preco_um` [default 'MI'] — UM do preço; idempotente — ver §18) →
**`36_acab_cliche_layout.sql`** (`produto_acabamentos` + `cliche_carreiras`/`cliche_repeticoes`/`cliche_espaco`/`cliche_esqueleto` — layout de clichê próprio do acabamento; nullable, fallback p/ a geometria do produto; idempotente — ver §18) →
**`37_pedidos_preco_margem.sql`** (MARGEM REAL: tabela **`pedidos_precos`** [pedido+item PK: `preco_un`, `comissao_pct`, `emissao`, `uf`] com RLS `posso_editar()` + RPC aditiva `atualizar_pedidos_extra` que a preenche no upload; **NÃO** mexe na RPC crítica `upload_pedidos_abertos`; idempotente — ver §19) →
**`38*`/`39_`** (proteção financeira A1/A2/A3 — ver §20/§20.1) →
**`40_ordem_operacoes_lock.sql`** (optimistic locking: coluna `ordem_operacoes.lock_version` + trigger `trg_oo_bump_lock_version` que a incrementa a cada UPDATE; **EM PRODUÇÃO** — ver §22) →
**`41_salvar_config_os.sql`** (RPC atômica `salvar_config_os` p/ o "Salvar roteiro desta OS": check-e-grava em 1 transação com row locks + guarda de versão; gate `posso_editar()`, `roteiro_custom` sob `sou_gestor()`; **EM PRODUÇÃO** — ver §22). Rollbacks: `40_..._rollback.sql`, `41_..._rollback.sql`. →
**`42_maquina_disponibilidade.sql`** (fase 2 OEE: coluna `maquinas_sub.horas_disp_dia` + check; idempotente, **APLICADA em produção (2026-12-01)** — ver §24). Rollback: `42_..._rollback.sql`. →
**`43_reabertura_setup.sql`** (`reabertura → aguardando`: reabrir etapa exige novo setup; recria `aplicar_apontamento`/`status_operacao_log`; idempotente, **EM PRODUÇÃO (2026-12-02)** — ver §26). Rollback: `43_..._rollback.sql`. →
**`44_demandas_mp_views.sql`** (aba "Demandas de MP": views SÓ-físicas `v_mp_fisico` [id, nome, tipo, largura_mm, comprimento_m, ativo] e `v_produto_acab_fisico` [produto_codigo, materia_prima_id] — **sem** valor/ICMS/IPI/fornecedor, p/ não furar a proteção financeira §20; `security_invoker` no padrão + **gate `WHERE public.ve_tudo()`** + **revoke anon/public, SELECT só p/ authenticated** (endurecimento de segurança 2026-12-06); idempotente, **EM PRODUÇÃO (2026-12-06)**, V1–V8 verdes em homolog+prod — ver §29). Rollback: `44_..._rollback.sql`; validação `44_validacao.sql`. →
**`45_apontamento_rolo.sql`** (apontamento de PRODUÇÃO em rolos nas troqueladoras: `produtos.etiquetas_por_rolo` + `maquinas_grupos.aponta_rolo`; aditiva, idempotente, **sem** RLS/função/trigger/view; o sistema continua gravando METROS — conversão rolo→metros é no app; **EM PRODUÇÃO (2026-12-07)** — ver §32). →
**`46_apontamento_manual_gestor.sql`** (+rollback) (lançamento manual só gestor/editor; **EM PRODUÇÃO (2026-12-22)** — ver §36) →
**`47_operador_submaquina.sql`** (+rollback) (`profiles.submaquinas_permitidas`; **EM PRODUÇÃO (2026-12-22)** — ver §36) →
**`48_producao_lotes.sql`** (+rollback) (lotes "Rodar junto": `producao_lotes`/`lote_itens`, `ordem_operacoes.lote_id/lote_lider`, flag `maquinas_grupos.operador_monta_lote`, RPCs `montar_lote`/`cancelar_lote`/`remover_item_lote`; **EM PRODUÇÃO** — ver §36) →
**`49_producao_lotes_apontamento.sql`** (+rollback) (RPC `finalizar_lote`; apontamento do lote pela líder — ver §36) →
**`50_lote_mesmo_produto.sql`** (+rollback) (modo "mesmo produto": `producao_lotes.modo` + RPC `montar_lote_mesmo_produto`; endurecido; **EM PRODUÇÃO (2026-12-29)** — ver §36) →
**`51_grupo_na_minha_maquina_failclosed.sql`** (+rollback) (`grupo_na_minha_maquina` fail-closed com `coalesce(...,false)`; **EM PRODUÇÃO (2026-12-29)** — ver §36).
> **Reconciliação Git (2026-12-29):** as migrations **08–21** e **46–49** (schema já aplicado) estavam *untracked*; foram commitadas na `feat/acoes-prioridade` para o repositório refletir a produção. Seeds/diagnósticos (`seed_*`, `reset_apontamentos_teste.sql`, `diagnostico_sync_ordens.sql`) seguem **fora** do Git (§2.1). Qual commit está vivo em cada ambiente: ver **`DEPLOYS.md`**.

## 12. Matérias-primas + m² nos KPIs (2026-11-15)

**Status: TUDO EM PRODUÇÃO** — `20_` e `21_` aplicados no banco e `app.html` publicado (2026-11-16).
Usuário já cadastrou as matérias-primas e vinculou em todas as fichas.

Aba **Matérias-primas** (sidebar, só gestor/editor; cadastro em `PERM_GESTOR_TABS`/`PERM_ABAS` como
`ver_materias`). Migration `20_`: tabela `materias_primas` (nome único, `largura_mm` [largura PADRÃO],
`valor_m2` [BRUTO], `icms_pct`, `ipi_pct`, ativo) + coluna soft `produtos.materia_prima_id`
(FK `on delete set null`) + view `v_ordem_materia` (security_invoker; por pedido+item: produto,
`largura_mm` efetiva = `coalesce(larg_substrato, mp.largura_mm)`, mp_nome/valor/icms/ipi). RLS:
select p/ authenticated, escrita `posso_editar()`.

- **Cadastro** (`renderMaterias`/`mpNovo`/`mpEditar`/`mpSalvar`/`mpToggle`/`mpRemover`): lista + form
  (nome, largura, valor/m², ICMS%, IPI%). `MATERIAS_PRIMAS` global carregado no `recarregarDoBanco`
  (degrada se `20_` ausente); **`window._mpReady`** = tabela existe (⇒ coluna também) — gate p/ não
  quebrar `salvarFicha` antes do `20_` (só envia `materia_prima_id` com `_mpReady`).
- **Ficha**: select `f-mp` (`fichaMPOptions`/`fichaMPChange`) — ao escolher, puxa a largura padrão p/
  `larg_substrato` (**editável**, largura efetiva fica no PRODUTO). O campo de substrato texto livre foi
  REMOVIDO (ver §12.2); `substrato` (coluna do banco) agora deriva do nome da MP no save. Excel
  import/export NÃO mexe na MP (vínculo é só na UI).
- **Conversão** linear→m²: `m² = metros_lineares × (largura_mm ÷ 1000)`.
- **KPI "Por matéria-prima"** (`renderKpiTabelas`; `KPI_MAT` de `v_ordem_materia`; `kBRL`): por MP,
  **m² estimado** (`kRodar(ref)`), **m² rodado** (`qtd_real(ref)`), **m² a produzir** (est−real),
  **custo bruto** = m²_real × valor/m², **ICMS** = custo × icms%, **IPI** = custo × ipi% (impostos
  "por fora" sobre o bruto). Usa a 1ª etapa que rodou (`kOsMetros`), só quando `unidade_est='m'`
  (batida/validação em 'un' não convertem) e largura>0. **Independe** de máquina/operador/grupo
  (substrato consumido 1×/OS); respeita período + cliente + OS. Degrada com aviso se `20_` ausente.
- **Painel — botão "Ver ficha"** (ícone de documento, `btn-carr`, nos itens **EM_PRODUCAO** com
  `r.produto`, **todos os papéis**): `verFichaItem(pa,pedido,item)` abre popup **só-leitura**
  (`modal-verficha`, classes `modal-overlay`/`modal-box`; `fecharVerFicha`/`vfEsc`) com produto,
  **matéria-prima** (nome; cai p/ `substrato` texto se sem vínculo), largura, dimensões (L×A, gap,
  passo, cores), roteiro e conversões. **Valor/m², ICMS e IPI só para `window._podeEditar`**. Botão
  "Editar ficha" (gestor/editor) chama `abrirFicha`. Sem ficha → oferece cadastrar. Não depende do
  `20_` (só o nome da MP no popup depende). O campo "Substrato (texto livre)" já foi removido da ficha (§12.2).

### 12.1 Fornecedor + ciclo fechado (snapshot de custo) — migration `21_` (2026-11-15)

- **Fornecedor** no cadastro de MP (`materias_primas.fornecedor`; unicidade passa a ser (nome,fornecedor)).
  Decisão: **uma linha por material+fornecedor** (cada um com seu valor/ICMS/IPI). Seletores (ficha, config
  da OS, popup Ver ficha) mostram **"Material · Fornecedor"** (`fichaMPOptions`, `mp-forn` no form, coluna na lista).
- **Ciclo fechado (snapshot na OS)**: `ordens` ganha `mp_id/mp_nome/mp_fornecedor/mp_valor_m2/mp_icms_pct/
  mp_ipi_pct/mp_largura_mm`. Decisão: **congela ao DEFINIR a MP** — editar o cadastro depois só vale p/ OS
  novas; **OS finalizada nunca muda** (nada re-copia). Captura: (1) `materializarProduto` grava o snapshot
  do valor ATUAL do cadastro quando `o.mp_id` está vazio (não sobrescreve); (2) `salvarConfigOS` grava o
  snapshot escolhido no popup. Ambos em try/catch (degrada se `21_` ausente). `window._mpReady` gate.
- **Config da OS** (`abrirConfigOS`/`renderConfigOS`/`salvarConfigOS`; estado `OSR.mpId`/`OSR.mpLarg`):
  bloco **"Matéria-prima desta OS"** = select de MP + **largura editável** (override por OS, ex.: item de 2
  carreiras rodado em 1 com bobina diferente) + **indicativo do fornecedor** da MP escolhida (`osrSetMP`/
  `osrSetLarg`). Grava snapshot só nessa OS; não toca na ficha nem em outras OS.
- **`v_ordem_materia`** passa a ler o snapshot da OS com **fallback** (`coalesce(o.mp_*, ...cadastro ao vivo)`)
  p/ OS antigas sem snapshot. **KPI "Por matéria-prima"** agrupa por **material·fornecedor** e soma
  **custo/ICMS/IPI por OS** (cada OS usa o SEU snapshot de preço — `KPI_MAT[...].forn/valor/icms/ipi`).
  Largura do m² = `mp_largura_mm` (snapshot) com fallback p/ `larg_substrato`. Degrada se `21_` ausente.

### 12.2 Fichas: substrato removido, coluna MP e espelho (2026-11-15; só frontend)

- **Campo "Substrato (texto livre)" REMOVIDO** da ficha (a MP virou a fonte única). `salvarFicha` agora
  grava `produtos.substrato` derivado do **nome da MP selecionada** (coluna mantida no banco p/ compat).
  `fichaMPChange` não mexe mais em substrato (só puxa a largura).
- **Lista de fichas** (`renderFichas`/`renderFichasLista`) ganhou coluna **Matéria-prima** (de
  `materia_prima_id` via `MATERIAS_PRIMAS`, cai p/ `substrato`; rótulo "nome · fornecedor"); busca também
  filtra por MP. Ações da linha: **Editar** + **Espelhar**.
- **Espelhar** (`espelharFicha(pa)`): abre uma NOVA ficha (código em branco/editável) pré-preenchida com
  dimensões, cores, MP, conversões e roteiro do item de origem — p/ cadastrar produto parecido e ajustar.
  Onclicks de Editar/Espelhar usam `jsAttr()`.

**Ajustes 2026-11-14:** (1) **Bug finalizar manual:** item com ficha em grupo manual continuava na fila com
"finalizado manual". Corrigido no cálculo de status — `if(ae&&ae.temOps && !(ov&&ov.finalizado_em))`: a
marcação manual VENCE a fila do apontamento → vai p/ aguardando faturamento. (2) **Pendências: responsável**
(`responsavel_id`, select de `profiles` no cadastro e editável na lista; `PEND_USERS`/`carregarPendUsers`/
`pendSetResp`). (3) **Observações = histórico** (tabela `pendencia_observacoes`, append-only c/ autor_id/criado_em):
botão "Obs" (`pendEditObs`) mostra todas + adiciona nova (`pendObsSalvar` insere, não sobrescreve); `obs` da
pendência vira "observação inicial". (4) **Hambúrguer mobile** = SVG inline de 3 traços (a fonte `ti ti-menu-2`
saía como barra branca — mesmo problema da engrenagem; usar SVG inline nesses botões).

**Aba Permissões** (sidebar, só gestor): matriz papéis (editor/visualizador/visualizador_maquina/representante;
gestor sempre full, fora da matriz) × flags — `ver_<aba>` (painel/entregas/pendencias/kpis/fichas/maquinas/
vendedores/usuarios/historico/listas) e ações (`acao_editar`→window._podeEditar, `acao_upload`→painel de upload,
`acao_apontar`→botão Apontamento). `perm(chave)` (gestor=true; senão `_PERMS[papel][chave]` ou `permDefault`),
`permDe`, `carregarPermissoes` (antes de `aplicarPermissoesUI`). SEM seed = ausência de linha usa o padrão atual
(nada muda até editar). `aplicarPermissoesUI` dirige upload/_podeEditar/sidebar por `perm()`. **Flags = só UI;
proteção real = RLS.** Ampliar gravação de um papel exige ajuste de RLS em .sql à parte.

**Aba Listas** (sidebar, só gestor; `renderListas`/`listaAdicionar`/`listaToggle`/`listaRemover`): edita
sem código os **Motivos de parada** (`motivos_parada`) e os **Tipos de pendência** (`pendencia_tipos`,
antes fixos em `PEND_TIPOS` — agora carregados do banco no `recarregarDoBanco`, com fallback). Categorias
de observação seguem na aba **Categorias** (`categorias_obs`). Operações por `nome` (add/ativar-inativar/excluir).

## 10. Carreiras por rodada + Pendências (2026-11-12)

**Ajuste de carreiras da rodada** (frontend, SEM schema): engrenagem (SVG inline, com texto
"Carreiras") à direita de cada item EM_PRODUCAO no painel, só gestor/editor (`window._podeEditar`),
só enquanto a etapa atual NÃO iniciou produção (status aguardando/em_setup/setup_ok). Popup
`abrirCarreiras(opId)` → `carrCalc`/`salvarCarreiras`: recalcula a estimativa SÓ daquela operação
(metros ∝ 1/carreiras; cascata reconstruída dos próprios valores gravados — pct=desp_prod_est/qtd_est,
setupNext=Σ desp_setup_est das próximas na mesma unidade) e dá UPDATE em `ordem_operacoes`
(carreiras, qtd_est, qtd_rodar_est, prod_est_min, desp_prod_est), igual ao padrão do `atribuirMaquina`.
NÃO altera a ficha nem outras OS. Registra observação no histórico da etapa. Exposto via `APONT_ESTADO[].opAtual`
e `r.opAtual` (ON e manual). Serve p/ batida também (imagens ∝ carreiras).

**Pendências / impedimentos** (tabela `15_`): `ordem_pendencias` (ordem_id, tipo, obs, status
aberta/resolvida, criado/resolvido_por/em). Tipos: Solicitar faca, Solicitar clichê, Aguardando
material, Outro. RLS: select p/ authenticated; insert/update p/ `posso_editar()`; delete p/ `sou_gestor()`.
Front: `PEND[pedido|item]` carregado no `recarregarDoBanco` (degrada se `15_` ausente). Botão "⚠ Pend."
nos itens EM_PRODUCAO/EM_CARTEIRA (gestor/editor) → `abrirPendencia` (popup abrir/resolver; com **Data de
solicitação** e **Previsão de chegada**). Badge âmbar no item. **Aba "Pendências" na sidebar** (não mais
quadro no topo — `pendPanelHtml` ficou sem uso): `renderPendencias` = tabela (Pedido-Item, PA, Descrição,
Cliente, Entrega, Pendência, Aberta em, Solicitação, Previsão) + filtros tipo/situação/busca + Resolver,
via embed `ordem_pendencias.select('*, ordens(...)')`. `15_` inclui as colunas `data_solicitacao`/
`previsao_chegada` (reaplicável). Roteamento automático à pré-impressão fica p/ iteração 2.

**Configurações desta OS** (engrenagem icon-only no painel, gestor/editor; tabela `16_`): abre
mini-ficha SÓ daquela OS (`abrirConfigOS`/`renderConfigOS`/`salvarConfigOS`, estado `OSR`). OS **não
iniciada** (todas ops `aguardando`) → edita o roteiro todo (trocar grupo/máquina — ex.: rodar fora da
ficha —, carreiras, repetições[batida], acabamento, add/remover/reordenar); salvar **reconstrói** o
`ordem_operacoes` só dessa OS (`osrComputarRows` = mesma lógica de `materializarProduto`: estimarEtapa +
cascata) e marca `ordens.roteiro_custom=true`. OS **já iniciada** → roteiro travado, só carreiras/
repetições das etapas `aguardando` (UPDATE das ops pendentes). **`materializarProduto` pula OS com
`roteiro_custom=true`** (não sobrescreve). Reaproveita `MAQUINAS_GRUPOS_DB`/`GRUPOS`/`estimarEtapa`.
Substituiu o popup antigo só-de-carreiras (funções `abrirCarreiras`/`carrCalc` ficaram, sem uso).
Aplicar `16_` antes de publicar. Limitação v1: repetições por OS não persistem na op (pré-preenche da
ficha ao reabrir).

## 9. Batida — imagens por repetição (2026-11-12)

`produto_etapas.repeticoes` (int, default 1; migration `14_`). **Só** afeta etapas de batida
(grupo em `modo='unidade'`). Regra: `imagens = carreiras × repeticoes`; `nº de batidas =
etiquetas ÷ imagens`; tempo = batidas ÷ velocidade (velocidade do grupo BATIDA já em **batidas/h**,
golpes/h). `estimarEtapa` (modo unidade): `qtd = tot/imagens`, `unit='un'` (= nº de batidas).
Demais grupos inalterados (carreiras seguem dividindo só a metragem nos modos em metro).
Ficha: etapa de batida mostra campo **Repetições** + linha "Imagens = carr × rep". Excel
(modelo/import/backup): roteiro da batida como `BATIDA:carreiras:repeticoes` (ex.: `BATIDA:2:2`);
o parse pega dígitos como repetições e letras (V/L) como acabamento. **Aplicar `14_` antes de
publicar o app.html** (os inserts de `produto_etapas` passam a enviar `repeticoes`).

Fichas técnicas também ganharam: contador de produtos cadastrados, **Backup (baixar)** = Excel
no formato do import (reimportável), e **overlay de progresso** no import (`mostrarProgresso`/
`fecharProgresso`).

## 11. UX / Layout / Pendências v2 / Performance (2026-11-14 a 15) — TUDO EM PRODUÇÃO

- **Ícones = SVG inline.** A fonte Tabler (`ti ti-*`) NÃO carrega no ambiente (saía como caixa/barra
  branca). Trocados por SVG inline: engrenagem do painel, hambúrguer mobile (`.tb-burger`), botão de
  recolher da sidebar (`.sb-burger`) e os **11 ícones da sidebar** (um por aba, `currentColor` → herdam
  cor e o vermelho do ativo). **Regra:** novos ícones nesses pontos = SVG inline, não a fonte.
- **Sidebar/menu:** hambúrguer do topo (mobile) é botão pequeno à direita; no desktop/iPad o botão no topo
  da sidebar recolhe/expande (`sb-collapsed`, estado em `localStorage`), alargando o conteúdo.
- **Painel enxuto:** removidas as imagens das máquinas (`imagemGrupoHtml` retorna ''); densidade reduzida
  via overrides em `#painel-view` (headers baixos, sem "caixa", linhas estreitas).
- **Telas em lista:** **Máquinas** redesenhada como lista (1 linha/máquina + expandir p/ o editor que já
  existia; `maq-row`/`toggleMaqGrupo`/`_maqAberto`). **Vendedores e Usuários** ganharam largura cheia
  (`.cat-box` full-width à esquerda) mas AINDA no layout antigo por dentro — PENDENTE pô-los em lista
  como as Máquinas.
- **Entregas por data = tabela ÚNICA** (estilo ERP): cabeçalho fixo no topo, cada data é uma **faixa
  full-width azul forte** dentro da tabela (`ent-band`), itens em **1 linha** (produto+desc inline,
  ellipsis+title), **zebra azul suave** reiniciando por data. Sem subtotal. Coluna **Observações reflete a
  pendência** (tipo da pendência aberta, ex. "Solicitar faca", ou "sem observação").
- **Categorias → aba Listas** (3º card `categorias_obs`, `temAtivo:false`); a aba Categorias saiu da sidebar.
  "Produtos em OS sem ficha" virou card **recolhível** (`toggleSemFicha`).
- **Pendências v2 (migration `19_`):** **responsável** (`ordem_pendencias.responsavel_id`, select de
  `profiles`, editável na lista; `PEND_USERS`/`carregarPendUsers`/`pendSetResp`); **histórico de
  observações** com autor (`pendencia_observacoes` append-only; `pendEditObs` lista+adiciona, não
  sobrescreve; RLS insert exige `autor_id = auth.uid()`). No **painel**, a pendência saiu do Status e a
  coluna **Observações** virou fixa = pendência/"sem observação". Aba Pendências: **filtro por responsável**,
  **badge vermelho** com contador na sidebar (`atualizarBadgePendencias`, pendências abertas do usuário) e
  **toast** de aviso ao entrar (`notificarPendencias`, 1×/sessão). `window._meuUid` setado cedo.
- **Finalizar manual (bug):** `if(ae&&ae.temOps && !(ov&&ov.finalizado_em))` — marcação manual vence a fila.
- **Performance — recarga LEVE:** `recarregarDoBanco(silencioso, light)`. Com `light=true` (todas as ações
  do dia a dia + realtime, via `recarregarDoBanco(true,true)`) PULA as 4 tabelas GRANDES
  (clientes/pedidos_abertos/pcp/faturamento — só mudam no upload) e relê só o resto (overrides/categorias/
  vendedores/máquinas) + camada de apontamento. Upload e botão "Recarregar do banco" seguem completos.
  Próximo passo de escala (quando a base crescer): consultas por período + índices + retenção/arquivamento
  dos `apontamentos`.

**PENDENTE:** Vendedores e Usuários em lista (padrão das Máquinas); fase de escala (índices/retenção).

## 13. Custo do produto vendido (2026-11-16) — ⚠️ SUPERADO pela §17

**NÃO use esta seção nem o `22_custo_produto.sql`.** A arquitetura de custo foi **refeita** (unificada
nas matérias-primas por tipo, ficha única, motor detalhado) — ver **§17**. O `22_` ficou **órfão** (não
aplicar) e o `31_` o substitui. O texto abaixo é histórico (fórmulas de clichê/tinta/ribbon seguem válidas,
só mudou ONDE os dados são cadastrados e lidos).

**Status: desenvolvido LOCAL, NÃO publicado.** Migration `22_custo_produto.sql` ainda **não aplicada**
no banco e `app.html` **não publicado** (aguarda teste do usuário). Tudo aditivo e com gate
`window._custoReady` (tabela `acabamentos` existe) — o app degrada com aviso sem o `22_`. **Não altera
o cálculo de produção/apontamento existente.**

**Ingredientes (decisões validadas):** custos **variáveis** (escalam com a qtd): substrato (já existia),
hora-máquina, tinta, acabamentos (laminação/verniz/stamping), ribbon. Custos **fixos** (1× por pedido):
clichê, faca, zinco (ferramental do hot stamping). Apresentação: **fixo à parte + variável por unidade**
(cards: fixos, variáveis, totais/unitário c/ fixo diluído).

**Banco (`22_`, idempotente):**
- `maquinas_sub_custo` (R$/h **por submáquina**, tabela **separada e restrita** — leitura só gestor/editor, pois `maquinas_sub` é lida por todos; `CUSTO_HORA_SUB` no app).
- `produtos`: `espaco_carreiras`, `esqueleto_lateral` (mm, clichê), `chapado` (bool, sem clichê de cor),
  `custo_faca` (R$ fixo), `ocupacao_tinta` (% média), `ribbon_id` (soft FK), `carreiras_ribbon`.
- `acabamentos` (cadastro de tipos): `tipo_calculo` ∈ {filme, verniz, stamping}; `valor_m2` (filme/fita),
  `gramatura`+`preco_kg` (verniz), `setup_m` (metros de acerto que soma ao setup), `gera_cliche`
  (verniz localizado/cold → +1 clichê), `gera_zinco` (hot → zinco).
- `produto_acabamentos` (quais a ficha usa + params por produto: `ocupacao`, `fita_larg_mm`/`fita_alt_mm`
  [stamping], `valor_zinco`).
- `ribbons` (nome, tipo cera/misto/resina/outro, `largura_mm` [só cadastro], `comprimento_m`, `valor_rolo`).
- `custo_parametros` (linha única id=1): `preco_cliche_cm2` (default 0,17), `tinta_gramatura` (fração kg/m²),
  `tinta_preco_kg`. RLS: select authenticated, escrita `posso_editar()`.

**Fórmulas (motor único `custoProduto` no app, reusado por ficha/simulador/KPI):**
- **Clichê** (fixo, 1 por cor; 0 se chapado; +1 por acabamento `gera_cliche`):
  `Larg_cm = PISO[(larg_etiqueta*carreiras + espaco_carreiras*(carreiras−1) + esqueleto_lateral)/10] + 4`;
  `Alt_cm = ARRED[((alt+gap)*repetições)/10] + 4`; `custo = Larg_cm*Alt_cm*nClichês*preco_cliche_cm2`.
  Carreiras/repetições vêm da **1ª etapa `por_cor`** (impressão).
- **Tinta/verniz:** `m²_com_desp × gramatura × ocupação% × preco_kg` (gramatura já é fração do quilo;
  **não** divide por 1000). Tinta ainda **× nº cores**.
- **Hora-máquina:** Σ etapas `(prod_min + setup_min)/60 × R$/h`, onde `prod_min = qtd_rodar/vel`,
  `setup_min = metros_acerto/vel` (metros_acerto = base do grupo + Σ `setup_m` dos acabamentos na etapa de
  impressão). R$/h da estimativa = **média** das subs com `custo_hora>0` do grupo (o real por OS usaria a
  sub que rodou — hoje o KPI mostra a estimativa pela ficha).
- **Ribbon:** `metros = (etiquetas_líquidas/carreiras_ribbon) × passo/1000`; `custo = metros × valor_rolo/comprimento_m`.
- **Acabamentos:** filme `m²×valor_m2`; verniz (fórmula gramatura); stamping fita `(larg×alt mm²→m²)×etiquetas×valor_m2`.
- Substrato reaproveita a MP (`valor_m2`+ICMS+IPI) × m²_com_desp da 1ª etapa em metros.
- **Cascata** "quanto rodar" (`custoEsts`) **espelha** `materializarProduto` (replicada p/ não mexer na
  produção — anotar se um dia unificar).

**Frontend (`app.html`):**
- **Ficha**: campos novos (espaço/esqueleto, chapado, faca, ocupação de tinta, ribbon + carreiras de ribbon)
  + seção "Acabamentos aplicados" (checkbox por tipo, com params) + **prévia de custo para 1.000 etiquetas**
  (`renderFichaCusto`/`fichaProdLive`). `abrirFicha`/`espelharFicha` carregam `produto_acabamentos`;
  `salvarFicha` grava campos e `produto_acabamentos` só com `_custoReady`.
- **Aba Custo** (sidebar, gestor/editor via `ver_custo` em `PERM_ABAS`/`PERM_GESTOR_TABS`): parâmetros globais,
  cadastro de **acabamentos** e **ribbons**, e **simulador** (produto + qtd/um → custo). `renderCusto`.
- **Máquinas**: input **R$/h por submáquina** (`atualizarCustoHoraSub`).
- **KPI · popup da OS** (`kpiAbrirOS`): bloco "Custo estimado (ficha atual)" para a qtd do pedido.
- Bloco de resumo reutilizável `custoResumoHtml`; dados carregados por `ensureCustoData` (lazy, degrada).

**PENDENTE/próximo:** custo **real** por OS usando o apontado (sub que rodou, metros reais) — hoje o KPI
mostra o estimado pela ficha; ocupação de tinta por cor (hoje média por ficha); validar fórmulas com um
caso real do usuário.

## 14. Operador vê/aponta a máquina dele + MP no painel/impressão (2026-11-17) — EM PRODUÇÃO

**Status:** `23_`/`24_`/`25_` aplicados no banco e `app.html` publicado (2026-11-17).

**Problema:** o operador (`visualizador_maquina`) só via os itens **sem ficha** da máquina dele;
os itens **com ficha** sumiam. Ele deve ver **e apontar** os itens, mas **só quando estão na etapa
dele** (regra do usuário: CORTE vê CORTE, Digital vê Digital, etc.).

**Causa raiz (RLS, 2 camadas) — diagnóstico via impersonação no SQL Editor:**
1. **Leitura da camada de apontamento era por grupo:** o operador só lia as `ordem_operacoes` do
   **próprio grupo**, então para uma OS com roteiro ele recebia só a etapa dele e o `APONT_ESTADO`
   (fila/etapa atual) saía incompleto.
2. **`item_na_minha_maquina(ped,it)`** (gate da policy `SELECT` de `pedidos_abertos` p/ o operador)
   olhava **só a camada legada** (override + `pcp.grupo_maquinas`) e **ignorava o apontamento**. Um
   item com ficha cujo `pcp` está numa etapa anterior retornava `false` → o item **nem entrava na
   lista base** do painel (que é montada a partir de `pedidos_abertos`), mesmo com `APONT_ESTADO`
   pronto e a etapa atual sendo a máquina dele. Os sem ficha apareciam porque o `pcp` deles já está
   na máquina do operador.
   **ATENÇÃO:** a policy real de produção de `pedidos_abertos` **divergia do `03_rls_papeis.sql`**
   (no arquivo era leitura livre p/ o operador; na produção é `item_na_minha_maquina`). Sempre
   conferir o banco real (`pg_policies`, `pg_get_functiondef`) — ver regra geral no topo deste doc.

**Correções (idempotentes, reaplicáveis; escrita/apontamento INALTERADOS):**
- **`23_operador_apontamento.sql`**: operador passa a ler o roteiro **inteiro** das OS que tocam a
  máquina dele (helpers `os_toca_minha_maquina`/`apont_os_toca_minha`, SECURITY DEFINER). IDs são
  **uuid** (ordens/ordem_operacoes/apontamentos), não bigint.
- **`24_operador_apontamento_perf.sql`**: troca as funções **por-linha** do `23_` por **conjuntos
  calculados uma vez** (`minhas_ordens_ids()`/`minhas_operacoes_ids()`, usados com `id in (select …)`)
  nas policies de SELECT de `ordens`/`ordem_operacoes`/`apontamentos`. (A suspeita de timeout na
  leitura não se confirmou, mas a versão por conjunto é mais eficiente e ficou.)
- **`25_operador_pedidos_apontamento.sql`** (a correção decisiva): estende `item_na_minha_maquina`
  para **também** retornar `true` quando a **etapa ATUAL** (1ª `ordem_operacoes` não finalizada por
  `etapa_idx`) da OS está numa máquina do operador. Mantém as 2 regras antigas (override/pcp) e a
  escrita intactas. Assim os itens com ficha na etapa do operador entram na lista base e aparecem;
  os que estão a montante continuam ocultos (a regra do usuário).

**Frontend (`app.html`):**
- **Painel do operador:** filtra os grupos exibidos por `PERFIL.maquinas_permitidas` (reforço visual;
  o RLS já recorta). Operador só vê os cards das máquinas dele.
- **Coluna "Matéria-prima" no painel** (`linhaHtml`/`tabelaHtml`, de `MP_NOME_POR_PA`).
- **Impressão/PDF**: colunas **PA** (código do produto) e **Matéria-prima** (`linhaImpressaoHtml`/
  `blocoGrupoImpressaoHtml`; colspan da sub-linha ajustado p/ 10).
- Apontamento do operador já funcionava por `perm('acao_apontar')` (default true) + RLS de insert
  restrito ao grupo dele.

**Limitação conhecida:** itens que saíram de `pedidos_abertos` mas ainda têm etapa pendente em
`ordens` (ex.: 11596-1, 11597-1) **não aparecem** no painel, porque ele é montado a partir de
`pedidos_abertos`. Para cobrir esses, seria preciso montar a linha do painel também a partir de
`ordens` (não feito).

## 15. Prioridade, Ações, página/batida no setup e setup por trechos (2026-11-18 a 20)

**Status:** branch `feat/acoes-prioridade` (acumula tudo abaixo). Migrations `26_`–`30_`.
Validado localmente pelo usuário item a item; **aplicar as migrations e publicar o `app.html`
pelo fluxo manual** (deploy é do usuário). Tudo aditivo/retrocompatível — **não** altera a
produção/apontamento legados nem OS antigas.

### Rollout híbrido — encaminhar p/ a FRENTE (não voltar)
Quando uma etapa ON (ex. CORTE) finaliza e a PRÓXIMA está num grupo OFF (programação manual, ex.
REVISORA), o item **avança** p/ a etapa manual seguinte em vez de "voltar" p/ a etapa ON anterior
(ex. DIGITAL). A cadeia segue a ordem do roteiro; a etapa atual é sempre a 1ª não-finalizada
(mesmo OFF). Itens em grupo OFF ganharam **"Reabrir etapa"** (gestor/editor) p/ desfazer a
finalização manual de uma etapa (distinto do `reabrirApontamento`/`reabrirItem`).

### Filtro de Situação (painel)
Seletor na barra de filtros do painel: **aguardando / em setup / em produção / parado / falta de
material** (pendência de material aberta). Só visual; recorta os itens exibidos pela situação do
apontamento.

### Prioridade na fila — `27_prioridade.sql`
Flag `overrides.prioridade` (bool, default false). Gestor/editor marca o item (pelo popup **Ações**)
→ ele vai p/ o **topo** da fila da máquina dele, com ❗. Entre os priorizados, a ordem do arraste
vale (`ordCompare`/`ordComparePainel` colocam prioridade primeiro, depois a ordem manual). Decisão
do usuário: "indico prioridade e lá eu arrasto". Escrita de `overrides` já é `posso_editar()`.

### Popup "Ações" — `abrirAcoes`
Consolidou os botões por item do painel (**Ver ficha, Configurações da OS, Pendência, Prioridade**)
num **único** botão "Ações" que abre um popup com essas opções. O botão **Apontamento** fica
separado (ação principal). Reduz a poluição da linha do painel.

### M/L inclui o setup
A coluna **M/L** do painel passou a mostrar o **total estimado da etapa = setup (em metros) +
produção com desperdício** (`desp_setup_est + qtd_rodar_est`), não só a produção.

### VOREY por página — `26_vorei_pagina.sql`
A sub-máquina **VOREY** (grupo CORTE) calcula **por página**, como a batida: `páginas =
etiquetas ÷ (carreiras × repetições)`; velocidade em **páginas/h** (`maquinas_sub.velocidade_pagina`,
flag `maquinas_sub.por_pagina`). **BROTECH** segue em metro. O operador informa carreiras × repetições
**ao iniciar o setup** (RPC `iniciar_setup_pagina`, SECURITY DEFINER: valida permissão + status
`aguardando`, insere o `setup_inicio` e recalcula a etapa). Coluna `ordem_operacoes.repeticoes`.
Helpers no app: `subEhPagina`, `grupoEhUnidade`, `setupPorImagens`, `grupoTemPagina`, `apUnidadeLabel`.
**Idempotente:** recalcula sempre das **ETIQUETAS da OS** (invariante = `ordens.qtd × conversão`) e
das **razões** da op (`qtd_rodar/qtd_est`, `desp/qtd`), então reabrir/trocar os valores recalcula
proporcional, **não compõe** (bug de composição corrigido ao reescrever a RPC a partir do invariante).

### Batida — carreiras × repetições no setup — `28_batida_setup.sql`
Generaliza `iniciar_setup_pagina` p/ o grupo em `modo='unidade'` (batida): mesma matemática, com
velocidade da **sub-máquina** (batidas/h) e fallback na velocidade do grupo. O operador informa
carreiras × repetições **no setup** (antes só na ficha). Igual à VOREY (idempotente pelo invariante).

### Lançamento manual recalcula + rótulos + prévia — `29_recalcular_imagens.sql`
- **`29_`** (endurecida em 2 revisões de segurança): separa o recálculo numa função **interna**
  `_recompute_imagens` (**que deveria ficar sem grant** a authenticated/anon/public — ver §20: em
  produção o `revoke` do `29_` NÃO havia sido aplicado e a interna estava executável por anon/authenticated;
  revogado em 2026-11-29) e expõe a chamável `recalcular_op_imagens` (`FOR UPDATE`, valida permissão +
  `status='aguardando'` **antes** de qualquer efeito, depois chama a interna). Serve p/ o
  **lançamento manual** de VOREY/batida (`apManualRegistrar`) também recalcular a etapa (máquina +
  carreiras × repetições) antes de gravar o bloco, igual ao Iniciar setup. A `iniciar_setup_pagina`
  foi realinhada ao mesmo padrão (valida antes, insere `setup_inicio`, recalcula).
- **Rótulos de unidade** (`apUnidadeLabel(op)`): o modal mostra **"metros" / "páginas" / "batidas"**
  conforme a etapa, não "metros" fixo — vale p/ lançar, finalizar e lançamento manual.
- **Prévia em tempo real** (`apPreviaCalc`/`apPreviaSetup`): ao digitar carreiras/repetições no setup
  de VOREY/batida, mostra ao vivo a estimativa resultante (páginas/batidas + tempo).

### Setup com trechos + paradas — `30_setup_trechos.sql` (2026-11-20)
O **setup** ganhou o **mesmo módulo da produção**: **lançar acerto por trecho**, **parada com
motivo** durante o setup e **finalizar** somando os trechos + o valor final (opcional). Para setups
longos. `30_` (idempotente):
- Novo evento **`setup_lancamento`** (enum `tipo_apontamento`): **não muda status** (cai no `else`
  dos triggers, mantém `em_setup`).
- **`parada_fim` ciente da fase**: se ainda **não** houve `prod_inicio` na op, volta p/ `em_setup`;
  se já houve, volta p/ `em_producao` (como antes). Aplicado em `aplicar_apontamento` e em
  `status_operacao_log` (que também **ignora** `setup_lancamento`/`lancamento`/`observacao` ao deduzir).
- **A view de KPI NÃO muda**: o desperdício de setup segue lido do **`setup_fim.qtd`**, onde o app
  grava o **TOTAL** (Σ trechos + final) em `apFinalizarSetup`.
- App: estado `em_setup` com Lançar (`apSetupLancar` → `setup_lancamento`) / Parada (`apSetupParada`)
  / Finalizar setup (`apFinalizarSetup`, trava zerado com confirmação, aproveita o campo digitado);
  estado `parado` **ciente da fase** (mostra *Acerto* × *Produzido*; botão "Retomar setup/produção",
  via `apTemProdInicio`). **Histórico** (`apHistorico`): `setup` virou **bloco** com `lancs` e cada
  trecho (`slanc`) aninhado sob ele, como os lançamentos na produção (modal `apHistoricoHtml` e popup
  de KPI `kpiHistHtml`). Helper `apSomaSetupLanc`.

**PENDENTE desta leva:** `26_`–`30_` **aplicadas no Supabase (2026-11-23)**; falta só **publicar o `app.html`**
da branch `feat/acoes-prioridade`.

## 16. KPIs — nível-OS físico, MP+setup, setup real/est (2026-11-20 a 22)

Tudo na branch `feat/acoes-prioridade`; só frontend (sem schema). Validado pelo usuário.

- **Desperdício no NÍVEL-OS = FÍSICO** (card do topo, coluna da tabela "por OS" e Total do popup).
  Antes somava o refugo por etapa (contava o mesmo substrato 2×). Agora:
  **Desp. real** = `rodado da 1ª etapa − líquido` (`kOsMetros.qtd_real − qtd_est`); **Desp. vs previsto** =
  `rodado da 1ª etapa − previsto a rodar da 1ª etapa` (o previsto da 1ª etapa já embute a cascata).
  **%**: Desp. real sobre o **líquido** ("a mais que o líquido"); vs previsto sobre o **previsto**.
  As linhas **por máquina** e **por etapa** (popup) seguem o **refugo operacional por etapa** (`rodado − kBase`),
  então a soma por máquina NÃO bate com o card da OS — proposital (medidas diferentes; há legenda).
- **KPI "Por matéria-prima" inclui o SETUP** no m²: `m² rodado = (qtd_real + desp_setup_real) × largura`;
  `m² estimado = (previsto a rodar + desp_setup_est) × largura` (o acerto também consome substrato).
- **Setup em metros com comparativo real/est** nas tabelas **por máquina** e **por OS** e no **popup**
  (coluna "Desp. setup real/est"); o card do topo já trazia estim.+%. Setup continua **somando** entre etapas.

**Parser de OP → fichas (`tools/importar_fichas_op.py`): ABORTADO.** Chegou a ler os PDFs de OP do ERP e
gerar a planilha no formato do import de fichas, mas o usuário **desistiu** (risco de leitura/dado errado).
O script existe na branch, inerte; não é o caminho atual.

## 17. Custo do produto vendido — v2, UNIFICADO nas matérias-primas (2026-11-21 a 22)

**Status:** branch `feat/acoes-prioridade`; `31_custo_mp.sql` **aplicado no Supabase (2026-11-23)**, `app.html` **não publicado**.
Validado item a item pelo usuário. **SUBSTITUI a §13/`22_`** (órfão — não aplicar). **Produção/painel 100%
INTOCADOS**: os campos novos são aditivos e lidos **só** pelo motor de custo; o painel segue lendo
`produto_etapas`/`produtos`/`pcp` como sempre. Gates: `window._mpTipoReady` (31_ aplicado) + `_podeEditar`.

### Decisão de arquitetura
**Tudo se cadastra nas Matérias-primas, por `tipo`.** Não há "parâmetros globais". `materias_primas.tipo` ∈
`substrato | laminacao | verniz | tinta | cliche | ribbon | stamping`, cada tipo com seus campos de cálculo
(`20_`/`21_` + `31_`). A **ficha do produto é ÚNICA** (produção + custo no mesmo form). A **aba Custo** fica
só com o **simulador**. `31_` é idempotente e reconcilia resíduos do `22_` (dropa a FK antiga
`produtos_ribbon_id_fkey`; ajusta `produto_acabamentos`).

### Matérias-primas por tipo (campos de cálculo)
- **substrato**: `valor_m2` (BRUTO, R$/m²), `largura_mm`, `icms_pct`, `ipi_pct`.
- **laminação / stamping (fita)**: `valor_m2` (R$/m²).
- **verniz**: `gramatura` (**g/m²**) + `preco_kg` (R$/kg); flag `gera_cliche` (localizado/cold → +1 clichê).
- **tinta**: aplicação **flexo** (`gramatura` g/m² + `preco_kg`) OU **digital** (`valor_m2` R$/m² + `sub_id`
  = sub-máquina digital + flag `tinta_branca` = add-on de branco sobre o base da mesma sub).
- **clichê**: `valor_m2` = **R$/cm²**.
- **ribbon**: `comprimento_m` (m/rolo) + `valor_rolo` (R$/rolo) + `largura_mm`.
- Comuns a acabamentos: `setup_m` (acerto), `gera_cliche`, `gera_zinco` (hot → zinco).
- A lista mostra o valor na unidade certa por tipo (`mpValorCol`: /kg verniz/tinta-flexo, /rolo ribbon,
  /cm² clichê, /m² demais). Form: campos trocam por tipo (`mpAplicarTipo`), com aplicação flexo/digital p/ tinta.

### Ficha única (ordem das seções + gatilho)
`renderFicha`: **Dados técnicos** (PA, descrição, **Impressão** [gatilho: sem/digital/flexo], larg/alt/gap, e
— só flexo — espaço entre carreiras, **nº de carreiras**, **repetições**, esqueleto) → **Cores e processos**
(só impresso; nº cores, ocupação de tinta, chapado, tinta branca[digital]) → **Acabamentos**
(`produto_acabamentos`: verniz/laminação/cold/hot; verniz localizado → ocupação; stamping → fita L×A; hot →
valor do zinco) → **Matéria-prima** (substrato + largura) → **Ribbon** (MP tipo ribbon + carreiras de ribbon) →
**Conversões** → **Roteiro de produção** (inalterado; cada etapa ganhou **"Máq. custo"** = sub só p/ custo,
`produto_etapas.maquina_custo`) → **Custos** (faca R$) → **Prévia de custo (1.000 et.)**.
O gatilho **`impressao`** (`produtos.impressao`) esconde seções (`fichaAplicarImpressao`): *sem impressão* →
sem cores/clichê/tinta; *digital* → sem clichê de cor; *flexo* → com clichê. **carreiras/repetições do CLICHÊ
ficam nos dados técnicos** (`produtos.carreiras`/`repeticoes`), não na etapa do roteiro. `salvarFicha` grava
produtos (campos de custo) + `produto_acabamentos` + `produto_etapas.maquina_custo`, tudo com gate.

### Motor `custoProduto(prod,etapas,conv,acabs,qtd,um)`
- **m² (substrato)** = `[ (etiquetas/carreiras × passo/1000) ÷ (1 − Σdesp%) + Σ setup(m) de TODAS as etapas ]
  × largura_substrato/1000` — i.e. `metrosRodar = qtdRodar(1ª etapa) + acerto da própria 1ª etapa`; largura =
  **do substrato** (não do produto). Cada etapa roda o SEU metro da cascata (a revisora NÃO roda o total da flexo).
- **Hora-máquina** por etapa = **Acerto** (`setup_min → h × R$/h`) + **Execução** (`metros a rodar da etapa ÷
  velocidade × R$/h`). R$/h e velocidade vêm da **sub de custo** (`maquina_custo`) da etapa; sem sub → média do
  grupo. (Acerto é TEMPO de setup, não desperdício÷velocidade — bug corrigido.)
- **Clichê** (fixo): área `PISO[(larg_et×carr + espaço×(carr−1) + esqueleto)/10]+4 × ARRED[((alt+gap)×rep)/10]+4`,
  × R$/cm² da **MP tipo clichê** (fallback `custo_parametros.preco_cliche_cm2`=0,17). **Dois tipos, com linhas
  separadas no detalhamento (2026-11-23, §18):** (1) **clichê de cor** = `cores` clichês (0 se `chapado` **ou**
  impressão ≠ flexo) usando a geometria do **produto** (carr/rep/espaço/esqueleto dos dados técnicos); (2) **um
  clichê por acabamento que gera clichê** (cold stamping / verniz localizado) usando a geometria do **próprio
  acabamento** (`produto_acabamentos.cliche_carreiras/repeticoes/espaco/esqueleto`, `36_`), com **fallback** p/
  a geometria do produto quando vazio. Assim item **digital/sem impressão** (sem clichê de cor) ainda dimensiona
  certo o clichê do stamping, que roda na corte (Brotech/Vorei) num layout diferente da impressão. `clicheGeo()`.
- **Tinta**: flexo = `m²×(gramatura/1000)×ocupação%×R$/kg` — **NÃO × cores**, e **só da MP tinta flexo** (sem
  fallback a parâmetro global); digital = `m²×(insumo base + branca)` das MPs tinta por sub.
- **Acabamentos**: laminação `m²×valor/m²`; verniz `m²×(gram/1000)×ocupação×R$/kg` (ocupação 100% se verniz
  total); stamping `(fita L×A mm²→m²)×etiquetas×valor/m²`. Zinco (hot) = fixo.
- **Ribbon**: `metros=(etiquetas/carreiras_ribbon)×passo/1000`; `rolos=teto(metros/comprimento_rolo)`;
  `custo=rolos×valor_rolo`.
- **Substrato = BRUTO** (sem ICMS/IPI no custo). **Crédito de ICMS** sai como **DEDUÇÃO** à parte: cada material
  com `icms_pct>0` gera `crédito = total × icms%`; **Custo líquido = bruto − Σ crédito ICMS**. (IPI/DRE completo
  fica p/ depois.)
- **Detalhamento** (`custoResumoHtml`): tabela com seções **Fabricação** (acerto/execução por máquina, com
  metros e velocidade), **Materiais**, **Deduções (crédito de ICMS)** e **Fixos**; colunas Tipo (F/V), Un., Qtd,
  R$ unit., Total e %; totais bruto/líquido/unitário; e "detalhes do cálculo" (metros líq/rodado, m² líq/rodado,
  perda m e %). Espelha o Relatório de Custos do ERP do usuário.

### Aba Custo + Máquinas
- **Aba Custo** (sidebar `ver_custo`, gestor/editor): simulador **unificado de custo + margem** (§18). `renderCusto`/
  `custoCarregarProduto`/`custoSimular`. Sem card de parâmetros globais.
- **Máquinas**: input **R$/h por sub-máquina** (`atualizarCustoHoraSub` → `maquinas_sub_custo.custo_hora`;
  `CUSTO_HORA_SUB` carregado no `recarregarDoBanco`). `maquinas_sub_custo` também tem `insumo_m2` (não usado —
  a tinta digital ficou como MP).
- `ensureCustoData` carrega `custo_parametros` + `CUSTO_HORA_SUB` (lazy, degrada). `custoAcabsNorm` monta os
  acabamentos (MP→{tipo_calculo, valores, icms_pct, params do produto, **geometria de clichê do acabamento**}).
  Prévia: `custoFichaPreview`/`prodFromFicha`.
- **Seletor de Substrato na ficha** (`fichaMPOptions`, usado em `f-mp` e no override de OS): lista **só MP tipo
  `substrato`** (não ribbon/stamping/outros); mantém visível o item já selecionado p/ não perder vínculo antigo.
  Degrada (mostra todos) se `materias_primas.tipo` não existir.

## 18. Margem (clientes, impostos, preço × custo) — v1 (2026-11-22 a 23)

**Status:** branch `feat/acoes-prioridade`; migrations `32_`–`36_` **aplicadas no Supabase (2026-11-23)**, `app.html`
**não publicado**. Validado item a item pelo usuário. Aditivo e **sensível** (leitura/escrita gestor/editor); NÃO toca
produção/painel. Gates: `window._mpTipoReady` (31_), `window._acabClicheReady` (36_, probe de coluna), `_podeEditar`.

### Base de clientes + impostos (abas próprias)
- **Aba Clientes** (sidebar `ver_clientes`, gestor/editor): `clientes_fiscal` (`32_`+`34_`: cliente_codigo PK, nome
  [razão], `nome_reduzido` [fantasia], `familia`, `cnpj`, `uf`, `vendedor`). `renderClientes`/`renderClientesLista`
  (lista + busca por qualquer campo) + **Importar Excel** (`importarClientes`): colunas 0 Código, 1 Razão, 2 Nome
  Reduzido, 3 Família, 4 CNPJ, 5 Vendedor, 6 Estado, 7 ICMS | 9 ESTADO(ref), 10 ICMS(ref). Mapa `UF_POR_NOME`/
  `ufDeEstado` (nome do estado → sigla; remove acentos; EXTERIOR→EX); upsert em `clientes_fiscal` (dedup por código)
  e `imposto_uf` (das colunas de referência; ICMS 0,18 → 18). `CLIENTES_FISCAL` global (lazy).
- **Aba Impostos** (sidebar `ver_impostos`, gestor/editor): `imposto_taxa` (`33_`: nome, alíquota, **posição**
  'apos'|'final', ativo, ordem) em lista editável + **ICMS por UF** (`imposto_uf`). `renderImpostos`/`ensureImpostos`/
  `it*`/`imp*`. ICMS **não** entra em `imposto_taxa` (vem por UF do cliente, posição "no final"). Handlers de UF usam
  `jsAttr` (XSS). `IMPOSTO_UF`/`IMPOSTO_TAXA` globais.

### Preço por cliente (na ficha) — botão "Clientes/Preços"
- Botão **separado** do Editar/Espelhar na lista de fichas (gestor/editor) → popup `abrirPrecosCliente`
  (`modal-precos`, largo `min(980px,96vw)`): tabela produto↔cliente com **preço**, **UM do preço** (`preco_um`,
  `35_`; opções = conversões da ficha + UN/MI), **com/sem nota**, **comissão %**; grava em `produto_preco_cliente`
  (`32_`/`33_`/`35_`; unique produto+cliente). Cliente escolhido por **busca typeahead** (campo + lista clicável,
  `ppcCliBusca`/`ppcCliPick`; nome fantasia), **não** datalist. `cliFantasia`/`cliFantasiaPlain`.

### Simulador unificado de custo + margem (aba Custo)
- Produto (**busca typeahead** `simPaBusca`/`simPaPick`, `SIM_PRODS`) + qtd/UM de produção + **cliente** (select dos
  vínculos). Mostra, num só painel: **custo detalhado** (`custoResumoHtml`) e, se houver cliente, **impostos + preço
  + margem** (`margemBlocoHtml`). Estado `MARGEM`; `custoCarregarProduto` (ao trocar produto) + `custoSimular` (recalc).
- **Fórmula da margem (validada):**
  - **Receita** = `preco` × (etiquetas ÷ `fatorConvFicha(conv, preco_um)`) — converte o preço (por rolo/milheiro/caixa…)
    para a base de etiquetas da simulação.
  - **Custo líquido** = custo bruto − Σ crédito de ICMS (dos materiais).
  - **"Após os custos"** (ex. PIS/COFINS): **por dentro sobre o CUSTO** → `subtotal1 = custoLiq ÷ (1 − Σapos%)`; o R$
    de cada taxa = `subtotal1 × alíq%` (base reajustada, não o custo cru — ex. 6.090,65 ÷ 0,9635 × 3,65% = 230,73).
  - **"No final"** (ICMS da UF + IRRF + frete + comissão + …): incidem **sobre a RECEITA da venda** → cada R$ =
    `receita × alíq%`; `finalTotal = receita × Σfinal%`.
  - `resultado = subtotal1 + finalTotal`; **margem = receita − resultado**; margem% = margem ÷ receita.
  - **Sem nota** zera os impostos (comissão continua). **IPI fica FORA** (repassado, não reduz margem).

**FEITO (ver §19):** a **aba Margem** (receita do pedido × custo, estimado **e real**) implementa a margem por item/
mês/cliente/vendedor. O **simulador** da aba Custo (acima) segue para análises pontuais produto×cliente.

## 19. Aba Margem — preço do pedido × custo (estimado e REAL) (2026-11-24 a 25)

**Status:** branch `feat/acoes-prioridade`; migration **`37_`** + `app.html` **não publicados**. Validado item a item.
Sensível (gestor/editor). Reusa o motor de custo (§17), os impostos (§18) e a camada de apontamento/KPI (§4).

### Dados (migration `37_`)
- A planilha de **pedidos** passou a trazer `R$ Un.` (preço unitário), `Comissão 1 (%)` e `Emissão` (coluna A) + a
  **UF do cliente** (coluna `Estado`). `mapearPedidos` lê esses campos (`ufDeEstado` normaliza nome→sigla).
- **Não** vão para `pedidos_abertos` (lida por todos os papéis) — ficam em **`pedidos_precos`** (pedido+item PK:
  `preco_un`, `comissao_pct`, `emissao`, `uf`) com RLS `posso_editar()`. No upload, após `upload_pedidos_abertos`,
  o app chama a RPC aditiva **`atualizar_pedidos_extra`** (degrada se o `37_` ausente). A RPC crítica de upload fica intacta.

### Aba Margem (`renderMargemReal`/`mrCarregar`/`mrRender`; estado `MR`)
- Sidebar `ver_margem` (gestor/editor). Agrega `RAW.pedidos` por pedido+item (soma **saldo**); cruza com `pedidos_precos`
  (preço/comissão/emissão/UF), com a ficha (produto/etapas/conversões/acabamentos, carregados 1× em mapas) e com
  `clientes_fiscal` (nome/UF/vendedor). Só itens **com ficha + preço**.
- **Receita** = `preco_un × saldo` (na UM do pedido). **Quantidade de etiquetas = conversão da FICHA** (`fatorConvFicha`
  na UM do pedido — NÃO usa a 2ª unidade da planilha, decisão do usuário). **UF** = do pedido, fallback cadastro.
- **Margem estimada** (custo pela ficha, §17), **Margem sem fixos** (desconta clichê/faca/zinco — item de repetição
  cujo ferramental já foi cobrado) e **Margem real** (§abaixo). Cards + agregados por **mês/cliente/vendedor** + filtros
  (mês/busca) + linha de diagnóstico de ICMS por UF. Coluna Cliente mostra o **nome** (reduzido/razão/pedido).
- **Detalhar** (`mrDetalhe`, popup): **chave Estimado/Real** no topo (`mrDetModo`); abre em Estimado. Cada lado usa o
  **mesmo `custoResumoHtml`** (fabricação/materiais/deduções/fixos) + a tabela `margemTabelaHtml` (impostos+preço+
  margem, com linha "sem fixos"). Núcleo numérico `margemCalcNum` (compartilhado com o simulador da §18).

### Custo REAL por OS (`custoRealOS`) — a partir do apontamento
- Lê `v_operacao_kpi` por pedido+item. **Fabricação** = por op, Acerto (`setup_real_min`) + Execução (`prod_real_min`)
  ÷60 × **R$/h da sub que rodou** (`custoRhDaMaquina`: `maquinas_sub_custo` da sub, fallback média do grupo); linhas com
  tempo, metros (`qtd_real`/`desp_setup_real`) e velocidade reais. **Materiais** = as linhas de material da ficha
  **escaladas pela razão metros reais ÷ estimados** (1ª etapa em metro, via `kOsMetros`); ICMS acompanha. **Fixos** =
  da ficha. Retorna no formato de `custoProduto` (linhas/detalhes/totalPedido) p/ render idêntico ao estimado. Só nas OS
  **com apontamento** (senão "—"). Limitação: materiais são proporcionais aos metros reais, não consumo medido de insumo.

### Formatação de tempo (`fmtMin`)
- Minutos <60 → "min"; ≥60 → **"1h10"**. Usado em custo/margem, apontamento, ficha e KPIs (`kHM` passou a usar `fmtMin`).

**PENDENTE:** aplicar o `37_` e publicar; margem real por **faturamento parcial** (hoje a receita usa o saldo do pedido,
e o apontamento reflete o que já rodou — pode haver descasamento de base quando a OS produziu ≠ do saldo).

## 20. Estabilização técnica — fase E (auditoria + correções de segurança) (2026-11-29)

Fase de endurecimento **sem alterar regras de negócio/cálculos**. Auditoria E1 (leitura de código) +
verificação E3-A (leitura real do banco via MCP `supabase-pcp`, sessão `supabase_read_only_user`). Achados
abertos (A1, A2, A5, A6, A7, A12, A14) aguardam decisão; só o **A3** foi corrigido até aqui.

### A3 — `_recompute_imagens` executável sem autorização — **CORRIGIDO (2026-11-29)**
- **Vulnerabilidade:** a função interna `public._recompute_imagens(uuid,text,integer,integer)` (SECURITY
  DEFINER, owner `postgres`) estava com **EXECUTE concedido a `anon` e `authenticated`** — o `revoke` previsto
  no `29_recalcular_imagens.sql:85` **nunca havia sido aplicado em produção**. O corpo em produção **não checa
  papel nem status** (ao contrário do comentário do `29_`): vai direto ao `UPDATE ordem_operacoes` (maquina,
  carreiras, repeticoes, qtd_est, qtd_rodar_est, desp_prod_est, desp_setup_est, vel_est, prod_est_min). Logo,
  qualquer usuário autenticado (inclusive operador) — ou a anon key — podia **sobrescrever a estimativa de
  qualquer OS** (até em produção/finalizada e de máquina alheia) chamando a RPC direto, furando os wrappers
  `recalcular_op_imagens`/`iniciar_setup_pagina` (que validam `posso_editar() OR grupo_na_minha_maquina` **e**
  `status='aguardando'`).
- **Correção aplicada (pelo usuário, no SQL Editor):**
  `revoke all on function public._recompute_imagens(uuid,text,integer,integer) from public, anon, authenticated;`
  (exatamente o `29_:85`). **Não** se alterou a migration histórica `29_` nem o código operacional.
- **Verificação de permissões (MCP leitura, 2026-11-29):** ACL passou a `postgres=X | service_role=X`;
  `has_function_privilege` = `anon:false`, `authenticated:false`, `public:false`, `service_role:true`.
  Nada mais mudou (72 políticas, 39 funções DEFINER, 35 tabelas com RLS — iguais à linha de base).
- **Dependências (confirmadas por leitura):** só os wrappers `recalcular_op_imagens` e `iniciar_setup_pagina`
  chamam a interna (ambos SECURITY DEFINER owner `postgres`, executam como `postgres`, logo **não** dependem do
  grant revogado); nenhum trigger a referencia; o `app.html` chama **apenas os wrappers** (`:4974`, `:5096`),
  nunca a interna. Por isso a revogação **não quebra** nenhum fluxo autorizado.
- **Validação funcional:** **Iniciar setup** (VOREY/BATIDA) testado pelo usuário e **OK**.
- **PENDENTE de teste específico:** **recálculo manual de carreiras/repetições** (`recalcular_op_imagens`,
  botão "Carreiras") ainda não validado após a correção.
- **Hardening futuro (fora do A3):** a "defesa em profundidade" dentro de `_recompute_imagens` (revalidar
  papel/status) que o `29_` menciona **não existe** na versão em produção; reintroduzi-la exigiria
  `CREATE OR REPLACE` (alteração maior) — avaliar junto do A6.

### A1 — custo/fornecedor de MP: `materias_primas` restrita + sidecar `ordens_mp_custo`
**Parte 1 (tabela base) — EM PRODUÇÃO (2026-11-29):** política `mp_select` de `materias_primas` passou de
`using(true)` para **`using(posso_editar())`** (gestor/editor). Operador/visualizador/representante/anon não
leem mais custo/fornecedor/ICMS/IPI da tabela via API. Validado em leitura (política única de SELECT + def de
`posso_editar()`). Não tocou cálculos (todos de gestor/editor); nome da MP no painel do operador degrada para o
fallback `produtos.substrato`.

**Parte 2 — snapshot financeiro em `ordens` (A1 estrutural): FASE A1 CONCLUÍDA e APROVADA (2026-11-29).**
Motivo: os 4 campos financeiros de snapshot viviam em `ordens` (`mp_valor_m2`, `mp_icms_pct`, `mp_ipi_pct`,
`mp_fornecedor`), que o operador lê (OS da máquina dele) — logo restringir só `materias_primas`/a view não
fecha; é preciso tirar as colunas de `ordens`. Decidida a **Alternativa 1** (sidecar protegida), em fases.
- **Estrutura criada (`38_ordens_mp_custo.sql`):** tabela `ordens_mp_custo` **1:1** com `ordens`
  (`ordem_id uuid PK/FK → ordens(id) ON DELETE CASCADE`) + `mp_valor_m2/mp_icms_pct/mp_ipi_pct numeric`,
  `mp_fornecedor text`, `atualizado_em timestamptz`. Campos **técnicos** (`mp_id/mp_nome/mp_largura_mm`)
  **permanecem em `ordens`**.
- **Segurança:** RLS habilitada; políticas `omc_select` (SELECT) e `omc_write` (ALL) **ambas `posso_editar()`**.
  Confirmado em leitura: só 2 políticas; operador/representante/anon = 0 linhas e sem escrita.
- **Migração de dados (`38_ordens_mp_custo_copia.sql`, BLOCO A):** **319** snapshots copiados **sem recálculo**
  (`on conflict do nothing`, nunca sobrescreve). Verificação de integridade (leitura): origem **319** =
  destino **319**, **faltantes 0**, **órfãos 0**, **divergências 0** nos 4 campos (`is distinct from`),
  não‑nulos batendo (fornecedor 316=316 — 3 OS sem fornecedor na origem, fiel).
- **Scripts auxiliares:** `38_..._validacao.sql` (SELECTs), `38_..._rollback.sql` (BLOCO 1 pré‑`39_` / BLOCO 2
  pós‑drop; todos os `DROP` comentados, só após repovoar+validar — rollback nunca apaga a única cópia).

**Pendentes (NÃO feitos nesta etapa):** go‑live A2 — `38c_rpc_set_ordem_mp.sql` (RPC transacional, gate
**`sou_gestor()`** ativo; `posso_editar()` preparado mas não autorizado) + `38b_v_ordem_materia_sidecar.sql`
(view → sidecar) + ajuste do frontend (`salvarConfigOS`/`materializarProduto` passam a gravar via a RPC);
depois reconciliação (BLOCO B) + revalidação. **DROP** das 4 colunas de `ordens` só no `39_`, com autorização
específica (5 critérios objetivos).

**Limitação atual da proteção financeira (IMPORTANTE):** enquanto o go‑live/`39_` não ocorrerem, **a exposição
financeira de `ordens` NÃO está resolvida** — os 4 campos continuam em `ordens` e legíveis pelo operador nas OS
da máquina dele (direto na tabela e via `v_ordem_materia`, que ainda lê `ordens`). A sidecar hoje é só uma cópia
fiel que **nada consome ainda**; a produção segue idêntica. A proteção só se completa após a view passar a ler a
sidecar, a RPC virar o único caminho de escrita e as colunas serem removidas de `ordens`.

### A1/A2 — GO-LIVE da integração financeira concluído (2026-11-29)

**Status: EM PRODUÇÃO.** A "Limitação atual" logo acima fica **superada** no que toca à view e ao caminho de
escrita: a view já lê a sidecar e o frontend grava via RPC. Permanece pendente **apenas** a remoção das 4 colunas
antigas de `ordens` (ver pendências ao final). Resumo objetivo do go-live:

- **Versão publicada:** frontend `app.html` **commit `2ab88e5`** na `main` (deploy Vercel **Ready**). O commit
  homologado **`c69e46d`** (branch `feat/a2-backport-minimo`, backport mínimo A2 sobre `origin/main`) foi
  **incorporado à produção por equivalência de conteúdo**: `git diff -w` entre `2ab88e5` e `c69e46d` = **VAZIO**
  (idênticos modulo fim-de-linha). A `c69e46d` não foi mergeada/pushada; a `main` recebeu o `app.html` por upload.
- **Integração financeira A2 implantada:** escrita de MP da OS deixou de gravar `ordens.mp_*` direto e passou a
  usar a **RPC transacional `set_ordem_mp`** (técnicos em `ordens` + financeiro na sidecar `ordens_mp_custo`,
  atômico). No frontend servido: **2** chamadas `set_ordem_mp`, **0** `update(snap)`/escrita direta a `ordens.mp_*`.
- **RPC `set_ordem_mp` ativa** com gate **`sou_gestor()`** (SECURITY DEFINER); EXECUTE revogado de `anon`/`public`,
  concedido a `authenticated` (gate interno decide). **Não** foi ativado `posso_editar()` (sem ampliação do editor).
- **View `v_ordem_materia`** reaplicada pelo `38b_`: lê a sidecar (`ordens_mp_custo`) com **`security_invoker=true`**
  (não-gestor → LEFT JOIN na sidecar sem linha → financeiro nulo).
- **Dados:** **319** snapshots na sidecar, **0** divergências/órfãos/faltantes vs `ordens`. **KPI** `v_ordem_materia`:
  **637 linhas**, hash de conteúdo `f0c7f5c7819bb798a8a476e6a1311989` (idêntico antes/depois do go-live — a saída não
  mudou porque `ordens.mp_*` == sidecar em todas as linhas).
- **Frontend publicado e validado na URL de produção** (`daprint-rastreamento.vercel.app`): `config.js` aponta para
  produção (`bsfikgsrmrxdfzpptzia`), **nenhum** artefato de homologação servido (`/homolog/config.js` = 404).
- **Rollback disponível:** frontend = `app.html` de produção anterior (`origin/main` `1c06b2e`, arquivo
  `app.html.rollback-producao-1c06b2e`); view = `38r_rollback_view_A2.sql` (reaponta `v_ordem_materia` a `ordens.mp_*`).
  O `38c_` (RPC) permaneceu vivo durante o rollback temporário da view (foi inócuo). Sidecar nunca foi dropada.

**Pendências futuras (não feitas, exigem etapa específica):**
- **T6 — não-gestor autenticado:** o bloqueio de escrita financeira por perfil sem permissão **não foi exercido
  end-to-end** (a RPC depende de `auth.uid()` e o conector MCP não autentica; sem senhas de teste, o browser também
  não loga). Bloqueio **provado estaticamente** (gate `sou_gestor()` + RLS `posso_editar()` da sidecar + EXECUTE sem
  `anon` + `security_invoker` da view). Falta só a confirmação por sessão autenticada de operador.
- **4 colunas financeiras antigas em `ordens`** (`mp_valor_m2`, `mp_icms_pct`, `mp_ipi_pct`, `mp_fornecedor`):
  **REMOVIDAS em produção pela fase A3 (2026-11-30) — ver §20.1.** (Pendência resolvida.)

### A3 — go-live da proteção financeira (2026-11-30) — §20.1

**Status: EM PRODUÇÃO e validado.** Fecha em definitivo a exposição financeira de `ordens`: a escrita
financeira passou a ser exclusiva do gestor e as 4 colunas antigas foram removidas. Produção/frontend
intocados (sem republicar o `app.html`), bancos alterados só por DDL autorizado, sem deploy/merge.

- **`38d_omc_write_gestor.sql`** (aplicado em prod): policy `omc_write` da sidecar `ordens_mp_custo` passa
  de `posso_editar()` para **`sou_gestor()`** (USING + WITH CHECK) — fecha a escrita DIRETA da sidecar pelo
  editor via API (a RPC `set_ordem_mp` já era gestor-only). **`omc_select` mantido em `posso_editar()`** por
  decisão: o editor PRECISA LER o custo (telas de Custo/Margem/KPI liberadas a gestor+editor). Rollback:
  `38d_omc_write_gestor_rollback.sql` (volta a `posso_editar()`).
- **`39_ordens_drop_mp_financeiro.sql`** (aplicado em prod): (1) `create or replace` de `set_ordem_mp`
  removendo as 4 atribuições a `ordens.mp_*` (o `update ordens` passa a tocar só `mp_id/mp_nome/mp_largura_mm`;
  assinatura, gate `sou_gestor()` e gravação na sidecar inalterados); (2) **drop** das 4 colunas de `ordens`.
  Idempotente, com **trava** que ABORTA sem dropar se houver OS com financeiro fora da sidecar. Rollback:
  `39_ordens_drop_mp_financeiro_rollback.sql` (recria colunas + repovoa da sidecar + valida + restaura a RPC
  com espelho; **sidecar nunca é dropada**).
- **Validação em HOMOLOGAÇÃO** (`jtbomdvnkilbsniatejs`), aprovada pelo usuário:
  `Z_executor_A3_omc.sql` (8/8 — gestor escreve; editor/operador/representante bloqueados na escrita direta;
  editor ainda lê; policies corretas), `39_validacao.sql` (5/5) e regressão `Z_executor_CDEG.sql` (17/17).
- **Validação em PRODUÇÃO (read-only, MCP `supabase-pcp`):** 4 colunas financeiras ausentes; técnicas
  preservadas; `sidecar=325`, 0 órfãs; `v_ordem_materia` lê a sidecar (não `ordens.mp_*`) e o gestor segue
  vendo valor; corpo vivo da RPC não referencia as colunas dropadas (runtime-safe); `omc_write=sou_gestor()`,
  `omc_select=posso_editar()`; `execute` de `set_ordem_mp` = authenticated sim / anon não. Nenhuma OS real
  tocada (só leitura + inspeção de catálogo).
- **Frontend sem alteração:** `app.html` em produção lê financeiro só via `v_ordem_materia` (sidecar) e grava
  só via `set_ordem_mp` (assinatura inalterada); os `ordens.select('*')` nunca leem as 4 colunas.
- **Testes versionados:** `tests/sql/Z_executor_A3_omc.sql` (8 testes de permissão) e `39_validacao.sql`.
- **Pendência remanescente:** **T6 end-to-end** (bloqueio de escrita por não-gestor autenticado) segue provado
  estaticamente + comportamental em homolog; em produção não é exercível por sessão autenticada via MCP.

## 21. Infraestrutura de testes automatizados (2026-11-30)

Suíte reutilizável em **`tests/`** para proteger o PCP a cada atualização, com menos teste manual.
**Não** toca produção/regras/cálculos; roda só na **branch de homologação** (`jtbomdvnkilbsniatejs`).

### Camada A — SQL/RLS (EM USO, APROVADA)
- **`tests/sql/`**: `A_estrutura_seguranca.sql` (A1–A7) e `B_integridade_views.sql` (B1–B6) são
  **somente-leitura** (rodam pelo conector read-only ou no SQL Editor); `Z_executor_CDEG.sql` é o
  **executor único** dos 17 testes C/D/E/G (RLS por papel, RPC `set_ordem_mp`, bloqueio não-gestor/T6,
  transições de status por apontamento).
- **Resultado (2026-11-30): 30/30 PASS, 0 FAIL, 0 NÃO_EXEC** (13 read-only A/B + 17 C/D/E/G).
- **Como o executor funciona:** RLS real via `set local role authenticated` + JWT simulado dos 4 usuários
  fictícios (`*.homolog@teste.local`); **self-check CTX** (impede PASS por admin/bypass); cada teste em
  **subtransação revertida** (fixtures/`set role`/escritas de `set_ordem_mp`/apontamentos são desfeitos —
  **nada persiste**); **guard anti-produção** (exige o seed `TESTE-PA-*`); resultado numa **tabela**
  (`_res_cdeg`, 17 linhas + RESUMO APROVADO/REPROVADO) — sem depender de Messages nem de `RAISE` final.
- **Decisões de teste registradas:** (1) o `ts` dos apontamentos do grupo G é **crescente** (numa única
  transação `now()` é fixo, e `parada_fim` volta a `em_producao` só se `prod_inicio.ts < parada_fim.ts`;
  em produção são transações separadas e o trigger está correto — foi artefato do teste, não do PCP).
  (2) O **representante não enxerga nenhuma OS** na camada de matéria/financeiro — `ordens` tem RLS
  `ve_tudo() OR id in (minhas_ordens_ids())`, `ve_tudo()` não inclui representante e ele não tem máquinas;
  logo C4 comprova **0 linhas em `v_ordem_materia`** (zero exposição), com controle positivo cruzado em C6
  (gestor vê 1,00 na mesma OS). Não se amplia a permissão do representante para "ver uma OS".
- **Pré-req:** seed fictício `900001–900004` + 4 usuários (ver `A2_seed_homologacao.md`, no scratchpad).

### Camada B — unitários de cálculo (EM USO, 29/29 PASS)
- **`tests/js/`** (Node nativo, sem dependências): extrai as funções **reais** do `app.html` (sem
  refatorá-lo) e as testa com oráculos independentes — conversões, estimativa/carreiras, setup/produção,
  cascata, custo (substrato/hora/clichê/verniz/cold/hot/laminação/ribbon/tinta flexo e digital),
  impostos/margem (inclusive negativos) e extremos/nulos/arredondamento. Comando: `node --test "tests/js/*.test.mjs"`.

### Camada C — E2E Playwright (LEITURA APROVADA 9/9, 2026-11-30)
- **`tests/e2e/`**: aceita só frontend local e o projeto Supabase de homologação; barra na rede qualquer
  gravação (libera login/logout e 4 RPCs `STABLE` de consulta) e o teste falha se algo for barrado;
  `trace` desligado; credenciais **só por `.env` local** (ignorado pelo Git; `node_modules` idem).
- **Resultado: 9/9 PASS** — `00_guard`, `01_login` (4 perfis), `02_ordens` (2), `03_config_os` (abre e
  cancela) e a parte de leitura do `05` (operador não **vê** valor financeiro no painel nem na ficha).
- **Limites:** o `05` comprova a **tela**, não o acesso direto à API (as pendências de segurança da §20
  continuam valendo); o `02` do operador só confirma que a página abre; o `01` não testa permissões.
- **Não autorizados (gravam dados), ainda `test.fixme`:** `04_mp_crud`, `05` (editor) e `06_apontamento`.
  Não remover o `fixme` nem executar sem autorização específica.
- **Comando (só leitura):**
  `cd tests/e2e && npx playwright test 00_guard 01_login 02_ordens 03_config_os "05_bloqueio_financeiro.spec.ts:16"`
  (em PC sem o Chromium do Playwright, usar uma config local `*.local.config.ts` com `channel: 'msedge'`).

### CI (GitHub Actions)
- **`.github/workflows/testes-camada-b.yml`** — ATIVO (PR + push nas branches de dev); Node 20, sem
  dependências/segredos, falha se algum teste falhar, permissão só-leitura.
- **`testes-camada-a.yml`** e **`testes-camada-c.yml`** — scaffolds **manuais** (`workflow_dispatch`),
  **sem segredos e sem escrita** (A: checagem estática; C: `playwright test --list`); os passos reais de
  execução ficam comentados, a habilitar no futuro com secrets (`HOMOLOG_DB_URL`; `E2E_*`).

## 22. Otimização Realtime + concorrência (fase A4) (2026-11-30) — EM PRODUÇÃO

Auditoria de desempenho/concorrência do `app.html` + proteção contra edição simultânea de OS.
**Decisão de arquitetura:** índices já cobrem os caminhos quentes (não foi criado nenhum);
gargalo real = reload do Realtime sem single-flight. Abas pesadas (KPIs/Custo/Margem/Fichas) já
são lazy. A1/A2/A3, cálculos, permissões e layout preservados. Validado em homolog (A4 31/31 —
inclui CDEG 17/17, A3 8/8, A4-lock) e publicado em produção (banco `40_`/`41_` + `app.html` na `main`).

### Coalescedor Realtime (frontend, `app.html`)
- `makeCoalesced(run)` + `reloadLeveCoalesced` (single-flight): os 2 canais Realtime
  (`agendarAtualizacaoAutomatica` 700ms e `rtAgendarReload` 1500ms) passam por ele. Sob rajada de
  eventos (muitos operadores apontando), os reloads **não empilham** — 1 em andamento + no máximo 1
  "trailing" que captura o resto; estado final sempre relido do banco. Não governa os reloads de
  ação do próprio usuário (startup/manual/upload), que seguem diretos. Teste: `tests/js/concorrencia.test.mjs`.

### Optimistic locking de `ordem_operacoes` (`40_`)
- Coluna `lock_version` (int, default 0) + trigger `trg_oo_bump_lock_version` (BEFORE UPDATE) que a
  incrementa a cada UPDATE (inclusive os do apontamento — só um contador, custo desprezível).
- Frontend grava com **CAS** `... .eq('lock_version', <lido>)`: `atribuirMaquina` e `salvarCarreiras`
  (baseline lido ao abrir o popup). Conflito (0 linhas) → `alertaConflitoOS` (avisa + recarrega), sem
  sobrescrita silenciosa. Helper puro `opLockConflito(baseline, atual)` (testado).

### `salvarConfigOS` atômico via RPC `salvar_config_os` (`41_`)
- Fecha a janela de concorrência do "Salvar roteiro desta OS" (antes: check + delete/insert/updates em
  chamadas separadas). A RPC faz **check-e-grava numa transação** com `for update` (ordens + ops) +
  guarda de versão (conjunto+`lock_version` vs baseline `OSR.ops`); em conflito levanta `CONFLITO_VERSAO`.
  O **cálculo continua no cliente** (`osrComputarRows`/`estimarEtapa`, fonte única); a RPC só persiste.
- **SECURITY DEFINER**, gate `posso_editar()` = policy de escrita de `ordem_operacoes` (sem ampliar).
  **Segurança (corrigido 2026-11-30):** o `update ordens set roteiro_custom` fica sob `if public.sou_gestor()`
  — `ordens` tem RLS de escrita gestor-only; sem o gate, o editor (DEFINER ignora RLS) marcaria
  `roteiro_custom`, o que a RLS nega. Agora editor atualiza só as operações; só o gestor marca
  `roteiro_custom` (espelha a RLS). Teste `A4-7` comprova.
- Frontend com **fallback**: se a RPC estiver ausente, `salvarConfigOS` cai no caminho cliente
  (pré-checagem de versão + CAS por op). Testes: `tests/sql/Z_executor_A4_lock.sql` (7/7).

### Sequência de implantação usada (DB-first) e rollback
- Banco primeiro (`40_`→`41_`) — não quebra o frontend antigo (updates antigos não citam `lock_version`;
  trigger só incrementa; RPC ociosa). Depois publicar o `app.html` novo (o CAS exige `lock_version`,
  logo o frontend novo **não** pode ir antes do `40_`). Rollback na ordem inversa: frontend anterior →
  `41_` rollback → `40_` rollback (nunca dropar `lock_version` com o frontend novo no ar).

**PENDENTE:** validação logada (login/navegação) em produção com conta real; remover o backup local
`app.html.backup-producao-<sha>` após a janela de estabilização.

**Encerramento A4 (2026-11-30):** fase A4 dada por **concluída e em produção** (banco `40_`/`41_` + `app.html`
na `main`; testes homolog A4 31/31). Restam só os dois itens de higiene acima (validação logada em prod +
remoção do backup local) — nenhuma mudança de código/banco pendente na A4.

## 23. Redesign visual da aba KPIs (dashboard premium) (2026-11-30)

**Status: EM PRODUÇÃO (2026-12-01).** `app.html` publicado na `main` + validado logado em produção.
Antes: validado em harness local (desktop/tablet/mobile + estados vazios), E2E de leitura na homologação
(gestor/operador) e suíte (Camada B). Nenhuma consulta, RPC, migration ou cálculo novo — **só apresentação**.

**Regra central:** o redesign é **100% visual**. Toda a camada de dados/fórmulas da §4/§16 (`v_operacao_kpi`,
`v_parada_detalhe`, `v_ordem_materia`, `kBasesLiquidas`/`kBase`/`kOsMetros`/`kRodar`, cascata, desperdício
real × vs previsto, m²/ICMS/IPI) permanece **intacta** — só mudou o HTML/CSS de saída e foram adicionados
*builders* puros que consomem os MESMOS agregados já calculados em `renderKpiTabelas`.

- **Header + filtros:** título "KPIs de Produção" + subtítulo com o período; ações **Atualizar** (`renderKPIs()`)
  e **Exportar** (`kpiExportar()` → XLSX já carregado, monta o workbook a partir de `window._kpiExport`, sem
  consulta nova; respeita permissão: colunas financeiras da MP só com `_podeEditar`). Barra de filtros com
  rótulos + **Aplicar filtros** e **Limpar** (`kpiLimparFiltros`); os `onchange` de antes continuam.
- **6 cards premium** (`kpiCard`): Tempo rodando, Paradas, Produzido, Desperdício real, Desvio produção,
  Desvio setup — ícone, valor, unidade, rodapé e **badge comparativo**. O comparativo "vs período anterior"
  (`kpiCompBadge`/`kpiPeriodoAnterior`/`kpiAgrega`) é calculado **em memória** da mesma janela deslocada
  (sem query); período `tudo`/sem base → badge neutro "sem base anterior". Desvio prod./setup comparam **vs
  estimado** (fórmula antiga `kPct`).
- **3 gráficos** (SVG/divs, sem libs): `kpiChartProducao` (barras real×previsto por dia, série de
  `kpiSerieDias`), `kpiChartParadas` (donut por motivo, de `v_parada_detalhe`), `kpiChartAproveitamento`
  (**aproveitamento de tempo = rodando ÷ (rodando+paradas)** + sparkline de tendência; **rótulo honesto —
  NÃO é OEE**; OEE/Disponibilidade seguem na fase 2 por exigirem turnos → estado vazio explica isso).
- **Desempenho por máquina** (`kpiRankingMaquinas`): ranking com barra horizontal (∝ tempo), dot de status,
  eficiência = aderência `prod_est ÷ prod_real` e **detalhe expansível** (`kpiToggleRk`) com as colunas
  antigas por máquina.
- **Matéria-prima:** resumo financeiro em cards + tabela; **custo/ICMS/IPI só com `window._podeEditar`**
  (sem permissão mostra só m²) — reforça a proteção financeira da §20 (a view já anula para não-editor).
- **OS com maior desvio:** top-10 por |desvio %| (estimado=previsto a rodar, real=rodado, clique →
  `kpiAbrirOS` preservado); "**Ver todas as OS**" revela a tabela detalhada completa (`kOsTabela`).
- **Estados vazios elegantes** (`kpiEmpty`) em cada painel; a visão pessoal do **operador**
  (`renderKpiOperador`) ganhou os mesmos cards premium. Responsivo: grid de 6→3→2→1 colunas por breakpoint.
- **Ícones de ajuda** (`kHelp`/`kpiTip`, ícone "i" em círculo): em cada um dos 6 cards e em cada painel,
  com tooltip explicando o indicador (abre no hover/foco e no clique/toque; fecha ao clicar fora). Só texto
  descritivo; nenhuma mudança de cálculo.

**Validação (2026-11-30):** E2E de leitura na **homologação** (Camada C) com login real **gestor + operador**
(`tests/e2e/specs/07_kpis.spec.ts` — 6 cards, filtros, exportar, 3 gráficos, ranking, matéria-prima com rótulo
de custo p/ gestor; operador na visão pessoal **sem** financeiro). Suíte de leitura **11/12** (1 skip de escrita).
38/38 unitários. Sem regressão (02_ordens/03_config_os OK), sem gravação.

**PUBLICADO (2026-12-01):** `app.html` em produção e validado logado.

**Próximo (fase 2 — CONSTRUÍDA, ver §24):** OEE / Disponibilidade. O "Aproveitamento de Tempo"
atual = `rodando ÷ (rodando+paradas)` do apontamento — **não é OEE**. A fase 2 (migration `42_` + painel OEE)
foi construída na branch; falta **aplicar o `42_` e cadastrar as horas/dia**.

## 24. OEE / Disponibilidade — fase 2 (2026-12-01)

**Status: EM PRODUÇÃO (2026-12-01).** `42_maquina_disponibilidade.sql` **aplicada no banco de produção** +
`app.html` publicado + horas/dia cadastradas pelo usuário, validado logado. Validado antes em harness +
unitários (`tests/js/oee.test.mjs`, 8/8). Aditivo; **não** altera produção/apontamento/cálculos existentes.

**Decisões (travadas com o usuário):** granularidade = **sub-máquina**; turno **fixo** (horas/dia constante);
**setup conta como operação** na Disponibilidade; dias úteis = **seg–sex** (regra fixa no cálculo, sem coluna).

**Backend (`42_`, idempotente):** coluna `maquinas_sub.horas_disp_dia numeric` (0–24; NULL = não cadastrado →
fica fora do OEE) + check `maquinas_sub_horas_disp_dia_chk`. **Sem RLS nova** — segue a RLS atual de `maquinas_sub`
(SELECT authenticated; escrita gestor/editor). Rollback: `42_..._rollback.sql` (dropa coluna+constraint).

**Frontend (`app.html`):**
- `window._dispReady` = coluna existe (`'horas_disp_dia' in MAQUINAS_SUB_DB[0]`), setado ao carregar `maquinas_sub`.
- **Cadastro:** input **"Horas/dia"** por sub-máquina na aba **Máquinas** (ao lado de Velocidade/R$h), gate `_dispReady`
  → `atualizarDispSub(id,val)` grava `maquinas_sub.horas_disp_dia` (valida 0–24).
- **Painel "OEE / Disponibilidade"** no KPIs (full-width, após os 3 gráficos; `kpiPainelOEE`): OEE geral + fatores
  Disponibilidade/Performance/Qualidade + tabela por sub-máquina. Degrada com estado vazio se `42_` não aplicado
  ou sem horas cadastradas no período.
- **Fórmulas (puras, testadas):** `kpiOEE(rows,dispMap,janela)` + `kContaDiasUteis(de,ate)` (seg–sex) + `kpiJanela(per,rows)`
  (período limitado usa seus limites; "tudo" usa min..max dos apontamentos):
  - **Disponibilidade** = `(Σ setup_real_min + Σ prod_real_min) ÷ (horas/dia × dias úteis seg–sex × 60)`.
  - **Performance** = `Σ qtd_real ÷ Σ (prod_real_min/60 × vel_est)` (produção real ÷ teórica à vel. nominal).
  - **Aproveitamento de material** (antes rotulado "Qualidade" — renomeado 2026-12-01; **mesma fórmula**, só rótulo)
    = `(Σ rodado − Σ refugo) ÷ Σ rodado`, refugo operacional = `rodado − kBase` (mesmo número do card "Desperdício real").
    Decisão do usuário: **não é defeito/rejeito medido** (não há apontamento de refugo); é aproveitamento de material.
  - **OEE** = `min(Disp,1) × min(Perf,1) × min(Qual,1)` (cada fator ≤100%, OEE nunca passa de 100%; o % cru de cada
    fator é exibido, podendo passar de 100%).

**Limitações v1:** sem feriados/manutenção programada (conta todo seg–sex do período) — etapa 2b; OEE só em períodos
com dias úteis; sub que mistura unidades (m/un) é caso raro (cada op é consistente internamente).

**Pop-ups de explicação (2026-12-01):** **TODOS** os ícones "i" da aba KPIs são **clicáveis** (`kHelpModal`/
`kpiExplica`/`fecharKpiExplica`, modal `#modal-kpi-explica`) e abrem um modal com **O que é / Como é calculado
(fórmula) / Exemplo** (dicionário `KPI_EXPLICA`, 18 chaves: os 6 cards `c_*`, os painéis `p_*`, e o OEE
`oee`/`disp`/`perf`/`qual`). `kpiCard` usa `helpKey` e `kp()` recebe a chave; `kHelp`/`kpiTip` (hover) ficaram
só como fallback. Só frontend/texto, nenhuma mudança de cálculo.

**Correção (2026-12-01):** o detalhe expansível de "Desempenho por Máquina" (`krk-det`) cortava as últimas
colunas sem rolagem — `.ktbl-card{overflow:hidden}` vencia o `.kpi-scroll`. Corrigido com `style="overflow:auto"`
no wrapper + `table{width:max-content;min-width:100%}` → rolagem horizontal.

**CONCLUÍDO (2026-12-01):** `42_` aplicado em produção, horas/dia cadastradas, `app.html` publicado e validado logado.

## 25. Relatórios em PDF na aba KPIs (2026-12-01)

**Status: EM PRODUÇÃO (2026-12-01).** Publicado no `app.html` e validado logado (geral + operador).
**Método:** impressão do navegador — gera uma página formatada em nova janela (`window.open` + `window.print()`),
o usuário salva como PDF. **Sem biblioteca nova** (o Excel do botão Exportar continua como está). Só leitura.
**Segurança:** `pdfTabela`/`pdfCard` escapam toda célula com `apEsc` (fix XSS da revisão automática, 2026-12-01).

- **Infra** (`pdfDoc`/`pdfAbrir`/`pdfCard`/`pdfTabela`/`pdfFiltrosHtml`): documento A4 com **logo** (lido do
  `<img>` do cabeçalho via `pdfLogo()`), cabeçalho vermelho, cards, tabelas zebradas e rodapé com data. CSS com
  `print-color-adjust:exact` e `break-inside:avoid`.
- **Relatório geral** (`pdfRelatorioGeral`, botão "Relatório PDF"): usa `window._kpiReport` (snapshot estruturado
  gravado no fim de `renderKpiTabelas`, **mesmos agregados**, sem consulta nova) — respeita período/filtros; traz
  cards do período, por máquina, **OEE** (se houver), paradas, matéria-prima (financeiro só com `_podeEditar`) e
  OS com maior desvio.
- **Relatório do operador** (`pdfRelatorioOperador`, botão "PDF operador"): dispara **pelo filtro de operador**
  (exige um operador selecionado, senão avisa). Resumo (horas produtivas, setup, paradas, metros, nº OS, velocidade
  média), **Comparativo real × estimado** (setup/produção em tempo, metros real × previsto, **velocidade real ×
  nominal** da máquina, com desvio e %), paradas por motivo, ordens produzidas (colunas **real/estimado** + vel.
  real/nominal) e as **observações** que ele registrou no período — **única consulta nova**: `apontamentos` com
  `tipo='observacao'` + `operador_id` (leitura; gestor/editor, que é quem vê o filtro de operador). Para avaliação
  de desempenho (ver o delta do operador vs o estimado).
- `window._kpiReport` guardado junto do `window._kpiExport` em `renderKpiTabelas`.

**VALIDADO em produção (2026-12-01):** PDFs (geral + operador com comparativo real × estimado e observações).

## 26. Reabrir etapa exige novo setup (2026-12-02)

**Status: EM PRODUÇÃO (2026-12-02).** Migration `43_reabertura_setup.sql` aplicada no banco + `app.html`
publicado. Validada antes em homologação (aplicando o mesmo `43_`; reabrir passou a mostrar "Iniciar
setup"). Mudança de **regra de negócio**, aditiva no comportamento.

**Regra:** reabrir uma etapa = reentrar em produção, logo o operador deve **refazer o setup**. Antes o
evento `reabertura` levava a etapa para `setup_ok` (caía direto em produção, sem novo acerto); agora
leva para **`aguardando`** (o fluxo volta ao **Iniciar setup**, escolhendo máquina e re-snapshotando
velocidade/tempo). Já era assim para o modo `validacao`; agora vale para **todos os modos**.

- **`43_reabertura_setup.sql`** (idempotente, `create or replace`): recria `aplicar_apontamento()` e
  `status_operacao_log(uuid)` **idênticas às de produção**, mudando SÓ a linha do `reabertura` para
  `'aguardando'`. Preserva o `parada_fim` ciente da fase (§15/`30_`) e o re-snapshot de velocidade no
  `setup_inicio` (§4). Rollback: `43_reabertura_setup_rollback.sql` (volta ao `setup_ok`/validação).
- **Frontend:** só os textos de confirmação de `reabrirApontamento` e `reabrirEtapaAnterior` passam a
  dizer que a etapa volta para AGUARDANDO (refazer o setup). Os botões de ação do modal/painel já são
  dirigidos pelo `status`, então com a etapa em `aguardando` aparece o **Iniciar setup** automaticamente —
  sem outra mudança de código. (`reabrirItem`, que é o reabrir do **finalizado manual** via override, não
  muda: não passa pelo apontamento.)

## 27. Ajustes de painel/fichas/clientes/usuários + fix do PDF (2026-12-02)

**Status: EM PRODUÇÃO (2026-12-02).** Só frontend (`app.html`, commit `8528218` na branch
`feat/acoes-prioridade`); sem schema. Validado item a item pelo usuário. Testes Camada B 46/46.

- **Painel — impressão respeita a ordenação (`blocoGrupoImpressaoHtml`):** a impressão passou a ordenar
  por `ordComparePainel` (o mesmo seletor "Ordenar" do painel: prioridade/entrega/matéria-prima/cliente/
  produto/saldo) em vez de `ordCompare` (que era sempre prioridade). Em "Prioridade" o resultado é igual ao
  de antes.
- **Fichas — coluna Formato + backup detalhado:** a lista (`renderFichas`/`renderFichasLista`) ganhou a
  coluna **Formato (L×A)** (carrega `larg_etiqueta`/`alt_etiqueta`; helper `fichaDim`). O **Backup**
  (`exportarFichas`) mantém a 1ª aba **reimportável intacta** e adiciona uma 2ª aba **"Detalhado"**
  (não reimportável, só leitura) com, por ficha: material·fornecedor, larg. substrato, formato L×A, gap,
  passo, cores, impressão, acabamentos (de `produto_acabamentos`), roteiro legível e conversões.
- **Clientes — expandir para ver os itens vinculados (`cliToggle`):** seta ▸/▾ à direita de cada linha;
  ao expandir, consulta **lazy** `produto_preco_cliente` por `cliente_codigo` (= o vínculo feito em
  Fichas → Clientes/Preços) e lista produto, descrição, preço/UM, nota e comissão. **Decisão:** a fonte é
  `produto_preco_cliente`, NÃO `ordens` — as OS carregam o código do ERP com **zeros à esquerda**
  (ex. `000078`), que não casa com o código "cru" de `clientes_fiscal` (`78`); já o preço/ficha usa o
  mesmo código cru. (Histórico de OS por cliente exigiria normalizar os zeros — ficou de fora.)
- **Usuários — editar (`editarUsuario`/`salvarUsuarioEdit`):** botão **Editar** por linha → modal
  (`#modal-user-edit`) altera **nome, papel, máquinas permitidas, vendedor** gravando **direto em
  `profiles`** (RLS `profiles: gestor gerencia` = `sou_gestor()`, sem Edge Function/deploy). Guarda contra
  o gestor rebaixar o próprio papel. **Troca de login/e-mail NÃO entra aqui** (dependeria da Edge Function
  `gerenciar-usuarios`/auth). A lista fica em `window._usersLista` (de `listar_usuarios`).
- **KPIs — fix do travamento do PDF (`pdfAbrir`/`pdfDoc`):** os relatórios **Relatório PDF** e **PDF
  operador** deixaram de abrir **janela/aba separada** (`window.open`), que ficava "presa" à aba principal
  e **travava o painel** até ser fechada. Agora imprimem por **iframe invisível na própria página** e o
  removem depois — mesmo padrão já usado no `imprimirFiltro`. Removido o `window.print()` inline do `pdfDoc`
  (a impressão é disparada pelo `onload` do iframe), evitando impressão dupla.

**Refinamento (2026-12-02, operador na aba Fichas):**
- **Operador não edita ficha (só vê):** `ver_fichas` segue visível ao operador (não está em `PERM_GESTOR_TABS`),
  mas a aba virou **somente-leitura** para quem não tem `acao_editar` (`window._podeEditar`): as ferramentas de
  edição do cabeçalho (Modelo/Importar/Novo) ficam num `#fichas-edit-tools` ocultado em `aplicarPermissoesUI`;
  na lista, **Editar/Espelhar/Clientes-Preços** são trocados por um botão **Ver** (abre `verFichaItem` só-leitura);
  o card "Produtos em OS sem ficha" (cadastrar) só aparece para editor/gestor; e `abrirFicha`/`espelharFicha`
  ganharam guarda `if(!_podeEditar) return` (defesa, além da RLS de `produtos`).
- **MP aparecia "(MP inativa)" para o operador:** `MATERIAS_PRIMAS` vem vazio p/ o operador (RLS de
  `materias_primas` = `posso_editar()`, §20 A1). A **lista de fichas** agora usa o mesmo fallback do painel —
  `produtos.substrato` (nome da MP gravado no save) quando o nome não está disponível: `mpMap[id] || substrato ||
  '(MP inativa)'`. `verFichaItem` já caía nesse fallback. Sem mudança de RLS — o nome já é exposto ao operador no
  painel; valor/m², ICMS, IPI e fornecedor seguem restritos (só aparecem no `verFichaItem` com `_podeEditar`).

## 28. Painel — M/L da ficha com apontamento OFF (2026-12-06)

**Status: EM PRODUÇÃO (2026-12-06).** Só frontend (`app.html`, commit `d470bb7` na branch
`feat/acoes-prioridade`); sem schema/migration (lê colunas que já existem nas ops materializadas).
Validado item a item pelo usuário. Testes Camada B 46/46.

**Problema:** no **modo manual** (grupo com `apontamento_ativo=false`) a coluna **M/L** do painel mostrava
o `r.ml` **da planilha de upload** (coluna "M/L a produzir" do ERP), não a estimativa calculada da ficha.
Para batida/UN a planilha vem vazia → M/L zerado.

**Mudança (3 partes, só exibição; produção/apontamento/KPIs intocados):**
- **M/L total lê a ficha no manual.** Quando o item não é dirigido por apontamento mas tem op materializada,
  o M/L total = `desp_setup_est + qtd_rodar_est` da etapa (com a unidade da etapa: m/l ou un). "M/L rest." e
  "Tempo rest." seguem **"—"** no manual (decisão do usuário: sem apontamento não há quanto já foi feito).
  Item **sem ficha** (sem op) mantém o `r.ml` da planilha como fallback.
- **Lê a etapa do GRUPO onde o item está, não a 1ª do roteiro.** A "etapa atual" do roteiro (`opAtual`) é a
  1ª não-finalizada por `etapa_idx`; no manual **nada finaliza** as etapas, então ela fica presa na 1ª (ex.:
  PRE-IMPRESSAO `validacao`, estimativa 0) mesmo depois de o gestor **arrastar** o item para outra fila por
  override (ex.: impressão já feita → item solto na BATIDA). Agora o M/L usa `mlOpManual(r)`: prefere a
  estimativa da etapa cujo `grupo` == grupo exibido (`r.grupo`, via mapa `estPorGrupo` por OS), cai na
  `opAtual` se o grupo exibido não tem etapa no roteiro, e por fim no `r.ml`. (Caso real que motivou:
  `PA000000000061`, OS 11828-9, batida/UN — mostrava 0 por ler a PRE-IMPRESSAO.)
- **Total do cabeçalho do grupo/sub soma o M/L EXIBIDO.** Os totais da barra de carga passaram de
  `metrosReais` (planilha) para o helper **`mlExibido(r)`**, que replica a regra do `mlCell` (apontamento →
  setup+produção; manual → ficha da etapa do grupo; sem ficha → planilha). Antes o total divergia da soma
  das linhas.

**Pontos de código:** `mlOpManual`/`mlExibido` (perto de `metrosReais`), `estPorGrupo` no `APONT_ESTADO`
(em `recarregarDoBanco`) + exposto em `r.estPorGrupo` (no `processarTudo`), fallback no `linhaHtml` (`oa`/
`mlFicha`/`mlCell`/`mlUnit`) e os dois `reduce` de total em `renderPainel`. **`mlExibido` e o `mlCell` do
`linhaHtml` precisam ficar em sincronia** (a regra de exibição mora nos dois lugares).

**Config da OS no manual:** o botão **Configurações desta OS** (Ações) já funcionava para itens OFF e o
`salvarConfigOS` já recalcula as ops + recarrega; com o M/L agora lendo a ficha, mudar **carreiras** ou
**roteiro** reflete no M/L total após salvar. **Largura da MP** recalcula m²/custo, **não** o M/L linear
(`metros = (etiquetas÷carreiras)×passo÷1000`; largura só entra no m²).

**Fora do escopo (decisão do usuário):** o subtotal de M/L da aba **Entregas por data** continua somando o
`r.ml` da planilha — só o painel de produção foi alinhado. "M/L rest."/"Tempo rest." no manual ficam "—"
(não há apontamento manual para informar o quanto já rodou).

**Limitação de teste:** a mudança é de renderização do painel (não coberta pela Camada B nem pelos E2E de
leitura atuais) — conferência **visual**.

## 29. Aba "Demandas de MP" — necessidade de matéria-prima a partir dos pedidos em aberto (2026-12-06)

**Status: EM PRODUÇÃO (2026-12-06).** Migration **`44_demandas_mp_views.sql`** aplicada (homolog→produção) e
`app.html` publicado (branch `feat/acoes-prioridade`, commits `d740381`+`a23c5d0`). Validado item a item pelo
usuário. Segurança validada em **homologação e produção**: `44_validacao.sql` V1–V8 verdes nos dois ambientes
(anon sem SELECT, authenticated SELECT-only, gate `ve_tudo` presente) + prova comportamental em homolog (operador
lê 0 linhas, gestor lê as reais). Aditivo e só-leitura; **não** toca produção/painel/apontamento/custos.

**Refinamentos EM PRODUÇÃO (2026-12-06):** commits `79ecdbc`+`76f59e7` (branch `feat/acoes-prioridade`,
publicados e `app.html` levado à produção pelo usuário). Só frontend + testes; **sem** schema/migration. Camada B
**55/55**. Adicionaram: filtro de **Largura**, filtro de **busca** por palavra-chave, filtro **"Entrega até"**,
coluna **Entrega** no detalhamento, PA **sem duplicidade** e **exclusão de itens já produzidos** (ver §29.1).

### O que é
Nova aba na sidebar (`ver_demandas`): consolida a necessidade de **substrato**, **laminação** e **ribbon** a
partir dos **pedidos em aberto** (`RAW.pedidos`, a mesma base do painel), cruzando com a ficha do produto.
Para substrato/laminação mostra **M/L e M²**; para ribbon mostra **rolos**. Agrupa por MP (nome + largura).
Cada linha (MP) **expande** p/ os pedidos que compõem o total (cliente, produto, qtd do pedido, e M/L/M² —
ou rolos). Os **grupos** (substrato/laminação/ribbon) também recolhem/expandem (cabeçalho clicável com resumo).

### Permissão
`permDefault` tem caso especial: **`ver_demandas` = gestor (sempre) + editor + visualizador**; NÃO operador
(`visualizador_maquina`) nem representante. Entra em `PERM_ABAS` (editável na aba Permissões), **não** em
`PERM_GESTOR_TABS`. Render guarda com `perm('ver_demandas')`.

### Banco (`44_`, idempotente) — por que uma view
`materias_primas` e `produto_acabamentos` são restritas a `posso_editar()` (gestor/editor — proteção
financeira §20 A1), mas o **visualizador** precisa ver a demanda. As views `v_mp_fisico` e
`v_produto_acab_fisico` expõem **só atributos físicos** (sem valor/ICMS/IPI/preço/fornecedor/gramatura).
**`security_invoker` fica no PADRÃO (false)** de propósito (roda com o privilégio do dono): a **projeção** é a
1ª barreira (só colunas físicas entram) e é o OPOSTO da `v_ordem_materia` (que usa `security_invoker=true`).
**Endurecimento de segurança (revisão automática, 2026-12-06):** como `security_invoker=false` IGNORA o RLS da
tabela-base (e uma view de 1 tabela é auto-updatable, viraria caminho de ESCRITA com o privilégio do dono), a
autorização é reposta **dentro da view**: (1) **`WHERE public.ve_tudo()`** (= `meu_papel() in
gestor/editor/visualizador`, exatamente o escopo de `ver_demandas`) → operador/representante e o **anon** (sem
`auth.uid()`) recebem **zero linhas**; (2) **`revoke all ... from anon, authenticated, public` + `grant select`
só a `authenticated`** — o schema `public` concede acesso-padrão ao `anon` em objetos novos do `postgres` (ACL
`anon=arwdDxtm`), então o revoke é **obrigatório** (sem ele a anon key leria/escreveria o catálogo de MP). O
`44_validacao.sql` checa V6 (anon sem SELECT), V7 (authenticated só SELECT) e V8 (gate `ve_tudo` na definição).
`window._demReady` = as views existem (probe no load); sem o `44_`, a aba mostra aviso e não quebra nada.

### Frontend (`app.html`) — funções `dem*` (perto de `renderMargemReal`)
- **Cálculo MP-free:** `demQtd(prod,etapas,conv,saldo,um)` usa `custoEsts` (NÃO `custoProduto`, que depende de
  `MATERIAS_PRIMAS`, vazio p/ o visualizador): M/L = 1ª etapa em metro (`qtdRodar + setup desp`), M² = M/L ×
  larg. substrato/1000, etiquetas = saldo × `fatorConvFicha`, passo = alt+gap.
- **Agregação PURA e testada:** `demAgrega(pedidos,prodMap,etpMap,convMap,acabLinks,mpById,qtyFn)` — agrupa por
  pedido+item (soma saldo), monta substrato (por `materia_prima_id`+largura), laminação (de `v_produto_acab_fisico`
  filtrando MP `tipo='laminacao'`) e ribbon (`produtos.ribbon_id`). `qtyFn` injetável (default `demQtd`) retorna
  `{etiquetas,passo,larg,ml,m2,subMpId?}`; `subMpId`/`larg` permitem a OS trocar substrato/largura.
- **Laminação = IGUAL ao substrato** (decisão do usuário, "manter A", 2026-12-06): M/L e M² usam a **largura do
  substrato** (teia), não a largura própria do filme; a `largura_mm` do filme é só fallback.
- **Ribbon = rolos INTEIROS por pedido** (decisão 2026-12-06): `rolos_pedido = ceil(M/L do pedido ÷ comprimento
  do rolo)`; **total do grupo = SOMA dos rolos por pedido** (compra real; não `ceil` do M/L total). Sem coluna M/L.
- **Reflete "Configurações da OS":** `demCarregar` carrega `ordens` (`mp_id`, `mp_largura_mm` — técnicos, §20 A3)
  + `ordem_operacoes` (`qtd_rodar_est`,`desp_setup_est`,`unidade_est`,`etapa_idx`) e passa um `resolver` ao
  `demAgrega`: quando a OS foi materializada, M/L vem das **ops** (1ª etapa em metro) e a largura de
  `ordens.mp_largura_mm` — então um item ajustado nas Ações (ex.: 322 mm/3 carreiras → 214 mm/2 carreiras)
  aparece com 214 mm e o M/L recalculado. Degrada p/ a ficha quando a OS não tem ops ou o papel não lê `ordens`.
- **Filtros:** Tipo (substrato/laminação/ribbon) + Matéria-prima (lista **respeita o Tipo**; limpa a MP se sumir)
  + **Largura** + **Busca** (palavra-chave no nome) + **"Entrega até"** (ver §29.1). `demPintar` repinta barra+blocos
  (listas de MP/Largura refletem o Tipo na hora); a **Busca** repinta só os blocos (`demPintarBlocos`) p/ não perder o foco.
- **Ordenação por coluna:** cabeçalho clicável (▲ asc / ▼ desc; `⇅` inativa), por nome (A-Z/Z-A), largura,
  pedidos, M/L, M² ou rolos; por bloco (`DEM.sort[tipo]`). Default = maior necessidade primeiro. O **PDF segue** a
  ordenação.
- **Formatação pt-BR:** `demFmt` (122.863,91 — 2 casas), `demInt` (rolos), `demQ` (qtd sem `,00`).
- **Relatório PDF (reusa a infra §25, `pdfAbrir`/`pdfTabela`):** dois botões — **simples** (totais por MP + linha
  TOTAL) e **detalhado** (pedidos por MP, como na tela). Respeita filtro + ordenação. Toda célula escapada (`apEsc`).

### 29.1 Refinamentos (2026-12-06) — EM PRODUÇÃO
Leva de ajustes pedida pelo usuário, **só frontend + testes** (sem schema). Commits `79ecdbc` (filtros/PA/exclusão)
e `76f59e7` (entrega). Validados visualmente e publicados.

- **Filtro de Largura** (`demSetLargura`/`demLarguraOptions`, estado `DEM.filtroLargura` em mm): seletor que lista
  só as larguras existentes, **respeita o Tipo**. Em `demFiltrar`, compara `Math.round(largura)`.
- **Filtro de busca por palavra-chave** (`demSetBusca`, `DEM.filtroBusca`): substring no **nome da MP** (ex.: "inkjet"),
  ao vivo (`oninput`). Repinta **só os blocos** via `demPintarBlocos` (não recria a barra) p/ **não perder o foco do
  input**; os outros filtros (selects/date) usam `onchange`→`demPintar` (barra inteira).
- **PA sem duplicidade no detalhamento** (`demProdLabel(it)`): a coluna Produto repetia o código porque `produto_desc`
  vem "CÓDIGO - descrição". Agora mostra `pa` + descrição **sem o código** (padrão `split(' - ').slice(1)` do
  painel/KPIs). Vale na tela e nos 2 PDFs detalhados.
- **Exclui itens já produzidos** (`demItensFinalizados` + filtro em `demCarregar`): tira da demanda os `pedido|item`
  em **aguardando faturamento / finalizados** — mesmo sinal do painel: `APONT_ESTADO[k].todasFinalizadas` (apontamento)
  **ou** `OVERRIDES[...].finalizado_em` (finalizado manual). Filtra `RAW.pedidos` **antes** de `demAgrega` (que fica
  intacto → testes preservados). Produto finalizado não é mais MP a converter.
- **Coluna Entrega no detalhamento** (`demEnt(it)` + `fmtISOData`): data em dd/mm/aaaa, '—' sem data. `demAgrega` passa
  a carregar `entrega` por item = **menor data entre as parcelas** do pedido+item (ISO compara como texto; nulos
  ignorados). Tela + PDF detalhado (subs/lam e ribbon).
- **Filtro "Entrega até"** (`demSetEntrega`, `DEM.filtroEntrega`, `<input type=date>`): recorta **POR ITEM** — mantém só
  os pedidos com `entrega ≤ data` e **recalcula os totais** de cada MP (M/L, M², rolos). Clona o grupo em `demFiltrar`
  (`porEntrega`) p/ **não mutar `DEM.grupos`**. Item **sem data** fica de fora enquanto o filtro está ativo (sem prazo).
  Serve ao caso "o que preciso comprar p/ entregar até dia X" (itens urgentes). Decisão: filtra por item, **não** fatia
  o saldo — p/ OS materializada o M/L vem do planejado da OS (não escala com saldo parcial), então item-level é previsível.
- Todos os filtros entram no **resumo dos PDFs** (Largura/Entrega até/Busca). Mudar o **Tipo** limpa MP/Largura que não
  existam no novo tipo (`demSetTipo`).

### Testes
`tests/js/demandas_mp.test.mjs` (Camada B, **10 testes**): `demQtd` espelha a matemática de substrato do custo;
`demAgrega` — agrupamento por MP+largura, soma por OS, filtro de laminação (ignora verniz), ribbon inteiro por
pedido somando no total, reflexo do override de OS (subMpId/largura), produto sem ficha ignorado, **menor entrega
entre parcelas (ignora nulos)** e **item sem entrega = null**. `load.mjs` tem `produtoCodeBase`/`demQtd`/`demAgrega`
em `FN_NAMES`. Suíte **55/55 PASS**; bloco principal do `app.html` faz parse sem erro.

### Limitações / pendências
- Render (grupos/filtros/ordenação/PDF) não coberto pela Camada B/E2E — conferência **visual** (feita pelo usuário).
  Os filtros de UI (`demFiltrar`/`demBarHtml`) leem o global `DEM` e não são testados; o dado por trás (menor entrega,
  agregação) é testado em `demAgrega`.
- `44_` e `app.html` (base + refinamentos §29.1) **já em produção** (2026-12-06) — nada pendente nesta aba.

## 30. Performance — paralelização das leituras do `recarregarDoBanco` (2026-12-06)

**Status: EM PRODUÇÃO (2026-12-06).** Só frontend (`app.html`, commit **`a50aa4b`** na branch
`feat/acoes-prioridade`); sem schema/migration/RLS/função. Publicado por **upload manual** (deploy é do
usuário). Validado em homologação (smoke logado) e verificado em produção **por leitura**. **Não altera
cálculo, regra de negócio nem permissão** — só muda a ordem do I/O no cliente.

### O que mudou (gargalo comprovado)
Auditoria de estabilidade/desempenho apontou que o gargalo real **não** é o banco nem o tamanho do
`app.html`, e sim a **cadeia sequencial de `await`** do `recarregarDoBanco()` (cada tabela esperava a
anterior). Como **todo evento de Realtime dispara um reload** (caminho `light`), isso deixava o painel
multi-segundos recarregando sob apontamentos frequentes.

**Correção (prefetch):** logo após o `Promise.all` das tabelas grandes, dispara **em paralelo** as três
leituras independentes pesadas e as consome mais abaixo nos MESMOS pontos:
```
var _pProdutos = supabaseClient.from('produtos').select('codigo_pa,materia_prima_id,substrato').then(function(r){return r;});
var _pOrdens   = lerTabelaCompleta('ordens','id,pedido,item',['pedido','item']);
var _pOps      = lerTabelaCompleta('ordem_operacoes','*',['ordem_id','etapa_idx']);
```
Depois `var rpp=await _pProdutos;` (mapa MP→PA) e `var aOrd=await _pOrdens; var aOps=await _pOps;` (camada
de apontamento). **Mesmas queries, mesmos resultados, mesmos pontos de consumo** — só deixa os round-trips
em voo ao mesmo tempo. O `.then(r=>r)` força o builder lazy do supabase-js a disparar na hora. Diff total:
**+8 linhas (bloco) + 3 linhas de consumo trocadas**, nada mais. Combina com o coalescedor da §22 (que já
evita empilhar reloads sob rajada): a §22 reduz o **número** de reloads; a §30 reduz o **custo de cada** reload.

### Medições (reais × estimativa)
- **Reais** (smoke logado como gestor, homologação, no navegador, antes/depois):
  reload **light** (caminho do Realtime) p50 **2141 → 1294 ms (−40%)**; reload **completo** 2426 → 1539 ms
  (−37%); carga inicial (login→painel) 2079 → 1824 ms. 0 requisições duplicadas, 0 erro de console, 17/17
  abas ok, 2 reloads concorrentes sem corromper estado (sem condição de corrida).
- **Estimativa:** o escalonamento por **volume de dados** não é medido (homolog tem poucas linhas) — o ganho
  tende a ser **maior** em produção. **Não medidos em escala de produção:** custo de DOM do `renderPainel` e
  o `select('*')` de `ordem_operacoes` (estreitar colunas é ganho futuro de médio esforço).

### Validação
- **Camada B** 53/53. **Smoke E2E de leitura** novo (gestor, homolog): `tests/e2e/specs/99_smoke_perf.spec.ts`
  (login real, tempos antes/depois da função real no navegador, detecção de requisições duplicadas, navegação
  por todas as abas, corrida de 2 reloads concorrentes). **Harness de carga** só-leitura: `tests/load/loadtest.mjs`
  (N clientes concorrentes contra homolog, guard anti-produção, sem segredos; 10→50 VUs, 0 erros, vazão linear —
  confirma que PostgREST/DB não é o gargalo nessa faixa). Ambos **só leem** (nenhuma escrita).
- **Deploy verificado por leitura (produção):** o `app.html` vivo difere do backup pré-deploy em **exatamente**
  o prefetch; `diff -w` contra o `a50aa4b` validado = 0; `config.js` **inalterado** (banco `bsfikg…` intacto);
  página de produção carrega sem erro de console. Teste **funcional logado em produção** não exercido (exigiria
  a senha real do usuário) — coberto pelo smoke logado em homolog com o mesmo código.

### Artefatos
- `app.html.backup-producao-79236cc` = bytes **exatos** da produção pré-deploy (rollback; republicar esse
  arquivo desfaz). Produção pré-deploy era idêntica ao `origin/main` (`79236cc`) e ao branch `3bdb35f`.
- **Recomendação registrada:** modularizar o `app.html` **não** é prioridade de estabilidade/desempenho (o
  gargalo era a cadeia de rede, resolvida localmente); é questão de manutenibilidade — adiar e, se feito, de
  forma incremental (extrair primeiro os módulos de cálculo puros, que os testes já isolam), sem reescrita.

## 31. Redesign premium do modal de Apontamentos (2026-12-07)

**Status: EM PRODUÇÃO (2026-12-07).** Commit **`2b31090`** na branch `feat/acoes-prioridade`; `app.html`
publicado em produção pelo usuário (upload manual) e **verificado por leitura** — o `app.html` vivo em
`daprint-rastreamento.vercel.app` passou a bater `sha256 05d5e27b…c592` (1.170.074 bytes, CRLF), exatamente
o commit do redesign. **Mudança 100% visual/UX**; `config.js`, banco, RPCs, cálculos, apontamentos, histórico,
permissões e regras de produção **intocados**.

**Regra central:** só mudou o HTML/CSS de saída e foram adicionados *builders* puros de apresentação que
consomem os **MESMOS** campos da op/evento já usados antes. Nenhuma alteração em `.rpc/.insert/.update/.delete`,
em `estimarEtapa`/`custoProduto`/cascata, nem em IDs/handlers — todo `onclick` removido foi readicionado
(verificado automaticamente no diff). Diff: **+242/−70 linhas, só em `app.html`**.

### O que mudou (apresentação)
- **CSS escopado** (bloco após `.ap-timer`, classes `.apx-*`): cabeçalho (`.apx-header`/`.apx-title`/`.apx-close`
  + slot de estorno `#ap-estorno-slot`), cards de etapa com **trilho colorido por status** (`.apx-s-prod/setup/
  parado/done`) e **badge pill** (verde produção / laranja setup / vermelho parado / cinza aguardando / verde
  finalizada), faixa de **5 indicadores** (`.apx-metrics`: setup/produção estimada, meta a rodar, líquido,
  velocidade), **barra de progresso** (`.apx-progress`), controles, histórico-timeline (`.apx-hist`/`.apx-tl*`
  com pontos/ícones) e acordeão da próxima etapa (`.apx-next`). Responsivo desktop/tablet/mobile (@media 720px).
- **Ícones = SVG inline** (§11): `apIcon(name)` + `AP_ICONS` (Lucide-style; play/stop/pause/plus/check/x/trash/
  timer/gauge/target/layers/cog/clockplus/message/unlock/history/chevron/setup). A fonte Tabler não carrega.
- **Cor de marca:** `--accent` (#C52E35) nos botões de ação (inclusive **Lançar**, antes neutro); verde/laranja/
  cinza nos estados. Estorno/Excluir último continuam **gestor-only** (injetados só p/ gestor, como antes).
- **`apRenderOp`/`apRender`/`apHistoricoHtml`/`apManualFormHtml`** reescritos **só na saída**; `abrirApontamento`
  limpa o slot de estorno ao abrir. Dados de `apHistorico(ev)` inalterados.

### Validação (antes de publicar)
- **Homologação, sessão autenticada** (OS fictícia 900003, projeto `jtbomdvnkilbsniatejs`): ciclo completo
  setup → produção → parada → lançamentos parciais → finalização → **reabertura** (→ aguardando, §26) como
  gestor; **sem duplicidade** de evento de setup no log; KPIs batendo com o modal (`v_operacao_kpi`); **operador**
  vê os controles de apontamento **sem** os botões de gestor (estorno / excluir último). Desktop + tablet fiéis
  ao mockup. OS 900003 **restaurada ao baseline** via a própria RPC `excluir_ultimo_apontamento` (LIFO, sem
  estorno integral nem exclusão de histórico). Gravações **só** na OS fictícia, registradas no
  `CHANGELOG_HOMOLOG.md` (scratchpad).
- **Testes Camada B 55/55.** Diff revisado (só apresentação).

### Deploy / rollback
- **Publicado por upload manual** (produção = upload do usuário, nunca merge na `main`). A `main` não mudou
  (`cbd2aee`); o redesign vive na `feat/acoes-prioridade`.
- **Backup de rollback:** `app.html.backup-producao-76f59e7` = bytes **exatos** da produção pré-deploy
  (`sha256 598153c4…9e26`, 1.155.344 bytes), idêntico ao pai do redesign (`76f59e7`/`a09faa1`). Republicar esse
  arquivo desfaz. Pós-deploy, o `app.html` vivo deve bater `05d5e27b…c592`.

## 32. Apontamento de produção em ROLOS (troqueladoras) (2026-12-07)

**Status: EM PRODUÇÃO (2026-12-07).** Migration `45_apontamento_rolo.sql` aplicada + `app.html` publicado
(verificado por leitura: `app.html` vivo = `sha256 e5762861…d905e9`). Branch `feat/acoes-prioridade`
(commits `db54898` base + `27c2411` rolos no histórico). Validado por testes Camada B; validação integrada
em homologação fica para quando o `45_` for aplicado lá.

**Problema:** nas **TROQUELADORAS** (grupo próprio: TROQUELADORA 1, TROQUELADORA 2, PULMÃO — **≠** do grupo
"CORTE BROTECH / VOREY") o operador conta a produção em **rolos**, não em metros. Um produto pode estar em
milheiro na ficha e o rolo ter, ex., 500 etiquetas.

**Decisão de baixo risco — "grava METROS, aponta ROLOS":** as ops do grupo são modo `fixo` → `unidade_est='m'`
(produção já é gravada em metros). Então **nada no modelo muda**: a conversão rolo→metros é feita no cliente
ANTES de inserir o `apontamento` (qtd em metros). Painel (metro linear), programação, KPIs, desperdício, m²,
cascata e **setup** (que segue em metros) ficam **intocados**. Flag **por grupo** (decisão do usuário).

**Banco (`45_`, aditiva, idempotente, sem RLS/função/trigger/view):** `produtos.etiquetas_por_rolo` (int,
fixo por produto, independe da UM) + `maquinas_grupos.aponta_rolo` (bool). Herdam as policies atuais
(SELECT authenticated; escrita `posso_editar()`/gestor).

**Fórmula (apropriação), idêntica à do `estimarEtapa`:**
`etiquetas = rolos × etiquetas_por_rolo + parcial` ; `metros = (etiquetas ÷ carreiras) × passo ÷ 1000`
(passo = alt+gap). Rolo parcial (quebra): campo **"etiq. parcial"** além dos **rolos cheios** (ex.: pedido
1.750, rolo de 500 → 3 rolos + 250). Mesma quantidade por rolo em cada carreira.

**Frontend (`app.html`) — só a ENTRADA da produção da troqueladora:**
- Globais/helpers (perto de `apUnidadeLabel`): `window._roloReady` (probe `'aponta_rolo' in MAQUINAS_GRUPOS_DB[0]`,
  no load, ~L1909), `AP_EPR` (carregado no `apCarregar` junto do `AP_PASSO`), `grupoApontaRolo`, `apRoloOn`,
  **`rolosParaEtiq`/`rolosParaMetros`** (puras, testadas) e o inverso **`metrosParaRolos`** (só exibição).
- Modal: em produção, se `apRoloOn(op) && AP_EPR>0`, os campos viram **Rolos + Etiq. parcial** com prévia ao
  vivo; `apProdQtd(opId)` devolve os **metros** convertidos e é usado em **TODOS** os caminhos — `apLancar`,
  `apFinalizarProducao`, `apParada` e **lançamento manual** (`apManualRegistrar`, com `apManualBlocoSel`
  alternando rolos[produção]/metros[setup]). Degrada p/ metros com aviso se o produto não tiver `etiquetas_por_rolo`.
- **Rolos no histórico/chips (`27c2411`):** `apRolosSuf(metros,op)` mostra **"(N rolos)"** (pode ser fração,
  ex. 3,5) ao lado dos metros — nos chips de trecho, no total "Produzido" (em produção/parado/finalizada) e nas
  linhas de produção/lançamento do histórico (`apHistoricoHtml`; busca a op em `AP_OPS` por `opId`). Setup fica só
  em metros. Fora do modo rolo não aparece nada (KPI popup não tem AP_EPR/op → sem sufixo).
- **Ficha:** campo **"Etiquetas por rolo"** nos Dados técnicos (gate `_roloReady`; `salvarFicha` grava).
  **Aba Máquinas:** toggle **"Apontar produção em rolo"** por grupo (`setParamGrupoBool(gi,'aponta_rolo',…)`).
- **Testes:** `tests/js/rolo.test.mjs` (Camada B) — conversão cheia/parcial, varredura contra oráculo, inverso
  exato, degradação (passo/epr 0), carreiras inválidas. Suíte 66/66. `FN_NAMES` em `load.mjs` ganhou as 3 funções.

**Limitações:** a conversão usa o `op.carreiras` atual; se mudar de carreiras no meio da rodada, fazer lançamento
separado (como já era com metros). Validação integrada em homologação pendente (precisa do `45_` aplicado lá).

## 33. Spinner de carregamento nas abas/modais (2026-12-07)

**Status: EM PRODUÇÃO (2026-12-07).** Só frontend (`app.html`, commit `4cdde1d` na `feat/acoes-prioridade`);
publicado (parte do mesmo `app.html` vivo `e5762861…`). Só **UX** — nenhum fluxo/consulta/cálculo muda.

Substitui os placeholders textuais **"Carregando…"** por um **spinner animado reutilizável** em todas as
abas/modais que fazem leitura (painel, entregas, KPIs, custo, margem, clientes, impostos, demandas, pendências,
listas, fichas, apontamento, config da OS, preços), p/ não dar sensação de sistema travado.
- CSS `.pcp-spin`/`.pcp-loading` (reaproveita o `@keyframes pcpspin` que já existia no overlay de import —
  `mostrarProgresso`); helper **`loadingHtml(msg)`** (perto de `fecharProgresso`).
- Os ~18 placeholders `Carregando…` passaram a usar `loadingHtml()` (ou markup inline com `.pcp-spin` nos
  wrappers com `id`/classe própria, como `kpi-os-ocorr`, modal-box e `ap-op`, preservando os ids).
- Testes Camada B 66/66 (não há novo cálculo); parse dos 4 scripts inline OK.

## 34. Total de M/L na impressão + seleção em lote no painel (2026-12-09)

**Status: EM PRODUÇÃO (2026-12-09).** Só frontend (`app.html`), sem schema/RLS.

- **Impressão da programação:** `totalPorUnidadeImpressao` passa a somar `mlExibido(r)` (mesmo M/L do painel,
  respeita Configurações da OS) em vez do M/L da planilha. Etapas em `un` saem à parte ("batidas/páginas").
- **Seleção em lote (gestor/editor):** caixa em cada item **sem apontamento ativo** em produção/carteira +
  "selecionar todos" por lista. Barra fixa: **Mover para máquina/sub** ou **Finalizar selecionados**
  (`loteGravar`: um único upsert em `overrides`, mesmos campos das ações individuais). Item que sai da tela
  por filtro sai da seleção. Reabrir continua individual.
- **Tempo:** coluna "Tempo rest." e total "na fila" usam `tempoExibido` (configuração da OS; velocidade da
  sub-máquina escolhida; sem ficha cai na planilha).
- **Observação impressa:** pendências abertas (como no painel), não mais `overrides.obs`.
- **Limitações aceitas pelo usuário:** a barra do painel soma batidas como m/l; item com várias parcelas repete a estimativa da OS em cada linha.

## 35. Painel — um cabeçalho por grupo de máquina (2026-12-09)

**Status: EM PRODUÇÃO (2026-12-09).** Só frontend. Grupo com sub-máquinas = **uma tabela** (`tabelaSubsHtml`): cabeçalho único e, por sub-máquina,
um `<tbody>` aberto pela faixa `sub-band` (vermelho claro, cores do logo) com itens, tempo e m/l. Checkbox do
cabeçalho seleciona o grupo; o da faixa, só a sub-máquina.

## 36. Três ajustes: sub-máquina por operador, manual só gestor/editor, Lançar obrigatório (2026-12-22)

**Status: EM PRODUÇÃO (2026-12-22).** `46_`/`47_` aplicadas (homolog validado; produção publicada pelo
usuário) e `app.html` publicado. Validação em homologação: schema confirmado, RPC rejeita operador / libera
gestor, E2E de leitura 8/8, Camada B 74/74. Não toca produção/apontamento legados; aditivo e com degradação
graciosa. **Correções pós-publicação no mesmo dia — ver "Correções" ao final desta seção.**

### Ajuste 1 — sub-máquina específica por operador (migration `47_operador_submaquina.sql`)
O operador (`visualizador_maquina`) pode ter uma **sub-máquina específica por grupo**. Sem sub indicada p/ um
grupo = **vê o grupo inteiro** (comportamento antigo, inclusive todas as sub-máquinas). Com sub indicada = vê
**só** os itens já atribuídos àquela sub (**opção B**, trava "dura" na exibição; a atribuição da sub é feita
pelo gestor/editor, como hoje).
- **Banco (`47_`, idempotente):** coluna `profiles.submaquinas_permitidas jsonb default '{}'` (mapa
  `grupo → sub`; `{}` = sem restrição). `listar_usuarios()` **recriada** (DROP+CREATE, pois o `RETURNS TABLE`
  é parte do tipo de retorno) para devolver a coluna nova. **Sem mudança de RLS:** a leitura do operador
  segue por GRUPO (`minhas_maquinas()` continua devolvendo `maquinas_permitidas`); o recorte por sub-máquina
  é aplicado **só na exibição do painel** (defesa: o operador só enxerga/abre os itens da sub dele). Rollback:
  `47_..._rollback.sql`.
- **Frontend:** probe `window._subMaqReady` (= coluna existe, no load do PERFIL; `select('*')` traz a coluna).
  No **modal de Edição de usuário** (`ueRenderSubs`), p/ cada grupo selecionado que tenha sub-máquinas, um
  select "Todas as máquinas do grupo" (default) ou uma sub específica; grava o mapa em `profiles`
  (`salvarUsuarioEdit`, gate `_subMaqReady`). O **filtro do painel do operador** (em `renderPainel`) passou a,
  além de recortar por grupo, filtrar `r.sub===subFixa` quando há sub indicada (`r.sub` = `ae.filas[0].maquina`
  do apontamento ou `ov.sub` do override). **Limitação:** a **criação** de usuário passa pela Edge Function
  `gerenciar-usuarios` (não mexida) — a sub-máquina é definida depois, no modal de Edição.

### Ajuste 2 — lançamento manual só gestor/editor (migration `46_apontamento_manual_gestor.sql`)
Antes a RPC `apontamento_manual` permitia ao **operador** lançar na própria máquina (limite 30 dias). Agora é
**exclusivo de gestor/editor**.
- **Banco (`46_`, `create or replace`):** `apontamento_manual` rejeita quem não é `posso_editar()`
  (`raise exception`); removidas as ramificações de operador (limite fixo 365 dias; operador pode ser indicado
  pelo gestor/editor). Mesma assinatura, mesma gravação de blocos, mesmo re-snapshot de velocidade. Rollback:
  `46_..._rollback.sql` (restaura a regra anterior).
- **Frontend:** `podeManual` (em `apRenderOp`) passou a exigir `window._podeEditar` — o operador não vê mais o
  botão "Lançamento manual". A barreira real é a RPC.

### Ajuste 3 — botão "Lançar" obrigatório p/ quantidade (só frontend)
A quantidade (produção e setup) entra **exclusivamente pelo botão "Lançar"**. **Reverte** o atalho antigo
(§15/§31) em que Finalizar/Parada "aproveitavam a metragem ainda digitada no campo".
- `apParada`/`apFinalizarProducao` e `apSetupParada`/`apFinalizarSetup` **não consomem** mais o campo; se
  houver valor digitado e **não lançado**, **bloqueiam** com aviso p/ clicar em "Lançar" antes (não perde o
  valor silenciosamente). Mantida a confirmação de "ZERADA" (produção/setup sem lançamento — caso estoque).
- **Setup:** removido o campo "final (opc.)" (`ap-qs-`) do render; o acerto entra só pelos trechos (`ap-sl-` +
  "Lançar") e `apFinalizarSetup` soma só os trechos **lançados**. Assim o setup fica igual à produção.

### Correções pós-publicação (2026-12-22) — só frontend
Dois pontos observados pelo usuário após publicar, ambos ligados ao **operador fixado numa sub-máquina**:
- **Select de máquina no apontamento travava na sub do operador:** no estado `aguardando`, o operador
  com sub fixada ainda podia escolher outra máquina. Agora o select (`ap-maq-`) lista **só a sub dele**
  (helper `apSubFixaOperador(grupo)`), pré-selecionada; gestor/editor seguem escolhendo livremente.
- **Contador de "Em produção" do operador contava o grupo todo:** `renderStats` contava de `ITENS`
  (tudo que o operador lê por RLS = grupo), ignorando a sub. Criado o predicado único
  **`itemVisivelOperador(r)`** (grupo permitido + sub fixada) usado **tanto no `renderStats` quanto no
  filtro do painel** (antes o filtro do painel tinha a lógica embutida; agora é fonte única). Camada B 74/74.

### Consolidar pedidos numa única produção (lote) — FASE 1 construída (2026-12-27)
Decidido seguir pela **opção 1 (lote de produção)**. Desenho completo e aprovado em
`CONSOLIDACAO-PRODUCAO-DESENHO.md` (7 decisões travadas). Decisões-chave: consolida itens de **mesma MP,
mesma largura e MESMO PASSO**; **apropriação "somar e distribuir nas carreiras"** (o item pode ocupar >1
carreira; metros da teia = o item mais apertado; sobra = sobreprodução do menor); **consolidação POR FASE**
(ao finalizar a etapa os itens voltam a individuais; remonta na fase seguinte); **montagem:** digital →
operador (flag `maquinas_grupos.operador_monta_lote`) + gestor/editor; demais grupos → só gestor/editor.

**Fase 1 (modelo + montagem, SEM apontamento) — construída na branch, NÃO aplicada/publicada:**
- **`48_producao_lotes.sql`** (+ rollback): tabelas `producao_lotes`/`lote_itens`, colunas
  `ordem_operacoes.lote_id`/`lote_lider` (nullable → `NULL` = fluxo de hoje, intocado), flag
  `maquinas_grupos.operador_monta_lote` (começa DESLIGADA em todos os grupos — sem seed automático;
  gestor liga pelo toggle "Operador pode montar lote" na aba Máquinas), RLS, e RPCs SECURITY DEFINER
  `montar_lote`/`cancelar_lote`/`remover_item_lote` (autz própria: operador só no grupo com a flag).
  Idempotente. **Não re-estima ops nem aponta** (fase 2 fará isso).
- **`app.html`:** botão **"Rodar junto"** na barra de seleção do painel (§34), popup de montagem (largura,
  carreiras total, distribuição sugerida ∝ qtd e editável, sobra por item visível), validação de
  compatibilidade (mesma MP + passo + grupo + etapa aguardando + em metros), chama `montar_lote`. Badge 🔗
  **clicável** no item em lote → popup **"Gerenciar lote"** (`rjGerenciar`): remover item (`remover_item_lote`)
  ou desfazer o lote inteiro (`cancelar_lote`) — decisão 7.7 (antes do setup livre; depois só gestor; a RPC é a
  barreira real). Probe `window._loteReady`. Puras `loteDistribuiCarreiras`/`loteMetros`/`loteApropria`.
- **Testes:** `tests/js/lote.test.mjs` (Camada B, 10) cobre a apropriação (exemplo 214/3 carreiras, sobra,
  arredondamento, N<itens, zero) e `rjElegivel`/`rjGrupoOperadorMonta`. Suíte **93/93**; 4 scripts inline parseiam.
- **VALIDADO em homologação (2026-12-27):** `48_` aplicado em homolog + seed de 3 itens compatíveis
  (`seed_lote_homolog.sql`, fora do Git, grupo `HOMOLOG-IMP`). Gestor **montou um lote** de 3 itens pela tela
  (RPC `montar_lote` OK), o badge **🔗 clicável** apareceu nos 3, o popup **Gerenciar lote** (remover/desfazer)
  abre, e a **caixa de seleção some** no item já em lote (correto: item em lote não é oferecido p/ "Rodar junto"
  nem p/ Mover/Finalizar §34; gerencia-se pelo 🔗). **Produção: nada aplicado nem publicado.**
- **Correções pós-revisão (2026-12-27):** (1) **fail-open** — a trava "depois de iniciado só gestor" dependia de
  `producao_lotes.status` (que só muda na fase 2); agora `cancelar_lote`/`remover_item_lote` (no `48_`) travam as
  ops e recusam o não-gestor se **alguma op-membro já saiu de `aguardando`**, e a UI (`rjGerenciar`) deriva
  `iniciado` do estado real das ops. **Reaplicar o `48_` em homolog** (idempotente). (2) **badge não aparecia** —
  `processarTudo` remontava `r.opAtual` sem `loteId` e `mkEntry` não copiava `lote_id`/`lote_lider`; corrigido.
- **Fase 2 construída (2026-12-27) — branch, NÃO aplicada/publicada:** apontamento do lote conduzido pela
  op **líder**; membros não apontam sozinhos. **`49_producao_lotes_apontamento.sql`** (+ rollback): RPC
  `finalizar_lote(p_lote)` SECURITY DEFINER (gate gestor/editor OU operador do grupo com `operador_monta_lote`;
  idempotente) — fecha a produção real na líder (`prod_fim` + `status_operacao_log`) e, para cada membro, grava
  `lancamento` (metros da teia) + `prod_fim` **sem `prod_inicio`** (tempo de produção 0 → não duplica tempo de
  máquina), recalcula status e marca `producao_lotes.status='finalizado'`. Usa a GUC `app.apont_manual='1'`
  (padrão do `apontamento_manual`); **NÃO** altera `aplicar_apontamento`/`status_operacao_log` nem o fluxo fora de
  lote. `app.html`: item **líder** mostra "Apontamento do lote" e, em produção, **"Finalizar lote"** (`apFinalizarLote`
  → RPC, mesmas travas de metragem/zerada do Finalizar normal) + banner; item **membro** no painel mostra "🔗 em
  lote" (sem botão) e no modal um aviso "conduzido pela líder". Decisões 10.1–10.4 (§desenho). Suíte 93/93.
  **Lançamento manual na líder (2026-12-27):** o `apManualRegistrar`, após um bloco de **produção** na op
  **líder** de um lote, pergunta "Finalizar o LOTE inteiro?" e chama `finalizar_lote` (o manual fecha só a op da
  líder; sem isso os membros ficavam abertos e o painel "quebrava" — líder avança sozinha, sobra 'lote de N-1').
  **`finalizar_lote` ficou resiliente:** NÃO retorna cedo quando `producao_lotes.status='finalizado'` — os guards
  por-op garantem a idempotência e uma nova chamada fecha **membros atrasados** (antes, uma líder fechada por fora
  deixava os membros presos). **Reaplicar o `49_` em homolog.**
  **Pendente:** validar em homolog com o seed (aplicar `49_`); a **cadeia parcial para membros** (abrir a próxima
  fase de cada membro já ao lançar, antes de finalizar) ficou de fora — hoje os membros avançam **ao finalizar o
  lote** (cada op membro → finalizada → próxima fase individual). **Produção: nada aplicado nem publicado.**
- **Linha combinada do lote no painel (2026-12-27, só frontend):** um lote de ≥2 itens vira **UMA linha** com os
  itens empilhados por coluna (pedido-item, cliente, produto, entrega, saldo, M/L) e colunas de nível-lote uma vez
  (MP, status "… · lote de N", máquina, tempo), com **um** "Apontamento do lote" + **um** "Ações". Funções
  `mapLinhasPainel`/`linhaLoteHtml`/`abrirAcoesLote` (painel) e `mapLinhasImpressao`/`linhaLoteImpressaoHtml`
  (impressão/PDF). Para os membros ficarem na mesma fila, o `renderPainel` faz os membros **herdarem a
  sub-máquina/grupo da líder** (visual; não grava). "Ações" do lote abre submenu por item (reusa `abrirAcoes`) +
  Gerenciar lote (`rjGerenciar`). **M/L do lote = a TEIA (um valor só), não a soma** — os itens rodam juntos
  numa passada. A teia vem das **carreiras do LOTE** (não da estimativa individual por ficha): mapa
  **`LOTE_TEIA[lote_id]`** = maior necessidade entre as carreiras do lote (`lote_itens.carreiras_item` +
  `qtd_est`[=out] + `producao_lotes.passo_mm`, carregados no `recarregarDoBanco`); helpers **`loteTeiaML`**
  (`L × fator_desperdício_líder + setup_líder`) e **`loteTeiaHoras`** (escala o tempo do líder por `L×wf/rodar`).
  Sem isso o painel mostrava a estimativa de 1 carreira (ex.: 99 m em vez de 33 m quando montado em 6 carreiras),
  e "seco" (sem setup/desperdício). **Reversível — NÃO re-estima a op nem altera o `48_`/`montar_lote`** (só lê a
  `lote_itens`); degrada p/ o maior `mlExibido` se as tabelas do lote não existirem. O total da barra de carga/
  impressão conta o lote **uma vez** por `loteTeiaML`/`loteTeiaHoras` (`cargaFila` + `totalPorUnidadeImpressao`);
  o **saldo** por item continua somando (pedidos distintos). Suíte 93/93.
- **Fase 3 construída (2026-12-27) — branch, NÃO aplicada/publicada; SÓ FRONTEND (sem migration):** KPI/custo/margem
  do lote por **APROPRIAÇÃO** (decisão do usuário: no lote os itens rodam JUNTOS a mesma passada). Regra:
  (1) **REAL** (tempo de máquina + metros rodados) = o MESMO para cada item = o do **líder** — os três mostram os
  15 min e os 35 m (NÃO divide); (2) **ESTIMADO** reapropriado às **carreiras do LOTE** (metros ∝ 1/carreiras): item
  de 1000 et em 1 carreira estima 33 m; em 2 carreiras, metade — assim rodado × estimado compara cada item com o
  plano NAS carreiras do lote. Setup e velocidade não escalam com carreiras. Helper **puro** `kpiLoteApropriar(ops,
  loteByOp, liderByLote, loteCarrByOp, fichaCarrByOp)` reescreve as ops do lote "na fonte" (como a §37) e marca
  `_lote`/`_loteLider`. **Totais (cards, por máquina, por operador, m², OEE, gráficos) contam a passada UMA vez**
  (dedupe pelo líder: `rowsA=rows.filter(!_loteMembro)` no `renderKpiTabelas` e `renderKpiOperador`); a **tabela por
  OS** segue com todos (cada OS = 15 min / 35 m). **Atribuição do membro (2026-12-28):** `kpiLoteApropriar`
  copia `operador_id`/`maquina`/datas do líder p/ os membros — o `finalizar_lote` grava os eventos do membro
  **sem** operador/máquina/`prod_inicio`, então sem isso o membro ficava órfão e sumia das visões por operador
  (tela e **PDF operador**). O **PDF operador** (`pdfRelatorioOperador`) passou a **deduplicar os totais** (cards/
  comparativo/velocidade pela passada do líder, via `_lm`) e manter as **3 OS na lista** "Ordens produzidas".
  Mapas globais no `recarregarDoBanco` junto do `LOTE_TEIA`:
  **`LOTE_OF_OP[op]`** (op→lote), **`LOTE_LIDER_OP[lote]`** (lote→op líder), **`LOTE_CARR[op]`** (carreiras do lote),
  **`OP_CARR[op]`** (carreiras de ficha, de `ordem_operacoes` — a view `v_operacao_kpi` NÃO tem `carreiras`). Ligado
  em `renderKPIs` (após a correção live §37) **só no KPI de desempenho**. Testes
  `tests/js/lote_kpi.test.mjs`. **CUSTO/MARGEM real = APROPRIAÇÃO por carreiras (2026-12-28, ver abaixo).**
  **Limitação remanescente:** margem por faturamento parcial segue a pendência da §19.
  **Produção: nada aplicado nem publicado.**
- **Fase 3 — custo/margem do lote APROPRIADO por carreiras (2026-12-28, branch, SÓ FRONTEND):** modelo final
  validado com o usuário. A passada é COMPARTILHADA; a soma dos itens do lote = **1 passada**. O **CUSTO real** de
  cada item do lote é montado do **LÍDER** (`custoRealOSLote`):
  - **Clichê = por produto, nas CARREIRAS DO LOTE** (`carreiras_item`, não as da ficha) → a área cresce com as
    carreiras; **NÃO rateia**. Corrige o bug de clichês iguais p/ 1 e 3 carreiras.
  - **Setup (tempo + metros), tempo de produção, substrato, demais materiais e faca/zinco = RATEADOS** por
    `f_i = carreiras_item ÷ Σ carreiras` (soma das N OS = 1 passada, sem cobrar N×).
  - **Metros de PRODUÇÃO exibidos = a TEIA**; metros de setup e tempos aparecem como fatia.
  - **Substrato vem da TEIA DO LOTE** (`producao_lotes.largura_mm` + MP do lote), não da ficha (cujo
    `larg_substrato` não reflete as carreiras do lote): `m² da fatia = f_i × metros_teia × largura_lote/1000`.
  Helper **puro** `loteCustoReal(lider, fi, largMm, mpValor, mpIcms)` + `custoRealOSLote` (monta as linhas; reusa
  `custoProduto` com `carreiras=carrItem` p/ o clichê). `custoRealOS` ganhou o param opcional `lote`;
  `mrCarregar`/`mrDetalhe` montam o contexto por OS (de `LOTE_OF_OP`/`LOTE_LIDER_OP`/`LOTE_FRAC`/`LOTE_CARR`/
  `LOTE_INFO` + a MP do substrato do lote). O **KPI de desempenho** segue por `kpiLoteApropriar`; o **popup de KPI
  por OS** usa custo **estimado**, logo não muda. Mapas novos no `recarregarDoBanco`: **`LOTE_FRAC[op]`** e
  **`LOTE_INFO[lote]`** (passo/largura/carreiras/substrato_mp_id). **Exemplo validado (seed A/B/C, teia 35 m / 10
  min, R$100/h, 660 mm, substrato R$2/m²):** máquina 2,78/5,56/8,33 (Σ=16,67 = 1 passada); substrato
  7,70/15,40/23,10 (Σ=46,20 = 1 teia); clichê 15,47/26,18/38,08 (por produto, não soma). Testes
  `tests/js/lote_kpi.test.mjs` (`loteCustoReal`). Suíte **104/104**. **Limitações:** OS de lote com **mais de uma
  fase** — hoje o custo real cobre a fase do lote; fases individuais posteriores precisariam somar o caminho normal
  (seed e caso atual = 1 fase). Ribbon/stamping (por etiqueta) seguem rateados por `f_i`. **Produção: nada aplicado
  nem publicado.**

### Modo "MESMO PRODUTO" (`50_`) + 2 correções (2026-12-29) — branch, NÃO aplicado/publicado; validado em homolog
Segunda forma de "Rodar junto", para **2+ pedidos do MESMO produto** (ex.: dois PA003347 com datas distintas) numa
**única corrida, 1 setup**. Difere da apropriação (produtos diferentes dividindo a teia em carreiras disjuntas):
aqui todos compartilham **as mesmas carreiras da ficha**, **soma-se a quantidade** e **divide-se a saída por pedido**.
- **`50_lote_mesmo_produto.sql`** (+ rollback; idempotente): coluna `producao_lotes.modo text default 'apropriacao'`
  (check `in ('apropriacao','mesmo_produto')`) + RPC **`montar_lote_mesmo_produto`** SECURITY DEFINER (mesma autz do
  `montar_lote`; valida ≥2 ops, MESMO `produto_codigo`, status aguardando, sem lote; líder = maior qtd; grava
  `carreiras_item = p_carreiras` p/ todos). **NÃO** altera `montar_lote`/`finalizar_lote`/`cancelar_lote`/
  `remover_item_lote` (o `finalizar_lote` é agnóstico de modo). Probe `window._loteMesmoReady` (degrada p/ apropriação
  sem o `50_`). Front: `rjAbrir` detecta mesmo produto (todos os itens com o mesmo PA) e abre `rjRenderMesmo`/
  `rjPintaMesmo`/`rjConfirmarMesmo` (teia = Σqtd×passo/carreiras). Mapas no `recarregarDoBanco`: `LOTE_FRAC[op]=qtd_i/Σqtd`,
  `LOTE_ESCALA[op]=Σqtd/qtd_i`, `LOTE_INFO[lote].modo`.
- **KPI do mesmo-produto = RATEIO por QUANTIDADE** (decisão do usuário 2026-12-29): no `kpiLoteApropriar`, quando há
  `escalaByOp` (mesmo produto), cada OS recebe a **sua fatia** do real (`frac = 1/escala = qtd_i/Σqtd`) e mantém o
  **estimado próprio** (não escala) — ex.: 990201 (⅓) 33 est / 33,33 real; 990202 (⅔) 66 / 66,67. Como as fatias
  **somam a passada**, marca **`_loteRateado`** e os pontos de dedupe (`_loteMembro`/`_lm`/`rowsA`) passam a
  **não** excluí-los (`&&!o._loteRateado`), então os TOTAIS (cards, por máquina/operador, m², OEE) ficam intactos — só
  muda o split por OS, igual ao custo (`custoRealOSLote` já rateia por `LOTE_FRAC`). O modo **apropriação** (produtos
  diferentes) segue como antes: passada inteira p/ cada + estimado escalado às carreiras + dedupe pelo líder.
  Snapshot do real do líder (`L`) antes do loop evita corromper os membros quando o próprio líder é rateado.
- **Painel — linha do lote (`linhaLoteHtml`), 2 correções:** (1) **M/L Rest.** passou a ser calculado (teia −
  produzido na teia; em aguardando = a teia inteira) em vez de `—` fixo; (2) **select de sub-máquina** volta na
  coluna Máquina quando o lote está **aguardando** (gestor/editor) — `onchange=atribuirMaquina(opLíder, sub)` move a
  máquina do LÍDER (membros herdam na re-renderização). Vale p/ os DOIS modos de lote.
- **BUG do "Mover para a máquina" em lote (corrigido):** selecionar itens **com apontamento ON** e "Mover para a
  máquina" não efetivava (só gravava `overrides`, ignorado p/ itens de apontamento). `loteMover`/`lotePlanoMover`
  passam a rotear os itens com apontamento (cuja etapa atual é no grupo de destino) via **`atribuirMaquina`** (grava
  `ordem_operacoes.maquina`), exigindo a sub-máquina escolhida; itens sem apontamento seguem por `overrides`; itens
  com apontamento em OUTRO grupo são avisados (troca de grupo é roteiro). `atribuirMaquina` ganhou 3º arg `skipReload`.
- **Testes:** `tests/js/lote_mesmo_produto.test.mjs` (KPI rateado) e `tests/js/lote_mover.test.mjs` (`lotePlanoMover`).
  Suíte **116/116**. Validado logado em HOMOLOGAÇÃO (montagem teia 99 m/1 setup; apontamento com membro sem tempo
  duplicado; `finalizar_lote` → ambos p/ faturamento; KPI distribuído 33,33/66,67; painel M/L Rest. + select).
- **Nota de sincronização:** a leitura dos bancos mostrou que a **produção já tem o `48_`** (`producao_lotes` +
  `montar_lote`) — o texto "Produção: nada aplicado" das subseções acima está **desatualizado**; só o `49_`/`50_` e o
  `app.html` do lote seguem fora de produção. Reconciliar quando for publicar.
- **Endurecimento de segurança do `50_` (revisão automática, 2026-12-29):** `montar_lote_mesmo_produto` ganhou
  (a) **fail-closed** na autz do operador (`not coalesce(grupo_na_minha_maquina(p_grupo) and v_opmonta, false)`);
  (b) **rejeição de produto nulo** (sem ficha) e **1ª iteração pelo contador `v_n`** (não pela nulidade de `v_pa0`);
  (c) **rejeição de qtd nula/≤0/NaN**. Comportamento p/ entradas válidas **inalterado**. **`50_` endurecido EM PRODUÇÃO
  (2026-12-29)** — o usuário havia aplicado a versão antiga do `50_`; reaplicou a endurecida e confirmei por leitura os 3
  marcadores (fail_closed/rejeita_produto_nulo/rejeita_qtd) vivos na função de produção. **Limitação aceita:** a qtd de
  rateio é **etiquetas** calculadas no cliente (não coluna de `ordem_operacoes`), então não é derivada no servidor —
  quem já pode montar o lote pode distorcer só o split/KPI do **próprio** lote (não a produção nem autz).
- **Correção de raiz `grupo_na_minha_maquina` (`51_`, 2026-12-29) — entregue, NÃO aplicada:** a função
  (`select p_grupo = any(minhas_maquinas())`) pode retornar **NULL** só em anomalia de dado (`maquinas_permitidas` com
  elemento NULL, ou `p_grupo` NULL) — operador SEM máquinas já dá `any('{}')` = **false** (fail-closed). Nesse caso NULL,
  o padrão `if not (grupo_na_minha_maquina(...) and v_opmonta)` das RPCs irmãs `montar_lote`/`cancelar_lote`/
  `remover_item_lote` (`48_`) e `finalizar_lote` (`49_`) deixa passar (fail-open); nas policies RLS o NULL já é
  restritivo. **`51_grupo_na_minha_maquina_failclosed.sql`** (+rollback): `create or replace` de 1 linha
  `select coalesce(p_grupo = any(public.minhas_maquinas()), false)` — idempotente, só muda NULL→false (dados normais
  inalterados), fecha as 4 RPCs de uma vez. Risco real baixo (exige array com NULL **e** a flag `operador_monta_lote`
  ligada, que nasce desligada). Aplicar em produção/homolog quando o usuário autorizar; a RPC do mesmo-produto já está
  blindada no ponto de chamada pelo `50_`.

## 37. KPIs — tempo "em andamento" nos cards Tempo rodando e Paradas (período Hoje) (2026-12-22)

**Status: EM PRODUÇÃO (2026-12-22).** `app.html` publicado pelo usuário (upload manual) e validado. Só
frontend; **sem schema** — a view `v_operacao_kpi`/`dur_apont` fica **intacta** no banco. Camada B 83/83
(+9 novos); E2E de leitura (guard/login/KPIs gestor+operador) 7/7. Commits `2691e7d` (1ª versão) →
`5629077` (correção do negativo por log) → `eca46e8` (correção na fonte p/ as tabelas).

**Problema:** o card **Tempo rodando** (e **Paradas**) só refletia blocos FECHADOS — `dur_apont` casa
`inicio↔fim` (INNER JOIN), então produção/parada em curso não entrava até finalizar. O usuário quer que, no
período **Hoje**, o painel reflita o que está acontecendo AGORA.

**Bug achado na 1ª versão (corrigido):** para uma OS com produção **ainda aberta** (sem `prod_fim`) e com uma
**parada fechada** no meio, a view dá `prod_real_min = dur(prod_inicio,prod_fim)=0 − dur(paradas fechadas)` =
**NEGATIVO**. A 1ª versão (âncora + delta do segmento atual) não corrigia esse buraco → o card ficava **negativo
e diminuía** quando o operador fechava uma parada. (Caso real: OS 11869-1 na NACBRAS.)

**Decisão (caminho 2, escopado) + correção:** no período **"Hoje"** (`kpi-periodo` value `'0'`), para os itens
com **produção ainda aberta** o tempo (setup/produção/parada) é calculado **direto do LOG de eventos até agora**
(sempre ≥0) e **substitui** os minutos da view **desses itens** nos cards **Tempo rodando** e **Paradas** (e no
que deriva deles: %, Aproveitamento de tempo, Desvio produção — este fica até **mais** correto). Metros, desp. e
estimativas seguem da view. **Guarda de 12h:** se o SEGMENTO aberto atual tiver mais de 12h, ele **não** é somado
(finalização esquecida não infla). A view e os demais KPIs não mudam; fora de "Hoje" nada muda.

**Implementação (funções `kpi*Live*`, perto de `renderKPIs`):**
- `kpiLiveBuckets(events, nowMs)` (PURA, testada): percorre o log (espelha `aplicar_apontamento`:
  setup/prod/parada/reabertura; ignora lancamento/setup_lancamento/observacao/validada) e **acumula minutos por
  fase** (setup/prod/parada) fechando o estado aberto em `nowMs`. Devolve `{aberto,setupMin,prodMin,parMin}`.
  Guarda de 12h no segmento aberto. Robusto a status defasado (deduz do próprio log).
- `kpiCarregarLive()` (em `renderKPIs`, após `KPI_OPS`): 1 query a `apontamentos` dos candidatos (status aberto),
  converte `ts`→ms e guarda em `window._kpiLive[opId]={events:[…]}` **só** os que o log diz abertos AGORA.
  Degrada em silêncio (try/catch).
- **Correção NA FONTE (conserta todas as tabelas, 2026-12-22):** logo após `kpiCarregarLive`, `renderKPIs`
  sobrescreve em **`KPI_OPS`** o `setup_real_min`/`prod_real_min`/`parada_min` dos itens abertos pelos buckets do
  log (`kpiLiveBuckets`, até agora). Como `rows`/popup/PDF reusam os MESMOS objetos de `KPI_OPS`, isso conserta
  de uma vez **Desempenho por máquina**, **por operador**, **por OS**, o **popup** e o **PDF** (antes mostravam o
  `prod_real_min` negativo — ex.: "produção real" exibindo o tempo parado). Vale em **todos os períodos** (um
  negativo nunca é correto). Também torna **OEE/Performance** coerentes (deixam de usar o denominador negativo).
- `kpiLiveSomaLog(opIds, nowMs)` (PURA, testada): soma os buckets de log dos itens abertos até `nowMs`.
- `renderKpiTabelas`: se "Hoje", **pula** `setup_real_min/prod_real_min/parada_min` da view para os itens abertos
  (`_aberto(o)`) e **soma** `kpiLiveSomaLog` no lugar → entra em `rodando`, `sProd` (logo `desvio`), `sPar`, `%` e
  aproveitamento. Rótulo nos cards: "· +Xh em andamento". `kpiCard` ganhou `liveKey` (data-attrs
  `data-livekey`/`data-livefoot`) p/ o patch do tick.
- `kpiLiveTick()` + `setInterval(…,30000)` (1×): a cada 30s, só com a aba KPIs montada e período "Hoje",
  **recalcula o log** dos itens abertos (eventos fixos, `agora` cresce) e faz **patch só dos 2 cards** (não
  re-renderiza — não recolhe expansões). `ctx.base*` guarda a parte NÃO-aberta; o tick soma o log por cima.
- Ajuda (`KPI_EXPLICA.c_tempo`/`c_paradas`) atualizada explicando o em-andamento e a guarda de 12h.

**Escopo/limitações:** só a **visão do gestor/editor** (`renderKpiTabelas`); a **visão pessoal do operador**
(`renderKpiOperador`) não recebeu o live nos cards. O **tick** (crescer sozinho) é só dos 2 cards do topo em
"Hoje"; as tabelas/popup/PDF usam a correção-na-fonte (valor real como no carregamento, em qualquer período). Os eventos são buscados na
carga da aba e o tick só recalcula com `agora`; uma OS finalizada/aberta por outro usuário entre cargas só é
relida ao **reabrir a aba / Atualizar** (a aba KPIs não é realtime) — a guarda de 12h limita a defasagem.
**Testes:** `tests/js/kpi_live.test.mjs` (9 — buckets por log, caso da produção aberta com parada [sem negativo],
setup/parado/>12h/reabertura, somaLog); `load.mjs` ganhou `kpiLiveBuckets`/`kpiLiveSomaLog` em `FN_NAMES` +
globais `Date`/`window`.

## 38. Modularização do `app.html` via build (2026-12-29) — branch, NÃO publicado

**Status:** branch `feat/acoes-prioridade`; **só muda a estrutura do código-fonte, NÃO o artefato publicado.**
O `app.html` gerado é **byte-a-byte idêntico** ao anterior (provado no commit; `git diff app.html` vazio). Deploy
segue manual e single-file. Testes: Camada B 116/116, render 6/6.

**O que mudou (fase 1 — fundação):** o maior `<script>` inline do `app.html` (o app principal, ~578 KB / 7.636
linhas) foi extraído para **`src/app.main.js`**. O resto do HTML/CSS/scripts pequenos virou o template
**`app.shell.html`**, com um marcador `/*__INJECT_APP_MAIN__*/` no lugar do script. **`tools/build.mjs`** reinjeta
`src/app.main.js` no marcador e escreve o `app.html`.

**FLUXO NOVO (IMPORTANTE):** com o build ativo, **edite `src/app.main.js`** (ou `app.shell.html` p/ o HTML/CSS/
scripts pequenos: tema, telemetria §6, config), **nunca o `app.html` direto** — ele é **GERADO** e seria
sobrescrito. Depois rode `node tools/build.mjs` p/ regenerar. O `app.html` continua **versionado** (preview, testes
via `extract.mjs` e deploy leem ele). Antes de publicar: `node tools/build.mjs --check` (falha se o `app.html`
estiver fora de sincronia com o `src/`).

**Comandos:** `node tools/build.mjs` (gera) · `node tools/build.mjs --check` (valida sincronia, p/ CI/pré-deploy).

**Próximo (fase 2, incremental, baixo risco):** fatiar `src/app.main.js` em módulos de domínio (cálculo/KPI/painel/
lote/custo…) em arquivos `src/*.js` que o build concatena **na ordem** dentro do mesmo `<script>` (escopo
preservado). Cada split é só reparticionamento de bytes → mantém o `app.html` idêntico; extrair primeiro os módulos
de cálculo puros que os testes já isolam (`load.mjs`). Sem reescrita.

**Não versionar:** `node_modules` da camada de testes de render (`tests/render/node_modules`; já no `.gitignore`).
