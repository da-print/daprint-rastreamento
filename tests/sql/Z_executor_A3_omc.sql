-- =====================================================================
-- Z_executor_A3_omc.sql — EXECUTOR DOS TESTES DA FASE A3 (objetivo 1)
-- *** RODAR NO SQL EDITOR DA BRANCH HOMOLOG `jtbomdvnkilbsniatejs` (como postgres) ***
-- *** NUNCA EM PRODUCAO (`bsfikgsrmrxdfzpptzia`) ***
--
-- Valida a policy `omc_write = sou_gestor()` (38d_): ESCRITA DIRETA da sidecar
-- `ordens_mp_custo` so pelo gestor; editor/operador/representante bloqueados;
-- e `omc_select` preservado (editor AINDA LE a sidecar).
--
-- PRE-REQUISITO: 38d_omc_write_gestor.sql aplicado em HOMOLOG. Sem ele, os
-- testes A3-3..A3-6 (editor/op/rep bloqueados) REPROVAM — e esse e justamente
-- o sinal de que a protecao nao esta ativa.
--
-- Mesma mecanica do Z_executor_CDEG: RLS real via SET LOCAL ROLE authenticated +
-- JWT simulado; cada teste numa subtransacao revertida (NADA persiste); guard
-- anti-producao pelo seed TESTE-PA-*. Resultado = TABELA (_res_a3) + RESUMO.
-- =====================================================================

drop table if exists _res_a3;
create temporary table _res_a3(ord int, id text, status text, motivo text);

do $$
declare
  claims_op text; claims_rep text; claims_ges text; claims_ed text;
  cur text;
  v_os1 uuid; v_os3 uuid; v_mpa bigint;
  nrows int; ok boolean; verr text; v_pol text; v_chk text;
