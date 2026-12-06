-- 44_demandas_mp_views_rollback.sql
-- Remove as views da aba "Demandas de MP". Não toca em dados nem nas tabelas base.
drop view if exists public.v_produto_acab_fisico;
drop view if exists public.v_mp_fisico;
