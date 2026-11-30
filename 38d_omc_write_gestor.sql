-- =====================================================================
-- 38d_omc_write_gestor.sql  (idempotente)  — FASE A3 (objetivo 1)
-- Restringe a ESCRITA DIRETA da sidecar financeira `ordens_mp_custo`
-- EXCLUSIVAMENTE ao gestor (sou_gestor()).
--
-- MOTIVO: hoje `omc_write = posso_editar()` (gestor+editor), o que permite
-- a um EDITOR gravar a sidecar DIRETO pela API (PostgREST), fora da RPC
-- `set_ordem_mp` — que ja e gestor-only (gate sou_gestor()). Esta policy e
-- a ultima porta aberta ao editor sobre o dado financeiro de custo.
--
-- O QUE NAO MUDA (decisao deliberada):
--   * `omc_select` CONTINUA `posso_editar()`: o editor PRECISA LER o custo
--     (KPI "por materia-prima", Custo e Margem sao liberados a gestor+editor
--     via _podeEditar). Restringir a leitura quebraria essas telas do editor.
--   * A RPC `set_ordem_mp` (unico caminho de escrita do frontend) ja e
--     gestor-only; esta mudanca apenas fecha a escrita DIRETA na tabela.
--   * Nada em calculos, apontamentos, views ou importacao de ordens.
--
-- Reaplicavel: drop-if-exists + create.
-- =====================================================================

drop policy if exists omc_write on public.ordens_mp_custo;
create policy omc_write on public.ordens_mp_custo
  for all to authenticated
  using (public.sou_gestor())
  with check (public.sou_gestor());

-- (omc_select mantido como esta; recriado aqui so para deixar explicito o estado
--  esperado e tornar o arquivo autossuficiente caso rodado isolado.)
drop policy if exists omc_select on public.ordens_mp_custo;
create policy omc_select on public.ordens_mp_custo
  for select to authenticated
  using (public.posso_editar());

-- =====================================================================
-- FIM 38d_omc_write_gestor.sql
-- =====================================================================
