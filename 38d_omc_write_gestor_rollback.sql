-- =====================================================================
-- 38d_omc_write_gestor_rollback.sql  — ROLLBACK do 38d_
-- Restaura `omc_write` ao estado anterior (posso_editar() = gestor+editor).
-- `omc_select` permanece posso_editar() (nunca foi alterado).
-- =====================================================================

drop policy if exists omc_write on public.ordens_mp_custo;
create policy omc_write on public.ordens_mp_custo
  for all to authenticated
  using (public.posso_editar())
  with check (public.posso_editar());

-- =====================================================================
-- FIM 38d_omc_write_gestor_rollback.sql
-- =====================================================================
