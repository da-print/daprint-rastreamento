# Consolidação de pedidos numa única produção — Desenho (opção 1: lote de produção)

Rascunho para discussão/aprovação **antes de qualquer código**.
Criado 2026-12-22 · Revisado 2026-12-27 (decisões do usuário incorporadas). Nada aqui está implementado.

## 0. Escopo acordado (atualizado 2026-12-27)

- **O que consolida:** itens que compartilham **mesma matéria-prima (substrato), mesma largura e
  mesmo passo** (alt+gap). Sem os três iguais, o botão "Rodar junto" não habilita o item.
- **Como aparece:** no painel, o operador/gestor **seleciona os itens** que vão rodar juntos e aciona
  **"Rodar junto"**. Nessa ação indica **largura da MP** e **nº de carreiras** da teia. O sistema
  **soma as quantidades** dos itens e **distribui nas carreiras**, fazendo a apropriação da produção
  de volta para cada item.
- **CONSOLIDAÇÃO É POR FASE (decisão central):** o conjunto roda junto **em UMA etapa** (ex.:
  impressão). Ao **finalizar essa etapa**, os itens **voltam a ser individuais**. Na fase seguinte
  (corte, revisão), o operador daquela fase **monta de novo** o conjunto se também for rodar junto —
  pode ser outro agrupamento, outras carreiras. O lote **não** caminha amarrado por todo o roteiro.
- **Quem monta:** no **digital**, o **operador** pode montar; nos **demais grupos**, só
  **gestor/editor**. (Operador de outros grupos só executa o que já foi montado.)
- **Faturamento/entrega:** cada OS mantém pedido, cliente, entrega e parcelas **individuais**. O que é
  compartilhado é só o apontamento físico daquela etapa.

## 1. Ideia central

Um **lote de etapa** agrupa as **operações de uma mesma fase** (mesmo grupo/etapa do roteiro) de várias
OS que rodam **fisicamente juntas** numa só teia: mesma largura, N carreiras, cada item ocupando 1+
carreira(s). O lote tem **uma geometria** (largura, passo, nº de carreiras, qual item em cada carreira)
e roda **um setup + uma produção** para aquela etapa. Cada OS membro continua existindo; o apontamento é
feito **uma vez no lote** e **rateado** para os membros. Terminada a etapa, o vínculo se desfaz e cada OS
segue individual para a próxima etapa.

> Diferença-chave vs. hoje: hoje cada op tem apontamento isolado. No lote, as ops **da mesma etapa** de
> todos os membros são conduzidas por **um apontamento único** e os números (produzido, tempo,
> desperdício) são **atribuídos** a cada item.

## 2. Apropriação (a conta) — "somar e distribuir nas carreiras", mesmo passo

Premissa (garantida pela trava): todos os itens têm o **mesmo passo** `p` (m = (alt+gap)/1000) e mesma
largura. Logo **toda carreira rende a mesma quantidade de etiquetas por metro**: `et_por_m_carreira = 1/p`.

Dados: itens `i` com quantidade pedida em etiquetas `q_i` (via conversão da ficha). O operador informa a
**largura** e o **nº total de carreiras `N`** da teia.

1. **Distribuir as N carreiras entre os itens**, proporcional à quantidade (cada item ≥ 1 carreira,
   `Σ c_i = N`): `c_i ≈ round(N × q_i / Σq)`, com acerto do arredondamento para fechar em N. O operador
   pode **ajustar** `c_i` na tela (default = a sugestão automática). (`N` deve ser ≥ nº de itens.)
2. **Metros a rodar da teia** = o comprimento que satisfaz o item mais "apertado":
   `L = max_i ( q_i × p / c_i )`. Rodando `L` metros, o item `i` produz `out_i = c_i × L / p ≥ q_i`.
3. **Sobreprodução por item** = `out_i − q_i` (vira desperdício atribuído ao item). Distribuir carreiras
   proporcional minimiza, mas com carreira inteira sempre sobra algo nos itens que não "fecham".
4. **Cascata/desperdício de processo** (quanto rodar a mais p/ as perdas) entra sobre `L` como já faz
   `estimarEtapa` — só que a geometria é a do lote (largura/carreiras do lote), não a da ficha de cada item.
5. **Setup**: um acerto para a etapa (não por item).

