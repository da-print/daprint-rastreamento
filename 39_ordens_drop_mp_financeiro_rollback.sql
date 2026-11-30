-- =====================================================================
-- 39_ordens_drop_mp_financeiro_rollback.sql  — ROLLBACK do 39_
-- Recria as 4 colunas financeiras em `ordens`, repovoa da sidecar (fiel,
-- sem recalculo), VALIDA integridade e restaura a RPC COM o espelho (38c_).
-- NAO dropa a sidecar (ela continua sendo a fonte; a view le dela).
--
-- NUNCA rode cego: o passo final (restauro da RPC) so apos as verificacoes
-- de integridade acusarem 0 divergencias/faltantes.
-- Pre-condicao: a sidecar `ordens_mp_custo` existe e tem os dados (A1/A2).
-- =====================================================================

-- 1) Recriar as colunas (idempotente).
alter table public.ordens
  add column if not exists mp_valor_m2  numeric,
  add column if not exists mp_icms_pct  numeric,
  add column if not exists mp_ipi_pct   numeric,
  add column if not exists mp_fornecedor text;

-- 2) Repovoar `ordens` a partir da sidecar (copia byte a byte; nao recalcula).
update public.ordens o set
  mp_valor_m2   = c.mp_valor_m2,
  mp_icms_pct   = c.mp_icms_pct,
  mp_ipi_pct    = c.mp_ipi_pct,
  mp_fornecedor = c.mp_fornecedor
from public.ordens_mp_custo c
where c.ordem_id = o.id;

-- 3) VERIFICACAO DE INTEGRIDADE (LEITURA) — deve retornar divergencias=0 e
--    sidecar_sem_ordem=0 antes de considerar o rollback concluido.
select
  (select count(*) from public.ordens_mp_custo c
     join public.ordens o on o.id=c.ordem_id
    where o.mp_valor_m2   is distinct from c.mp_valor_m2
       or o.mp_icms_pct   is distinct from c.mp_icms_pct
       or o.mp_ipi_pct    is distinct from c.mp_ipi_pct
       or o.mp_fornecedor is distinct from c.mp_fornecedor) as divergencias,
  (select count(*) from public.ordens_mp_custo c
    where not exists (select 1 from public.ordens o where o.id=c.ordem_id)) as sidecar_sem_ordem;

-- 4) Restaurar a RPC COM o espelho em ordens.mp_* (versao 38c_, gate sou_gestor()).
create or replace function public.set_ordem_mp(
  p_ordem_id      uuid,
  p_mp_id         bigint,
  p_mp_nome       text,
  p_mp_largura    numeric,
  p_mp_valor_m2   numeric,
  p_mp_icms_pct   numeric,
  p_mp_ipi_pct    numeric,
  p_mp_fornecedor text
) returns void
language plpgsql security definer set search_path = public as $fn$
begin
  if not public.sou_gestor() then
    raise exception 'Sem permissao para definir a materia-prima da OS.';
  end if;
  if p_ordem_id is null then
    raise exception 'ordem_id obrigatorio.';
  end if;
  if not exists (select 1 from public.ordens where id = p_ordem_id) then
    raise exception 'OS inexistente.';
  end if;

  update public.ordens set
    mp_id         = p_mp_id,
    mp_nome       = p_mp_nome,
    mp_largura_mm = p_mp_largura,
    mp_valor_m2   = p_mp_valor_m2,
    mp_icms_pct   = p_mp_icms_pct,
    mp_ipi_pct    = p_mp_ipi_pct,
    mp_fornecedor = p_mp_fornecedor,
    atualizado_em = now()
  where id = p_ordem_id;

  if p_mp_valor_m2 is null and p_mp_icms_pct is null
     and p_mp_ipi_pct is null and p_mp_fornecedor is null then
    delete from public.ordens_mp_custo where ordem_id = p_ordem_id;
  else
    insert into public.ordens_mp_custo
      (ordem_id, mp_valor_m2, mp_icms_pct, mp_ipi_pct, mp_fornecedor, atualizado_em)
    values (p_ordem_id, p_mp_valor_m2, p_mp_icms_pct, p_mp_ipi_pct, p_mp_fornecedor, now())
    on conflict (ordem_id) do update set
      mp_valor_m2   = excluded.mp_valor_m2,
      mp_icms_pct   = excluded.mp_icms_pct,
      mp_ipi_pct    = excluded.mp_ipi_pct,
      mp_fornecedor = excluded.mp_fornecedor,
      atualizado_em = now();
  end if;
end $fn$;

revoke all     on function public.set_ordem_mp(uuid,bigint,text,numeric,numeric,numeric,numeric,text) from public, anon;
grant  execute on function public.set_ordem_mp(uuid,bigint,text,numeric,numeric,numeric,numeric,text) to authenticated;

-- =====================================================================
-- FIM 39_ordens_drop_mp_financeiro_rollback.sql
-- =====================================================================
