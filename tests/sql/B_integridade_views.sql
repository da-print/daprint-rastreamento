-- =====================================================================
-- B_integridade_views.sql — Camada A / grupo B (INTEGRIDADE + VIEWS/KPI)
-- SOMENTE LEITURA. Executável pelo conector read-only e no SQL Editor.
-- Perspectiva gestor/omnisciente (o conector tem bypassrls; a MASCARA por
-- papel é testada no C_rls_por_papel.sql). Usa o seed fictício 900001-900004.
-- Saída: uma linha por teste (grupo, id, status, descricao).
-- =====================================================================

-- GUARD
do $$ begin
  if not exists (select 1 from public.produtos where codigo_pa like 'TESTE-PA-%')
  then raise exception 'GUARD: seed de homologacao ausente — abortado'; end if;
end $$;

with checks as (
  select 'B' g,'B1' id,'ordens<->sidecar: zero divergencias financeiras' d,
    ((select count(*) from public.ordens_mp_custo c join public.ordens o on o.id=c.ordem_id
       where o.mp_valor_m2 is distinct from c.mp_valor_m2 or o.mp_icms_pct is distinct from c.mp_icms_pct
          or o.mp_ipi_pct is distinct from c.mp_ipi_pct or o.mp_fornecedor is distinct from c.mp_fornecedor)=0) ok
  union all select 'B','B2','sidecar: zero orfaos (toda linha tem OS)',
    ((select count(*) from public.ordens_mp_custo c where not exists(select 1 from public.ordens o where o.id=c.ordem_id))=0)
  union all select 'B','B3','OS 900001: view financeiro = snapshot (1,00/icms18/ipi5/FORN-TESTE-X)',
    ((select mp_valor_m2=1.00 and mp_icms_pct=18 and mp_ipi_pct=5 and mp_fornecedor='FORN-TESTE-X'
       from public.v_ordem_materia where pedido=900001 and item=1))
  union all select 'B','B4','OS 900002 (sem snapshot): view=fallback cadastro (MP-B=2,00) e sidecar=0',
    ((select mp_valor_m2=2.00 from public.v_ordem_materia where pedido=900002 and item=1)
     and (select count(*) from public.ordens_mp_custo c join public.ordens o on o.id=c.ordem_id where o.pedido=900002)=0)
  union all select 'B','B5','OS 900003 (sem MP): view financeiro NULL',
    ((select mp_valor_m2 is null and mp_fornecedor is null from public.v_ordem_materia where pedido=900003 and item=1))
  union all select 'B','B6','OS 900004 congelada: view=sidecar=ordens (1,00)',
    ((select mp_valor_m2=1.00 from public.v_ordem_materia where pedido=900004 and item=1)
     and (select c.mp_valor_m2=1.00 from public.ordens_mp_custo c join public.ordens o on o.id=c.ordem_id where o.pedido=900004))
)
select g as grupo, id, case when ok then 'PASS' else 'FAIL' end as status, d as descricao
from checks order by g,id;