**Exemplo (o seu caso):** 2 itens, mesmo passo `p = 0,003 m`; A pede 1.000 et, B pede 2.000 et; largura
214 mm. Operador escolhe `N = 3` carreiras. Distribuição ∝ quantidade → A=1, B=2. `L = max(1000×0,003/1,
2000×0,003/2) = max(3,0 ; 3,0) = 3,0 m`. A produz `1×3/0,003 = 1.000` (exato), B produz `2×3/0,003 = 2.000`
(exato). Sem sobra. Se A pedisse 1.200: `L = max(3,6 ; 3,0) = 3,6` → A=1.200 (ok), B=2.400 (sobra 400).

## 3. Modelo de dados (proposta) — por etapa

Tabelas novas (migration dedicada, ex.: `48_producao_lotes.sql`, idempotente):

- **`producao_lotes`** — cabeçalho do lote de UMA etapa:
  - `id uuid pk`, `grupo text` (grupo/etapa consolidada), `descricao text`,
  - `substrato_mp_id uuid` / `largura_mm numeric` / `passo_mm numeric` (a trava de compatibilidade),
  - `carreiras int` (N da teia), `status` (`aberto`|`em_producao`|`finalizado`|`cancelado`),
  - `criado_por uuid`, `criado_em timestamptz`.
- **`lote_itens`** — membros (ligação à op daquela etapa):
  - `lote_id uuid fk → producao_lotes(id) on delete cascade`,
  - `ordem_id uuid fk → ordens(id)`, `operacao_id uuid fk → ordem_operacoes(id)` (a op DAQUELA etapa),
  - `carreiras_item int` (quantas carreiras o item ocupa; `Σ = carreiras`), `qtd_est int` (apropriada),
  - `unique(lote_id, operacao_id)`.
- **Ligação na operação:** `ordem_operacoes.lote_id uuid` (nullable) + `ordem_operacoes.lote_lider boolean`.
  A op **líder** da etapa é onde o apontamento é gravado; as demais são derivadas.

> **Decisão de modelagem (recomendada):** gravar o apontamento **só na op líder** e **derivar/ratear** os
> números dos membros nas views (menos escrita, fonte única). Alternativa: espelhar os números em cada op
> ao finalizar (mais fiel por item, porém duplica). Recomendo **derivar na view**, e no finalizar gravar em
> cada op-membro seu `qtd_real` apropriado (para o painel/KPI já lerem por item sem reescrever a view).
>
> **IMPORTANTE:** `lote_id IS NULL` = exatamente o fluxo de hoje, **intocado**. Toda a lógica de lote é
> aditiva e só atua quando a op pertence a um lote.

## 4. Montagem e apontamento do lote

- **Montar** (painel, "Rodar junto"): reusa a infra de **seleção em lote** que já existe (§34 do CLAUDE.md
  — checkbox por item + barra de ação). Ao acionar: valida compatibilidade (mesma MP + largura + passo +
  mesma etapa atual + mesmo grupo), abre popup com largura, nº de carreiras e a **distribuição sugerida**
  (editável). Grava `producao_lotes` + `lote_itens` + marca as ops com `lote_id`/`lote_lider`.
- **Apontar** (uma tela do lote, ou na op líder): Iniciar setup → Lançar → Finalizar setup → Iniciar
  produção → Lançar (metros da teia) → Parada → Finalizar — **igual a hoje**, mas **uma vez** p/ todas as
  carreiras. "Lançar obrigatório" e travas de zerado continuam valendo.
- Ao **lançar metros**, atribui a cada item: `et_i = metros × c_i / p`.
- Ao **finalizar a etapa**: finaliza todas as ops-membro juntas; grava `qtd_real` apropriado por membro;
  **desfaz o vínculo de lote** (status `finalizado`); cada OS segue individual para a próxima etapa.

## 5. Atribuição de KPI e custo

- **Tempo (setup+produção+paradas):** medido **uma vez**. KPI por OS: ratear proporcional à participação
  (etiquetas apropriadas ou carreiras). KPI por **máquina/operador**: conta **uma vez** (não multiplicar
  por nº de itens — senão infla ocupação).
- **Produzido/desperdício (metros):** metros da teia contados **1×** (no lote). Por item, "produzido" em
  etiquetas (carreira×metros÷passo); desperdício por item = sobreprodução (§2.3) + perdas de processo rateadas.
- **Custo:** setup rateado; substrato/tinta do lote rateados por participação; clichê/faca (fixos) por item
  como hoje.
