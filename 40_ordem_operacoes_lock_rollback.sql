-- =====================================================================
-- 40_ordem_operacoes_lock_rollback.sql  — ROLLBACK do 40_
-- Remove o optimistic locking. Seguro: a coluna/trigger sao aditivos e nao
-- guardam dado de negocio (so um contador). O frontend com CAS degrada: sem a
-- coluna, `.eq('lock_version', v)` passaria a nao casar — por isso, se for
-- reverter o banco, reverter TAMBEM o app.html correspondente (ou publicar a
-- versao anterior). Enquanto o app novo nao estiver publicado, este rollback e
-- inocuo.
-- =====================================================================

drop trigger if exists trg_oo_bump_lock_version on public.ordem_operacoes;
drop function if exists public.oo_bump_lock_version();
alter table public.ordem_operacoes drop column if exists lock_version;

-- =====================================================================
-- FIM 40_ordem_operacoes_lock_rollback.sql
-- =====================================================================
