-- 48_producao_lotes_rollback.sql
-- Desfaz o 48_producao_lotes.sql. Seguro: desvincula ops, remove RPCs, tabelas e colunas novas.
-- NÃO toca em nada do fluxo legado (ordem_operacoes.lote_id nulo era o estado anterior).

-- 1) desvincular ops de qualquer lote (antes de dropar FK/coluna)
update public.ordem_operacoes set lote_id = null, lote_lider = false where lote_id is not null;

-- 2) RPCs
drop function if exists public.remover_item_lote(uuid,uuid);
drop function if exists public.cancelar_lote(uuid);
drop function if exists public.montar_lote(text,bigint,numeric,numeric,integer,jsonb);

-- 3) colunas em ordem_operacoes
alter table public.ordem_operacoes drop constraint if exists ordem_operacoes_lote_id_fkey;
drop index if exists public.ordem_operacoes_lote_idx;
alter table public.ordem_operacoes drop column if exists lote_lider;
alter table public.ordem_operacoes drop column if exists lote_id;

-- 4) flag em maquinas_grupos
alter table public.maquinas_grupos drop column if exists operador_monta_lote;

-- 5) tabelas novas
drop table if exists public.lote_itens;
drop table if exists public.producao_lotes;