- **Views (§4/§16/§19 do CLAUDE.md):** `v_operacao_kpi` e derivadas precisam, para op com `lote_id`, usar a
  líder como fonte e ratear. **Parte mais sensível** — cobrir com testes Camada A/B antes de publicar; não
  pode regredir OS fora de lote.

## 6. Permissões / RLS

- Criar/editar lote: **digital → operador do digital + gestor/editor**; **demais grupos → só gestor/editor**.
  Policy nas tabelas novas (grupo do lote + papel) + gate no frontend.
- Apontar no lote: mesma regra do apontamento atual.
- Ler lote: quem já lê as OS membros (`minhas_ordens_ids()`/`ve_tudo()`).

## 7. Decisões — status

| # | Tema | Decisão |
|---|------|---------|
| 7.1 | Passo entre itens | **RESOLVIDO:** só permite rodar junto com **mesmo passo**. |
| 7.2 | Apropriação | **RESOLVIDO:** somar quantidades e **distribuir nas carreiras** (§2). |
| 7.3 | Fases seguintes | **RESOLVIDO:** **por fase** — ao finalizar, itens voltam a individuais; remonta na fase seguinte. |
| 7.4 | Faturamento/entrega | **RESOLVIDO:** cada OS mantém entrega/parcela individual. |
| 7.5 | Sobreprodução | **RESOLVIDO:** mostrar a sobra por item na tela de montagem (produzido − pedido), **sem bloquear**. |
| 7.6 | Distribuição das carreiras | **RESOLVIDO:** sistema **sugere** ∝ quantidade e o **operador pode ajustar** `c_i` antes de confirmar. |
| 7.7 | Desfazer/editar lote | **RESOLVIDO:** **antes do setup** = quem montou remove item/cancela; **depois de iniciado** = só gestor desfaz. |

## 8. Fases sugeridas de implementação

1. **Modelo + montagem (sem apontamento):** `48_` (tabelas + colunas em `ordem_operacoes`), UI "Rodar
   junto" (seleção → validação de compatibilidade → distribuição → grava lote). Painel mostra o grupo como
   agrupado. Testes Camada B da matemática de apropriação (`loteDistribui`/`loteMetros`).
2. **Apontamento do lote:** tela que conduz setup+produção e atribui aos membros ao finalizar.
3. **KPI/custo:** adaptar views para ratear (sensível — testes antes).
4. (Sem fase 4 de "lote por roteiro" — a decisão por-fase elimina isso.)

## 9. Riscos

- `v_operacao_kpi` e motor de custo são sensíveis (não regredir OS fora de lote) → testes antes de publicar.
- Atribuição tempo/metros consistente entre painel, KPI e custo (fonte única).
- Produção/apontamento legados intocados (`lote_id` nulo = fluxo de hoje).
- Arredondamento de carreiras inteiras sempre gera alguma sobreprodução — tornar visível, não esconder.

## 10. Fase 2 — apontamento do lote (desenho detalhado, 2026-12-27)

Decisões travadas (recomendadas, aprovadas pelo usuário):

| # | Tema | Decisão |
|---|------|---------|
| 10.1 | Registro do apontamento | **Líder conduz**: setup/produção/paradas reais ficam na op **líder**; rateio por item = **fase 3**. |
| 10.2 | Finalização | **Lote inteiro de uma vez** (a teia roda junta); cada item segue sozinho na próxima fase. |
| 10.3 | Sobreprodução | **Fica com o item**, sem realocar (produziu − pedido = sobra registrada, não re-locada). |
| 10.4 | UX | **Líder conduz** (botão Apontamento, lista de membros no modal); membros em leitura com 🔗. |

### Princípio
Reaproveitar o apontamento atual **sem reescrevê-lo**. Tudo é dirigido pela op `lote_lider`.
Os membros não têm apontamento próprio enquanto no lote — "seguem a líder". `lote_id` nulo = fluxo de hoje.

### Fluxo
1. **Iniciar setup** (líder): escolhe a sub-máquina → re-snapshot da velocidade na líder (como hoje). Lote → `em_producao`.
2. **Trechos de setup / parada** (líder): igual ao apontamento atual.
3. **Iniciar produção** (líder).
4. **Lançar metros da TEIA** (uma vez, na líder). Isso abre em **parcial** a próxima fase de **cada** item do lote (cadeia, por item).
5. **Parada/Retomar** (líder): paradas são do conjunto.
6. **Finalizar lote** → RPC `finalizar_lote(p_lote)`: marca cada membro `finalizada` com a sua quantidade; marca o lote `finalizado`. Cada item volta a individual para a próxima fase (remontar é opcional lá).