begin
  if not exists (select 1 from public.produtos where codigo_pa like 'TESTE-PA-%') then
    raise exception 'GUARD: seed de homologacao (TESTE-PA-*) ausente — ambiente nao e homolog. ABORTADO.';
  end if;

  insert into _res_a3(ord,id,status,motivo) values
    (1,'A3-1',  'NAO_EXEC','nao alcancado'),  -- static: omc_write=sou_gestor
    (2,'A3-2',  'NAO_EXEC','nao alcancado'),  -- static: omc_select=posso_editar
    (3,'A3-3',  'NAO_EXEC','nao alcancado'),  -- editor UPDATE direto -> 0 linhas
    (4,'A3-4',  'NAO_EXEC','nao alcancado'),  -- editor INSERT direto -> RLS viola
    (5,'A3-5',  'NAO_EXEC','nao alcancado'),  -- operador INSERT direto -> RLS viola
    (6,'A3-6',  'NAO_EXEC','nao alcancado'),  -- representante INSERT direto -> RLS viola
    (7,'A3-7',  'NAO_EXEC','nao alcancado'),  -- editor AINDA LE a sidecar (omc_select)
    (8,'A3-8',  'NAO_EXEC','nao alcancado');  -- gestor ESCREVE direto -> ok

  claims_op  := json_build_object('sub',(select id::text from auth.users where email='operador.homolog@teste.local'),'role','authenticated')::text;
  claims_rep := json_build_object('sub',(select id::text from auth.users where email='rep.homolog@teste.local'),'role','authenticated')::text;
  claims_ges := json_build_object('sub',(select id::text from auth.users where email='gestor.homolog@teste.local'),'role','authenticated')::text;
  claims_ed  := json_build_object('sub',(select id::text from auth.users where email='editor.homolog@teste.local'),'role','authenticated')::text;

  v_os1 := (select id from public.ordens where pedido=900001 and item=1);
  v_os3 := (select id from public.ordens where pedido=900003 and item=1);
  v_mpa := (select id from public.materias_primas where nome='HOMOLOG-MP-A');

  -- A3-1 (static): omc_write usando sou_gestor() em USING e WITH CHECK
  cur:='A3-1';
  begin
    select pg_get_expr(polqual,polrelid), pg_get_expr(polwithcheck,polrelid)
      into v_pol, v_chk
      from pg_policy where polname='omc_write'
        and polrelid='public.ordens_mp_custo'::regclass;
    if v_pol is distinct from 'sou_gestor()' or v_chk is distinct from 'sou_gestor()' then
      raise exception 'FAIL||omc_write using=% check=% (esperado sou_gestor() nos dois)', v_pol, v_chk; end if;
    raise exception 'OK||';
  exception when others then
    update _res_a3 set status=(case when sqlerrm like 'OK||%' then 'PASS' else 'FAIL' end),
      motivo=(case when sqlerrm like 'OK||%' then 'ok' when sqlerrm like 'FAIL||%' then substr(sqlerrm,position('||' in sqlerrm)+2) else 'erro: '||sqlerrm end) where id=cur;
  end;

  -- A3-2 (static): omc_select preservado em posso_editar()
  cur:='A3-2';
  begin
    select pg_get_expr(polqual,polrelid) into v_pol
      from pg_policy where polname='omc_select'
        and polrelid='public.ordens_mp_custo'::regclass;
    if v_pol is distinct from 'posso_editar()' then
      raise exception 'FAIL||omc_select using=% (esperado posso_editar())', v_pol; end if;
    raise exception 'OK||';
  exception when others then
    update _res_a3 set status=(case when sqlerrm like 'OK||%' then 'PASS' else 'FAIL' end),
      motivo=(case when sqlerrm like 'OK||%' then 'ok' when sqlerrm like 'FAIL||%' then substr(sqlerrm,position('||' in sqlerrm)+2) else 'erro: '||sqlerrm end) where id=cur;
  end;

  -- A3-3: editor UPDATE direto na sidecar (OS 900001) -> RLS bloqueia (0 linhas), valor intacto
  cur:='A3-3';
  begin
    if v_os1 is null then raise exception 'NX||seed 900001 ausente'; end if;
    perform set_config('request.jwt.claims', claims_ed, true); set local role authenticated;
    if public.meu_papel() <> 'editor' then raise exception 'FAIL||CTX papel=%', public.meu_papel(); end if;
    update public.ordens_mp_custo set mp_valor_m2 = 999 where ordem_id = v_os1;
    get diagnostics nrows = row_count;
    if nrows <> 0 then raise exception 'FAIL||editor alterou % linha(s) na sidecar (esperado 0)', nrows; end if;
    raise exception 'OK||editor bloqueado no UPDATE direto';
  exception when others then
    update _res_a3 set status=(case when sqlerrm like 'OK||%' then 'PASS' when sqlerrm like 'NX||%' then 'NAO_EXEC' else 'FAIL' end),
      motivo=(case when sqlerrm like 'OK||%' then 'ok' when sqlerrm like 'FAIL||%' or sqlerrm like 'NX||%' then substr(sqlerrm,position('||' in sqlerrm)+2) else 'erro: '||sqlerrm end) where id=cur;
  end;

  -- A3-4: editor INSERT direto -> viola RLS (WITH CHECK sou_gestor()). Usa OS 900003 sem linha.
  cur:='A3-4';
  begin
    if v_os3 is null then raise exception 'NX||seed 900003 ausente'; end if;
    -- garante ausencia de linha (como gestor), depois tenta como editor
    perform set_config('request.jwt.claims', claims_ges, true); set local role authenticated;
    delete from public.ordens_mp_custo where ordem_id = v_os3;
    perform set_config('request.jwt.claims', claims_ed, true); set local role authenticated;
    if public.meu_papel() <> 'editor' then raise exception 'FAIL||CTX papel=%', public.meu_papel(); end if;
    ok := false; verr := null;
    begin
      insert into public.ordens_mp_custo(ordem_id,mp_valor_m2,mp_icms_pct,mp_ipi_pct,mp_fornecedor)
        values (v_os3, 5.00, 18, 5, 'FORN-X');
    exception when others then
      get stacked diagnostics verr = message_text;
      if position('row-level security' in lower(verr)) > 0 or position('row level security' in lower(verr)) > 0 then ok := true; end if;
    end;
    if not ok then raise exception 'FAIL||editor NAO foi bloqueado no INSERT (err=%)', coalesce(verr,'<sem excecao>'); end if;
    raise exception 'OK||editor bloqueado no INSERT direto';
  exception when others then
    update _res_a3 set status=(case when sqlerrm like 'OK||%' then 'PASS' when sqlerrm like 'NX||%' then 'NAO_EXEC' else 'FAIL' end),
      motivo=(case when sqlerrm like 'OK||%' then 'ok' when sqlerrm like 'FAIL||%' or sqlerrm like 'NX||%' then substr(sqlerrm,position('||' in sqlerrm)+2) else 'erro: '||sqlerrm end) where id=cur;
  end;

  -- A3-5: operador INSERT direto -> viola RLS
  cur:='A3-5';
  begin
    if v_os3 is null then raise exception 'NX||seed 900003 ausente'; end if;
    perform set_config('request.jwt.claims', claims_ges, true); set local role authenticated;
    delete from public.ordens_mp_custo where ordem_id = v_os3;
    perform set_config('request.jwt.claims', claims_op, true); set local role authenticated;
    if public.meu_papel() <> 'visualizador_maquina' then raise exception 'FAIL||CTX papel=%', public.meu_papel(); end if;
    ok := false; verr := null;
    begin
      insert into public.ordens_mp_custo(ordem_id,mp_valor_m2,mp_icms_pct,mp_ipi_pct,mp_fornecedor)
        values (v_os3, 5.00, 18, 5, 'FORN-X');
    exception when others then
      get stacked diagnostics verr = message_text;
      if position('row-level security' in lower(verr)) > 0 or position('row level security' in lower(verr)) > 0 then ok := true; end if;
    end;
    if not ok then raise exception 'FAIL||operador NAO foi bloqueado no INSERT (err=%)', coalesce(verr,'<sem excecao>'); end if;
    raise exception 'OK||operador bloqueado no INSERT direto';
  exception when others then
    update _res_a3 set status=(case when sqlerrm like 'OK||%' then 'PASS' when sqlerrm like 'NX||%' then 'NAO_EXEC' else 'FAIL' end),
      motivo=(case when sqlerrm like 'OK||%' then 'ok' when sqlerrm like 'FAIL||%' or sqlerrm like 'NX||%' then substr(sqlerrm,position('||' in sqlerrm)+2) else 'erro: '||sqlerrm end) where id=cur;
  end;

  -- A3-6: representante INSERT direto -> viola RLS
  cur:='A3-6';
  begin
    if v_os3 is null then raise exception 'NX||seed 900003 ausente'; end if;
    perform set_config('request.jwt.claims', claims_ges, true); set local role authenticated;
    delete from public.ordens_mp_custo where ordem_id = v_os3;
    perform set_config('request.jwt.claims', claims_rep, true); set local role authenticated;
    if public.meu_papel() <> 'representante' then raise exception 'FAIL||CTX papel=%', public.meu_papel(); end if;
    ok := false; verr := null;
    begin
      insert into public.ordens_mp_custo(ordem_id,mp_valor_m2,mp_icms_pct,mp_ipi_pct,mp_fornecedor)
        values (v_os3, 5.00, 18, 5, 'FORN-X');
    exception when others then
      get stacked diagnostics verr = message_text;
      if position('row-level security' in lower(verr)) > 0 or position('row level security' in lower(verr)) > 0 then ok := true; end if;
    end;
    if not ok then raise exception 'FAIL||representante NAO foi bloqueado no INSERT (err=%)', coalesce(verr,'<sem excecao>'); end if;
    raise exception 'OK||representante bloqueado no INSERT direto';
  exception when others then
    update _res_a3 set status=(case when sqlerrm like 'OK||%' then 'PASS' when sqlerrm like 'NX||%' then 'NAO_EXEC' else 'FAIL' end),
      motivo=(case when sqlerrm like 'OK||%' then 'ok' when sqlerrm like 'FAIL||%' or sqlerrm like 'NX||%' then substr(sqlerrm,position('||' in sqlerrm)+2) else 'erro: '||sqlerrm end) where id=cur;
  end;

  -- A3-7: editor AINDA LE a sidecar (omc_select preservado p/ telas de custo/margem)
  cur:='A3-7';
  begin
    perform set_config('request.jwt.claims', claims_ed, true); set local role authenticated;
    if public.meu_papel() <> 'editor' then raise exception 'FAIL||CTX papel=%', public.meu_papel(); end if;
    if (select count(*) from public.ordens_mp_custo) < 1 then
      raise exception 'FAIL||editor NAO leu a sidecar (omc_select deveria permitir leitura)'; end if;
    raise exception 'OK||editor le a sidecar';
  exception when others then
    update _res_a3 set status=(case when sqlerrm like 'OK||%' then 'PASS' else 'FAIL' end),
      motivo=(case when sqlerrm like 'OK||%' then 'ok' when sqlerrm like 'FAIL||%' then substr(sqlerrm,position('||' in sqlerrm)+2) else 'erro: '||sqlerrm end) where id=cur;
  end;

  -- A3-8: gestor ESCREVE direto na sidecar (controle positivo) -> 1 linha
  cur:='A3-8';
  begin
    if v_os1 is null then raise exception 'NX||seed 900001 ausente'; end if;
    perform set_config('request.jwt.claims', claims_ges, true); set local role authenticated;
    if public.meu_papel() <> 'gestor' then raise exception 'FAIL||CTX papel=%', public.meu_papel(); end if;
    update public.ordens_mp_custo set mp_valor_m2 = 7.77 where ordem_id = v_os1;
    get diagnostics nrows = row_count;
    if nrows <> 1 then raise exception 'FAIL||gestor nao conseguiu alterar a sidecar (linhas=%)', nrows; end if;
    raise exception 'OK||gestor escreve direto';
  exception when others then
    update _res_a3 set status=(case when sqlerrm like 'OK||%' then 'PASS' when sqlerrm like 'NX||%' then 'NAO_EXEC' else 'FAIL' end),
      motivo=(case when sqlerrm like 'OK||%' then 'ok' when sqlerrm like 'FAIL||%' or sqlerrm like 'NX||%' then substr(sqlerrm,position('||' in sqlerrm)+2) else 'erro: '||sqlerrm end) where id=cur;
  end;
end $$;

select ord, id, status, motivo from _res_a3 where ord < 900
union all
select 999,'RESUMO',
  (case when (select count(*) from _res_a3 where status='FAIL' and ord<900) > 0 then 'REPROVADO' else 'APROVADO' end),
  'PASS='||(select count(*) from _res_a3 where status='PASS' and ord<900)
   ||'  FAIL='||(select count(*) from _res_a3 where status='FAIL' and ord<900)
   ||'  NAO_EXEC='||(select count(*) from _res_a3 where status='NAO_EXEC' and ord<900)
order by ord;

-- Nada persiste: escritas/roles em subtransacoes revertidas; _res_a3 e temp de sessao.
-- =====================================================================
