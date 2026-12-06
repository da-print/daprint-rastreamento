-- =====================================================================
-- 39_validacao.sql — VALIDACAO POS-APLICACAO do 39_ (rodar em HOMOLOG)
-- *** SQL EDITOR DA BRANCH HOMOLOG `jtbomdvnkilbsniatejs`, como postgres ***
-- Rodar DEPOIS de aplicar 39_ordens_drop_mp_financeiro.sql em homolog.
-- Somente leitura + 1 chamada da RPC (gestor) em subtransacao revertida.
-- Resultado = tabela _res_v39 + RESUMO.
-- =====================================================================

drop table if exists _res_v39;
create temporary table _res_v39(ord int, id text, status text, motivo text);

do $$
declare
  claims_ges text; cur text;
  n int; v_os uuid; v_mpa bigint; antes numeric;
begin
  if not exists (select 1 from public.produtos where codigo_pa like 'TESTE-PA-%') then
    raise exception 'GUARD: seed de homologacao ausente — ambiente nao e homolog. ABORTADO.';
  end if;

  insert into _res_v39(ord,id,status,motivo) values
    (1,'V1','NAO_EXEC','nao alcancado'),  -- 4 colunas financeiras removidas de ordens
    (2,'V2','NAO_EXEC','nao alcancado'),  -- tecnicos preservados em ordens
    (3,'V3','NAO_EXEC','nao alcancado'),  -- view sem referencia a ordens.mp_* financeiro
    (4,'V4','NAO_EXEC','nao alcancado'),  -- gestor ainda ve financeiro via view (sidecar)
    (5,'V5','NAO_EXEC','nao alcancado');  -- RPC set_ordem_mp funciona sem erro (sem espelho)

  claims_ges := json_build_object('sub',(select id::text from auth.users where email='gestor.homolog@teste.local'),'role','authenticated')::text;

  cur:='V1';
  begin
    select count(*) into n from information_schema.columns
     where table_schema='public' and table_name='ordens'
       and column_name in ('mp_valor_m2','mp_icms_pct','mp_ipi_pct','mp_fornecedor');
    if n <> 0 then raise exception 'FAIL||ainda existem % coluna(s) financeira(s) em ordens', n; end if;
    raise exception 'OK||';
  exception when others then
    update _res_v39 set status=(case when sqlerrm like 'OK||%' then 'PASS' else 'FAIL' end),
      motivo=(case when sqlerrm like 'OK||%' then 'ok' when sqlerrm like 'FAIL||%' then substr(sqlerrm,position('||' in sqlerrm)+2) else 'erro: '||sqlerrm end) where id=cur;
  end;

  cur:='V2';
  begin
    select count(*) into n from information_schema.columns
     where table_schema='public' and table_name='ordens'
       and column_name in ('mp_id','mp_nome','mp_largura_mm');
    if n <> 3 then raise exception 'FAIL||colunas tecnicas faltando (achou %/3)', n; end if;
    raise exception 'OK||';
  exception when others then
    update _res_v39 set status=(case when sqlerrm like 'OK||%' then 'PASS' else 'FAIL' end),
      motivo=(case when sqlerrm like 'OK||%' then 'ok' when sqlerrm like 'FAIL||%' then substr(sqlerrm,position('||' in sqlerrm)+2) else 'erro: '||sqlerrm end) where id=cur;
  end;

  cur:='V3';
  begin
    -- a definicao da view NAO pode conter "o.mp_valor_m2/icms/ipi/fornecedor"
    if pg_get_viewdef('public.v_ordem_materia', true) ~* 'o\.mp_valor_m2|o\.mp_icms_pct|o\.mp_ipi_pct|o\.mp_fornecedor' then
      raise exception 'FAIL||view ainda referencia ordens.mp_* financeiro'; end if;
    raise exception 'OK||';
  exception when others then
    update _res_v39 set status=(case when sqlerrm like 'OK||%' then 'PASS' else 'FAIL' end),
      motivo=(case when sqlerrm like 'OK||%' then 'ok' when sqlerrm like 'FAIL||%' then substr(sqlerrm,position('||' in sqlerrm)+2) else 'erro: '||sqlerrm end) where id=cur;
  end;

  cur:='V4';
  begin
    perform set_config('request.jwt.claims', claims_ges, true); set local role authenticated;
    if public.meu_papel() <> 'gestor' then raise exception 'FAIL||CTX papel=%', public.meu_papel(); end if;
    if (select count(*) from public.v_ordem_materia where mp_valor_m2 is not null) < 1 then
      raise exception 'FAIL||gestor nao ve nenhum valor financeiro na view (sidecar) apos o drop'; end if;
    raise exception 'OK||';
  exception when others then
    update _res_v39 set status=(case when sqlerrm like 'OK||%' then 'PASS' else 'FAIL' end),
      motivo=(case when sqlerrm like 'OK||%' then 'ok' when sqlerrm like 'FAIL||%' then substr(sqlerrm,position('||' in sqlerrm)+2) else 'erro: '||sqlerrm end) where id=cur;
  end;

  cur:='V5';
  begin
    perform set_config('request.jwt.claims', claims_ges, true); set local role authenticated;
    v_os  := (select id from public.ordens where pedido=900003 and item=1);
    v_mpa := (select id from public.materias_primas where nome='HOMOLOG-MP-A');
    if v_os is null then raise exception 'NX||seed 900003 ausente'; end if;
    perform public.set_ordem_mp(v_os, v_mpa,'HOMOLOG-MP-A',100, 3.33,18,5,'FORN-V5');
    if (select mp_valor_m2 from public.ordens_mp_custo where ordem_id=v_os) is distinct from 3.33 then
      raise exception 'FAIL||RPC nao gravou 3,33 na sidecar'; end if;
    raise exception 'OK||RPC grava sidecar sem referenciar colunas removidas';
  exception when others then
    update _res_v39 set status=(case when sqlerrm like 'OK||%' then 'PASS' when sqlerrm like 'NX||%' then 'NAO_EXEC' else 'FAIL' end),
      motivo=(case when sqlerrm like 'OK||%' then 'ok' when sqlerrm like 'FAIL||%' or sqlerrm like 'NX||%' then substr(sqlerrm,position('||' in sqlerrm)+2) else 'erro: '||sqlerrm end) where id=cur;
  end;
end $$;

select ord, id, status, motivo from _res_v39 where ord<900
union all
select 999,'RESUMO',
  (case when (select count(*) from _res_v39 where status='FAIL' and ord<900) > 0 then 'REPROVADO' else 'APROVADO' end),
  'PASS='||(select count(*) from _res_v39 where status='PASS' and ord<900)
   ||'  FAIL='||(select count(*) from _res_v39 where status='FAIL' and ord<900)
   ||'  NAO_EXEC='||(select count(*) from _res_v39 where status='NAO_EXEC' and ord<900)
order by ord;
-- Nada persiste (RPC em subtransacao revertida; _res_v39 e temp de sessao).
-- =====================================================================