### Apropriação no finalizar
- `linhas = metros_lançados ÷ passo`; etiquetas do item *i* = `carreiras_item_i × linhas`.
- cada item fica com as suas etiquetas; a **sobra** (etiquetas − pedido) é sobreprodução dele, não re-locada.
- setup e paradas ficam na líder (consumo concentrado até a fase 3 ratear).

### Banco (aditivo, idempotente — provável `49_`)
- RPC **`finalizar_lote(p_lote uuid)`** SECURITY DEFINER, gate = `posso_editar() OR (grupo_na_minha_maquina AND operador_monta_lote)`:
  valida lote `em_producao`/`aberto`, lê o apontamento real da líder, para **cada membro** grava a quantidade
  (`lancamento` com as etiquetas→metros do item, **sem** `prod_inicio/fim` → não duplica tempo) e marca `finalizada`;
  marca `producao_lotes.status='finalizado'`. Idempotente (se já finalizado, no-op).
- **`producao_lotes.status` → `em_producao`** no 1º `setup_inicio`/`prod_inicio` da líder (fecha o fail-open da fase 1 de forma positiva, além da trava por estado real já aplicada).
- Sem mudar `aplicar_apontamento`/`status_operacao_log` para o caso **não-lote**; o caminho de lote só acrescenta a transição de status do lote.

### Frontend (`app.html`)
- Modal de apontamento da **líder**: cabeçalho "Lote de N itens" (pedido-item, carreiras, etiquetas previstas, sobra).
- **Lançar metros** = metros da teia; prévia converte para etiquetas por item.
- Botão **Finalizar lote** (no lugar do Finalizar normal quando a op é líder) → `finalizar_lote`.
- Itens **membros** no painel: badge 🔗 + "conduzido pela líder «ped-item»", **sem** botão Apontamento próprio
  (a etapa parcial da próxima fase aparece normalmente quando a líder lança).
- Degradação: se a RPC `finalizar_lote` não existir, avisa p/ aplicar o `49_` (como nos demais).

### KPI/custo = fase 3
Views passam a ratear tempo/metros/substrato da líder entre os membros pela fração de carreiras (lendo `lote_itens`),
sem duplicar, e sem regredir OS fora de lote. Testes antes de publicar.

### Riscos específicos da fase 2
- Não duplicar tempo de máquina: membros recebem `lancamento` (quantidade) + `prod_fim` para finalizar, **sem `prod_inicio`** (sem par → tempo de produção 0).
- Finalizar lote deve ser atômico (RPC, em transação) e idempotente.
- A líder carrega o consumo até a fase 3 — deixar explícito no modal/KPI ("lote conduzido pela líder").

### Estado da implementação da fase 2 (2026-12-27)
Construída na branch `feat/acoes-prioridade` (NÃO aplicada/publicada): `49_producao_lotes_apontamento.sql`
(RPC `finalizar_lote`) + frontend (líder "Finalizar lote", membro em leitura "🔗 em lote"). **Mudança de escopo
aceita:** a **cadeia parcial para membros** (passo 4 do fluxo: abrir a próxima fase de cada membro já ao lançar)
**ficou de fora** — exige lógica cross-OS no `APONT_ESTADO`, de maior risco. Hoje os membros avançam **ao
finalizar o lote** (cada op membro → finalizada → próxima fase individual). Se quiser a cadeia parcial, vira uma
fase 2b. KPI/custo rateado = fase 3.

---

## 11. Fase 3 — KPI / custo / margem rateados no lote (DESENHO, 2026-12-27)

**Status: só desenho. Nada aplicado/publicado.** Decisões abaixo travadas com o usuário.

### 11.0 O problema (como a `v_operacao_kpi` lê o lote hoje)
A **líder** carrega o apontamento real da teia (setup/produção/paradas/metros); os **membros** recebem só
`lancamento` (metros da teia) + `prod_fim` **sem `prod_inicio`**. Logo, por op:
- **Tempo** (setup/prod/parada): 100% na líder, **0** nos membros (`dur_apont` precisa do par início/fim).
- **`qtd_real`** (= Σ `lancamento`): a teia aparece em **cada** op do lote (líder e membros) → somar as N OS
  **triplica** o substrato físico (que foi uma passada).
