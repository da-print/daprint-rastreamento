-- =====================================================================
-- 41_salvar_config_os_rollback.sql  — ROLLBACK do 41_
-- Remove a RPC atomica. O frontend tem FALLBACK: sem a RPC, salvarConfigOS volta
-- ao caminho cliente (pre-checagem de versao + delete/insert/updates) — que ja
-- avisa em conflito (so com a fresta de concorrencia nao-atomica). Inocuo enquanto
-- o app novo nao estiver publicado.
-- =====================================================================

drop function if exists public.salvar_config_os(uuid,jsonb,boolean,jsonb);

-- =====================================================================
-- FIM 41_salvar_config_os_rollback.sql
-- =====================================================================
