-- =====================================================================
-- A_estrutura_seguranca.sql — Camada A / grupo A (ESTRUTURA + SEGURANÇA)
-- SOMENTE LEITURA (catálogo + grants). Executável tanto pelo conector
-- read-only (supabase_read_only_user) quanto no SQL Editor.
-- Perspectiva: estrutura do schema de segurança do go-live A1/A2.
-- Saída: uma linha por teste (grupo, id, status PASS/FAIL, descricao).
-- =====================================================================

-- GUARD
do $$ begin
  if not exists (select 1 from public.produtos where codigo_pa like 'TESTE-PA-%')
  then raise exception 'GUARD: seed de homologacao ausente — abortado'; end if;
end $$;

with sig as (select 'public.set_ordem_mp(uuid,bigint,text,numeric,numeric,numeric,numeric,text)'::regprocedure as f),
checks as (
  select 'A' g,'A1' id,'RPC set_ordem_mp: SECURITY DEFINER + gate sou_gestor() + search_path=public' d,
    ((select prosecdef from pg_proc where oid=(select f from sig))
     and position('sou_gestor' in pg_get_functiondef((select f from sig)))>0
     and coalesce((select array_to_string(proconfig,',') from pg_proc where oid=(select f from sig)),'') like '%search_path=public%') ok
  union all select 'A','A2','EXECUTE da RPC: authenticated=true e anon=false',
    (has_function_privilege('authenticated',(select f from sig),'execute')
     and not has_function_privilege('anon',(select f from sig),'execute'))
  union all select 'A','A3','sidecar ordens_mp_custo: RLS habilitada',
    (select relrowsecurity from pg_class where oid='public.ordens_mp_custo'::regclass)
  union all select 'A','A4','sidecar: policies omc_select e omc_write = posso_editar()',
    ((select count(*) from pg_policies where tablename='ordens_mp_custo'
       and policyname in ('omc_select','omc_write') and qual='posso_editar()')=2)
  union all select 'A','A5','view v_ordem_materia: security_invoker=true',
    coalesce((select o.option_value='true' from pg_class c
      join pg_options_to_table(c.reloptions) o on true
      where c.oid='public.v_ordem_materia'::regclass and o.option_name='security_invoker'),false)
  union all select 'A','A6','view lê a sidecar (oc.mp_valor_m2 no financeiro)',
    (position('oc.mp_valor_m2' in pg_get_viewdef('public.v_ordem_materia'::regclass,true))>0)
  union all select 'A','A7','materias_primas: SELECT restrito a posso_editar() (A1 parte 1 fecha o fallback)',
    ((select count(*) from pg_policies where tablename='materias_primas'
       and policyname='mp_select' and qual='posso_editar()')=1)
)
select g as grupo, id, case when ok then 'PASS' else 'FAIL' end as status, d as descricao
from checks order by g,id;
