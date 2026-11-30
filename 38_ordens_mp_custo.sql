-- =====================================================================
-- 38_ordens_mp_custo.sql  (idempotente / reaplicavel)  — FASE A1 (DDL)
-- Tabela financeira protegida, 1:1 com `ordens`, para os snapshots de
-- custo de materia-prima hoje em ordens.mp_valor_m2/icms/ipi/fornecedor.
--
-- ESTE ARQUIVO (A1): cria SO a estrutura + RLS. NAO copia dados
-- (ver 38_ordens_mp_custo_copia.sql), NAO altera a view v_ordem_materia
-- (ver 38b_v_ordem_materia_sidecar.sql) e NAO remove colunas de `ordens`
-- (drop so no 39_, com autorizacao especifica).
--
-- Campos TECNICOS (mp_id, mp_nome, mp_largura_mm) PERMANECEM em `ordens`.
-- Nao altera calculos, apontamentos nem a importacao de ordens.
-- =====================================================================

create table if not exists public.ordens_mp_custo (
  ordem_id      uuid primary key references public.ordens(id) on delete cascade,
  mp_valor_m2   numeric,
  mp_icms_pct   numeric,
  mp_ipi_pct    numeric,
  mp_fornecedor text,
  atualizado_em timestamptz not null default now()
);

comment on table public.ordens_mp_custo is
  'Snapshot financeiro de materia-prima por OS (1:1 com ordens). Leitura/escrita so gestor/editor (posso_editar). Separado de ordens para nao expor custo a operador/representante.';

alter table public.ordens_mp_custo enable row level security;

-- Leitura e escrita restritas a gestor/editor (mesmo padrao das demais tabelas financeiras).
drop policy if exists omc_select on public.ordens_mp_custo;
drop policy if exists omc_write  on public.ordens_mp_custo;
create policy omc_select on public.ordens_mp_custo
  for select to authenticated using (public.posso_editar());
create policy omc_write  on public.ordens_mp_custo
  for all    to authenticated using (public.posso_editar()) with check (public.posso_editar());

-- =====================================================================
-- FIM 38_ordens_mp_custo.sql
-- =====================================================================
