-- =====================================================================
-- 38_ordens_mp_custo_copia.sql  — carga inicial + reconciliacao SEGURA
-- Copia os snapshots financeiros JA EXISTENTES de `ordens` para
-- `ordens_mp_custo`, SEM recalcular (copia os valores atuais como estao).
--
-- Tem DOIS modos, escolhidos manualmente. NUNCA rode os dois "no automatico":
--   BLOCO A — CARGA INICIAL (1a vez, logo apos criar a tabela).
--   BLOCO B — RECONCILIACAO (nas vezes seguintes, enquanto o dual-write do
--             38c_ ainda espelha ordens.mp_*): SO insere faltantes; NUNCA
--             sobrescreve a sidecar -> nao ha risco de regredir valor novo.
--
-- Divergencias entre origem e sidecar NAO sao corrigidas aqui: o BLOCO C
-- apenas as LISTA para analise manual (decisao sua).
-- =====================================================================


-- #####################################################################
-- BLOCO A — CARGA INICIAL (executar UMA vez, logo apos 38_ordens_mp_custo.sql,
-- quando a sidecar esta vazia). Idempotente para re-tentativa imediata:
-- so grava OS que ainda NAO existem na sidecar (nao sobrescreve nada).
-- #####################################################################
insert into public.ordens_mp_custo
  (ordem_id, mp_valor_m2, mp_icms_pct, mp_ipi_pct, mp_fornecedor, atualizado_em)
select o.id, o.mp_valor_m2, o.mp_icms_pct, o.mp_ipi_pct, o.mp_fornecedor, now()
from public.ordens o
where (o.mp_valor_m2 is not null or o.mp_icms_pct is not null
       or o.mp_ipi_pct is not null or o.mp_fornecedor is not null)
on conflict (ordem_id) do nothing;


-- #####################################################################
-- BLOCO B — RECONCILIACAO (pre go-live / pre-corte). SO insere OS que
-- apareceram em `ordens` com financeiro e que ainda NAO tem linha na sidecar
-- (ex.: OS gravadas pelo app ANTIGO entre a carga inicial e o go-live).
-- `do nothing` garante que valores JA presentes na sidecar (mais recentes,
-- gravados pela RPC) NUNCA sejam sobrescritos por `ordens.mp_*`.
-- Identico ao BLOCO A por design; mantido separado para deixar o INTENTO claro.
-- #####################################################################
insert into public.ordens_mp_custo
  (ordem_id, mp_valor_m2, mp_icms_pct, mp_ipi_pct, mp_fornecedor, atualizado_em)
select o.id, o.mp_valor_m2, o.mp_icms_pct, o.mp_ipi_pct, o.mp_fornecedor, now()
from public.ordens o
where (o.mp_valor_m2 is not null or o.mp_icms_pct is not null
       or o.mp_ipi_pct is not null or o.mp_fornecedor is not null)
  and not exists (select 1 from public.ordens_mp_custo c where c.ordem_id = o.id)
on conflict (ordem_id) do nothing;


-- #####################################################################
-- BLOCO C — DETECCAO DE DIVERGENCIAS (SOMENTE LEITURA; nao corrige nada).
-- Lista OS em que `ordens.mp_*` difere da sidecar (ex.: snapshot antigo em
-- `ordens` x valor atualizado na sidecar). Para ANALISE MANUAL — decidir
-- caso a caso qual lado vale. NAO ha update automatico.
-- #####################################################################
select o.pedido, o.item, o.id as ordem_id,
       o.mp_valor_m2  as ord_valor,  c.mp_valor_m2  as side_valor,
       o.mp_icms_pct  as ord_icms,   c.mp_icms_pct  as side_icms,
       o.mp_ipi_pct   as ord_ipi,    c.mp_ipi_pct   as side_ipi,
       o.mp_fornecedor as ord_forn,  c.mp_fornecedor as side_forn
from public.ordens o
join public.ordens_mp_custo c on c.ordem_id = o.id
where o.mp_valor_m2   is distinct from c.mp_valor_m2
   or o.mp_icms_pct   is distinct from c.mp_icms_pct
   or o.mp_ipi_pct    is distinct from c.mp_ipi_pct
   or o.mp_fornecedor is distinct from c.mp_fornecedor
order by o.pedido, o.item;

-- =====================================================================
-- FIM 38_ordens_mp_custo_copia.sql
-- Nota: nenhum bloco usa "do update" -> a sidecar nunca e sobrescrita por
-- este script. Atualizacao de valor so acontece pela RPC set_ordem_mp.
-- =====================================================================
