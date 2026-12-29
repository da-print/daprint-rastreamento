-- 52_pendencias_rls_scope.sql — ENDURECIMENTO de RLS (achados MEDIUM da revisão automática)
-- Hoje em produção: ordem_pendencias.pend_select e pendencia_observacoes.pobs_select usam
-- `using (true)` → QUALQUER usuário autenticado (operador/representante inclusive) lê TODAS as
-- pendências e TODAS as observações (textos livres), não só as das ordens que ele enxerga.
-- Correção: escopar o SELECT à ordem visível (a RLS de `ordens` = ve_tudo() OR minhas_ordens_ids()
-- passa a valer por transitividade). INSERT/UPDATE/DELETE ficam INALTERADOS.
--
-- ADITIVO, IDEMPOTENTE. Rollback: 52_pendencias_rls_scope_rollback.sql
-- MUDANÇA DE COMPORTAMENTO (intencional): operador passa a ver só as pendências/observações das
-- ordens da máquina dele; representante (sem ordens) deixa de ver pendências. A aba Pendências é
-- de gestor/editor/visualizador (ve_tudo), que seguem vendo tudo. Validar em homologação antes.

-- ordem_pendencias: SELECT escopado à ordem visível
drop policy if exists pend_select on public.ordem_pendencias;
create policy pend_select on public.ordem_pendencias
  for select to authenticated
  using (exists (select 1 from public.ordens o where o.id = ordem_pendencias.ordem_id));

-- pendencia_observacoes: SELECT escopado via pendência → ordem visível
drop policy if exists pobs_select on public.pendencia_observacoes;
create policy pobs_select on public.pendencia_observacoes
  for select to authenticated
  using (exists (
    select 1 from public.ordem_pendencias p
      join public.ordens o on o.id = p.ordem_id
     where p.id = pendencia_observacoes.pendencia_id));
