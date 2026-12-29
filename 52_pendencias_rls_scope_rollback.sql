-- 52_..._rollback.sql — restaura pend_select e pobs_select ao `using (true)` original.
-- Idempotente. Só usar para reverter o 52_ (volta a expor todas as pendências/observações
-- a qualquer autenticado).

drop policy if exists pend_select on public.ordem_pendencias;
create policy pend_select on public.ordem_pendencias
  for select to authenticated using (true);

drop policy if exists pobs_select on public.pendencia_observacoes;
create policy pobs_select on public.pendencia_observacoes
  for select to authenticated using (true);