- **`desp_setup_real`** (= Σ `setup_fim`): só na líder.
- Efeito: tempo concentrado na OS da líder; substrato contado N×; **custo/margem por OS errados** (líder paga
  N× o substrato p/ 1× a receita; membros pagam ~0).

### 11.1 Decisão — rateio por CARREIRAS (travado)
Fração do item `i`: **`f_i = carreiras_item_i / Σ carreiras_item`** (de `lote_itens`). Reflete a ocupação física
da bobina; quem ocupou 1 carreira paga 1 carreira cheia da teia mesmo produzindo menos (a sobreprodução do item
curto vira **desperdício dele** — coerente com a decisão 7 da fase 1, "sobra fica com o item"). Rejeitado: rateio
por etiquetas (subcusteia o item curto e esconde a sobreprodução).

### 11.2 Modelo — redistribuir a passada da líder entre TODOS os itens do lote (líder incluída)
Pegar os valores REAIS da passada (na líder) e multiplicar por `f_i`, de forma que a **soma reconcilie**:
- **Por máquina**: Σ = a passada real **uma vez** (a máquina rodou uma vez).
- **Por OS**: cada OS recebe a **sua fatia**.

Por métrica (real):
- **Tempo** setup/prod/parada do membro `i` = `f_i × total_da_líder`.
- **Metros reais** (`qtd_real`) = `f_i × metros_da_teia` (Σ = teia, uma vez; substitui a teia-em-cada-op).
- **Desp. setup real** = `f_i × desp_setup_da_líder`.
- **Estimados** (`qtd_est`, `prod_est_min`, `qtd_rodar_est`, `desp_*_est`): **também rateados a partir da TEIA do
  líder** (não o solo de cada op) — senão somariam 33+66+99 e a base do desperdício não bateria com o real rateado.
  Escala solo-líder → teia por `fL = L / qtd_est_líder`; `qtd_est → L × f_i` (líquido da teia); setup é um só (o do
  líder) dividido por `f_i`. `vel_est` **não é aditiva** (mantém a do líder). Σ estimado = a passada uma vez;
  desperdício (rodado − líquido) fica consistente por OS. (IMPLEMENTADO assim na fase 3; corrige a nota original.)
- **Custo real** (`custoRealOS`): herda — hora-máquina usa o tempo rateado; materiais escalam pelos metros
  rateados (Σ substrato = a teia, uma vez).
- **Desperdício/ m² / MP**: usam a `qtd_real` já rateada (a 1ª etapa em metro via `kOsMetros`); o item curto
  mostra desperdício maior (sua sobra).

### 11.3 Como foi implementado (SÓ FRONTEND — sem migration; melhor que a recomendação original)
Espelha a §37 ("correção na fonte"), **sem tocar na `v_operacao_kpi`** e **sem migration** (a recomendação
original previa expor `lote_id`/`lote_lider` na view; dispensado — os mapas vêm do `recarregarDoBanco`):
1. **Mapas globais** montados no `recarregarDoBanco` junto do `LOTE_TEIA` (de `lote_itens`+`producao_lotes`+
   `ordem_operacoes`): `LOTE_FRAC[op]` (`carreiras_item÷Σ`), `LOTE_OF_OP[op]`, `LOTE_LIDER_OP[lote]`.
2. **Helper puro** `kpiRateioLote(ops, teiaByLote, fracByOp, loteByOp, liderByLote)` reescreve reais **e**
   estimados das ops do lote por `f_i` (ver §11.2). Ligado em `renderKPIs` (após o live §37) e na margem real
   (`mrCarregar`, no `kpiByOs`). Consumidores (cards, por máquina/operador/OS, popup, PDF, `custoRealOS`, OEE,
   "Por matéria-prima") leem os valores já rateados — ponto único. OS **sem lote**: inalteradas.

### 11.4 Riscos / testes
- Não regredir OS fora de lote (o helper só toca ops com `lote_id`).
- Reconciliação: Σ por máquina = passada real uma vez; Σ substrato = a teia.
- Testes Camada B do `kpiRateioLote` (fração, soma, N itens, carreiras desiguais, lote de 1, sem `lote_itens`)
  antes de publicar; a view só ganha colunas (checar com os testes de estrutura A/B).
- `custoRealOS` e "Por matéria-prima" devem usar a `qtd_real` já rateada (conferir os pontos de consumo).
