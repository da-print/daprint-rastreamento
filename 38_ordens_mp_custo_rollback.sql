-- =====================================================================
-- 38_ordens_mp_custo_rollback.sql  — ROLLBACK SEGURO, por fase
-- SOMENTE LEITURA + DDL de reversao. Nenhum passo destrutivo roda sozinho:
-- cada bloco e manual, na ordem indicada, e o DROP da sidecar e SEMPRE o
-- ultimo passo, condicionado a ter os dados financeiros de volta em `ordens`.
--
-- NUNCA rode este arquivo inteiro de uma vez. Escolha o bloco da fase atual.
-- =====================================================================


-- #####################################################################
-- BLOCO 1 — ROLLBACK DA FASE A1
-- (So a tabela/ a view foram criadas/alteradas; as colunas financeiras
--  AINDA EXISTEM em `ordens` -> a origem continua intacta.)
-- Pre-condicao: 39_ (DROP das colunas) NAO aplicado.
-- #####################################################################

-- 1.1 VERIFICACAO (LEITURA) — confirmar que `ordens` ainda tem as colunas.
--     Deve retornar 4 linhas (as 4 colunas). Se retornar 0, NAO use o BLOCO 1:
--     as colunas ja foram removidas -> va para o BLOCO 2.
select column_name
from information_schema.columns
where table_schema='public' and table_name='ordens'
  and column_name in ('mp_valor_m2','mp_icms_pct','mp_ipi_pct','mp_fornecedor');

-- 1.2 Restaurar a view para ler o snapshot de `ordens` (ANTES de mexer na tabela,
--     para nao deixar a view apontando a um objeto prestes a sair).
create or replace view public.v_ordem_materia with (security_invoker = true) as
select o.pedido, o.item, o.produto_codigo,
       coalesce(o.mp_largura_mm, pr.larg_substrato, mp.largura_mm) as largura_mm,
       coalesce(o.mp_id, pr.materia_prima_id)                      as materia_prima_id,
       coalesce(o.mp_nome, mp.nome)                                as mp_nome,
       coalesce(o.mp_fornecedor, mp.fornecedor)                    as mp_fornecedor,
       coalesce(o.mp_valor_m2,  mp.valor_m2)                       as mp_valor_m2,
       coalesce(o.mp_icms_pct,  mp.icms_pct)                       as mp_icms_pct,
       coalesce(o.mp_ipi_pct,   mp.ipi_pct)                        as mp_ipi_pct
from public.ordens o
left join public.produtos pr        on pr.codigo_pa = o.produto_codigo
left join public.materias_primas mp on mp.id = coalesce(o.mp_id, pr.materia_prima_id);

-- 1.3 (Opcional) remover a RPC, se o 38c_ tiver sido aplicado.
-- drop function if exists public.set_ordem_mp(uuid,bigint,text,numeric,numeric,numeric,numeric,text);

-- 1.4 DROP da sidecar — ULTIMO passo. Seguro no BLOCO 1 porque a origem
--     (`ordens.mp_*`) permanece intacta (confirmado em 1.1). Descomente
--     manualmente SO depois que 1.1 retornou as 4 colunas:
-- drop table if exists public.ordens_mp_custo;


-- #####################################################################
-- BLOCO 2 — ROLLBACK APOS A FASE C (colunas ja removidas pelo 39_)
-- A sidecar e a UNICA copia dos dados financeiros. O DROP so e permitido
-- DEPOIS de recriar as colunas em `ordens` E validar que tudo voltou.
-- #####################################################################

-- 2.1 VERIFICACAO (LEITURA) — a sidecar tem dados? (nao prosseguir se vazia
--     e houver OS que deveriam ter custo). Guarde este numero.
select count(*) as sidecar_linhas,
       count(mp_valor_m2) as com_valor,
       count(mp_fornecedor) as com_fornecedor
from public.ordens_mp_custo;

-- 2.2 Recriar as colunas financeiras em `ordens` (idempotente).
alter table public.ordens
  add column if not exists mp_valor_m2  numeric,
  add column if not exists mp_icms_pct  numeric,
  add column if not exists mp_ipi_pct   numeric,
  add column if not exists mp_fornecedor text;

-- 2.3 Repovoar `ordens` a partir da sidecar (NAO recalcula; copia byte a byte).
update public.ordens o set
  mp_valor_m2   = c.mp_valor_m2,
  mp_icms_pct   = c.mp_icms_pct,
  mp_ipi_pct    = c.mp_ipi_pct,
  mp_fornecedor = c.mp_fornecedor
from public.ordens_mp_custo c
where c.ordem_id = o.id;

-- 2.4 VERIFICACAO DE INTEGRIDADE (LEITURA) — OBRIGATORIA antes do DROP.
--     (a) toda linha da sidecar bateu em `ordens`? divergencias devem ser 0.
select count(*) as divergencias
from public.ordens_mp_custo c
join public.ordens o on o.id = c.ordem_id
where o.mp_valor_m2   is distinct from c.mp_valor_m2
   or o.mp_icms_pct   is distinct from c.mp_icms_pct
   or o.mp_ipi_pct    is distinct from c.mp_ipi_pct
   or o.mp_fornecedor is distinct from c.mp_fornecedor;
--     (b) nenhuma linha da sidecar ficou sem OS (deveria ser 0; a sidecar some
--         junto da OS por CASCADE, entao normalmente 0).
select count(*) as sidecar_sem_ordem
from public.ordens_mp_custo c
where not exists (select 1 from public.ordens o where o.id=c.ordem_id);

-- 2.5 Restaurar a view para ler `ordens` (mesmo bloco 1.2).
create or replace view public.v_ordem_materia with (security_invoker = true) as
select o.pedido, o.item, o.produto_codigo,
       coalesce(o.mp_largura_mm, pr.larg_substrato, mp.largura_mm) as largura_mm,
       coalesce(o.mp_id, pr.materia_prima_id)                      as materia_prima_id,
       coalesce(o.mp_nome, mp.nome)                                as mp_nome,
       coalesce(o.mp_fornecedor, mp.fornecedor)                    as mp_fornecedor,
       coalesce(o.mp_valor_m2,  mp.valor_m2)                       as mp_valor_m2,
       coalesce(o.mp_icms_pct,  mp.icms_pct)                       as mp_icms_pct,
       coalesce(o.mp_ipi_pct,   mp.ipi_pct)                        as mp_ipi_pct
from public.ordens o
left join public.produtos pr        on pr.codigo_pa = o.produto_codigo
left join public.materias_primas mp on mp.id = coalesce(o.mp_id, pr.materia_prima_id);

-- 2.6 (Opcional) remover a RPC.
-- drop function if exists public.set_ordem_mp(uuid,bigint,text,numeric,numeric,numeric,numeric,text);

-- 2.7 DROP da sidecar — SO rode esta linha APOS 2.4 acusar divergencias = 0.
--     Deixada COMENTADA de proposito: descomente manualmente apos conferir.
-- drop table if exists public.ordens_mp_custo;

-- =====================================================================
-- FIM 38_ordens_mp_custo_rollback.sql
-- Ordem: BLOCO 1 (pre-39_)  OU  BLOCO 2 (pos-39_), nunca os dois.
-- O unico DROP destrutivo em cada bloco e o ultimo passo, apos verificacao.
-- =====================================================================
