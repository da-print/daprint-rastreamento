-- =====================================================================
-- 40_ordem_operacoes_lock.sql  (idempotente)  — FASE OTIMIZACAO / CONCORRENCIA
-- Optimistic locking em `ordem_operacoes`: coluna `lock_version` + trigger que a
-- INCREMENTA a cada UPDATE. O frontend passa a gravar com CAS
-- (`... where id=? and lock_version=<lido>`); em conflito (0 linhas afetadas) ele
-- AVISA e recarrega, em vez de sobrescrever silenciosamente a alteracao de outro
-- usuario.
--
-- NAO altera calculos, permissoes (RLS intacta) nem o fluxo de apontamento — o
-- trigger apenas mantem um contador. Adicionar coluna com default constante e
-- metadata-only no PG (sem rewrite da tabela). Aditivo e reversivel (ver rollback).
--
-- Preserva A1/A2/A3: nao toca ordens_mp_custo, set_ordem_mp, v_ordem_materia nem
-- as policies financeiras.
-- =====================================================================

alter table public.ordem_operacoes
  add column if not exists lock_version integer not null default 0;

comment on column public.ordem_operacoes.lock_version is
  'Optimistic locking: incrementado por trigger a cada UPDATE. O cliente grava com CAS (where lock_version=<lido>) para detectar edicao concorrente.';

create or replace function public.oo_bump_lock_version()
returns trigger language plpgsql as $$
begin
  new.lock_version := coalesce(old.lock_version, 0) + 1;
  return new;
end $$;

drop trigger if exists trg_oo_bump_lock_version on public.ordem_operacoes;
create trigger trg_oo_bump_lock_version
  before update on public.ordem_operacoes
  for each row execute function public.oo_bump_lock_version();

-- =====================================================================
-- FIM 40_ordem_operacoes_lock.sql
-- =====================================================================
