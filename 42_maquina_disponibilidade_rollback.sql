-- 42_maquina_disponibilidade_rollback.sql — desfaz o 42_.
-- Remove a coluna horas_disp_dia e a constraint. Idempotente.
-- ATENÇÃO: apaga os valores de horas/dia já cadastrados (não há como preservar
-- fora da própria coluna). Só rodar se for realmente reverter a fase 2.

alter table public.maquinas_sub
  drop constraint if exists maquinas_sub_horas_disp_dia_chk;

alter table public.maquinas_sub
  drop column if exists horas_disp_dia;
